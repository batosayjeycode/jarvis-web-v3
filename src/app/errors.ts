// App-wide error handling (roadmap P1-SHELL-06): uncaught component errors and stale chunks.
import type { App } from 'vue';
import { tabStorage } from '@/platform/auth';

const RELOAD_FLAG = 'jv-chunk-reload';

export interface ErrorHandlingDeps {
  toastError: (message: string) => void;
  /** Reporting hook: a no-op until a monitoring tool is adopted by ADR. */
  report?: (error: unknown, info: string) => void;
  reload?: () => void;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  dev?: boolean;
}

export function installErrorHandling(app: App, deps: ErrorHandlingDeps): void {
  const reload =
    deps.reload ??
    ((): void => {
      window.location.reload();
    });
  const storage = deps.storage ?? tabStorage;

  app.config.errorHandler = (error, _instance, info): void => {
    if (deps.dev) console.error(error, info);
    deps.report?.(error, info);
  };

  // A deploy replaced the chunk this tab was about to load: reload once per tab session, then
  // stop (a second failure means something else is wrong) and tell the user.
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    if (storage.getItem(RELOAD_FLAG)) {
      deps.toastError('A new version of Jarvis is available. Reload the page to continue.');
      return;
    }
    storage.setItem(RELOAD_FLAG, '1');
    reload();
  });
}
