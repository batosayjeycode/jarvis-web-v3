# ADR-015 · Data loading strategy: progressive chunk loading

- **Status:** Accepted. **Amended 2026-12-27** ("Fix: Incomplete Data Loading and Frontend Pagination Strategy"): progressive chunk loading replaces Full Data Loading Mode and hybrid loading (2026-12-26, see History).
- **Date:** 2026-12-26, amended 2026-12-27
- **Builds on:** ADR-014 (main data loads only on an explicit Search / Generate).

## The rule

**The request limit is a chunk size, never the largest result a page can show.** The server says how many records match; the frontend asks for them in chunks of `DATA_CHUNK_SIZE`, and only when a page needs them. With 16,598 matching records and chunks of 10,000:

| User action          | Records needed | Request                                            |
| -------------------- | -------------- | -------------------------------------------------- |
| Search               | 1–10           | `skip 0, limit 10000` (first chunk + total)        |
| Page 2 … page 1,000  | up to 10,000   | none                                               |
| Page 1,001           | 10,001–10,010  | `skip 10000, limit 10000` (returns the 6,598 left) |
| Page 1,002 … 1,660   | up to 16,598   | none                                               |
| Any sort or page now | all in memory  | none                                               |

"The server returned 10,000 of 16,598 matching records" is no longer an outcome: a total above the chunk size just means more chunks.

## Configuration

`src/platform/data/loading-strategy.ts` resolves it once at start-up (`getConfig().loadingStrategy`, `session.loadingStrategy()`):

| `DATA_CHUNK_SIZE`     | Result                                      |
| --------------------- | ------------------------------------------- |
| not set or empty      | `{ chunkSize: 10000 }`                      |
| positive whole number | `{ chunkSize: n }`                          |
| anything else         | configuration error: the app does not start |

`DATA_LOAD_THRESHOLD` belonged to the retired modes. If it is still set, start-up fails with a message saying to remove it (never silently ignored). Each endpoint's own maximum (`maxLimit`, jarvis-api: 10,000) caps the chunk size further.

## How it works

**`ProgressiveDataset`** (`src/platform/data/progressive-dataset.ts`) holds the records of **one search in one server order**, in fixed chunks: chunk _i_ is records [_i_·size, (_i_+1)·size).

- `open()` (Search, through `useSearchQuery`) loads chunk 0 and the server's total.
- `ensureRange(start, end)` loads the chunks a range covers that are not loaded yet. A chunk is requested **at most once**; concurrent asks for it share the request, so fast navigation never duplicates requests. A far page loads its own chunk without the ones in between.
- `ensureAll()` loads whatever is missing, one chunk after another, with progress (exports, in-memory sorts and filters).
- Every chunk is checked against the search. If the total changed, a chunk has the wrong length, or a row arrives twice, a `DatasetChangedError` is raised: "The data changed on the server while the results were being loaded (…). Search again." Retry then runs a new Search. Partial or mixed data is never shown.

