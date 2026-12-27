import { createRouter, createWebHistory, type Router } from 'vue-router';
import { buildRoutes } from './routes';

export function createAppRouter(): Router {
  return createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: buildRoutes(),
  });
}
