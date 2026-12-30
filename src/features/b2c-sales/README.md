# B2C Sociolla › Sales (P3-PAGE-10)

Legacy: `frontend/src/view/b2c-sociolla/sales-new.vue` at `/b2c-sociolla/sales-new` (route `B2CSociollaSalesNew`),
one tab per `section`. API (jarvis-api): `routes/v2/sales-operation-dashboard.js` and the shared option routes
(`/v2/platforms`, `/v2/store/list`, `/v2/b2c/order-types`, `/v2/group-platform`, `/v2/search?search_type=sod`),
`routes/v2/order-value-distributions.js` and `routes/v2/order-value-distribution-config.js`.

## Status

Built in slices (the page is XL). Slice 1, done:

- the page and its tabs, each shown with `read` on its key; Sales Operation Dashboard is rebuilt, the other eight
  tabs open in the current Jarvis with the same `section`;
- the Sales Operation Dashboard filters with the legacy URL keys (a legacy link opens the same filters), Search
  and Reset, Filters used;
- **Sales Summary**: every row in one request, then local paging, sorting and Group By; a Subtotal row per page
  and the Grand Total from jarvis-api; store columns and groupings for an offline business unit.

Slice 2, done:

- the five period charts (Order Count, NMV, AUT, AOV, AUR) from one `/period` request, each with Split By (Main
  Period, Platform, Store) and a Value / Growth (%) switch;
- **Order Value Distribution** with Split By, and the **Order Value Distribution Matrix** (the value ranges;
  add, edit and delete by `b2c-sociolla.sales-operation-dashboard-ovd-matrix` read / write / update / delete);
- **Net Revenue Growth and Achievement** from the Sales Summary rows, with a Net Revenue / Growth & Ach. (%)
  switch.

Next slices:

3. Sales Contribution cards and Top Sales;
4. Footfall, NPS, Customer Satisfaction, widget toggles, and the exports (PDF, Sales Summary Excel, Top Sales).

Tests: `tests/features/b2c-sales/` (model, and the page through the real app).

Open: the deviations below need product-owner approval; not yet checked against the real backend.

## Behaviour kept from legacy

- Nothing loads when the page opens, also from a link with filters; only Search loads (ADR-014).
- Defaults: Main Period from the 1st of this month to today, Compare Period the same span of last month, Monthly,
  Gross, Before Discount, Active In the country's first channel; the role's business unit when it has only one.
- Another business unit clears Platform and Stores; an offline business unit (except Lilla Offline) lists only
  offline-store platforms, an online one the others.
- A role limited to internal brands always searches internal brands.
- Sales Summary needs `b2c-sociolla.data-visibility` `read-sales-<value type>`.
- Period charts pair the Nth MP period with the Nth CP period (as jarvis-api does); monthly and yearly lists stop
  at 25 periods. Growth is jarvis-api's: 0 when MP or CP is 0. After each search they split by Store for an offline
  business unit, else by Platform; OVD splits by Main Period.
- A matrix change reloads the ranges and Order Value Distribution.
- Grand Total comes from jarvis-api; Subtotal and grouped rows use legacy's formulas (growth, achievement, AUT,
  ASP, AOV, AUR, OCR, customer shares, NPS, response rate).

## Deviations (need approval)

- **Filters used** lists every filter with readable labels (legacy showed raw values and skipped some).
- **No access to a Value Type**: Sales Summary shows a notice instead of disappearing.
- **Pinned columns** are always on (No and the label column stay visible when scrolling sideways), instead of
  legacy's Freeze toggle; the header stays visible when scrolling down. On phones they are narrower.
- **Store name**: the store alias shows the full name on hover and to screen readers.
- **Other tabs** open in the current Jarvis until they are rebuilt.
- **Group By** is read from `?groups` on open, as in legacy, but is not written back.
- **One value axis per chart.** Legacy drew amounts (bars) and growth (a line) on two axes. Each period chart
  now shows the values (MP and CP bars side by side; legacy showed MP only) or the growth, by a switch; NRGA
  shows the amounts (MP, CP, Target) or the percentages (Growth, Ach.). Every chart has View as table.
- **Order Value Distribution** is one stacked bar per period, platform or store (a segment per range) instead of
  one pie with a slice per period × range. More than 8 ranges: the rest add up in "Other".
- **AUR** has its own Split By (legacy shared AOV's).
- **Split By** lists only the splits that have rows (Store only for a search with store data).
- **Wide charts** scroll sideways instead of loading more bars on scroll.
- **OVD matrix**: Add and Edit use one form above the list; Delete asks in a dialog; the list shows every range,
  lowest first, and points out overlapping ranges (orders counted twice) and gaps (orders not counted).
- **NRGA** follows the searched rows, not the Sales Summary Group By (legacy relabelled the bars with the group
  values without adding them up).
