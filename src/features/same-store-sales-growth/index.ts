// Same Store Sales Growth feature (P3-PAGE-06). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const sameStoreSalesGrowthView = (): Promise<RouteComponent> => import('./views/SameStoreSalesGrowthPage.vue');
