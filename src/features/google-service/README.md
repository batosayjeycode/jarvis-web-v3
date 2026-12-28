# Google Service (P3-PAGE-08)

Legacy: `frontend/src/view/digital-marketing/google-services.vue` at `/google-service` (route `GoogleService`),
with its four tabs in `google-services/` and the property filter `component/ga-data-filter.vue`.
API (jarvis-api): `routes/digital-marketings.js` + `controllers/digital-marketings/google-analytics.js` (GA4),
`routes/analytics.js` + `controllers/analytics.js` (internal promotions, User Traffic), `routes/saved-query-google.js`.

## Status

Built: the hub and all four tabs, each with idle, loading, empty and error states:

- **Data Generator**: Data Preview (field picker with compatibility check, Generate, Save Query, Export) and
  Saved Query (list, Apply Search, Delete);
- **Audience Overview**: Visitors - PageViews chart, Most Visited Pages (chunked), Most Browsers / OS / Mobile
  Device Used;
- **Ecommerce Overview**: Internal Promotion Views chart, Internal Promotion List with totals;
- **User Traffic**: the traffic table with totals and keyword marks, Export.

Tests: `tests/features/google-service/` (model, and the page through the real app).

Open:

- the deviations below need product-owner approval;
- not yet checked against the real backend and GA4 (needs a signed-in user with GA access).
- the standalone legacy routes (`/google-service/data-generator`, `/audience-overview`, `/ecommerce-overview`,
  `/influencer-performance`) still open in the legacy app; the menu only links `/google-service`.

No backend change is needed.

## Tabs and permissions

The tab is legacy's `section` in the URL: none for Data Generator (its Saved Query sub-tab is
`section=saved-query`), else `audience-overview`, `ecommerce-overview`, `influencer-performance`. Unknown
sections open Data Generator; a tab the user may not open falls back to the first permitted one. Switching tab
writes only the section, so each tab opens in its default state (legacy `onChangeTab`).

| Tab                | Permission                                    | Export                         | Config `menu_name`                            |
| ------------------ | --------------------------------------------- | ------------------------------ | --------------------------------------------- |
| Data Generator     | `digital-marketing.data-generator` `generate` | `export-data` (background CSV) | `digital_marketing_gs_data_generator`         |
| Audience Overview  | `digital-marketing.audience-overview` `read`  | none                           | `digital_marketing_gs_audience_overview`      |
| Ecommerce Overview | `digital-marketing.ecommerce-overview` `read` | none                           | `digital_marketing_gs_ecommerce_overview`     |
| User Traffic       | `digital-marketing.influencer-perf` `read`    | `export-data` (background CSV) | `digital_marketing_gs_influencer_performance` |

Config Permission (page header) needs `general-config.user-roles` `read` and links the active tab's page.

## Shared scope

