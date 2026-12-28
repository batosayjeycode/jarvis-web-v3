import type { HttpClient } from '@/platform/http';
import { ExportLimitError, isValidEmail, startServerExport } from '@/platform/export';

function http(answer: () => Promise<unknown>) {
  const calls: { method: string; url: string; body?: unknown; config: Record<string, unknown> }[] = [];
  const client = {
    get: vi.fn((url: string, config: Record<string, unknown>) => {
      calls.push({ method: 'get', url, config });
      return answer();
    }),
    post: vi.fn((url: string, body: unknown, config: Record<string, unknown>) => {
      calls.push({ method: 'post', url, body, config });
      return answer();
    }),
  } as unknown as HttpClient;
  return { client, calls };
}
const ok = () => Promise.resolve({ data: { success: true, data: { url: 'https://s3.test/f.csv' } } });

describe('startServerExport', () => {
  it('GET: the list endpoint with the filters, the export flag and the worker fields', async () => {
    const { client, calls } = http(ok);
    const result = await startServerExport(
      client,
      { url: '/v2/wishlist', params: { start_date: '2026-11-01' } },
      { format: 'csv', fileName: ' Wishlist ', email: ' a@b.co ' },
    );
    expect(result).toEqual({ url: 'https://s3.test/f.csv' });
    expect(calls[0]).toMatchObject({
      method: 'get',
      url: '/v2/wishlist',
      config: {
        params: {
          start_date: '2026-11-01',
          is_export_csv: 1,
          fname: 'Wishlist',
          send_to_worker: true,
          send_to_email: 'a@b.co',
        },
        silent: true,
        skipCancellation: true,
      },
    });
  });

  it('POST: worker fields in the body, the flag in the query; Excel uses is_export_excel', async () => {
    const { client, calls } = http(ok);
    await startServerExport(
      client,
      { url: '/x', method: 'post', params: { a: 1 } },
      { format: 'xlsx', fileName: 'F', email: 'a@b.co' },
    );
    expect(calls[0]).toMatchObject({
      method: 'post',
      body: { a: 1, fname: 'F', send_to_worker: true, send_to_email: 'a@b.co' },
      config: { params: { is_export_excel: 1 } },
    });
  });

  it('refuses a bad email before asking (the backend would silently skip the job)', async () => {
    const { client, calls } = http(ok);
    await expect(
      startServerExport(client, { url: '/x', params: {} }, { format: 'csv', fileName: 'F', email: '' }),
    ).rejects.toThrow('Enter a valid email address.');
    expect(calls).toHaveLength(0);
    expect(isValidEmail('x@y')).toBe(false);
    expect(isValidEmail('x.y@sociolla.com')).toBe(true);
  });

  it('max_limit → ExportLimitError with the backend message; other errors keep their message', async () => {
    const limit = http(() =>
      Promise.reject(
        Object.assign(new Error('400'), { response: { data: { errorCode: 'max_limit', message: 'Too big' } } }),
      ),
    );
    const error = await startServerExport(
      limit.client,
      { url: '/x', params: {} },
      { format: 'csv', fileName: 'F', email: 'a@b.co' },
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ExportLimitError);
    expect((error as Error).message).toBe('Too big');
    const inner = http(() =>
      Promise.reject(Object.assign(new Error('500'), { response: { data: { data: { innerError: 'Worker down' } } } })),
    );
    await expect(
      startServerExport(inner.client, { url: '/x', params: {} }, { format: 'csv', fileName: 'F', email: 'a@b.co' }),
    ).rejects.toThrow('Worker down');
  });

  it('an answer without a link is an error, not silence (legacy showed nothing)', async () => {
    const { client } = http(() => Promise.resolve({ data: { success: true, data: [] } }));
    await expect(
      startServerExport(client, { url: '/x', params: {} }, { format: 'csv', fileName: 'F', email: 'a@b.co' }),
    ).rejects.toThrow('The server did not start the export');
  });
});
