import { applyTheme } from './ui/tokens/themes';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import App from './app/App.vue';
import { createAppRouter } from './app/router';
import { installGuards } from './app/router/guards';
import { installErrorHandling } from './app/errors';
import { useSessionStore } from './app/session';
import { ConfigError, getConfig } from './platform/config';
import { createAppQueryClient } from './platform/query/client';

function bootstrap(): void {
  // Mock code is reachable only behind the compile-time flag, so production builds drop it (P2-MOCK).
  if (import.meta.env.VITE_API_MODE === 'mock') {
    // P2-MOCK-01 makes bootstrap async and awaits: (await import('./mocks/browser')).startMocks()
  }

  applyTheme();
  const config = getConfig();
  const app = createApp(App);
  const pinia = createPinia();
  const queryClient = createAppQueryClient();
  const router = createAppRouter();
  app.use(pinia);
  app.use(VueQueryPlugin, { queryClient });

  const session = useSessionStore(pinia);
  session.init({ config, router, queryClient });
  installGuards(router, session);
  installErrorHandling(app, { toastError: session.toastError, dev: import.meta.env.DEV });
  void session.boot();

  app.use(router);
  app.mount('#app');
}

/** A broken deployment config shows what is wrong instead of a blank page (text only, no HTML). */
function showConfigError(error: ConfigError): void {
  const root = document.getElementById('app');
  if (!root) return;
  const box = document.createElement('main');
  box.setAttribute('role', 'alert');
  box.style.cssText =
    'max-width:720px;margin:48px auto;padding:0 16px;font:14px/1.5 system-ui,-apple-system,Roboto,"Noto Sans",sans-serif';
  const title = document.createElement('h1');
  title.textContent = 'Jarvis cannot start: configuration error';
  title.style.fontSize = '20px';
  const details = document.createElement('pre');
  details.textContent = error.message;
  details.style.whiteSpace = 'pre-wrap';
  box.append(title, details);
  root.replaceChildren(box);
}

try {
  bootstrap();
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  showConfigError(error);
  console.error(error);
}
