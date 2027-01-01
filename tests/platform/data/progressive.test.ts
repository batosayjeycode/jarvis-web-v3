// ADR-015 (amended): progressive chunk loading. The request limit is a chunk size, never the largest result.
import { effectScope, nextTick, shallowRef, type EffectScope } from 'vue';
import { flushPromises } from '@vue/test-utils';
import {
  ChunkedLoadingUnsupportedError,
  DatasetChangedError,
  ProgressiveDataset,
  useProgressiveTable,
  type DatasetSort,
  type DatasetSource,
  type ProgressiveTable,
} from '@/platform/data';
import { must } from '../../helpers/must';

interface Row {
  id: number;
  name: string;
}

interface Call {
  skip: number;
  limit: number;
  sort: string;
}

/** A fake endpoint over `total` rows: default order by id, server sort by name (id tie-break). */
function endpoint(total: number, opts: { serverSort?: boolean; maxLimit?: number; manual?: boolean } = {}) {
  const calls: Call[] = [];
  const pending: (() => void)[] = [];
  let shift = 0;
  let totalNow = total;
  const all: Row[] = Array.from({ length: total }, (_, i) => ({ id: i + 1, name: `n${String((i * 7) % 13)}` }));
  const ordered = (sort: DatasetSort | null): Row[] => {
    if (!sort) return all;
    const sign = sort.direction === 'asc' ? 1 : -1;
    return [...all].sort((a, b) => sign * a.name.localeCompare(b.name) || a.id - b.id);
  };
  const source: DatasetSource<Row> = {
    range: (skip, limit, signal, sort) => {
      calls.push({ skip, limit, sort: sort ? `${sort.key}:${sort.direction}` : '' });
      const answer = () => ({ rows: ordered(sort).slice(skip + shift, skip + shift + limit), total: totalNow });
      if (!opts.manual) return Promise.resolve(answer());
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
        pending.push(() => {
          resolve(answer());
        });
      });
    },
    idOf: (row) => row.id,
    ...(opts.maxLimit ? { maxLimit: opts.maxLimit } : {}),
    ...(opts.serverSort ? { canSortOnServer: (s) => s.key === 'name' } : {}),
    defaultCompare: (a, b) => a.id - b.id,
  };
  return {
    source,
    calls,
    pending,
    /** The server data moves: later chunks start `n` rows further on. */
    shiftBy: (n: number) => (shift = n),
    setTotal: (n: number) => (totalNow = n),
  };
}

const signal = () => new AbortController().signal;
const ranges = (calls: Call[]) => calls.map((c) => `${String(c.skip)}+${String(c.limit)}${c.sort ? ` ${c.sort}` : ''}`);
const ids = (table: ProgressiveTable<Row>) => table.visibleRows.value.map((r) => r.id);

