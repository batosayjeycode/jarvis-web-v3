// General Config > Permission feature (P4-PAGE-07): the User and User Role tabs; User Logs and Password Policy
// Config still open in the current Jarvis. The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const permissionView = (): Promise<RouteComponent> => import('./views/PermissionPage.vue');
