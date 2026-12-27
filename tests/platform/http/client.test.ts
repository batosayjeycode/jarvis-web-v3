import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { createHttpClient, type HttpClientDeps } from '@/platform/http';

function setup(respond: (config: InternalAxiosRequestConfig) => { status: number; data: unknown }) {
  const seen: InternalAxiosRequestConfig[] = [];
  const deps = {
    getContext: () => ({ token: 't0k', activeCountry: 'vn', href: 'https://jarvis.example.test/page' }),
    onUnauthorized: vi.fn(),
    onTimeoutDialog: vi.fn(),
    toastError: vi.fn(),
    isOnline: () => ({ navigatorOnline: true, appOnline: true }),
  } satisfies HttpClientDeps;
  const client = createHttpClient(deps);
  const adapter: AxiosAdapter = (config) => {
    seen.push(config);
    const { status, data } = respond(config);
    const response = { status, data, statusText: String(status), headers: {}, config };
    if (status >= 400) {
      return Promise.reject(
        Object.assign(new Error(`Request failed with status code ${status}`), { response, config, isAxiosError: true }),
      );
    }
    return Promise.resolve(response);
  };
  client.defaults.adapter = adapter;
  return { client, deps, seen };
}

describe('http client wiring', () => {
  it('applies the request rules and sends credentials', async () => {
    const { client, seen } = setup(() => ({ status: 200, data: { ok: true } }));
    const response = await client.post('https://api.jarvis.test/v2/x', { a: 1 });
    expect(response.data).toEqual({ ok: true }); // not unwrapped
    const sent = seen[0];
    expect(sent?.withCredentials).toBe(true);
    expect(sent?.headers.get('Authorization')).toBe('Bearer t0k');
    expect(sent?.params).toEqual({ country_code: 'vn' });
    expect(JSON.parse(String(sent?.data))).toEqual({
      a: 1,
      url_track: 'https://jarvis.example.test/page',
      country_code: 'vn',
    });
    expect(sent?.timeout).toBe(600_000);
  });

  it('401 calls onUnauthorized and rejects', async () => {
    const { client, deps } = setup(() => ({ status: 401, data: {} }));
    await expect(client.get('https://api.jarvis.test/v2/x')).rejects.toThrow();
    expect(deps.onUnauthorized).toHaveBeenCalledOnce();
    expect(deps.toastError).not.toHaveBeenCalled();
  });

  it('5xx with a retry action opens the timeout dialog and toasts the server message', async () => {
    const { client, deps } = setup(() => ({ status: 504, data: { message: 'Gateway Timeout' } }));
    await expect(client.get('https://api.jarvis.test/v2/x?has-retry-action-error=getData')).rejects.toThrow();
    expect(deps.onTimeoutDialog).toHaveBeenCalledWith({ open: true, action: 'getData' });
    expect(deps.toastError).toHaveBeenCalledWith('Gateway Timeout');
  });

  it('silent requests skip the toast', async () => {
    const { client, deps } = setup(() => ({ status: 403, data: { message: 'Forbidden for you' } }));
    await expect(client.get('https://api.jarvis.test/v2/x', { silent: true })).rejects.toThrow();
    expect(deps.toastError).not.toHaveBeenCalled();
  });

  it('passes AbortSignal through', async () => {
    const { client, seen } = setup(() => ({ status: 200, data: {} }));
    const controller = new AbortController();
    await client.get('https://api.jarvis.test/v2/x', { signal: controller.signal });
    expect(seen[0]?.signal).toBe(controller.signal);
  });
});
