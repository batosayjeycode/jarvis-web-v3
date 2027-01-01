# ui/primitives

Accessible building blocks (roadmap P1-UI). Import from `@/ui/primitives` only. Tokens only, no
hard-coded colours or fonts; each file stays under 300 lines.

| Primitive                                                 | Roadmap     | Notes                                                                                                             |
| --------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------- |
| `UiButton`, `UiIconButton`, `UiButtonGroup`               | P1-UI-01    | Loading keeps focus, sets `aria-busy`, ignores clicks. Icon-only needs `label`                                    |
| `UiIcon`                                                  | P1-UI-02    | Interim set drawn for this app (`icons.ts`); replaced by the ADR-008 set                                          |
| `UiFormField`, `UiInput`, `UiTextarea`, `UiSearchInput`   | P1-UI-03    | Field wires `for`, `aria-describedby`, `aria-invalid`. Password `revealable`. Search debounces 300 ms             |
| `UiCard`, `UiKpiCard`                                     | P1-UI-08    | KPI delta = arrow + sign + colour + spoken text                                                                   |
| `UiModal`, `UiDrawer`, `UiConfirmDialog`                  | P1-UI-09    | Teleport, focus trap and return, Escape, scroll lock (`composables/useOverlay.ts`). Danger confirm focuses Cancel |
| `UiBadge`, `UiTag`, `UiStatus`                            | P1-UI-12    | Status = icon + text + colour                                                                                     |
| `UiResultBar`, `UiStaleNotice`                            | —           | Results time as a right-aligned pill; warning note when the form no longer matches the results (all report pages) |
| `UiSkeleton`, `UiSpinner`, `UiEmptyState`, `UiErrorState` | P1-UI-13    | Error copy by status (`error-copy.ts`)                                                                            |
| `createToastService`, `UiToastRegion`                     | P1-UI-14    | Dedup, 2 s, `alert`/`status` roles                                                                                |
| `UiErrorBoundary`                                         | P1-SHELL-06 | Retry remounts; `resetKey` clears on navigation                                                                   |

Built on Reka UI (ADR-004, `docs/adr/`):

| Primitive                                  | Roadmap  | Notes                                                                                |
| ------------------------------------------ | -------- | ------------------------------------------------------------------------------------ |
| `UiSelect`                                 | P1-UI-04 | Listbox with type-ahead and groups; labelled by its UiFormField                      |
| `UiTabs`                                   | P1-UI-10 | APG tabs, lazy panels; bind to the URL with `useQueryParam` (`platform/url`)         |
| `UiFilterBar`                              | P1-UI-07 | Chips named "Remove filter Brand: X", Clear all, polite "Filters updated, N results" |
| `UiTooltip`, `UiPopover`, `UiDropdownMenu` | P1-UI-11 | Focus + hover tooltip; popover; menu button for row actions                          |

Stories: `stories/*.stories.ts` (`npm run storybook`). `tests/ui/stories-a11y.test.ts` runs axe on
every story in CI (contrast is covered by the token test).

| Primitive           | Roadmap  | Notes                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UiMultiSelect`     | P1-UI-05 | Flat, grouped or tree (`mode`). Selections show as removable tags on one control-height line (then "+N") and again in the list; search with highlighted matches, Select all / Clear, check-mark rows, virtualized above 200 options, `remote` emits a debounced `search`                                                                                                                          |
| `UiDateRangePicker` | P1-UI-06 | Legacy presets resolved in the country zone (`timeZone`), two-month calendar, optional comparison; a draft until Apply. Model `{ start, end }` in `yyyy-MM-dd`, plus `preset` and `compare`                                                                                                                                                                                                       |
| `UiDataTable`       | P1-UI-04 | Generic table: `v-model:sort` (one sort button per header, `aria-sort`), sticky leading columns (only the first on phones), `<tfoot>` rows, row headers, skeleton while empty, a progress bar (not dimming) while refreshing                                                                                                                                                                      |
| `UiTableSearch`     | —        | Keyword search box for a table whose rows are all in the browser: filters as you type (200 ms pause), says "n of N rows match" in a live region, disabled with a reason while rows are still loading. The filtering is `useClientDataset` / `useProgressiveTable` `setKeyword` (platform/data/table-search.ts): every word, any column, numbers and dates as stored and as shown, never a request |
| `UiTagsInput`       | P1-UI-05 | Free-text tags (Enter adds, labelled remove buttons); the focus ring is on the wrapper via `:focus-within`                                                                                                                                                                                                                                                                                        |

Tree values follow legacy vue-treeselect: a branch whose children are all selected is stored as the
branch (`treeValue: 'leaf'` stores leaves only). The rules live in `multi-select.ts`.

Real-browser checks: `npm run test:browser` (see ADR-004, Verification).