describe('ProgressiveDataset', () => {
  it('Search loads chunk 0 and the total; the limit is capped by the endpoint maximum', async () => {
    const api = endpoint(16_598, { maxLimit: 10_000 });
    const d = await ProgressiveDataset.open(api.source, 25_000, null, signal());
    expect(ranges(api.calls)).toEqual(['0+10000']);
    expect([d.total, d.loaded, d.chunkSize, d.complete]).toEqual([16_598, 10_000, 10_000, false]);
  });

  it('loads each chunk once, sharing concurrent requests; the last chunk is the remainder', async () => {
    const api = endpoint(16_598);
    const d = await ProgressiveDataset.open(api.source, 10_000, null, signal());
    await Promise.all([d.ensureRange(16_580, 16_590), d.ensureRange(10_000, 10_010), d.ensureRange(0, 10)]);
    await d.ensureRange(12_000, 12_010);
    expect(ranges(api.calls)).toEqual(['0+10000', '10000+10000']);
    expect(d.loaded).toBe(16_598);
    expect(d.complete).toBe(true);
    expect(d.rows(9_998, 10_002).map((r) => r.id)).toEqual([9_999, 10_000, 10_001, 10_002]);
    expect(d.allRows()).toHaveLength(16_598);
  });

  it('a page can be loaded far ahead without the chunks in between', async () => {
    const api = endpoint(45, {});
    const d = await ProgressiveDataset.open(api.source, 10, null, signal());
    await d.ensureRange(40, 45);
    expect(ranges(api.calls)).toEqual(['0+10', '40+10']);
    expect(d.hasRange(40, 45)).toBe(true);
    expect(d.hasRange(10, 20)).toBe(false);
    expect(d.loaded).toBe(15);
  });

  it('ensureAll loads only what is missing, in order, with progress', async () => {
    const api = endpoint(25);
    const d = await ProgressiveDataset.open(api.source, 10, null, signal());
    await d.ensureRange(20, 25);
    const seen: number[] = [];
    await d.ensureAll((p) => seen.push(p.loaded));
    expect(ranges(api.calls)).toEqual(['0+10', '20+10', '10+10']);
    expect(seen).toEqual([15, 25]);
  });

  it('a chunk that does not fit the search fails loudly (total changed, short chunk, repeated row)', async () => {
    const changed = endpoint(25);
    const d1 = await ProgressiveDataset.open(changed.source, 10, null, signal());
    changed.setTotal(26);
    await expect(d1.ensureRange(10, 20)).rejects.toThrow(DatasetChangedError);

    const short = endpoint(25);
    const d2 = await ProgressiveDataset.open(short.source, 10, null, signal());
    short.shiftBy(10);
    await expect(d2.ensureRange(10, 20)).rejects.toThrow(/records 11–20: 5 returned, 10 expected/);

    const moved = endpoint(25);
    const d3 = await ProgressiveDataset.open(moved.source, 10, null, signal());
    moved.shiftBy(-1);
    await expect(d3.ensureRange(10, 20)).rejects.toThrow(/record "10" sent twice/);
  });

  it('a load-all window fixes the chunk size, whatever DATA_CHUNK_SIZE says', async () => {
    const api = endpoint(25);
    const windowed = { ...api.source, window: 10, range: api.source.range };
    const d = await ProgressiveDataset.open(windowed, 10_000, null, signal());
    expect([d.chunkSize, d.loaded]).toEqual([10, 10]);
    await d.ensureAll();
    expect(ranges(api.calls)).toEqual(['0+10', '10+10', '20+10']);
  });

  it('a short first answer (e.g. a server ignoring the window) is reported as unsupported, not as changed data', async () => {
    const api = endpoint(25);
    const ignoring: DatasetSource<Row> = {
      ...api.source,
      window: 10_000,
      range: (skip, _limit, s, sort) => api.source.range(skip, 10, s, sort),
    };
    await expect(ProgressiveDataset.open(ignoring, 10_000, null, signal())).rejects.toThrow(
      /returned 10 of the first 25 matching records, so it does not load them in windows of 10,000/,
    );
  });

  it('an endpoint without a total cannot be chunked', async () => {
    const source: DatasetSource<Row> = { range: () => Promise.resolve({ rows: [], total: null }) };
    await expect(ProgressiveDataset.open(source, 10, null, signal())).rejects.toThrow(ChunkedLoadingUnsupportedError);
  });

  it('dispose aborts its running requests', async () => {
    const api = endpoint(25, { manual: true });
    const opening = ProgressiveDataset.open(api.source, 10, null, signal());
    must(api.pending[0])();
    const d = await opening;
    const loading = d.ensureRange(10, 20);
    d.dispose();
    await expect(loading).rejects.toThrow(/Aborted/);
  });
});

