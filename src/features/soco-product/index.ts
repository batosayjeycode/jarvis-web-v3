// SOCO Product feature (P3-PAGE-14). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const socoProductView = (): Promise<RouteComponent> => import('./views/SocoProductPage.vue');
