# Sinclair Footfall (P3-PAGE-06)

Legacy: `frontend/src/view/sinclair/footfall.vue` at `/sinclair/footfall` (route `SinclairFootfall`).
API: `GET /v2/sinclair/footfall` (jarvis-api `routes/v2/sinclair/footfalls.js`, `controllers/v2/sinclair/footfalls.js`,
`queries/v2/sinclair/footfall.js`). Store list: `GET /v2/store/list`, shared with Contribution (`features/resources`).

## Status

Built:

- the search form: Period, Period Type, Period compare and Store;
- one result block per range: a table with Subtotal and Total rows, beside a grouped column chart;
- Compare (a second block), CSV and permission gating;
- idle, empty, error and loading states.

Tests: `tests/features/sinclair-footfall/` (model, and the page through the real app). Storybook:
`Features/Sinclair Footfall` (axe + keyboard walk).

Open:

- the deviations below need product-owner approval;
- not yet checked against a real backend (needs a signed-in user; use a two-day period in the previous month).

No backend change is needed: one response already holds every row of the range, grouped by period.

## Permissions

- Page: `sinclair.footfall` `read` (route guard; the page also says so if read is missing).
- CSV: `export-data`, re-checked with `/v2/check-permission` before saving.
- Config Permission: `general-config.user-roles` `read`, links to `menu_name=sinclair_footfall`.

## Search (ADR-014)

- **Defaults** (legacy `resetFilter`):
  - Period: the last 7 days (today − 7 … today, in the country's zone);
  - Period Type: Daily;
  - Period compare: today − 14 … today − 7;
  - Store: All Store.
- **Period Type**: Hourly, Daily, Weekly, Monthly, Yearly and Compare. Period compare shows only with Compare.
- **Only Search loads data.** Opening the page, a searched URL, back/forward and editing the form (Period Type
  included) request nothing. Legacy also never searched on a Period Type change: its watcher called `onSearch()`
  without the button flag, which does nothing.
- **URL**: keeps the searched filters with legacy keys, so links work in both apps:
  - `start_date`, `end_date`;
  - `period`, left out for Daily;
  - `start_date_compare`, `end_date_compare`, only with Compare;
  - `stores` as JSON `[{store_name, id_store, store_alias}]`;
  - `action=all` and `all_store`.
    A malformed or reversed range in the URL falls back to the default. Legacy's `t` timestamp is not written.
- **Request** (legacy `paramsFinal`):
  - `start_date`, `end_date`, `action=all`;
  - `all_store` = 1 when no store is chosen;
  - `period`, except for Daily and Compare;
  - `stores[]` = store ids;
  - the compare dates, only with Compare.
- Switching country drops the results.

## Result

- **Columns**: Date, then Enter and Exit per store under a header with the store's name.
  - All Store is one column pair, read from `total_enter` and `total_exit`.
  - A selected store with no footfall in either range has no column (legacy `hasStoreActivity`).
- **Date labels** (legacy row mapper):
  - hourly: `01/Nov/2026 13:00:00`;
  - weekly: `08/Nov/2026 - 14/Nov/2026 [Week 2]` (week of the month, clipped to the searched range);
  - monthly: `2026/Nov`;
  - yearly: `2026`;
  - daily and Compare: `01/Nov/2026`.
- **Counts**: legacy `price` format, grouped with "." and no decimals.
- **Footer**: Subtotal = the rows on this page (legacy). Total = the whole range, from the API's `data_footer.grand_total`.
- **Table controls**: 10 rows a page, Display up to 100 with a notice above it. Sorting and paging are local and
  separate per block. A new Search starts unsorted, in server order (oldest first).
- **Chart**: grouped columns in period order, a bar for Enter and one for Exit per store. Title: `Period 01/Nov/2026 - 12/Nov/2026`.
- **Compare**: a second block for the compare range, with the same store columns.
- **Export**: the legacy background CSV. `GET /v2/sinclair/footfall` with the searched filters, each block's
  current sort (`order_by`/`order_by_type`, `order_by_compare`/`order_by_type_compare`; Date is `created_at`),
  `skip=0`, `limit=10`, `is_export_csv=1`, `send_to_worker`, `send_to_email`, `fname=Sinclar Footfall` (legacy
  typo) → worker `v2-sinclair-footfall`. Emailed, and downloaded from the export tray when ready.

## Deviations from legacy (need approval)

1. **Chart order.** The chart always runs in period order. Legacy's chart followed the table's current sort.
2. **More than four stores.** The chart shows at most 8 series (ADR-005), so with five or more stores it combines
   them into one Enter and one Exit series, and says so under the chart. The table keeps every store.
   Legacy drew every store in one chart, with a scrolling plot for long ranges.
3. **Store headers.** Each store's header shows its name, `Sociolla PIM (PIM)`. Legacy showed the lower-case
   alias (`pim`).
4. **A store without an alias** gets a column keyed by its id, like the API's column name. Legacy keyed it
   `other`, which never matched, so the store's column was always dropped.
5. **Counts are right-aligned**, like v3's other numeric columns. Legacy centred them.
6. **Chart colours** come from the fixed chart palette (ADR-005). Legacy's colours were random.

## Known limits

- A long Hourly range gives many columns: the chart squeezes them, and its axis labels thin out to avoid overlap.
- The chart has no zoom or scroll yet (legacy's Highcharts plot scrolled sideways for long ranges).
