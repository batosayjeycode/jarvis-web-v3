# General Config › Permission (P4-PAGE-07)

Legacy: `frontend/src/view/general-config/permission.vue`, route `GcPermission` (`/general-config/permission`). One
tab per section, each shown only with `read` on its key. The tab is legacy's `section` URL key (none for User).

| Tab                    | `section`                | Permission key                                 | In v3   |
| ---------------------- | ------------------------ | ---------------------------------------------- | ------- |
| User                   | (none)                   | `general-config.users`                         | Rebuilt |
| User Role              | `user-role`              | `general-config.user-roles`                    | Rebuilt |
| User Logs              | `user-logs`              | `general-config.user-logs`                     | Rebuilt |
| Password Policy Config | `password-policy-config` | `general-config.password-policy-configuration` | Rebuilt |

Header (legacy rules): **Config Permission** opens `user-role-permission-menu` with the tab's `menu_name` and needs
`general-config.user-roles` `read`. **Add New** opens the legacy create page on User and User Role and needs
`general-config.user-roles` `write`.

## Data

| What        | Endpoint                                 | Notes                                                                                                                                                                                                                                                  |
| ----------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Users       | `GET /users`, `GET /users/count`         | `filter` (JSON), legacy `fields`, `sort`, `skip`, `limit`. The API allows at most 100 rows a request: Search loads the first 100 and the count; more load as needed. `sort` is the column then `_id` (e.g. `-user_name,-_id`), `_id` alone by default. |
| Roles       | `GET /user-roles`                        | `filter`, `is_not_pipeline=true` (as legacy), `skip`, `limit`. At most 700 a request, so Search asks in chunks of 500 until one comes back short.                                                                                                      |
| Copy As     | `POST /user-roles/copy`                  | `{ role_name, ref_role_id }`. The new role gets the reference role's permissions and no users.                                                                                                                                                         |
| Delete      | `DELETE /user-roles/:id`                 | Only for a role with `total_user_applied` 0 (legacy rule; the button is disabled otherwise).                                                                                                                                                           |
| CSV (both)  | `GET /users`, `GET /user-roles`          | Background export (shared export dialog) with the searched `filter`. Re-checks `read` (legacy showed CSV with `read`).                                                                                                                                 |
| Logs        | `GET /user-logs`, `GET /user-logs/count` | `filter`, `sort`, `skip`, `limit` (at most 100: the route uses jarvis-api's fallback cap). Newest first by default (`-created_at,-_id`); a column sort is the column then `_id`.                                                                       |
| Logs CSV    | `GET /user-logs`                         | Background export with the searched `filter` and `sort=-created_at`. Needs `export-data` on `general-config.user-logs` (the API checks it too).                                                                                                        |
| Policy      | `GET /password-policy-configs`           | `{ data: { data: [{ id, key, value }] } }`, by id. Loaded on opening the tab (legacy did too; there are no filters).                                                                                                                                   |
| Policy edit | `PUT /password-policy-configs/:id`       | `{ key, value }`; needs `update`. The API matches id and key, refuses an empty or negative value and clears the login policy cache. The saved row replaces the old one without reloading.                                                              |

Filters keep legacy's URL keys (`user_name`, `is_active`, `created_at_date_from`, …), so a legacy link opens with the
same filters. Text matches any part, case ignored; IDs and user counts match exactly; Active / Inactive; Created At
is a day range in the country's time zone.

User Logs (legacy rules): the Timestamp range (date and time, country time zone; picked in the shared period picker with a start and an end
time, whose presets cover whole days) is required and starts at this
month's first day 00:00 → today 23:59. CSV Download Size needs a download Action; `<N` / `>N` are smaller / larger
than N KB, a plain number is exact. Download sizes link to the file when one was recorded; URLs link for `url_track`
and `pre_download_csv`; every row is one line: URL Accessed shows the page path only, and the chevron
before the path opens the row's details under it (Expand all / Collapse all act on the page) (the full URL with Copy URL / Open page, and the payload
parameters).

## Deviations from legacy (for product-owner approval)

1. **Lists load only on Search** (ADR-014). Legacy loaded the first page of the tab on open. A link with filters
   fills the form only.
2. **Paging and sorting follow ADR-015.** Users load 100 at a time as pages need them; a sort asks the API for the
   first 100 in that order (one request) and never downloads every user. Roles all load on Search, so their paging
   and sorting run in memory. Legacy's `sort`, `skip` and `limit` URL
   keys are ignored.
3. **Filters sit above the table** in a form (main fields first, the rest under "More filters"), not in a search box
   above each column. The values and URL keys are the same.
4. **Copy As needs `write`** on `general-config.user-roles`, which is what the API requires. Legacy showed the button
   to everyone and the API refused it.
5. **Delete asks in a dialog** and says why it is disabled for a role in use. After Copy As or Delete the list
   changes in place (the new role at the top, the deleted one gone) without reloading.
6. **Password Policy rules are explained.** Legacy listed the raw key and value; v3 shows a plain name (the key
   under it), the value, and what it does (e.g. "Users must change their password when it is more than 90 days
   old."; `last_password_not_allowed` 0 is "No previous password can be used again.", as jarvis-api treats it).
   Edit opens a dialog on the tab instead of a separate page, with the meaning of the typed value under the input.
   The legacy list and edit URLs (`/general-config/password-policy-configuration[/update]`) open this tab; an edit
   link opens that rule's dialog.
   v3 accepts whole numbers only, and at least 1 for Minimum length and Password expiry (the API accepts any
   non-negative value; an expiry of 0 would make users change their password every day).
7. **User Logs has no charts or download success rate.** Legacy showed "URL Access Statistics" (drawn from the 10
   rows on the current page) and a CSV download success-rate pie with its own period picker; both are left out on
   request. Legacy's hidden "User Logs Chart" section is not shown either.
8. **User Logs Action is a choice** of the five stored values, matched exactly. Legacy matched any part of a typed
   text, or exactly with `action=<value>`; a legacy link's Action is mapped onto the choice when it names one action.
9. **Timestamp To includes its whole minute** (…:59.999). Legacy ended at second 0 of that minute.
10. **No Payload column; URL Accessed shows the path.** Legacy showed the full URL and every parameter in two
    columns, so rows grew several lines tall. The full URL and the parameters are in each row's details instead,
    and the size column is titled "CSV Size (KB)" (legacy "CSV Download Size (KB)") so the table fits a laptop.
11. Edit, Permission and Add New open the legacy pages (`/general-config/user/update`, `/general-config/user-role/…`),
    which are not rebuilt yet.
