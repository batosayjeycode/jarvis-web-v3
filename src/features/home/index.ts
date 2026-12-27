import type { RouteComponent } from 'vue-router';

export const homeView = (): Promise<RouteComponent> => import('./views/HomePage.vue');
