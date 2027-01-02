// All Sociolla > Export Report feature (P4-PAGE-03). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const exportReportView = (): Promise<RouteComponent> => import('./views/ExportReportPage.vue');
