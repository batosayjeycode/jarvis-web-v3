# General Config › User Role Permission Menu (P4-PAGE-07)

The page behind every report's **Config Permission** button. Legacy:
`frontend/src/view/general-config/permission/user-role-permission-menu.vue`, route `GcUserRolePermissionMenu`
(`/general-config/user-role-permission-menu?menu_name=…`). Permission `general-config.user-roles`: `read` to open the
page and export, `write` to change permissions.

## Data

| What  | Endpoint               | Notes                                                                                                                                                                                                                                         |
| ----- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roles | `GET /user-roles`      | `filter` (JSON, legacy viewtable format), `permission[]` (the menu's keys: the API answers only those keys' objects, each with all its actions), `skip`, `limit`. The API allows at most 700 rows a request, so Search asks in chunks of 500. |
| Save  | `PUT /user-roles/bulk` | `{ data: [{ _id, role_name, role_desc, permission }] }`. The API **replaces each sent key's whole object**, so every key carries the role's stored object with only this menu's actions set to 1 / 0.                                         |
| CSV   | `GET /user-roles`      | Background export (shared export dialog): `filter` and `listMenuPermission` (JSON). The worker writes one row per user of the matching roles. Re-checks `read` (the key has no `export-data`).                                                |

`model/menu-permissions.ts` (menu_name → permission keys and actions) is generated from legacy's
`mappingPermissionMenu`. Keep it in step with legacy and with `permission.json` in jarvis-api.

URL: legacy keys (`menu_name`, `role_name`, `role_desc`, one `<key>.<action>` = `1` / `-1` per permission filter).

## Layout

Filters (role name, role description, and a collapsible "Filter by permission" with Any / Granted / Not granted per
column) → the table. Role Name and Role Description stay fixed while scrolling sideways; permission columns are
grouped under their key. The first row, "All roles on this page", ticks or clears a whole column for the page shown.
The toolbar has CSV, Check all on this page, and Save (with the number of changed roles).

## Deviations from legacy (for product-owner approval)

1. **Roles load only on Search** (ADR-014). Legacy loaded the first page on open. Opening the page, or a link with
   filters, fills the form only.
2. **Search loads every matching role; sorting and paging run in memory** (ADR-015). Legacy asked the server for
   each page and sort, so legacy's `sort`, `skip` and `limit` URL keys are ignored.
3. **Unsaved changes are protected.** Edits survive paging and sorting. Search, Reset and leaving the page ask before
   discarding them, and closing the tab warns. Legacy dropped them silently on any page change.
4. **Save sends only changed roles.** Legacy sent every role on the page, which also stamped `updated_by` and wrote
   a role log for unchanged monitored roles. After a save the grid shows the saved values without reloading.
5. **Without `write`, the checkboxes are read-only** and a note says why. Legacy let anyone tick boxes but hid Save.
6. The menu is shown by its full name (`All Sociolla Search Report`). Legacy showed only the first two words
   (`all > sociolla`). An unknown `menu_name` shows a message on the page instead of redirecting to Not Found.
7. Toggles are explicit: "Check all / Uncheck all on this page", and a tri-state checkbox per column, where legacy
   had a "Toggle Check / UnCheck All" button for each.
