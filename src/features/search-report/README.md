# All Sociolla › Search Report (P3-PAGE-07)

Legacy: `frontend/src/view/all-sociolla/search-report.vue`, route `AllSociollaSearchReport`
(`/all-sociolla/search-report`), permission `all-sociolla.keyword-log-trend` `read`, Config Permission
`menu_name=all_sociolla_search_report`.

## Data

| What                   | Endpoint                  | Notes                                                                                                                                                                                                                        |
| ---------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Report                 | `GET /v2/search/report`   | `start_date`, `end_date` (required), `top_n`, `per` (`daily`/`monthly`/`yearly`), `keywords[]`, `platform[]`. Answers `list_report` (top N keywords, most searched first) and `timeline_report` (their searches per period). |
| Tracker Source options | `GET /v2/tracker-sources` | Shared resource (`@/features/resources`), one fetch per country.                                                                                                                                                             |

ADR-014: the report loads only on Search. Top and Per are part of the search form, as in legacy. The table holds
the whole top-N answer: sort, page and page size are local, with no new request (legacy did the same).

URL: legacy keys (`start_date`, `end_date`, `keywords`, `platform`, `top_n`, `per`), so links work in both apps.
A URL refills the form and never loads data. Legacy's `__search` and `t` are ignored.

## Layout

Filters card → "Showing results for" strip (`UiResultsSummary`) → chart and table side by side from desktop (legacy
two halves), stacked below it. Each is a `UiReportCard` with its own skeleton, error and Try again.

- Table: No, Keyword, Total Clicked, Total Search, % Clicked (`total_clicked / total_search × 100`, 2 places; a
  missing click total counts as 0).
- Chart "Search Keyword Per Period": one line per keyword, most searched first. Each period of the search is shown,
  with 0 where a keyword had no searches.

## Deviations from legacy (for product-owner approval)

1. **The chart draws at most 8 keywords.** Legacy drew one line per keyword (10 by default, up to whatever Top
   was), with colours repeating after the palette ran out. v3 charts allow 8 series, so lines stay distinguishable.
   When there are more keywords, a note under the chart says so. The table still lists every keyword.
2. **Top is checked before Search**: a whole number from 1 to 1,000. Legacy sent any typed text.
3. **Every period of the range is on the x-axis**, including periods with no searches for any keyword. Legacy only
   showed periods that had at least one search.
4. **Daily labels use the app's date format** (`02/Dec/2026`, as legacy's `DD/MMM/YYYY`). Monthly labels keep
   legacy's `YYYY/MMM`.
5. A "Showing results for" strip states the searched filters, and a notice appears once the form is changed after
   a Search (shared v3 pattern).
