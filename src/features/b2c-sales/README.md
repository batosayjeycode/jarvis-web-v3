# B2C Sociolla › Sales (P3-PAGE-10)

Legacy: `frontend/src/view/b2c-sociolla/sales-new.vue` at `/b2c-sociolla/sales-new` (route `B2CSociollaSalesNew`),
one tab per `section`. API (jarvis-api): `routes/v2/sales-operation-dashboard.js` and the shared option routes
(`/v2/platforms`, `/v2/store/list`, `/v2/b2c/order-types`, `/v2/group-platform`, `/v2/search?search_type=sod`),
`routes/v2/order-value-distributions.js`, `routes/v2/order-value-distribution-config.js` and `routes/v2/sales.js`
(`/v2/sales/top`).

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

Slice 3, done:

- **Sales Contribution** cards: Split Element (order count, qty, NMV, net revenue, net revenue by brand type, OCR,
  and order count by customer age, gender, province, city, weekday vs weekend, hour, payment method), Split By,
  Pie or Bars, Duplicate and Remove; the cards are kept in the URL with legacy's key;
- **Top Sales**: Rank By (Brand, Default Product Category, Product Variant), Filter Option over the loaded rows,
  local paging and sorting, a Subtotal per page and the Grand Total.

Slice 4, done:

- **Footfall** (store entries or OCR per store and period), **Net Promotor Score** (a line per store) and
  **Customer Satisfaction** (responses per rating), each NPS/Footfall card with its own Period Type;
- **Widgets**: switch any of the 13 widgets off or on (`arr_active_toggle`);
- **Export** (`export-data`): PDF of the page, Sales Summary as Excel, Top Sales as Excel by email.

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
- Sales Contribution: cards showing /sales-contributions elements share one request per Search; each
  visual-insight element is asked for when a card first shows it. A Search splits the cards by Store (offline
  unit) or Platform unless the link set them. Card state goes to `arr_duplicate_sales_contribution`.
- Top Sales: each Rank By loads its rows once per Search; Filter Option searches the loaded rows (3 characters, 10
  matches per group) and keeps rows matching every chosen group (any value within a group). Subtotal growth comes
  from the page sums; its shares are of the grand total.
- Grand Total comes from jarvis-api; Subtotal and grouped rows use legacy's formulas (growth, achievement, AUT,
  ASP, AOV, AUR, OCR, customer shares, NPS, response rate).

- Footfall, NPS and Customer Satisfaction load only for All or an offline business unit (the cards say so
  otherwise); their Period Type starts at Monthly whatever the filter's. NPS and Customer Satisfaction share one
  request. The NPS store search needs 3 characters.
- Hidden widgets are not loaded; every widget is on unless the URL lists the active ones.
- Sales Summary Excel: Sales Summary, Start Date, End Date, Group By (`A >> B`), Filter and Jarvis Link above the
  rows; every row (grouped when Group By is set), then a Total row from the grand total; no No column, no
  Subtotal. Top Sales Excel: the searched filters with the Rank By, built and emailed by the export worker.

## Deviations (need approval)

- **Filters used** lists every filter with readable labels (legacy showed raw values and skipped some).
- **No access to a Value Type**: Sales Summary shows a notice instead of disappearing.
- **Pinned columns** are always on (No and the label column stay visible when scrolling sideways), instead of
  legacy's Freeze toggle; the header stays visible when scrolling down. On phones they are narrower.
- **Store name**: the store alias shows the full name on hover and to screen readers.
- **Other tabs** open in the current Jarvis until they are rebuilt.
- **Group By** is read from `?groups` on open, as in legacy, but is not written back. The Sales Summary Excel
  follows the Group By on screen.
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
- **Sales Contribution pies** show the largest 7 slices and add the rest up in "Other" (legacy drew every slice;
  bars still show every point). Values on screen: age bands (e.g. 21–25), hours as `HH:00`, capitalised
  gender and week type. **24 Hours Distribution** works (legacy read a column jarvis-api does not send).
- **Remove** works on a duplicated card (legacy showed it disabled); the last card stays.
- **A card's Split By** falls back to Main Period when the element has no rows for it.
- **Top Sales**: the Freeze toggle is replaced by pinned label columns (only the first on phones); the "always
  net" note is shown under the title instead of in a tooltip; a product variant shows its code above its name.
- **NRGA** follows the searched rows, not the Sales Summary Group By (legacy relabelled the bars with the group
  values without adding them up).
- **Footfall** shows store entries or OCR by a switch (legacy drew both on two axes).
- **NPS** shows the 8 stores with the most responses (a chart colours 8 lines at most); the store search finds
  the others, and a note says how many stores match.
- **Widgets** apply at once and can be switched back on after a Search (the widget then loads); at least one
  stays on. The panel uses pressed tiles instead of legacy's checkbox list.
- **Export** is one menu. The PDF is named `b2c_sales_operation_dashboard.pdf` (legacy added `.pdf` twice) and
  checks the export permission with the server first.
- **Top Sales Excel** exports every row of the Rank By: the Filter Option chosen on screen is written in the
  file's filter label but does not narrow the rows (the rows on screen lack the IDs the export filter needs).
