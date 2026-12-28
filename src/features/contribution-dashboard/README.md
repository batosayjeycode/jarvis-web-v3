# Contribution Dashboard (`/sinclair/contribution-dashboard`, P3-PAGE-06)

Rebuild of legacy `frontend/src/view/sinclair/contribution-dashboard.vue` (with `mixins/viewtable-custom.js`,
`component/filter-form.vue`, `util/filter.js`, `util/table-export-csv.js`, `util/check-fresh-access.js`).
The legacy files are the specification; this file records the rules found in them.

## Status

Built and tested, following ADR-014 (explicit Search); **not yet at parity** (route inventory: `in-progress`). Open before cutover:

- product-owner approval of the deviations below;
- a check against a real backend (needs a signed-in user);
- the `value_mode` finding raised with the backend team.

Tests: `tests/features/contribution-dashboard/` — golden parity with the legacy table and CSV functions, URL round-trips, and the page through the real app (the ADR-014 acceptance tests, permissions, states, CSV). The colour bands are covered by the theme contrast tests and the `Features/Contribution Dashboard` story (axe in CI and in the browser suite).

## Tabs and permissions

| Tab      | `section`            | Read permission                            | Endpoint                                       | `tab` param      | Default Top |
| -------- | -------------------- | ------------------------------------------ | ---------------------------------------------- | ---------------- | ----------- |
| Category | `category` (default) | `sinclair.contribution-dashboard-category` | `/v2/sinclair/contribution-dashboard/category` | `top-categories` | 20          |
| Brand    | `brand`              | `sinclair.contribution-dashboard-brand`    | `/v2/sinclair/contribution-dashboard/brand`    | `top-brands`     | 30          |

- The route needs either read permission; only tabs the user can read are shown. An unknown or forbidden
  `section` falls back to the first permitted tab.
- **Export** shows only with `export-data` on the active tab's role key. Before exporting, the permission is
  re-checked on the server (`GET /v2/check-permission?permission=<roleKey>&action=export-data`, never cached).
- **Config Permission** (a link into the legacy app,
  `/general-config/user-role-permission-menu?menu_name=sinclair_contribution_dashboard_<section>`) shows with
  `general-config.user-roles` read.

## Filters (search-first)

Follows ADR-014 (`docs/adr/ADR-014-explicit-search-trigger.md`): main data loads **only** on Search.

- Changing a field sends nothing. Opening or reloading the page sends nothing either: the form is filled
  from the URL (the last searched filters) or the tab defaults, and the page shows "Choose your filters,
  then press Search". Legacy behaves the same way.
- **Search** sends all current values at once and writes them to the URL (`replace`). Every Search asks
  the server, even with unchanged filters. A click while a search runs is ignored.
- A new Search clears the old table while it loads. Editing filters after a search keeps the table but
  shows "Filters changed. These results are for your previous search…".
- **Reset** goes back to the tab defaults and the initial state. Switching tabs or country also starts clean.
- Store and brand lists are supporting data: they load when the form needs them and are kept per country.

| Field                     | Label      | Control                                                             | Default                                              | Request                                                                                                                           |
| ------------------------- | ---------- | ------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Period                    | Period     | date range                                                          | today − 7 days … today (8 days, in the country zone) | `start_date`, `end_date`                                                                                                          |
| Categories (Category tab) | Categories | free-text tags                                                      | none                                                 | `keywords[]` (the typed names)                                                                                                    |
| Brands (Brand tab)        | Brands     | multi-select of `/v2/brands/list-name?length=5000&is_show_all=true` | none                                                 | `keywords[]` (brand names)                                                                                                        |
| Value type                | Value Type | Gross / Valid / Net                                                 | `gross`                                              | `value_type`                                                                                                                      |
| Value mode                | Value Mode | Before / After Discount                                             | `before_discount`                                    | `value_mode`                                                                                                                      |
| Top                       | Top        | number                                                              | 20 / 30                                              | `limit`. An empty Top is dropped from the URL and comes back as the tab default; Top = 0 sends legacy's paging default `limit=10` |
| Stores                    | Stores     | multi-select of `/v2/store/list`, labelled `name (alias)`           | none                                                 | `stores[]` (`id_store`)                                                                                                           |

