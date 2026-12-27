// Sinclair Footfall feature (P3-PAGE-06). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const sinclairFootfallView = (): Promise<RouteComponent> => import('./views/SinclairFootfallPage.vue');
