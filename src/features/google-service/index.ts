// Google Service feature (P3-PAGE-08). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const googleServiceView = (): Promise<RouteComponent> => import('./views/GoogleServicePage.vue');
