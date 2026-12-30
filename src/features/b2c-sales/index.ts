// B2C Sociolla › Sales feature (P3-PAGE-10). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const b2cSalesView = (): Promise<RouteComponent> => import('./views/B2CSalesPage.vue');
