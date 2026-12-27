// Small platform helpers shared by the analytics pages.
import type { AxiosRequestConfig } from 'axios';
import { QueryPreviewUnsupportedError, rejectQueryPreview, type HttpClient } from '@/platform/http';
import { checkFreshAccess } from '@/platform/rbac';
import { sameQuery } from '@/platform/url';

describe('sameQuery', () => {
  it('compares keys and values, in any key order', () => {
    expect(sameQuery({ a: '1', b: '2' }, { b: '2', a: '1' })).toBe(true);
    expect(sameQuery({ a: '1' }, { a: '1', b: '2' })).toBe(false);
    expect(sameQuery({ a: ['1', '2'] }, { a: ['1', '2'] })).toBe(true);
    expect(sameQuery({ a: ['1'] }, { a: '1' })).toBe(false);
  });
});

describe('rejectQueryPreview', () => {
  it('turns SQL text into an explicit error and lets data through', () => {
    expect(() => {
      rejectQueryPreview('SELECT 1');
    }).toThrow(QueryPreviewUnsupportedError);
    expect(() => {
      rejectQueryPreview({ data: [] });
    }).not.toThrow();
  });
});

describe('checkFreshAccess', () => {
  const http = (answer: () => Promise<unknown>, calls: AxiosRequestConfig[] = []) =>
    ({
      get: (url: string, config: AxiosRequestConfig) => {
        calls.push({ ...config, url });
        return answer();
      },
    }) as unknown as HttpClient;

  it('asks the server every time; only success: true allows', async () => {
    const calls: AxiosRequestConfig[] = [];
    expect(
      await checkFreshAccess(
        http(() => Promise.resolve({ data: { success: true } }), calls),
        'soco.x',
      ),
    ).toBe(true);
    expect(calls[0]).toMatchObject({
      url: '/v2/check-permission',
      params: { permission: 'soco.x', action: 'export-data' },
    });
    expect(
      await checkFreshAccess(
        http(() => Promise.resolve({ data: { success: 'true' } })),
        'soco.x',
      ),
    ).toBe(false);
    expect(
      await checkFreshAccess(
        http(() => Promise.reject(new Error('down'))),
        'soco.x',
        'import-data',
      ),
    ).toBe(false);
  });
});
