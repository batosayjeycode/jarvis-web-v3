# Design tokens and theme

`themes/index.ts` loads `themes/index.scss`, the single global stylesheet. `main.ts` calls
`applyTheme()`, which sets `<html data-theme="default">`.

| File                                              | Role                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `themes/default/_variables.scss`                  | Sass source values (build time only), taken from legacy `frontend/`                                                      |
| `themes/default/_colors.scss`, `_typography.scss` | Emit `--jv-*` CSS custom properties under `:root, [data-theme='default']`                                                |
| `themes/default/_components.scss`                 | Shared `jv-` BEM classes (button, input, panel, box, table, modal, menu, tabs, badge, skeleton, state). Uses tokens only |
| `_base.scss`                                      | Reset, document defaults, headings, links, focus ring, reduced motion                                                    |
| `_breakpoints.scss`                               | `bp.up(name)` / `bp.down(name)`: tablet 768, laptop 992, desktop 1280, wide 1600                                         |

Rules (enforced by `tests/ui/tokens/theme.test.ts`):

- Components read `var(--jv-…)` only, never a Sass variable or a literal colour.
- `font-family` is declared only here.
- No never-use font families and no font files.
- Token pairs meet WCAG AA (text 4.5:1, UI/focus 3:1).

**Adding a theme:** see the comment in `themes/index.scss`. A second theme is not created yet: its
colours are a design decision, and an unreviewed dark palette would be shipped untested.

## Differences from legacy

| Area                             | Legacy                                        | v3                                                                                                          | Why                                    |
| -------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Link colour                      | `#00aff0`                                     | `#0075a1`                                                                                                   | 2.5:1 → 5.2:1 (4.5:1 on the grey page) |
| Generic button hover             | white on `#00aff0`                            | white on `#007fae`                                                                                          | 2.5:1 → 4.5:1                          |
| Info button                      | `#3091ec`                                     | `#2879c5`                                                                                                   | 3.3:1 → 4.5:1                          |
| Danger button                    | `#d9534f`                                     | `#c94d49`                                                                                                   | 4.0:1 → 4.5:1                          |
| Success / warning buttons        | white text                                    | dark text `#21292c`, same fill                                                                              | white was 2.3:1 / 1.9:1                |
| Muted text                       | `#979797`                                     | `#666666`                                                                                                   | 2.9:1 → 5.7:1 (5.0:1 on the grey page) |
| Input focus                      | 1px border colour change                      | Border plus 1px ring (2px) via `:focus-visible`, so keyboard focus is visible on fields and button triggers |
| Inactive tab                     | `rgba(73,91,98,.7)`                           | `#626c70`                                                                                                   | 2.9:1 → 5.4:1                          |
| Breadcrumbs                      | `#7b7d82`, current `#0090d9`                  | `#65676b`, current `#006da4`                                                                                | 3.3:1 / 2.8:1 → ≥4.5:1                 |
| Sidebar hover/active text        | `#8890a0`                                     | `#a3a9b5`                                                                                                   | 3.3:1 → 4.5:1 on the hover background  |
| Focus                            | outline removed; input focus border `#a0d0eb` | 2px `#008abd` outline on `:focus-visible`; input focus border `#008abd`                                     | keyboard focus must be visible (≥3:1)  |
| Headings, tabs, breadcrumbs font | Montserrat                                    | base stack                                                                                                  | Montserrat waits for ADR-008           |
| Body font                        | Roboto (loaded)                               | Roboto if installed, else `system-ui`                                                                       | named, not embedded (font policy)      |
| Icons                            | Font Awesome 5 Pro                            | own inline SVGs (shell only)                                                                                | FA Pro is commercial; icon set pending |
| Avatar                           | 70px in page bar                              | 40px button                                                                                                 | fits the 70px bar with the menu        |
| Text selection                   | pink `#f384a7`                                | primary purple + white                                                                                      | pink failed contrast with body text    |
| Password reveal                  | eye icon                                      | "Show / Hide" text button                                                                                   | no icon font                           |
| Toast                            | vue-toasted                                   | own region, same position, 2s duration and look                                                             |                                        |

**Known exception:** the input border stays legacy `#e5e5e5` (1.3:1, below WCAG 1.4.11). A darker
border (≥ `#949494`) needs design approval. The test pins the exception so that changing it is a
deliberate decision.
