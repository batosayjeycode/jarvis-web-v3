// Progressive chunk loading (ADR-015, amended). One instance holds the records of ONE search in ONE server
// order, in fixed chunks: chunk i is records [i·chunkSize, (i+1)·chunkSize). Search loads chunk 0 and the
// server's total; a page beyond the loaded range loads the chunks it covers. A chunk is requested at most
// once (concurrent asks share the request), so nothing already loaded is asked for again.
//
// The request limit is a chunk size, never the largest result: 16,598 matching records with chunks of
// 10,000 is two requests (10,000 + 6,598), the second only when a page needs it.
//
// A new search or a new server sort gets a new instance, so records of different searches or orders are
// never mixed. A chunk that does not fit (other total, wrong length, a row seen twice) fails loudly: the
// data changed on the server and the user must search again; it is never patched over.

import type { ClientSort } from './client-dataset';

export interface DatasetPage<T> {
  rows: readonly T[];
  /** The endpoint's count of all matching records, or null if it reports none. */
  total: number | null;
}

/** A column sort; the same shape as the in-memory sort, so one header state drives both. */
export type DatasetSort = ClientSort;

/** How a feature's API module reaches one list endpoint. */
export interface DatasetSource<T> {
  /**
   * Records [skip, skip + limit) and the total. `sort` null = the endpoint's default order, which must be
   * stable with a unique tie-breaker (or rows repeat or vanish between chunks).
   */
  range: (skip: number, limit: number, signal: AbortSignal, sort: DatasetSort | null) => Promise<DatasetPage<T>>;
  /** Row identity: a row delivered twice across chunks means the data moved underneath. */
  idOf?: (row: T) => string | number;
  /** The largest `limit` the endpoint honours (jarvis-api clamps to 10,000). Chunks never exceed it. */
  maxLimit?: number;
  /**
   * The endpoint answers every range with exactly this many rows (or the rest), whatever `limit` says: a
   * load-all window such as jarvis-api's `is_no_limit=true` (SqlUtils.MAX_LOAD_ROWS). The chunk size is then
   * this window, and DATA_CHUNK_SIZE / maxLimit do not apply.
   */
  window?: number;
  /**
   * Whether the endpoint sorts this column itself, over every matching record, with a unique tie-breaker.
   * Then a sort before everything is loaded asks the server; otherwise the remaining chunks load first and
   * the sort runs in memory. Never sort only the loaded part.
   */
  canSortOnServer?: (sort: DatasetSort) => boolean;
  /** The endpoint's default order, in memory: restores it locally after a server sort (no request). */
  defaultCompare?: (a: T, b: T) => number;
}

export class ChunkedLoadingUnsupportedError extends Error {
  constructor(reason: string) {
    super(`This list cannot be loaded in chunks: ${reason}`);
    this.name = 'ChunkedLoadingUnsupportedError';
  }
}

/** The server's data changed between two chunks of one search; only a new Search gives consistent results. */
export class DatasetChangedError extends Error {
  constructor(detail: string) {
    super(`The data changed on the server while the results were being loaded (${detail}). Search again.`);
    this.name = 'DatasetChangedError';
  }
}

const fmt = (n: number): string => n.toLocaleString('en-US');

export function effectiveChunkSize(chunkSize: number, maxLimit?: number, window?: number): number {
  if (window !== undefined && window > 0) return window;
  return maxLimit !== undefined && maxLimit > 0 ? Math.min(chunkSize, maxLimit) : chunkSize;
}

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new DOMException('Aborted', 'AbortError');
}

export class ProgressiveDataset<T> {
  private readonly chunks = new Map<number, readonly T[]>();
  private readonly pending = new Map<number, Promise<void>>();
  private readonly seen = new Map<string | number, number>();
  private readonly controller = new AbortController();
  private readonly listeners = new Set<() => void>();
  private loadedCount = 0;

  private constructor(
    private readonly source: DatasetSource<T>,
    readonly chunkSize: number,
    /** The server order of every chunk (null = the endpoint's default order). */
    readonly sort: DatasetSort | null,
    readonly total: number,
  ) {}

  /** Called after each chunk lands (drives reactivity in the composable). Returns the unsubscribe. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Search: loads chunk 0 and the total. */
  static async open<T>(
    source: DatasetSource<T>,
    chunkSize: number,
    sort: DatasetSort | null,
    signal: AbortSignal,
  ): Promise<ProgressiveDataset<T>> {
    const size = effectiveChunkSize(chunkSize, source.maxLimit, source.window);
    const first = await source.range(0, size, signal, sort);
    if (first.total === null) throw new ChunkedLoadingUnsupportedError('its endpoint does not report a total.');
    // A short first answer is an endpoint contract problem (nothing before it could have changed): e.g. a
    // server that ignores the load-all window and returns only its small `limit`.
    const expected = Math.min(size, first.total);
    if (first.rows.length !== expected) {
      throw new ChunkedLoadingUnsupportedError(
        `the server returned ${fmt(first.rows.length)} of the first ${fmt(expected)} matching records, so it does not load them in windows of ${fmt(size)} (has the backend change been deployed?).`,
      );
    }
    const dataset = new ProgressiveDataset(source, size, sort, first.total);
    dataset.accept(0, first);
    return dataset;
  }