describe('useProgressiveTable', () => {
  let scope: EffectScope;
  afterEach(() => {
    scope.stop();
  });

  async function table(
    total: number,
    opts: Parameters<typeof endpoint>[1] & {
      chunk?: number;
      filter?: ((rows: readonly Row[]) => readonly Row[]) | null;
    } = {},
  ) {
    const api = endpoint(total, opts);
    const opening = ProgressiveDataset.open(api.source, opts.chunk ?? 10_000, null, signal());
    if (opts.manual) must(api.pending.shift())();
    const source = shallowRef<ProgressiveDataset<Row> | undefined>(await opening);
    const filter = shallowRef(opts.filter ?? null);
    scope = effectScope();
    const t = must(scope.run(() => useProgressiveTable(source, { filter })));
    return { api, t, source, filter };
  }

  it('the 16,598-record walk: one request per chunk, only when a page needs it', async () => {
    const { api, t } = await table(16_598);
    expect([t.total.value, t.pageCount.value, t.loadedRecords.value]).toEqual([16_598, 1_660, 10_000]);
    expect(ids(t)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    for (const p of [2, 500, 1_000]) {
      t.setPage(p);
      await flushPromises();
    }
    expect(ids(t)).toEqual(Array.from({ length: 10 }, (_, i) => 9_991 + i));
    expect(api.calls).toHaveLength(1);

    t.setPage(1_001);
    await flushPromises();
    expect(ids(t)[0]).toBe(10_001);
    expect(ranges(api.calls)).toEqual(['0+10000', '10000+10000']);

    for (const p of [1_002, 1_659, 1_660, 3]) {
      t.setPage(p);
      await flushPromises();
    }
    t.setPageSize(100);
    t.setSort({ key: 'name', direction: 'desc' });
    await flushPromises();
    expect(t.complete.value).toBe(true);
    expect(api.calls).toHaveLength(2);
    expect(t.error.value).toBeNull();
  });

  it('jumping straight to the last page loads its chunk only; the page waits while it loads', async () => {
    const { api, t } = await table(16_598, { manual: true });
    t.setPage(1_660);
    expect(t.visibleRows.value).toEqual([]);
    expect(t.loading.value).toBe(true);
    t.setPage(1_659);
    t.setPage(1_660);
    expect(api.pending).toHaveLength(1); // fast navigation: still one request
    must(api.pending[0])();
    await flushPromises();
    expect(ids(t)).toEqual([16_591, 16_592, 16_593, 16_594, 16_595, 16_596, 16_597, 16_598]);
    expect(t.loading.value).toBe(false);
    expect(ranges(api.calls)).toEqual(['0+10000', '10000+10000']);
  });

  it('rows per page survive a new search; resetView returns to the default size and page 1', async () => {
    const { t, source } = await table(50);
    t.setPageSize(25);
    t.setPage(2);
    source.value = await ProgressiveDataset.open(endpoint(50).source, 10_000, null, signal());
    await flushPromises();
    expect([t.pageSize.value, t.page.value]).toEqual([25, 1]);
    t.setPage(2);
    t.resetView();
    expect([t.pageSize.value, t.page.value, ids(t).length]).toEqual([10, 1, 10]);
  });

  it('a page spanning two chunks loads both', async () => {
    const { api, t } = await table(25, { chunk: 10 });
    t.setPageSize(25);
    await flushPromises();
    expect(ids(t)).toHaveLength(25);
    expect(ranges(api.calls)).toEqual(['0+10', '10+10', '20+10']);
  });

  it('sort before all is loaded: the server sorts every record; going back reuses the loaded order', async () => {
    const { api, t } = await table(16_598, { serverSort: true });
    t.setPage(7);
    t.setSort({ key: 'name', direction: 'asc' });
    await flushPromises();
    expect(ranges(api.calls)).toEqual(['0+10000', '0+10000 name:asc']);
    expect(t.page.value).toBe(1);
    expect(t.visibleRows.value.every((r) => r.name === 'n0')).toBe(true);
    t.setPage(1_660);
    await flushPromises();
    expect(ranges(api.calls)).toEqual(['0+10000', '0+10000 name:asc', '10000+10000 name:asc']);
    expect(t.complete.value).toBe(true);
    t.setSort(null);
    await flushPromises();
    expect(ids(t)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); // the endpoint's order, restored in memory
    t.setSort({ key: 'name', direction: 'desc' });
    await nextTick();
    expect(must(t.visibleRows.value[0]).name).toBe('n12');
    expect(api.calls).toHaveLength(3); // everything is loaded: no more requests
  });

  it('going back to an order already loaded (data still incomplete) asks nothing', async () => {
    const { api, t } = await table(16_598, { serverSort: true });
    t.setSort({ key: 'name', direction: 'asc' });
    await flushPromises();
    t.setSort(null);
    await flushPromises();
    t.setSort({ key: 'name', direction: 'asc' });
    await flushPromises();
    expect(ranges(api.calls)).toEqual(['0+10000', '0+10000 name:asc']);
    expect(t.complete.value).toBe(false);
    expect(t.visibleRows.value.every((r) => r.name === 'n0')).toBe(true);
  });

  it('when everything is loaded, a sort never asks the server', async () => {
    const { api, t } = await table(25, { chunk: 10, serverSort: true });
    await t.allRows();
    t.setSort({ key: 'name', direction: 'asc' });
    await flushPromises();
    expect(ranges(api.calls)).toEqual(['0+10', '10+10', '20+10']);
    expect(must(t.visibleRows.value[0]).name).toBe('n0');
  });

  it('sort an endpoint cannot do, before all is loaded: not sortable, ignored, nothing requested', async () => {
    const { api, t } = await table(25, { chunk: 10 });
    expect(t.canSort('name')).toBe(false);
    t.setSort({ key: 'name', direction: 'desc' });
    await flushPromises();
    expect(t.sort.value).toBeNull();
    expect(ranges(api.calls)).toEqual(['0+10']); // never the rest of the result just to sort it
    expect(ids(t)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('a column the endpoint sorts is sortable before all is loaded, at the cost of one chunk', async () => {
    const { api, t } = await table(25, { chunk: 10, serverSort: true });
    expect(t.canSort('name')).toBe(true);
    t.setSort({ key: 'name', direction: 'desc' });
    await flushPromises();
    expect(ranges(api.calls)).toEqual(['0+10', '0+10 name:desc']);
  });

  it('once every record is loaded (e.g. by an export), every column sorts in memory', async () => {
    const { api, t } = await table(25, { chunk: 10 });
    await t.allRows();
    expect(t.canSort('name')).toBe(true);
    t.setSort({ key: 'name', direction: 'desc' });
    await flushPromises();
    expect(ranges(api.calls)).toEqual(['0+10', '10+10', '20+10']);
    expect(must(t.visibleRows.value[0]).name).toBe('n12'); // natural order: n12 after n9
  });

  it('a filter needs every record: the rest loads, then the count is the filtered one', async () => {
    const { api, t, filter } = await table(25, { chunk: 10 });
    filter.value = (rows) => rows.filter((r) => r.name === 'n0');
    await flushPromises();
    expect(api.calls).toHaveLength(3);
    expect(t.total.value).toBe(2);
    expect(ids(t)).toEqual([1, 14]);
    filter.value = null;
    await nextTick();
    expect(t.total.value).toBe(25);
  });

  it('a keyword searches the records in memory and never loads the rest', async () => {
    const { api, t } = await table(25, { chunk: 10 });
    t.setKeyword('n0');
    await flushPromises();
    expect(api.calls).toHaveLength(1); // not complete: the keyword waits, nothing more is asked
    expect(t.complete.value).toBe(false);
    expect(t.total.value).toBe(25);

    const full = await table(25);
    full.t.setKeyword('n0');
    await flushPromises();
    expect(full.api.calls).toHaveLength(1);
    expect([full.t.total.value, full.t.rowCount.value]).toEqual([2, 25]);
    expect(ids(full.t)).toEqual([1, 14]);
    full.t.resetView();
    await nextTick();
    expect(full.t.total.value).toBe(25);
  });

  it('allRows (export) loads the rest and returns every record in the shown order', async () => {
    const { api, t } = await table(25, { chunk: 10, serverSort: true });
    t.setSort({ key: 'name', direction: 'asc' });
    await flushPromises();
    const rows = await t.allRows();
    expect(rows).toHaveLength(25);
    expect(must(rows[0]).name).toBe('n0');
    expect(ranges(api.calls)).toEqual(['0+10', '0+10 name:asc', '10+10 name:asc', '20+10 name:asc']);
  });

  it('Cancel stops loading the rest and keeps the loaded order', async () => {
    const { api, t } = await table(25, { chunk: 10, manual: true });
    void t.allRows().catch(() => undefined); // an export starts loading the rest
    await flushPromises();
    expect(t.progress.value).toEqual({ loaded: 10, total: 25 });
    t.cancel();
    await flushPromises();
    expect(t.sort.value).toBeNull();
    expect(t.progress.value).toBeNull();
    expect(ids(t)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(api.calls).toHaveLength(2);
  });

  it('a failed chunk becomes the error; Retry asks again', async () => {
    const { api, t } = await table(25, { chunk: 10 });
    const real = api.source.range;
    api.source.range = () => Promise.reject(new Error('boom'));
    t.setPage(2);
    await flushPromises();
    expect((t.error.value as Error).message).toBe('boom');
    api.source.range = real;
    t.retry();
    await flushPromises();
    expect(t.error.value).toBeNull();
    expect(ids(t)[0]).toBe(11);
  });

  it("a late failure of the previous search's request never shows on the new search", async () => {
    let fail: (e: Error) => void = () => undefined;
    const first = endpoint(25);
    const realRange = first.source.range;
    const dataset = await ProgressiveDataset.open(first.source, 10, null, signal());
    // This request ignores Cancel and fails later, like a server error arriving after the switch.
    first.source.range = () =>
      new Promise((_resolve, reject) => {
        fail = reject;
      });
    const source = shallowRef<ProgressiveDataset<Row> | undefined>(dataset);
    scope = effectScope();
    const t = must(scope.run(() => useProgressiveTable(source)));
    t.setPage(2);
    first.source.range = realRange;
    source.value = await ProgressiveDataset.open(endpoint(5).source, 10, null, signal());
    await nextTick();
    fail(new Error('late failure'));
    await flushPromises();
    expect(t.error.value).toBeNull();
    expect(t.loading.value).toBe(false);
    expect(ids(t)).toEqual([1, 2, 3, 4, 5]);
  });

  it('a new search drops every dataset of the previous one: records are never mixed', async () => {
    const { api, t, source } = await table(25, { chunk: 10, manual: true });
    t.setPage(3);
    const old = must(source.value);
    const next = endpoint(5);
    source.value = await ProgressiveDataset.open(next.source, 10, null, signal());
    await nextTick();
    must(api.pending[0])(); // the old search's late chunk
    await flushPromises();
    expect(old.loaded).toBe(10);
    expect([t.page.value, t.total.value]).toEqual([1, 5]);
    expect(ids(t)).toEqual([1, 2, 3, 4, 5]);
    expect(t.loading.value).toBe(false);
    expect(t.error.value).toBeNull();
  });
});
