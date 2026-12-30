# SOCO Dashboard (P3-PAGE-03)

Legacy: `frontend/src/view/soco/dashboard.vue` at `/soco/dashboard` (route `SocoDashboard`).
API (jarvis-api `routes/v2/soco/`, `controllers/v2/soco/`, `queries/v2/soco/`): `GET /v2/soco/newsfeed-report`,
`review-report`, `user-alltime-report`, `user-report`, `product-report`. Option lists (shared, `features/resources`):
`/v2/b2c/cities`, `/v2/b2c/provinces`, `/v2/user-acquisition-source/list`.

## Status

Built: the search form, the three report columns (lists and monthly charts), the three Top tables, PDF, Config
Permission, and idle, loading, error (per report) and empty states.

Tests: `tests/features/soco-dashboard/` (model, and the page through the real app).

Open:

- the deviations below need product-owner approval;
- not yet checked against a real backend (needs a signed-in user; use a two-day period in the previous month).

No backend change is needed.

## Permissions

- Page: `soco.dashboard-widget` `read` (route guard; the page also says so if read is missing).
- PDF: `export-data` (DE-12377), re-checked with `/v2/check-permission` before the PDF is made.
- Config Permission: `general-config.user-roles` `read`, links to `menu_name=soco_dashboard`.

## Filters and URL

Period (default: the 1st of this month to today, in the country's zone), Acquisition Source (raw values, shown in
legacy `startCase`), Area (City or Province) and the cities or provinces of that area. Changing Area clears both
lists (legacy watcher). Nothing loads until Search (ADR-014).

URL keys are legacy's: `start_date`, `end_date`, `area`, `registration_funnel` (repeated), and `city` / `province`
as the JSON of the picked options (`[{ id, city }]`, `[{ id, province }]`); legacy links (with `city_view`, or a
`t` cache-buster) open the same search. Only the chosen area's list is written and sent.

## Loading

Search sends the same parameters to the five reports at once: `start_date`, `end_date`, `area`, plus `city[]` or
`province[]` (ids) and `registration_funnel[]` when picked. Each report is its own search, so each section shows
as soon as its answer lands, and a failed report shows its own error with Try again while the others stay
(legacy's per-report loading flags). "Results from" shows once every report has answered.

The product report streams every reviewed product, brand and category in one answer (DE-12178); the Top tables
keep the whole set and page, sort and size it locally (up to 100 rows a page), never asking again.

## Sections

- **All Time Users Report** (not limited by the period): Total Registered Users, Total Completed Beauty Profile,
  Total Review.
- **Users Report**: Total Registered User, Total Completed Beauty Profile, and the chart "User Registered &
  Completed Beauty Profile" (Total Registered, Total Completed Bp).
- **Newsfeed Report**: the nine totals with legacy's labels and units (Total Polling Created for votes; Article /
  Video From Community and Non Community), and the chart "NewsFeed" (Articles, Video, Vote, Photo Tagging,
  Collection).
- **Review Report**: Total Review, Total Trusted Review, Total Product Reviewed, Total Unique User Reviewing,
  Average Review Per Sku (as sent), and the chart "General & Trusted Review".
- **Top Product / Brand / Category By Review**: Rank (the API's order: most reviews first), the name, Total Review
  (grouped), Average Rating (two decimals). Long names wrap.

Every chart has one bar group per month of the **searched** period, in calendar order, with 0 for a month the API
sent no row for (legacy `buildMonthlySeries`); editing the form never redraws it.

## PDF

As legacy: the PDF button re-checks export-data, then downloads `soco_dashboard.pdf` straight away, drawn with the
same html2pdf.js v0.9.2 bundle and options legacy uses (A2 portrait, 10 mm margins; `platform/export/pdf`). The
script is served from `public/vendor/html2pdf/` and loaded on the first PDF only. The PDF holds the report area:
the applied filters, a "Data generated on … · Jarvis link: …" line (legacy), the three columns and the Top tables
at their current page, without pagers or the stale notice. Like legacy's, the PDF is a picture, so its text cannot
be selected. Printing the page (Ctrl+P) gives the same layout through the shared print styles.

## Deviations from legacy (need product-owner approval)

1. **Each report shows its own error with Try again.** Legacy showed "No More Content To Load" for a failed report.
2. **One empty state before the first Search**, instead of an empty placeholder per section.
3. **Charts draw grouped bars** side by side. Legacy drew the series over each other, largest first (DE-12181);
   grouped bars keep every series visible without hiding any through the legend.
4. **Month labels read `Nov 2026`** (legacy: `NOVEMBER 2026`).
5. **A "Showing results for" strip** shows the applied filters as labelled chips (Period, Acquisition Source,
   City/Province; "All" when none) with the results time beside them, instead of legacy's raw `Filter :` list.
6. **Card layout.** The form, the summary strip and each report sit in their own cards. From 1280px the totals
   share one row and the three charts the next, so cards in a row have one height; Top Product takes the full
   width with Brand and Category paired below. Narrower screens stack each report's totals above its chart.
7. **"Results from"** shows when the last report answered (legacy had a "Data generated on" line under each chart
   with the time the chart was drawn); the PDF keeps the "Data generated on" line.
