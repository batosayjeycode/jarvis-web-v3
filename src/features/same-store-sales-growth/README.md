# Same Store Sales Growth (`/sinclair/same-store-sales-growth`, P3-PAGE-06)

Rebuild of legacy `frontend/src/view/sinclair/same-store-sales-growth.vue` (with `mixins/viewtable.js`,
`mixins/same-store-sales-growth-upload.js`, `component/modal-same-store-sales-growth-upload.vue`,
`store/modal-download-csv`). The endpoint rules come from jarvis-api `routes/v2/sinclair/sssg-rules.js`,
`controllers/v2/sinclair/sssg-rules.js` and `queries/v2/sinclair/sssg-rules.js`. The legacy files are the
specification; this file records the rules found in them.

## Status

List, search, column filters, sort, pages and CSV are built and tested, following ADR-014 (explicit Search)
and ADR-015 (progressive chunk loading). **Not yet at parity** (route inventory: `in-progress`). Open before cutover:

- **Import is not built yet** (template download and `.xlsx` upload, see below). Users with `import-data`
  still need the legacy page for it.
- product-owner approval of the deviations below;
- **the jarvis-api change** (`docs/backend-patches/jarvis-api-sssg-is-no-limit.patch`) must be deployed
  first; without it Search shows an error;
- a check against a real backend (needs a signed-in user).

Tests: `tests/features/same-store-sales-growth/`. They cover the model, the endpoint contract, and the page
through the real app: the ADR-014 acceptance tests, progressive loading, column filters, states,
permissions and CSV. The `Features/Same Store Sales Growth` stories put the form, column filters, table and
pages through axe and the keyboard walk in the browser suite.

## Permissions

One tab, "SSSG Rule" (legacy `section` `''`, role key `sinclair.sssg-rules`).

- The route needs `sinclair.sssg-rules` `read`.
- **Export** shows with `export-data`. Before exporting, the permission is re-checked on the server
  (`GET /v2/check-permission?permission=sinclair.sssg-rules&action=export-data`, never cached).
- **Config Permission** (a link into the legacy app,
  `/general-config/user-role-permission-menu?menu_name=sinclair_same_store_sales_growth`) shows with
  `general-config.user-roles` `read`.
- **Import** (legacy: `import-data`; template download also needs `export-data`) is not built yet.

## Search (year range)

Follows ADR-014: main data loads **only** on Search.

| Field      | Control                      | Default          | URL / request |
| ---------- | ---------------------------- | ---------------- | ------------- |
| Start year | text, digits only, at most 4 | current year − 2 | `start_year`  |
| End year   | text, digits only, at most 4 | current year     | `end_year`    |

- Opening or reloading the page sends nothing: the form is filled from the URL (the last searched years)
  or the defaults ("Choose a year range, then press Search").
- **Search** validates first: both years 4 digits, end ≥ start, at most 20 years. It writes the years to
  the URL (`replace`), then loads. Every Search asks the server. A click while a search runs is ignored.
- Editing the years after a search keeps the table but shows "Years changed. These results are for your
  previous search…".
- **Reset** clears the results and the column filters, removes the years from the URL, and restores the
  defaults. Switching country also clears the results and requests nothing.

## Loading (ADR-015)

`GET /v2/sinclair/sssg-rules` with `start_year`, `end_year`, `skip`, `limit=10`, `is_no_limit=true`,
`order_by=store_id`, `order_by_type=ASC` (and `country_code`, added by the HTTP layer). Response:
`data.data` (rows) and `data.recordsTotal` (pg `count(*) over()`, a string).

