# SOCO Product (`/soco/product`, P3-PAGE-14)

Rebuild of legacy `frontend/src/view/soco/product.vue` (with `mixins/viewtable-custom.js`, `filter-form`,
`span-highlight` and `store/modal-download-csv`). The endpoint rules come from jarvis-api
`routes/v2/soco-product-tags.js`, `controllers/v2/soco-product-tags.js` and `queries/v2/soco-product-tags.js`.
The legacy files are the specification; this file records the rules found in them.

## Status

Search, table, Freeze / Unfreeze, highlighting, sort, pages and Export are built and tested, following ADR-014
(explicit Search) and ADR-015 (progressive chunk loading). **Not yet at parity** (route inventory: `in-progress`). Open
before cutover:

- product-owner approval of the deviations below;
- a check against a real backend (needs a signed-in user).

Tests: `tests/features/soco-product/`. They cover the model, the endpoint contract, and the page through the
real app: the ADR-014 acceptance tests, progressive loading (16,598 products, server sort, changed data),
highlighting, Freeze, states, permissions
and CSV. The `Features/SOCO Product` stories put the form, the pinned table and the pages through axe and the
keyboard walk in the browser suite.

## Permissions

One tab, "Product" (legacy section `dashboard`, role key `soco.product-hierarchy`).

- The route needs `soco.product-hierarchy` `read`.
- **Export** shows with `export-data`. It queues the legacy background CSV (worker `v2-soco-product-tags`,
  searched filters plus the table's current sort, emailed and downloaded from the export tray). Before exporting, the permission is re-checked on the server
  (`GET /v2/check-permission`, never cached).
- **Config Permission** (a link into the legacy app,
  `/general-config/user-role-permission-menu?menu_name=soco_product`) shows with `general-config.user-roles`
  `read`.

## Search

Nothing loads until Search (legacy `isAutoLoad: false`). Labels are legacy `startCase` names.

| Field          | Control                     | Default                                      | Request                                                                                               | URL (legacy format)             |
| -------------- | --------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------- |
| Keyword        | tags                        | none                                         | `keywords[]`, any term matches product name, EAN, default category, brand, category tree or reference | `keyword=["a","b"]`             |
| Filter By      | select of the 24 tag levels | Level 1 Category                             | `filter_by` (always sent)                                                                             | `filter_by=level_1_category`    |
| Keyword Filter | tags                        | none                                         | `keyword_filter[]`, any term must be contained in the Filter By column                                | `keyword_filter=[...]`          |
| Active In      | multi-select                | Sociolla (`sociolla_<cc>` outside Indonesia) | `active_in[]`; none = no channel filter, inactive products included                                   | `active_in=[{"label","value"}]` |

- Active In options: Indonesia has Sociolla, Review, Offline, Lilla and Event; other countries Sociolla,
  Offline and Event of that country (`sociolla_vn`, ...).
- Empty lists are not sent (legacy `getFinalParam`).
- Reading a URL: a single `{label,value}` object (older links) and plain values also work; unknown channels
  and Filter By values are dropped. The Active In default applies only to a URL that was never searched:
  a URL with `active_in` (even `[]`) or legacy `t` keeps its own choice.

## Loading (ADR-015)

`GET /v2/soco-product-tags` with `skip` / `limit`, in chunks of `DATA_CHUNK_SIZE` (default 10,000). Row
identity is `id_product_attribute`.

- **Search** loads the first chunk and the total. The count line says how many products match and, until
  all are in memory, how many are loaded ("16,598 products · 10,000 loaded").
- **Pages** inside the loaded range never call the server. A page beyond it (or a jump with the page field)
  loads the chunk it needs, once: with 16,598 products, page 1,001 loads the remaining 6,598.
- The API **clamps** `limit` to 10,000 without an error (`LIMIT_ALL_DATA`), so chunks never ask for more
  (`maxLimit`).
- **Sort:** once every product is loaded, in memory. Before that, the server sorts (`order_by`,
  `order_by_type`; every column is allowed and always tie-broken by `id, id_product_attribute`), so the
  order covers every matching product, not just the loaded ones. Each order keeps its own chunks; going back
  to one costs no request. Without a sort the order is the default `id ASC, id_product_attribute ASC`.
- **Export** loads nothing here: the backend worker builds the whole file in the table's current order.
- A chunk that no longer fits (the data changed on the server) shows an error; Retry searches again.
- A query-preview answer (`showQuery`, SQL text) is an explicit error; v3 does not show previews yet.

## Table

40 columns in legacy order; headers are lodash `startCase(key)` ("Id", "Ean 13", "Level 1 A Subcategory").
All sortable.

- Flags (Sellable In Sociolla / Lilla / Offline Store, Enabled In Review / Event Microsite): **Yes / No**.
- Total Review: legacy `toFixed(value, 2)` (`1.234,00`), right-aligned, sorted by value.
- Registered Date: `DD/MMM/YYYY HH:mm:ss` as sent (the API already converts it to country time; no second
  shift).
- **Freeze** (default) pins Id (75px), Reference, Ean 13 (150px), Product Name (250px) and Product Attribute
  (200px); their long values wrap. **Unfreeze** releases them. On phones only the first column stays pinned
  (UiDataTable rule).
- **Highlighting** (legacy span-highlight, now plain text with `<mark>`, no `v-html`): Keyword terms in
  Reference, Ean 13, Product Name, Category Default, Brand and Tree Categories; the Keyword Filter terms in
  the applied Filter By column. Case-insensitive, every occurrence, longest term first.

## Export

The legacy background CSV: `GET /v2/soco-product-tags` with the searched filters and the table's current sort,
no `skip`/`limit`, `is_export_csv=1`, `send_to_worker`, `send_to_email`, `fname=Soco Product - dashboard` →
worker `v2-soco-product-tags` (every matching product, emailed, and downloaded from the export tray).

## Deviations from legacy (need product-owner approval)

1. **Pages are served from 10,000-product chunks**, and once all are loaded, sort runs in memory (legacy
   asked the server for every page and sort). Sort and page are not kept in the URL (legacy kept sort,
   skip and limit). A reload restores the searched filters only.
2. **Flags show Yes / No.** Legacy showed `1` / `0` (its generic boolean text rule).
3. **Freeze / Unfreeze is a two-button toggle** (pressed state announced) instead of radio buttons; pinned
   rows are not forced to 70px.
4. **The title reads "SOCO Product".** Legacy's breadcrumb said "Quick Register Conversion > Product" (a
   copy-paste slip).
5. **No `t` cache-buster in the URL, and Search uses `replace`** (ADR-014).
