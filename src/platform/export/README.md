# platform/export

One export mechanism; each menu picks its strategy in an `ExportPlan` (`plan.ts`). **The default is `server`**,
the legacy flow (`store/modal-download-csv`): a menu uses `client` only when its legacy page built the file in
the browser.

| Strategy | What happens                                                                                                                                                                                                                             | Use when                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `client` | Direct frontend export: the rows already loaded become a CSV (`csv.ts`) or Excel file (`xlsx.ts`, write-excel-file, loaded on demand). No request.                                                                                       | The page loads all its data (load-all) and the file is small enough. |
| `server` | Backend background export (`server.ts`): the page's list endpoint with `is_export_csv`/`is_export_excel`, `send_to_worker`, `send_to_email`, `fname`. The worker uploads to S3 and emails; the app waits (`poll.ts`) and saves the file. | Large or complex exports, or exports only the backend can build.     |
| `auto`   | `client` while every row is loaded and within `DEFAULT_CLIENT_MAX_ROWS` (CSV 100,000, Excel 20,000; per-menu `maxRows`), else `server` (if the worker writes that format).                                                               | Load-all pages that may grow past the browser limit.                 |

Pages declare the plan and show `ExportDialog` (`app/export`). The store (`app/export/store.ts`) runs both
strategies: fresh permission check (`/v2/check-permission`, never cached), `pre_download_csv` user log (legacy
audit, now for both strategies), then the file or the job. Background jobs show in the shell's export tray.

Safety: browser-built files are sanitised against formula injection (`sanitize.ts`, P4-EXP-01); Excel cells
are typed (String/Number), never formulas. Files built by the backend workers are a backend residual risk.

Waiting for a background file: a 1-byte ranged request (full GET if blocked), backing off 3 → 5 → 10 → 15 s,
paused while the tab is hidden, stopped at 15 minutes or the link's expiry (the email still arrives),
stopped when the card is closed, resumed after a reload (this tab's sessionStorage).

| Menu                    | Strategy                                   | Formats | Legacy request kept                               |
| ----------------------- | ------------------------------------------ | ------- | ------------------------------------------------- |
| B2C Product Wishlist    | `server` (worker `v2-b2c-productwishlist`) | CSV     | searched filters, `skip=0`, `limit=10`            |
| SOCO Product            | `server` (worker `v2-soco-product-tags`)   | CSV     | searched filters, table sort, no `skip`/`limit`   |
| Sinclair Footfall       | `server` (worker `v2-sinclair-footfall`)   | CSV     | filters, both blocks' sorts, `skip=0`, `limit=10` |
| Same Store Sales Growth | `server` (worker, `is_export_excel`)       | Excel   | searched filters, `skip=0`, `limit=10`            |
| Contribution Dashboard  | `client` (legacy `tableExportCsv`)         | CSV     | none: no worker exists for it                     |
