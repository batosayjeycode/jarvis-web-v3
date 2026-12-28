# B2C Product Wishlist (P3-PAGE-15)

Legacy: `frontend/src/view/b2c-sociolla/product-wishlist.vue` at `/b2c-sociolla/product-wishlist`
(route `B2CProductWishlist`). API: `GET /v2/wishlist` (jarvis-api `routes/v2/wishlist.js`).

## Status

Built: search form (Period, Keyword), every product loaded on Search, the five-column table with local
sorting and paging, CSV, permission
gating, idle, empty, error and loading states. Tests: `tests/features/product-wishlist/` (model + page through
the real app); Storybook `Features/Product Wishlist` (axe + keyboard walk).

Open:

- 4 deviations below need product-owner approval;
- not yet checked against a real backend (needs a signed-in user; use a two-day period in the previous month);
- **the jarvis-api load-all change** (`docs/backend-patches/jarvis-api-wishlist-load-all.patch`, committed
  in jarvis-api `dc2725b2f`, not pushed) must be deployed first; without it Search shows an error.

## Permissions

- Page: `b2c-sociolla.product-wishlist` `read` (route guard; the page also says so if read is missing).
- CSV: `export-data`, re-checked with `/v2/check-permission` before saving.
- Config Permission: `general-config.user-roles` `read`, links to `menu_name=b2c_product_wishlist`.

## Search (ADR-014)

- Period (default: the first of the current month to today, in the country's zone, legacy `startDateMonth`)
  and Keyword (brand, reference, product name or variant; the API matches with `SIMILAR TO`).
- Only Search loads data. Opening the page, a searched URL, back/forward and editing the form request nothing.
- The URL keeps the searched filters with legacy keys (`start_date`, `end_date`, `keyword`), so links work in
  both apps. An empty keyword is left out (legacy `pickBy(identity)`). A malformed or reversed period in the
  URL falls back to the default (the API refuses an end before the start).
- Switching country drops the results.

## Loading (ADR-015, load-all windows)

- `limit` is capped at **100** for this route: it is not registered in sociolla-core's `qsParserConfig`, so
  jarvis-api's fallback applies (above it, 400 "query parameter 'limit' is out of range"). Every request sends
  `limit=10` (passes that check) and `is_no_limit=true`, which asks for jarvis-api's load-all window:
  10,000 rows from `skip` (`SqlUtils.MAX_LOAD_ROWS`, never unbounded).
- **Search loads every product**: the first window and the total, then any further windows one after another
  (progress, Cancel). 16,598 products = 2 requests, 50,000 = 5. Afterwards paging, page size, sorting and CSV
  run in memory: **no further requests**.
- Windows come in the API's default order, which is unique since jarvis-api `1f18be442` (whole GROUP BY key as
  tie-break), so no row repeats or is skipped between windows. A record sent twice is still caught and shown
  as an error.
- **Needs the backend change** in `docs/backend-patches/jarvis-api-wishlist-load-all.patch` (route accepts
  `is_no_limit`, query uses `SqlUtils.buildPaginationClause`). Without it the API returns 10 rows and the page
  shows an error saying so; it never shows 10 products as the result.
- Rows are validated (Zod). A row without its count, a query preview or a malformed response fails the whole
  search with a message.

## Known limits

- A long period means more windows on Search, each running the whole aggregation; keep periods short.
- Sorting is local (JavaScript `localeCompare`), so text may order slightly differently from the database's
  collation; the default order (no sort) is the server's.

## Table

Columns as legacy (`startCase` headers): Reference, Product Name, Product Attribute, Brand, Total Wishlist.
Values are shown as sent; the count is right-aligned.
The searched keyword is marked in yellow in every column (legacy `span-highlight`): one phrase, case-insensitive,
every occurrence. The marks follow the search the results belong to, not the form while it is being edited.

## Export

**Export** opens the shared export dialog (`app/export`, see `platform/export/plan.ts`) with strategy `auto`:

- Every row loaded and within the browser limit (100,000 rows for CSV, 20,000 for Excel): the file is built in
  the browser from the loaded rows, in the shown order, all pages, headers as the table. No request.
  File `<name>-<date time>.csv|.xlsx`.
- Otherwise: the backend background export (`GET /v2/wishlist` with `is_export_csv=1`, `send_to_worker`,
  `send_to_email`, `fname` → worker `v2-b2c-productwishlist`, CSV only); the file downloads from the export
  tray when ready and is emailed.

## Deviations from legacy (need product-owner approval)

1. **The export is usually built in the browser** from the loaded rows, not by the background worker that
   emails a link (`send_to_worker`); it has the five table columns (the worker file also had
   `product_isactive`). Large results still use the worker. Excel is new.
2. **Total Wishlist is right-aligned** (legacy left-aligned text).
3. **Results count line** ("N products · results from HH:MM") and the "Filters changed" note.
4. **Sorting is local** after every product loads (legacy asked the server for each sort and page).
