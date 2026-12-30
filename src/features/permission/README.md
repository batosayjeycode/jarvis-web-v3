# General Config › Permission (P4-PAGE-07)

Legacy: `frontend/src/view/general-config/permission.vue`, route `GcPermission` (`/general-config/permission`). One
tab per section, each shown only with `read` on its key. The tab is legacy's `section` URL key (none for User).

| Tab                    | `section`                | Permission key                                 | In v3                      |
| ---------------------- | ------------------------ | ---------------------------------------------- | -------------------------- |
| User                   | (none)                   | `general-config.users`                         | Rebuilt                    |
| User Role              | `user-role`              | `general-config.user-roles`                    | Rebuilt                    |
| User Logs              | `user-logs`              | `general-config.user-logs`                     | Link to the current Jarvis |
| Password Policy Config | `password-policy-config` | `general-config.password-policy-configuration` | Link to the current Jarvis |

Header (legacy rules): **Config Permission** opens `user-role-permission-menu` with the tab's `menu_name` and needs
`general-config.user-roles` `read`. **Add New** opens the legacy create page on User and User Role and needs
`general-config.user-roles` `write`.

## Data

| What       | Endpoint                         | Notes                                                                                                                                                                                                                                                  |
| ---------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Users      | `GET /users`, `GET /users/count` | `filter` (JSON), legacy `fields`, `sort`, `skip`, `limit`. The API allows at most 100 rows a request: Search loads the first 100 and the count; more load as needed. `sort` is the column then `_id` (e.g. `-user_name,-_id`), `_id` alone by default. |
| Roles      | `GET /user-roles`                | `filter`, `is_not_pipeline=true` (as legacy), `skip`, `limit`. At most 700 a request, so Search asks in chunks of 500 until one comes back short.                                                                                                      |
| Copy As    | `POST /user-roles/copy`          | `{ role_name, ref_role_id }`. The new role gets the reference role's permissions and no users.                                                                                                                                                         |
| Delete     | `DELETE /user-roles/:id`         | Only for a role with `total_user_applied` 0 (legacy rule; the button is disabled otherwise).                                                                                                                                                           |
| CSV (both) | `GET /users`, `GET /user-roles`  | Background export (shared export dialog) with the searched `filter`. Re-checks `read` (legacy showed CSV with `read`).                                                                                                                                 |

Filters keep legacy's URL keys (`user_name`, `is_active`, `created_at_date_from`, …), so a legacy link opens with the
same filters. Text matches any part, case ignored; IDs and user counts match exactly; Active / Inactive; Created At
is a day range in the country's time zone.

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
6. **User Logs and Password Policy Config are not rebuilt yet**: each tab links to the same section in the current
   Jarvis. Legacy's hidden "User Logs Chart" section is not shown (it is hidden in legacy too).
7. Edit, Permission and Add New open the legacy pages (`/general-config/user/update`, `/general-config/user-role/…`),
   which are not rebuilt yet.
