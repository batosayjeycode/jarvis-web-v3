# B2C Sociolla › Sales (P3-PAGE-10)

Legacy: `frontend/src/view/b2c-sociolla/sales-new.vue` at `/b2c-sociolla/sales-new` (route `B2CSociollaSalesNew`),
one tab per `section`. API (jarvis-api): `routes/v2/sales-operation-dashboard.js` and the shared option routes
(`/v2/platforms`, `/v2/store/list`, `/v2/b2c/order-types`, `/v2/group-platform`, `/v2/search?search_type=sod`).

## Status

Built in slices (the page is XL). Slice 1, done:

- the page and its tabs, each shown with `read` on its key; Sales Operation Dashboard is rebuilt, the other eight
  tabs open in the current Jarvis with the same `section`;
- the Sales Operation Dashboard filters with the legacy URL keys (a legacy link opens the same filters), Search
  and Reset, Filters used;
- **Sales Summary**: every row in one request, then local paging, sorting and Group By; a Subtotal row per page
  and the Grand Total from jarvis-api; store columns and groupings for an offline business unit.

Next slices:

2. the period charts (Order Count, NMV, AUT, AOV, AUR), Net Revenue Growth & Achievement, Order Value Distribution
   with its range-matrix editor;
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
