// General Config > User Role Permission Menu feature (P4-PAGE-07, the "Config Permission" page). The route
// loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const rolePermissionMenuView = (): Promise<RouteComponent> => import('./views/RolePermissionMenuPage.vue');
