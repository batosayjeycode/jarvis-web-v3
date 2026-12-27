# jarvis-web-v3

Vue 3 + strict TypeScript rebuild of the Jarvis admin dashboard (`jarvis-web`). It replaces the legacy
Vue 2 app in `../frontend/` route by route; the legacy app is the functional specification.

The roadmap is in `../JARVIS_UI_UX_MODERNIZATION_TASKS/`. Start with `README.md` and `02-TARGET-ARCHITECTURE.md`.
Coding conventions: the `vue3-modular-architecture` and `vue3-theme-migration` skills in `../.claude/commands/`.

## Requirements

Node **26.15.1**, pinned in `.nvmrc`. Installs fail on any other version (`engine-strict`).

```bash
nvm use            # reads .nvmrc
npm ci
cp .env.example .env.local
npm run dev        # http://localhost:8086
```

## Scripts

| Script                                          | What it does                                                                                                      |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                   | Vite dev server on port 8086                                                                                      |
| `npm run build`                                 | Type-check, then a production build to `dist/`                                                                    |
| `npm run type-check`                            | `vue-tsc --build` with strict settings                                                                            |
| `npm run lint` / `lint:fix`                     | ESLint: Vue, strict TypeScript and the **layer-boundary rules**                                                   |
| `npm run format` / `format:check`               | Prettier                                                                                                          |
| `npm run test` / `test:watch` / `test:coverage` | Vitest (jsdom)                                                                                                    |
| `npm run verify:node-pin`                       | Fails if the Node pin differs between `.nvmrc`, `.node-version`, `package.json`, Dockerfiles and the running Node |
| `npm run ci`                                    | Everything above, in CI order                                                                                     |
| `npm run test:browser`                          | Playwright + Chromium against Storybook: axe with contrast, keyboard walk, opened overlays (local; not in CI yet) |

## Layout

```text
src/
├── main.ts           app bootstrap (Pinia, TanStack Query, router)
├── app/              App.vue, router, shell (sidebar, top bar, …)
├── platform/         http, query, url-state, auth, rbac, country, format, … (no UI)
├── ui/               design tokens/themes, primitives, patterns
├── features/<name>/  views, components, composables, model, api; public surface = index.ts
├── contracts/        shared Zod schemas
└── mocks/            MSW handlers (dev/test only; never imported by production code)
tests/
├── fixtures/legacy/  characterization fixtures recorded from the legacy app (do not edit by hand)
└── platform/…        unit tests
```

Import rules are lint errors, not conventions:

- `ui/` must not import `features/` or `platform/` (except `platform/format`);
- `platform/` must not import `features/` or `ui/`;
- a feature may import another feature only through `@/features/<name>`;
- `axios` only in `platform/http` and `features/*/api`;
- `localStorage` only in `platform/auth/storage.ts`;
- no `v-html`.

## Data loading rule (ADR-014)

Main data loads **only** when the user clicks Search or Generate: never on a filter change, page open, reload, back/forward, focus or reconnect. Load main data with `useSearchQuery` (`src/platform/query/search.ts`), keep `filterState`, `appliedFilterState` and `mainData` apart, and add the ADR-014 acceptance tests to the page's test file. Lint blocks the usual automatic-reload options. See `docs/adr/ADR-014-explicit-search-trigger.md`.

## Data loading strategy (ADR-015)

`DATA_CHUNK_SIZE` (default 10,000) is the number of records per request, never a cap on results (`src/platform/data`). Search loads the first chunk and the server's total; a page beyond the loaded records loads the chunk it needs, once (`ProgressiveDataset`, `useProgressiveTable`, `UiPagination`). Sorting covers every matching record: in memory once all are loaded, otherwise on the server (where the endpoint supports it) or after loading the rest. An invalid value, or the retired `DATA_LOAD_THRESHOLD`, stops the app with a configuration error. Details: `docs/adr/ADR-015-data-loading-strategy.md`.

## Legacy parity fixtures

`tests/fixtures/legacy/*.json` record what the legacy code actually does: number formatting, date presets in each country time zone, RBAC, auth, HTTP and country rules. The `platform/` unit tests assert against them, so a v3 function either matches legacy or has an explicit "intentional difference" test linked to a decision (D-01 … D-08) in `../JARVIS_UI_UX_MODERNIZATION_TASKS/deliverables/specs/README.md`.

To refresh the fixtures after a legacy change, run this from `../JARVIS_UI_UX_MODERNIZATION_TASKS/`, then copy the output here:

```bash
node scripts/audit/legacy-harness/capture.mjs
cp deliverables/fixtures/legacy/*.json ../jarvis-web-v3/tests/fixtures/legacy/
```

## Generated files

`src/features/navigation/menu-definition.generated.json` (from legacy `menus.js`) and `src/app/router/route-table.generated.json` (from the route inventory) are generated. Do not edit them. After a legacy menu or router change, run this from `../JARVIS_UI_UX_MODERNIZATION_TASKS/`:

```bash
node scripts/audit/routes.mjs      # refresh the inventory
node scripts/audit/v3-codegen.mjs  # regenerate both files (deterministic)
```

## Coexistence with the legacy app

Every legacy route is in the v3 route table. Rebuilt so far: `/change-password` and `/sinclair/contribution-dashboard` (the first data page; see `src/features/contribution-dashboard/README.md`). Routes not rebuilt yet (`meta.legacy`) render `LegacyRedirect`, a full-page navigation to `VITE_LEGACY_APP_URL` + the same path. Leave it empty when both apps share one origin behind nginx. Session storage keys are shared with legacy (`USER`, `IS_FORCE_PASSWORD_CHANGE`, `country_code`), so a login or logout in either app applies to both.

## Status

Implemented:

- `platform/format`: numbers and date presets;
- `platform/http`: the legacy interceptor contract;
- `platform/auth`: login, SSO boot, `me`, forced password change, logout, cross-tab logout;
- `platform/rbac`: permission checks, route access, tab redirect;
- `platform/country`: countries, business units, country switch and URL sync;
- `features/navigation`: sidebar and shortcut menus;
- the generated route table with a fail-closed guard;
- the login/boot switch;
- `ui/tokens`: the default theme (see `src/ui/tokens/README.md` for differences from legacy);
- `ui/primitives`: buttons, icon, form controls, select, multi-select (flat/grouped/tree), date-range picker, tabs, filter bar, menus, tooltip, popover, cards, dialogs, status, loading/empty/error states, toasts, error boundary, with Storybook stories checked by axe (see `src/ui/primitives/README.md`);
- `platform/url`: `useQueryParam` for URL-bound state;
- the shell: sidebar, page bar with breadcrumbs, country switcher, user menu, toasts, timeout dialog;
- pages: login, change password (forced), home placeholder.

Each is tested against the legacy behaviour. Next: the first data page.