- **Why `limit=10` + `is_no_limit`:** sociolla-core's qs-parser caps this route's `limit` at 100 (it is
  not registered in `qsParserConfig`, so jarvis-api's fallback applies); `limit=10000` answers 400 "query
  parameter 'limit' is out of range". `limit=10` passes that check, and `is_no_limit=true` asks for
  jarvis-api's load-all window: 10,000 rows from `skip` (`SqlUtils.MAX_LOAD_ROWS`, never unbounded).
- **Search loads every store:** the first window and the total, then any further windows one after
  another (progress, Cancel). 16,598 stores = 2 requests, 100,000 = 10. Afterwards paging, page selection,
  sorting, page size and column filters run in memory: **no further requests**.
- **Needs the backend change** in `docs/backend-patches/jarvis-api-sssg-is-no-limit.patch` (route accepts
  `is_no_limit`, query uses `SqlUtils.buildPaginationClause`). Until it is deployed, the API returns only
  10 rows and the page shows an error saying so; it never shows 10 stores as the result.
- The order is `store_id ASC` in every request. The endpoint's default (`s.store ASC, s.is_active ASC`)
  can tie for two stores with one name, and a tie could repeat or skip rows between windows. `store_id`
  is unique per row (one row per store).
- Rows are validated (Zod). A malformed row, a query preview (`showQuery` returns SQL text) or a
  malformed response fails the whole search with a message; nothing partial is shown.

## Table

Columns as in legacy (`startCase` headers), all sortable:

| Column            | Source                    | Shown as                                                   |
| ----------------- | ------------------------- | ---------------------------------------------------------- |
| Store Id          | `store_id`                | as is                                                      |
| Store Name        | `store_name`              | `store (alias)`, built by the API                          |
| Opening Date      | `opening_date`            | `DD/MMM/YYYY` in UTC, English months (legacy `formatdate`) |
| Country           | `country`                 | label from the API (`Indonesia`, `Vietnam`, …)             |
| Is Active         | `is_active`               | `Yes` / `No` from the API                                  |
| Comp Store _YYYY_ | `comp_YYYY`, one per year | `Yes` / `No`                                               |

- Sort, column filters and pages work on the loaded rows and never ask the server again.
- Pages: 10 rows by default, 10 / 25 / 50 / 100 per page (legacy validated 1–100).
- Sorting compares numbers by value and text in natural order, with empty values last. Comp flags sort
  No before Yes, as the API sorts booleans. Opening dates sort by date, empty last.

## Column filters

Legacy put these searches in the table header and sent them to the server. v3 already holds every store of
the searched years, so they filter the loaded rows **instantly and send nothing**. They use the API's rules:

| Filter                                     | Rule (as in `queries/v2/sinclair/sssg-rules.js`)                       | Legacy URL key                            |
| ------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------- |
| Store Id                                   | contains, any case                                                     | `store_id`                                |
| Store Name                                 | contains, any case, on `store (alias)` (API: store or alias)           | `store_name`                              |
| Country                                    | contains, any case                                                     | `country`                                 |
| Opened from / until                        | inclusive dates; either end optional; rows without a date are excluded | `opening_start_date` / `opening_end_date` |
| Only stores that are: Active               | `is_active` is Yes                                                     | `is_active=true`                          |
| Only stores that are: Comp store in _YYYY_ | comp store in every checked year                                       | `comp_YYYY=true`                          |

- Applied filters show as removable chips with **Clear all**; the result count is announced politely.
- When nothing matches: "No stores match these column filters", with a way to clear them.
- Like sort and page, they are view state: not written to the URL. An old legacy link's keys fill them
  once when the page opens. They stay through a new Search; checked years outside the new range are ignored.

## Export

As legacy, a **backend background Excel export** (strategy `server`): `GET /v2/sinclair/sssg-rules` with the
searched years, `is_export_excel=1`, `send_to_worker`, `send_to_email` and `fname` → worker
`v2-excel-sinclair-sssg-rules`. It holds every store of the searched years; the column filters and sort only
shape the screen (legacy did the same). The file downloads from the export tray when ready and is emailed.

## Import (not built yet)

Legacy flow, to build next:

1. **Download template** (`export-data`): `GET /v2/sinclair/sssg-rules/download` with `is_export_excel=true`, plus
   `is_update=true` for the "Update" template. The backend queues a worker and returns `data.url`. Legacy
   then polls that file URL every 5 s until it downloads.
2. **Upload** (`import-data`): `.xlsx` only, ≤ 150 MB. `GET {MS_SOCO_PUBLIC_API_URL}/pre-signed-url`
   (`fileName` with a random suffix, `contentType`, `contentLength`), then `PUT` the file to `signedUrl`
   without credentials, then `POST /v2/sinclair/sssg-rules/upload` with `filename` = the S3 key (the
   path after the host, every segment).
3. Poll `GET /user-logs/{log_id}/upload` every 5 s until `upload_state` is `success` or `failed`.

## Deviations from legacy (need product-owner approval)

1. **Column filters run on the loaded rows**, instantly, instead of a server request per header Search.
   Same matching rules, with two edge cases: a Store Name search across the " (" between store and alias
   now matches, and `%` / `_` are literal characters (the API used SQL `LIKE`, where they are wildcards).
2. **Column filters, sort and page are not kept in the URL** (legacy kept the header searches, sort, skip
   and limit). A reload restores the searched years only.
3. **The legacy `country` header search was broken.** The API applied it after `LIMIT/OFFSET` and counted
   the total before it, so pages came back short and the total was wrong. In v3 it filters the loaded rows.
4. **Comp flags show Yes / No.** Legacy showed `1` / `0` (its generic boolean text rule).
5. **The year range is validated** (4 digits, end ≥ start, at most 20 years). Legacy sent anything, and the
   API rejected it or built one column per year (a typo like 1026 meant 1,000 columns).
6. **Comp column headers read "Comp Store YYYY"**, instead of "Year YYYY" under a spanning "Comp Store"
   header row, so each header stands alone for screen readers.
7. **The column filters sit above the table** with labels, instead of inside the header row. The legacy
   checkbox label "Is Active" on every comp column is now "Comp store in YYYY".
8. **Export waits better than legacy**: the tray backs off, stops after 15 minutes (the email still
   arrives), survives a reload, and closing a card stops waiting.
9. **No `t` cache-buster in the URL, and Search uses `replace`** (ADR-014).
