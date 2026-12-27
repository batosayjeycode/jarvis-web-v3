# ADR-004 · Accessible primitives

- **Status:** Proposed. In use in `jarvis-web-v3`. Licence confirmation by legal/procurement is still needed before it can be Accepted.
- **Date:** 2026-12-26

## Decision

- **Behaviour library:** complex widgets use **Reka UI** (headless, MIT). Our own styled layer goes on top in `src/ui/primitives`. Reka covers select, combobox/multi-select, tree, date-range calendar, tabs, menu, tooltip and popover.
- **Simple primitives** are written in-house with no library: button, input, card, modal/drawer, toast and states.
- **Storybook** (MIT) documents every primitive with all its states.

## Facts recorded

| Package                                                                       | Version (exact pin) | Licence    | Published  | Source                            |
| ----------------------------------------------------------------------------- | ------------------- | ---------- | ---------- | --------------------------------- |
| reka-ui                                                                       | 2.12.0              | MIT        | 2026-11-27 | github.com/unovue/reka-ui         |
| storybook, @storybook/vue3-vite, @storybook/addon-a11y                        | 11.0.7              | MIT        | 2026-12-16 | github.com/storybookjs/storybook  |
| axe-core (dev, tests only, unmodified)                                        | 4.14.1              | MPL-2.0    | 2026-11-16 | github.com/dequelabs/axe-core     |
| @internationalized/date (Reka's calendar dependency, pinned to the same copy) | 3.12.4              | Apache-2.0 | 2026-09-01 | github.com/adobe/react-spectrum   |
| @playwright/test, playwright-core (dev, browser tests)                        | 1.65.2              | Apache-2.0 | 2026-12-01 | github.com/microsoft/playwright   |
| @axe-core/playwright (dev, browser tests, unmodified)                         | 4.14.1              | MPL-2.0    | 2026-11-24 | github.com/dequelabs/axe-core-npm |

- **Vue support:** Reka's peer range is `vue >= 3.5.22`. The app pins 3.5.48.
- **Version choice:** these are the newest releases that had been public for at least ~10 days when chosen. reka-ui 2.13.0 and Storybook 11.1.0 were days old at the time.
- **npm install scripts** were not approved (`fsevents`, `esbuild`). Storybook builds without them.

## Open: Storybook's UI font

`storybook build` copies Storybook's own interface font (Nunito Sans, four `.woff2` files) into
`storybook-static/`. The package ships no licence file for it. Under the Sociolla font policy, a
human must confirm the licence and publisher (ADR-008) before `storybook-static/` is hosted
anywhere. Until then, run Storybook locally (`npm run storybook`) only. The app build does not
include the font.

## Verification

- **Accessibility:** every story is mounted in Vitest and checked with axe-core (`tests/ui/stories-a11y.test.ts`). Serious and critical violations fail CI.
- **Colour contrast:** jsdom cannot compute it, so axe's contrast rule is off here. The token contrast test covers it instead.
- **Keyboard tests:** unit tests cover each primitive.
- **Real browser** (`npm run test:browser`, Playwright + headless Chromium against Storybook, desktop and a 375 px viewport):
  - axe on every story, colour contrast included;
  - a keyboard walk per story: every Tab stop must show a focus indicator, and Tab must leave the story;
  - each overlay opened by keyboard: its content passes axe and Escape returns focus to the trigger;
  - keyboard paths for multi-select, tree and date range.
- The browser run is local for now: it is not in `npm run ci` until CI has a browser image (ADR-009).
- Findings it produced, all fixed: button triggers had no visible focus ring; adjacent-month calendar days had 2.8:1 contrast; the KPI story overflowed at 375 px.
