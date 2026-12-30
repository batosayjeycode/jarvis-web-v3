// All Sociolla > Search Report feature (P3-PAGE-07). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const searchReportView = (): Promise<RouteComponent> => import('./views/SearchReportPage.vue');
