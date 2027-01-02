# All Sociolla › Export Report (P4-PAGE-03)

Legacy: `frontend/src/view/all-sociolla/export-report.vue`, route `AllSociollaExportReport`
(`/all-sociolla/export-report`). A report is listed with `read` or `export-data` on
`all-sociolla.export-report-<permission>` and exported with `export-data`. Config Permission
`menu_name=all_sociolla_export_report`.

The page has no data of its own. The user picks a report, sets its filters and exports. The export dialog queues
a background export (platform/export `server` strategy: the report's endpoint with `send_to_worker`), and the worker
emails the file. The chosen report is kept in the URL (`?report=<key>`). Another report starts from its defaults.

## Reports

All are `GET`, with `start_date` and `end_date` (default: the 1st of this month to today, in the country's time
zone). Each sends only the filters its endpoint reads:

| Report                         | Endpoint                                           | Filters (params)                                                                                                             |
| ------------------------------ | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| User Purchase Certain Brand    | `/v2/automation-query-user-purchase-certain-brand` | Brand (`brands[]`, Mongo `id_brand`)                                                                                         |
| GWP Order                      | `/v2/automation-query-gwp`                         | Platform (`platform[]`), Stores (`store[]`, Mongo ids, only with an offline store platform), Order Type, Value Type          |
| Search Report                  | `/v2/automation-query-search-keyword/list`         | File Type (`file_type`), Period Type (`period_type`, only with Per Period), Tracker Source (`source[]`)                      |
| Product Wishlist User          | `/v2/automation-query-wishlist`                    | Platform, Brand                                                                                                              |
| Socobox Report                 | `/v2/automation-query-socobox`                     | Freebies ID (`freebies_id`, required)                                                                                        |
| Check User Review              | `/v2/automation-query/check-user-review`           | Identifier, Review Type, Product Review (`keywords[]`), users CSV (`filename`, required)                                     |
| Top SKU Per City or Province   | `/v2/automation-query-top-sku`                     | Platform, Area (`area`, with `city[]` or `province[]`), Number of SKU (`number_of_sku`, empty = 100), Value Type, Value Mode |
| Offline Order Price Log        | `/v2/all/offline-order-price-logs`                 | Stores (`store_mongoid[]`)                                                                                                   |
| Shopping Cart Cancellation Log | `/v2/all/shopping-cart-cancellation-logs`          | Stores (`store_mongoid[]`)                                                                                                   |
| Cart Product Log - Delete      | `/v2/all/export-report/cart-product-log-delete`    | Dates only; Excel                                                                                                            |

File names follow legacy: `Export Report - <Start Case key>`, and `Cart Product Log - Delete`.

Option lists come from `@/features/resources` (platforms, order types, brands, stores, cities, provinces, tracker
sources). They load only when the chosen report needs them, one fetch per country shared with other pages. The
Search Report file types are a fixed list, so they need no request.

### Check User Review upload

Legacy signs an upload with the SOCO public API (`GET <MS_SOCO_PUBLIC_API_URL>/pre-signed-url`), PUTs the file to
storage and sends its storage key as `filename`. v3 does the same when `VITE_SOCO_PUBLIC_API_URL` is set (CSV only,
up to 150 MB, as legacy). Without it, the page says uploads are not set up and links to the report in the current
Jarvis.

## Deviations from legacy (for product-owner review)

- Only the 10 reports legacy still offers. Its permission list names 22; the other 12 were removed from the page.
- Filters the server ignores are not shown: Category and Value Type on User Purchase Certain Brand, Value Mode on
  GWP Order, Stores on Cart Product Log - Delete, and the Product field legacy never displayed.
- GWP Order's Stores filter now applies. Legacy showed it for offline store platforms but dropped it before sending;
  v3 sends the stores' Mongo ids as `store`, which the query compares with the order's store.
- Search Report's Period Type shows only with File Type Per Period (the server ignores it otherwise) and offers
  Daily, Monthly and Yearly (the values the server accepts).
- Export opens the shared export dialog (email, file name) before queuing. Legacy queued at once to the user's email.
- Missing required filters are shown on their fields when Export is pressed. Legacy showed a toast.
- No developer query preview (legacy `showQuery`).
