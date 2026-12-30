// SOCO Dashboard feature (P3-PAGE-03). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const socoDashboardView = (): Promise<RouteComponent> => import('./views/SocoDashboardPage.vue');