Every request also carries `tab` and `skip=0`. Empty values and empty lists are not sent.

## Table

- The response is `data.data` (one row per store: `store_name`, `store_alias`, `store_size` and one key
  per category or brand, values like `"12.34%"`) and `data.grandtotal` (a list of one-key objects).
- With no rows or no grand total, the table is empty (no columns).
- Columns: Store Name, Store Alias, Size, then the grand-total keys in API order. Headers use lodash
  `startCase` like legacy (so `L'Oréal_Paris` shows as "L Oreal Paris"); these keys come from the API with
  spaces replaced by `_`.
- A Grand Total row is appended. The first three columns stay fixed while scrolling.
- **Colour bands:** each store cell is compared with the column's grand total _T_, using legacy's exact
  thresholds:
  - green: ≥ T+10 %, ≥ T+30 %, ≥ T+50 % or ≥ T+100 % (relative to T);
  - red: mirrored, ≤ T−10 % down to ≤ T−100 %;
  - a 0.00 cell with a 0 total has no colour;
  - the Grand Total row is never coloured.
- The colour repeats information that is already in the numbers (cell vs Grand Total). v3 adds a legend
  and a text description per cell for screen readers.
- **Sort** is client-side on any column; the Grand Total row always stays last. Values compare as numbers
  (`%` ignored), else lower-case text; empty values sort last.

## CSV

`Contribution Dashboard - <section>-<yyyy-MM-dd HH:mm:ss>.csv`, built from the last response in the current
sort. It always includes the three fixed headers and a Grand Total row, even when the table is empty
(legacy behaviour). Format is Papa Parse 5.0.2's (comma, `\r\n`, quoting rules), with no formula
escaping. Golden tests: `tests/fixtures/legacy/contribution-dashboard.golden.json`, generated from the
legacy functions themselves.

## URL

v3 writes the same query format as legacy, so links work in both apps during coexistence: `section`,
`start_date`, `end_date`, `value_type`, `value_mode`, `top`, `stores` (JSON list of `{id, id_store,
store_name}`), `categories` (JSON list of strings), `brands` (JSON list of `{id, brand}`).

## Deviations from legacy (for `deliverables/parity-log.md`, product-owner approval)

1. **No `t` cache-buster** in requests or the URL. It is not needed: every Search asks the server (ADR-014).
2. **Search writes the URL with `replace`**, so searches are not history entries; Back leaves the page.
   Legacy pushed one entry per search.
3. **Brand list loads only on the Brand tab.** Legacy loads stores and brands on every visit.
4. **Ties in a sort keep API order**, so screen and CSV always match. Legacy keeps the previous sort's
   order on screen but used API order in the CSV.
5. **Refused export shows a message.** Legacy did nothing visible when the fresh permission check failed.
6. **Cell colours:** same bands and hues, with backgrounds and text adjusted to reach WCAG AA contrast.
7. **Header sort control:** one button per header (ascending, then descending) instead of two caret links.
8. Not supported yet: the `showQuery` SQL preview (admin debugging). If the API returns SQL text, v3 shows
   an error state saying so.

## Findings to report (not changed here)

- **Value mode probably never applies.** The frontend sends `before_discount` / `after_discount`; the backend
  (`controllers/sinclair/contribution-dashboard.js`) compares with `'before-discount'`, so it looks like
  every request is treated as after-discount. Needs a backend check; v3 sends the legacy values unchanged.
- Legacy CSV crashes if a row has a key that is missing from the grand total. The backend cannot produce
  that today; v3 leaves such a cell uncoloured instead of failing.
