import { createApp } from 'vue';
import { installErrorHandling } from '@/app/errors';

describe('app error handling', () => {
  function setup() {
    const app = createApp({ render: () => null });
    const store = new Map<string, string>();
    const calls = { reload: 0, toasts: [] as string[], reports: [] as unknown[] };
    installErrorHandling(app, {
      toastError: (m) => calls.toasts.push(m),
      report: (e) => calls.reports.push(e),
      reload: () => calls.reload++,
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    });
    return { app, calls };
  }

  it('uncaught component errors go to the reporting hook', () => {
    const { app, calls } = setup();
    const error = new Error('x');
    app.config.errorHandler?.(error, null, 'render');
    expect(calls.reports).toEqual([error]);
  });

  it('a stale chunk reloads once per tab, then tells the user', () => {
    const { calls } = setup();
    const fire = () => {
      const event = new Event('vite:preloadError', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(fire()).toBe(true);
    expect(calls.reload).toBe(1);
    fire();
    expect(calls.reload).toBe(1);
    expect(calls.toasts).toEqual(['A new version of Jarvis is available. Reload the page to continue.']);
  });
});
