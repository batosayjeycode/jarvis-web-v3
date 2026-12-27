# ADR-005 · Charts

- **Status:** Accepted (2026-12-28). The product owner chose ECharts. No Highcharts licence record was produced.
- **Date:** 2026-12-28

## Context

Legacy `frontend/` draws its charts with Highcharts 11 and `highcharts-vue` in 21 views. Highcharts is a
commercial product. The roadmap allowed it only if legal confirmed a licence (risk R-05), with ECharts as the
fallback. Nobody produced a licence record, so v3 uses the fallback.

## Decision

- **Library:** **ECharts** (Apache-2.0) through **vue-echarts** (MIT). Highcharts and `highcharts-vue` must not be added.
- **One component:** pages draw charts only through `UiChart` (`src/ui/chart/`), never through ECharts directly.
  That keeps colours, accessibility and lazy loading in one place.
- **Lazy loading:** `src/ui/chart/echarts.ts` registers only the chart types and components in use (line, bar,
  pie; grid, legend, tooltip, aria; SVG renderer). It is loaded with `import()` the first time a chart is shown.
- **Colours:** eight categorical slots in a fixed order (`--jv-chart-1…8`), plus grid and axis tokens. Series
  take the slots in order and are never cycled. A ninth series is refused, so pages must combine the rest into "Other".
  The order was checked with the dataviz palette validator, and the token test locks it. This replaces legacy `randomcolor`, so colours will differ from legacy.

## Facts recorded

| Package                      | Version (exact pin) | Licence      | Published  | Source                        |
| ---------------------------- | ------------------- | ------------ | ---------- | ----------------------------- |
| echarts                      | 6.1.0               | Apache-2.0   | 2026-05-19 | github.com/apache/echarts     |
| zrender (echarts dependency) | 6.1.0               | BSD-3-Clause | 2026-05-04 | github.com/ecomfe/zrender     |
| tslib (echarts dependency)   | 2.3.0               | 0BSD         | (older)    | github.com/microsoft/tslib    |
| vue-echarts                  | 8.4.0               | MIT          | 2026-12-12 | github.com/ecomfe/vue-echarts |

- **Vue support:** vue-echarts 8.4 needs `vue ^3.3` and `echarts ^6`. The app pins Vue 3.5.48.
- **Audit:** `npm audit --omit=dev` reports 0 vulnerabilities.
- **npm install scripts:** none needed by these packages.
- **Bundle cost:** none in the entry chunk. A test build whose entry only uses `UiChart` gave an 88 kB entry with no
  ECharts code, plus a separate `echarts` chunk of 574 kB (196 kB gzipped), fetched only when a chart is shown.
  Today's app build is unchanged because no page draws a chart yet.

## Palette

| Slot | Colour    | Contrast on white |
| ---- | --------- | ----------------- |
| 1    | `#257de0` | 4.2:1             |
| 2    | `#f47230` | 2.9:1             |
| 3    | `#00b894` | 2.5:1             |
| 4    | `#f2a600` | 2.1:1             |
| 5    | `#ee7fac` | 2.5:1             |
| 6    | `#008a17` | 4.6:1             |
| 7    | `#6a4ce2` | 5.6:1             |
| 8    | `#ec4647` | 3.6:1             |

- **Validator results (light, on white):**
  - lightness band: pass;
  - chroma floor: pass;
  - worst neighbouring pair as seen with colour-blindness: ΔE 11.8, pass (target ≥ 8);
  - worst neighbouring pair with normal vision: ΔE 20.5, pass (floor 15).
- **Contrast:** slots 2–5 are under 3:1 on white. That is why every chart keeps its "View as table" toggle and its axis labels.
- **Gridline and axis colours:** `#e7e7e7` and `#c2c2c2`.
- **Text:** chart text uses the app's text colours, never series colours.
- **Dark theme:** v3 has none yet. When one is added, its chart steps must be chosen and validated against the dark surface.
- **Scatter charts and maps:** in charts where every series can sit next to every other, only the first three slots pass. Cap those charts at three series.

## Accessibility

- `role="img"` with a summary (title, kind, number of series and categories), and a **"View as table"** toggle
  that shows the same values with the same number format in `UiDataTable`.
- Under `forced-colors` or `prefers-contrast: more`, fills get a texture (ECharts decal), so series can be told
  apart without colour. Animation is off under `prefers-reduced-motion`.
- A legend appears only from two series up. The chart measures its own width and reserves room for as many legend rows as the names wrap to, so the legend never covers the plot (added 2026-12-28 for Footfall's long store names). Lines are 2 px with 8 px markers; bars have 4 px rounded tops and a surface gap.

## Differences from the roadmap's P3-CHART-01 (open)

- **Chart types:** line, bar (grouped or stacked) and pie/donut. Area, comparison and sparkline (P3-CHART-02) and
  pass-through options are added when a page needs them.
- **Palette:** the roadmap named Okabe-Ito. Its yellow (`#F0E442`) has about 1.2:1 contrast on white and it includes black. The validated set above was used instead.
- **Non-colour cues:** the roadmap asks for patterns automatically above three series, or by user toggle. Today patterns
  appear only under forced colours or high contrast. The table view and the legend carry identity otherwise.
  A user toggle is a product decision.
- **Keyboard point navigation:** not built. Keyboard users get the table view.
- **Chunk name:** the chunk is `echarts`, not `charts`.
- **Number formats:** pages pass `format`, from `platform/format/number.ts`, so values match legacy.
- **Instance count after 20 navigations:** vue-echarts disposes its instance on unmount. The roadmap's check of this
  needs a real page with routing, so it will be run with the first chart page.

## Verification

- Unit tests:
  - `tests/ui/chart/chart.test.ts`: input checks, summary, table data and the ECharts option (slots, legend,
    single axis, marks, formats, texture, motion);
  - `tests/ui/chart/UiChart.test.ts`: lazy load, theme palette, 100 ms resize throttle, text alternative,
    table toggle, invalid input, empty and loading states;
  - `tests/ui/tokens/theme.test.ts`: palette order and the relief rule.
- Stories: `src/ui/chart/stories/Charts.stories.ts`, 11 states. They pass axe and the keyboard walk in Vitest and in Playwright.
- Checked by eye in Storybook screenshots: axis labels fit, the tooltip and table match, and pie percentages match the table.