Every tab has a Period (default: the 1st of this month to today, in the country's zone) and a Property. The
property list (`GET /digital-marketings/google-analytics/properties`) loads once per session; the first property
is picked unless the URL names one. URL keys are legacy's: `start_date`, `end_date`, `property_id` as the JSON
of `{id, name}`. Nothing loads until Search / Generate (ADR-014); the URL keeps the last searched filters and
refills the form on reload.

## User Traffic

`GET /analytics/influencer-list/` with `property_id`, the period, `source_keywords`, `campaign_keywords` and
`is_load_all=1`: every row once, in the API's order (Source / Medium ascending). Columns (DE-12376): Source /
Medium, Campaign, Unique User, New Users, Order Count, Order Value. Page, Display (up to 100) and sort are local.
Subtotal (the page) and Grand Total (all rows) cover New Users, Order Count and Order Value, not Unique User.
The searched keywords are marked in their columns. **Export** queues the legacy background CSV: the same
filters plus the table's sort (`order_by`, `order_by_type`), no paging, `fname=User Traffic` → worker
`ga-influencer-performance` (which adds the Grand Total row).

## Ecommerce Overview

**Generate** runs `GET /analytics/internal-promotion-views` (a line per day, labels `DD-MMM-YYYY`) and
`GET /analytics/internal-promotion-list` with `is_load_all=1` at once; each section shows its own result or
error. List columns: Internal Promotion Name, Views, Clicks, Ctr, Items Purchased (GA4 has no per-promotion
transactions), Revenue. Totals on every number; CTR's total is re-derived as total clicks / total views × 100.

## Audience Overview

**Generate** runs five requests at once under `/digital-marketings/google-analytics/`:

- `visitors-pageviews`: the PageViews and Visitors lines, one point per day;
- `top-browsers`, `top-operating-systems`, `top-mobile-devices` with `is_load_all=1`: every row, shown by
  sessions (highest first) without marking a column as sorted; page, Display and sort are local. Sessions reads
  "Unique Session" (DE-12376);
- `most-visited-pages`: may hold more than 10,000 rows, so it loads in chunks of at most 10,000 (`skip`,
  `limit`; the route's limit cap) in a server order, default pageviews highest first (legacy DE-12309). A page
  beyond the loaded chunks loads the one it needs; a sort before everything is loaded asks the server.

No table has totals (legacy). Long URLs and titles wrap.

## Data Generator

**Data Preview.** The property's fields come from `metadata` (dimensions and metrics, each sorted by category).
The picked fields are listed on top with a remove button; a name filter narrows both lists. Every change of the
picked fields re-checks `compatibility` (latest answer wins); fields that no longer combine are disabled and say
"Not compatible", and an incompatible selection toasts the legacy message. **Generate** needs a property, a
metric and a dimension, then sends `data-generator` with the period, `property_id`, `dimensions[]`, `metrics[]`,
`keywords` and `is_load_all=1`. Columns: the picked dimensions then metrics, each in the metadata's order, headed
with legacy `startCase` of the apiName; whole-number metrics are grouped (legacy `price`), others shown as GA4
sends them. The URL keeps `dimensions` / `metrics` as JSON arrays; a link ticks them once the metadata is in
(fields GA4 dropped are ignored).

- **Save query** names and stores the generated query: `POST /saved-query` with the period as the start of each
  day (UTC instants), `property_id`, the fields, `keywords` and `source=analytics`.
- **Export** queues the legacy background CSV: the report's request without `is_load_all`, plus the table's
  sort, `fname=Data analytics` → worker `ga-data-generator`.

**Saved Query.** **Search** lists `GET /saved-query?is_load_all=1&filter=<json>`: queries of the property whose
period lies in the Period (country days) and whose keyword contains the Keyword (case-insensitive, as typed).
Columns as legacy (DE-12313): Id, Name, Account Id, Account Name, Property Id, Property Name, Dimensions,
Keywords, Metrics, Start Date, End Date, Action; the table scrolls sideways with Id and Name kept in view. **Apply Search** opens Data Preview with the saved period,
property and keyword, ticks the saved fields the property still has (toasts how many were skipped) and
generates; a Universal Analytics query (no property) is refused with legacy's message. **Delete** asks first,
then lists again.

## Deviations from legacy (need product-owner approval)

1. **One empty state before the first Generate / Search.** Legacy showed each section's heading with "No More
   Content To Load".
2. **A failed section shows its error with Try again.** Legacy showed "No Data" for a failed chart or list.
3. **CTR shows two decimals.** Legacy's `price` cell rounded it to a whole number.
4. **Generate needs a dimension.** jarvis-api rejects a report without one (`Payload dimensions is empty`);
   legacy sent it and failed.
5. **The field filter works from the first letter.** Legacy waited for four characters.
6. **Saved Query's button reads Search** (legacy: Generate), and Delete's confirmation says what it does.
7. **Saved query dates use the country's zone.** Legacy used the device zone (the same for users in the country).
8. **Clearer messages**: "Select at least 1 metric" (legacy "Must Select atleat 1 Metrics"), "The query could not
   be saved. Please try again." (legacy "Save Query Error. Contact Administrator !!").
9. **The property list loads once per session** instead of on every tab mount.
