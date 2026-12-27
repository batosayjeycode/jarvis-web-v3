import type { RouteComponent } from 'vue-router';

export { default as LoginPage } from './views/LoginPage.vue';
export const changePasswordView = (): Promise<RouteComponent> => import('./views/ChangePasswordPage.vue');