**`useProgressiveTable`** (`src/platform/data/progressive-table.ts`) is the page side: `sort`, `page`, `pageSize`, `total` (always the server's total, or the filtered count), `pageCount`, `loadedRecords`, `complete`, `visibleRows`, `loading`, `progress`, `error`, `retry`, `cancel`, `canSort(key)` and `allRows()`.

- **Paging and page size** read from memory. A page outside the loaded range shows the table's loading state while its chunk loads. A page-size change never requests what is loaded.
- **Sorting is always over every matching record, and costs at most one chunk-sized request:**
  - all loaded (a load-all page, or every chunk already in memory) → in memory (`sortClientRows`), no request;
  - not all loaded, and the endpoint sorts that column itself over every record with a unique tie-breaker (`canSortOnServer`) → a **new dataset in that server order**: chunk 0 of it, one request within the configured chunk size. The old order's chunks are kept, so going back costs nothing;
  - otherwise → the column is **not sortable yet**: `canSort(key)` is false, the page shows the header without sorting, and `setSort` ignores it. A sort never downloads the rest of the result to sort it in the browser (amended: earlier the remaining chunks loaded first).

  A sort of only the loaded part is never shown.

- **Filters that run in the browser** (SSSG column filters) need every record, so the remaining chunks load first.
- **Exports** (`allRows()`) load the rest first, then return every record in the shown order and filter.
- **Separate searches:** a new Search, a Reset or a country change replaces the dataset. Every dataset of the old search is disposed (its requests aborted), and late answers or failures from it are ignored, so records of different searches are never mixed.
- **Restoring the default order** after a server sort, once everything is loaded, uses the endpoint's `defaultCompare` in memory; without one, the default order is requested again.

**What an endpoint provides** (its API module builds a `DatasetSource`):

- `range(skip, limit, signal, sort)`: records in a stable order (default order with a unique tie-breaker), plus the total. **Required.** An endpoint without a total fails with `ChunkedLoadingUnsupportedError`.
- `idOf`: row identity (catches rows repeated across chunks).
- `maxLimit`: the largest `limit` it honours.
- `canSortOnServer(sort)`: only for columns the server sorts over every record **with a unique tie-breaker**. Without one, sorted chunks could repeat or skip rows.
- `defaultCompare`: the default order, in memory.

| Page              | Server sort  | Why                                                                                                                                      |
| ----------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| SOCO Product      | every column | `order_by` is whitelisted to the output columns and always followed by `id, id_product_attribute`                                        |
| SSSG              | none         | `order_by` has no unique tie-breaker and the comp columns are computed; every window loads on Search, so sorts and filters run in memory |
| Wishlist          | none         | load-all windows like SSSG (core cap 100); every window loads on Search, so sorts run in memory                                          |
| Permission › User | every column | `/users` takes `sort` (comma-separated, `-` descending); v3 always appends `_id` as the tie-breaker, and the default order is `_id`      |

## Load-all windows (`is_no_limit`): SSSG, Product Wishlist

Some endpoints cannot take a large `limit`: sociolla-core's qs-parser checks it per route, and a route not registered in `qsParserConfig` gets jarvis-api's fallback cap of **100** (`query parameter 'limit' is out of range`). For those, jarvis-api's existing convention separates the two things:

- `limit` stays small (v3 sends **10**) and satisfies the core check;
- `is_no_limit=true` asks for the **load-all window**: `SqlUtils.buildPaginationClause` returns `SqlUtils.MAX_LOAD_ROWS` (10,000) rows from `skip`, **never unbounded** (DE-12254). Requests without the flag behave as before.

The source declares `window: 10000`, so the chunk size is the server's window whatever `DATA_CHUNK_SIZE` says. A page that must have every record locally after Search (SSSG) calls `ensureAll` in its Search fetch. The windows load one after another with progress and Cancel, so after Search, paging, sorting, page size and filters make **zero** requests. 16,598 stores is two requests (`skip 0`, `skip 10000`, both `limit=10&is_no_limit=true`), both during Search.

An API that ignores the flag returns only 10 rows. The first answer is checked, and the page reports "…the server returned 10 of the first N matching records, so it does not load them in windows of 10,000 (has the backend change been deployed?)" instead of showing 10 stores. SSSG needs the jarvis-api change in `docs/backend-patches/jarvis-api-sssg-is-no-limit.patch`.

## Consequences and limits

- **A server sort and an in-memory sort can order some rows differently** (text collation; PostgreSQL puts `NULL`s first when descending, the browser keeps empty values last). A server-sorted order is kept as the server sent it. Only a sort chosen after everything is loaded runs in memory.
- **Memory:** chunks stay in memory for the life of the search (all orders the user opened). Figures, measured on an Apple M3 with Node 26 and rows of 10 short fields: 100,000 rows ≈ 51 MB heap, 1,000,000 ≈ 500 MB. Comfortable up to about 100,000 narrow rows. Wider rows and slower laptops cost several times more. Only one page is in the DOM.
- **Request timeout:** the HTTP layer keeps legacy's limits; a failed chunk shows an error with Retry, which asks for that chunk again.
- **ADR-014 still holds:** only Search starts a search. The chunk requests a page, sort, filter or export makes belong to that applied search, never to edited filters.
- Tests: `tests/platform/data/progressive.test.ts` (the 16,598-record walk above; chunks requested once; far pages; spanning pages; server and in-memory sort; filters; export; Cancel; failure and Retry; changed data; separate searches), `tests/platform/data/loading-strategy.test.ts`, `tests/platform/query/search.test.ts`, and the page tests of SOCO Product and SSSG through the real app.

## History

- **2026-12-26:** Full Data Loading Mode (§I: one request for everything, `IncompleteDatasetError` when the server returned less) and hybrid loading (§J: every chunk downloaded on Search, `DATA_LOAD_THRESHOLD` / `DATA_CHUNK_SIZE`).
- **2026-12-27 (later):** Product Wishlist uses load-all windows too (its route is also capped at 100).
- **2026-12-27 (later):** SSSG moves to load-all windows (`limit=10&is_no_limit=true`, every window on Search): its route is capped at 100 by the core library, so the earlier `limit=10000` request was refused.
- **2026-12-27:** Replaced. Full mode treated the 10,000-record API limit as the largest result, so 16,598 matching records showed an incomplete-data error. Both modes are retired (`loadDataset`, `assertCompleteDataset`, `DATA_LOAD_THRESHOLD`).
