// Contribution Dashboard feature (P3-PAGE-06). The route loads the page lazily.
import type { RouteComponent } from 'vue-router';

export const contributionDashboardView = (): Promise<RouteComponent> => import('./views/ContributionDashboardPage.vue');
