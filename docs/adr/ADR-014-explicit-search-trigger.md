# ADR-014 · Main data loads only on an explicit Search / Generate

- **Status:** Accepted (product rule, 2026-12-26). Applies to every page and data view in `jarvis-web-v3`.
- **Date:** 2026-12-26

## Rule

1. **Changing a filter never loads main data.** It only updates the filter state.
2. **Only the Search or Generate button loads main data.** It submits all current filter values at once. A click while a search is running is ignored.
3. **Opening, refreshing or returning to a page never loads main data.** The form is filled from the defaults or the persisted filters, and the page shows its initial state until Search.
4. **Three separate states:** `filterState` (what the form shows), `appliedFilterState` (what was submitted) and `mainData` (the result of `appliedFilterState`).
5. **No automatic mechanism loads main data:** no watcher, computed, lifecycle hook, route initialisation, prefetch, focus or reconnect refetch, polling or "keep previous data". Supporting data (option lists, dropdown dependencies) is separate and may load on its own.

## Definitions

- **Main data:** the result set the page exists to show (table, KPIs, charts) and whose request carries the page's filters.
- **Supporting data:** everything needed to fill the form: option lists, dependent dropdowns, remote option search. It loads when the form needs it and is cached (`staleTime`), and it never carries the page's filter values for the main result.

## How v3 implements it

| Part                                  | Where                                                      | What it guarantees                                                                                                                                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useSearchQuery`                      | `src/platform/query/search.ts`                             | The only way a feature loads main data. No reactive key, so nothing but `submit()` can start a request. Ignores `submit()` while loading. `applied` and `data` move together. A `scope` change (country, tab) drops results without fetching |
| Global query defaults                 | `src/platform/query/client.ts`                             | No focus or reconnect refetch for any query                                                                                                                                                                                                  |
| Lint (`data-loading/explicit-search`) | `eslint.config.js`, for `src/features/**` and `src/app/**` | Errors on `refetchOnWindowFocus`, `refetchOnReconnect`, `refetchOnMount`, `refetchInterval(InBackground)`, `placeholderData`, and on importing `useQueryClient` or `keepPreviousData` (no prefetching or refetching from pages)              |
| Page tests                            | e.g. `tests/features/contribution-dashboard/page.test.ts`  | Every data page has the acceptance tests below, run through the real app                                                                                                                                                                     |

### Behaviour decisions

- **Persisted filters = the URL**, in the legacy format. Search writes it (`router.replace`, so a search is not a history entry). A reload, a shared link or back/forward refills the form only.
- **Every Search asks the server**, even with unchanged filters (`staleTime: 0`). The query cache only dedupes a request in flight.
- **No stale results:** a new Search clears the old results while it loads. If the user edits the filters after a search, the results stay, with a notice that they belong to the previous search.
- **Scope changes** (country switch, tab switch, Reset) drop the applied search and its results and return to the initial state, with no request.
- **Retry** on the error state re-sends exactly the applied search. It is an explicit click and is treated as the same Search.
- **Export** (CSV, export jobs) works on the applied search and its results, never on unsubmitted filter values.

## Acceptance tests (required for every data page)

1. Opening the page: zero main-data requests.
2. Reloading a URL with persisted filters: zero main-data requests, and the form shows those filters.
3. Changing filters: zero main-data requests.
4. Search: exactly one request, with the latest filter values.
5. Repeated clicks during a search: one request.
6. Back/forward and returning to the page: zero main-data requests.
7. Results are never shown as if they belong to edited filters.
8. Loading, empty, error (with Retry) and success states.

## Open points for the product owner

- **Paging and sorting** of an applied search: settled by ADR-015: in both loading modes they run in memory and never request. Hybrid loading downloads the whole result in chunks, all within the one Search.
- **Lists after a save** (config and CRUD pages, Phase 4). After the user creates, edits or deletes a row, the list on screen is out of date. Proposed: re-run the applied search once after a successful save. The save is an explicit action, and the filters stay the same. The alternative is to show "Saved. Press Search to see the change". To confirm before Phase 4.
- **The request-timeout dialog's "Retry"** (legacy behaviour, P1-APP-03) re-sends the timed-out request after an explicit click. Proposed: allowed, for the same reason as Retry.

## Consequences for the roadmap

- `dashboard-kpi` "stale-while-revalidate on mount", `listing` "refetch on focus" and polling of main data are dropped. Scheduler job-status polling stays: it is not main data.
- Tier 1 and Tier 2 prefetching (P3-LOAD-01/02) warms route chunks and supporting data only, never main data.
- `UiResultBar` shows when the results were loaded ("Results from 10:42", a pill on the right of the results line) and has no Refresh button. Search re-runs the search. When the form differs from the applied search, the pill turns to the warning tone ("· outdated") and `UiStaleNotice` says to press Search (or Generate); both are shared by every report page.
- `useUrlState` (P2-URL-01): back/forward restores the **form**, not the results.
- Lists follow ADR-015 (progressive chunks): Search loads the first chunk; pages, sorts and exports load further chunks of that same applied search as they need them, never for edited filters. `keepPreviousData` is never used; a new search clears results.