  get chunkCount(): number {
    return Math.ceil(this.total / this.chunkSize);
  }

  /** Records held in memory. */
  get loaded(): number {
    return this.loadedCount;
  }

  get complete(): boolean {
    return this.loadedCount === this.total;
  }

  /** Whether records [start, end) are all in memory. */
  hasRange(start: number, end: number): boolean {
    return this.chunksOf(start, end).every((i) => this.chunks.has(i));
  }

  /** Records [start, end), which must be loaded (hasRange). */
  rows(start: number, end: number): T[] {
    const out: T[] = [];
    for (const i of this.chunksOf(start, end)) {
      const chunk = this.chunks.get(i);
      if (!chunk) throw new Error(`chunk ${String(i)} is not loaded`);
      const base = i * this.chunkSize;
      out.push(...chunk.slice(Math.max(0, start - base), Math.max(0, end - base)));
    }
    return out;
  }

  /** Every record in chunk order; only once complete. */
  allRows(): T[] {
    if (!this.complete) throw new Error('the dataset is not complete');
    return this.rows(0, this.total);
  }

  /** Loads the chunks covering [start, end) that are not loaded or loading. */
  async ensureRange(start: number, end: number): Promise<void> {
    await Promise.all(this.chunksOf(start, end).map((i) => this.loadChunk(i)));
  }

  /** Loads every remaining chunk, one after another (exports, in-memory sort and filters). */
  async ensureAll(onProgress?: (p: { loaded: number; total: number }) => void, signal?: AbortSignal): Promise<void> {
    onProgress?.({ loaded: this.loadedCount, total: this.total });
    for (let i = 0; i < this.chunkCount; i += 1) {
      if (signal?.aborted) throw abortError(signal);
      if (this.chunks.has(i)) continue;
      await this.loadChunk(i);
      onProgress?.({ loaded: this.loadedCount, total: this.total });
    }
  }

  /** The same search in another server order: a new dataset (its own chunks), chunk 0 loaded. */
  withSort(sort: DatasetSort | null, signal: AbortSignal): Promise<ProgressiveDataset<T>> {
    return ProgressiveDataset.open(this.source, this.chunkSize, sort, signal);
  }

  canSortOnServer(sort: DatasetSort): boolean {
    return this.source.canSortOnServer?.(sort) ?? false;
  }

  get defaultCompare(): ((a: T, b: T) => number) | undefined {
    return this.source.defaultCompare;
  }

  /** Stops every request of this dataset (a new search or sort replaced it). */
  dispose(): void {
    this.controller.abort();
  }

  private chunksOf(start: number, end: number): number[] {
    const from = Math.max(0, start);
    const to = Math.min(end, this.total);
    if (to <= from) return [];
    const first = Math.floor(from / this.chunkSize);
    const last = Math.floor((to - 1) / this.chunkSize);
    return Array.from({ length: last - first + 1 }, (_, k) => first + k);
  }

  private loadChunk(index: number): Promise<void> {
    if (this.chunks.has(index)) return Promise.resolve();
    const running = this.pending.get(index);
    if (running) return running;
    const signal = this.controller.signal;
    if (signal.aborted) return Promise.reject(abortError(signal));
    const skip = index * this.chunkSize;
    const request = this.source
      .range(skip, this.chunkSize, signal, this.sort)
      .then((page) => {
        if (signal.aborted) throw abortError(signal);
        this.accept(index, page);
      })
      .finally(() => {
        this.pending.delete(index);
      });
    this.pending.set(index, request);
    return request;
  }

  private accept(index: number, page: DatasetPage<T>): void {
    const skip = index * this.chunkSize;
    if (page.total !== null && page.total !== this.total) {
      throw new DatasetChangedError(`${fmt(this.total)} → ${fmt(page.total)} matching records`);
    }
    const expected = Math.min(this.chunkSize, this.total - skip);
    if (page.rows.length !== expected) {
      throw new DatasetChangedError(
        `records ${fmt(skip + 1)}–${fmt(skip + expected)}: ${fmt(page.rows.length)} returned, ${fmt(expected)} expected`,
      );
    }
    const idOf = this.source.idOf;
    if (idOf) {
      for (const row of page.rows) {
        const id = idOf(row);
        const owner = this.seen.get(id);
        if (owner !== undefined && owner !== index) throw new DatasetChangedError(`record "${String(id)}" sent twice`);
        this.seen.set(id, index);
      }
    }
    this.chunks.set(index, page.rows);
    this.loadedCount += page.rows.length;
    for (const listener of this.listeners) listener();
  }
}
