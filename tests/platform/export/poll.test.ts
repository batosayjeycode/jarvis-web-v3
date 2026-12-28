import {
  fetchFile,
  formatOfLink,
  linkExpiry,
  MAX_WAIT_MS,
  pollDelay,
  probeFile,
  waitDeadline,
} from '@/platform/export';

describe('waiting for a background file', () => {
  it('backs off 3 → 5 → 10 → 15 s and stays at 15 s', () => {
    expect([0, 1, 2, 3, 4, 50].map(pollDelay)).toEqual([3000, 5000, 10_000, 15_000, 15_000, 15_000]);
  });

  it('reads the expiry of SigV4 and SigV2 pre-signed links', () => {
    expect(linkExpiry('https://s3.test/a.csv?X-Amz-Date=20261228T010000Z&X-Amz-Expires=600')).toBe(
      Date.UTC(2026, 11, 28, 1, 10, 0),
    );
    expect(linkExpiry('https://s3.test/a.csv?Expires=1800000000')).toBe(1_800_000_000_000);
    expect(linkExpiry('https://cdn.test/a.csv')).toBeNull();
    expect(linkExpiry('not a url')).toBeNull();
  });

  it('stops at 15 minutes or the link expiry, whichever is first', () => {
    const start = Date.UTC(2026, 11, 28, 1, 0, 0);
    expect(waitDeadline('https://cdn.test/a.csv', start)).toBe(start + MAX_WAIT_MS);
    expect(waitDeadline('https://s3.test/a.csv?X-Amz-Date=20261228T010000Z&X-Amz-Expires=300', start)).toBe(
      start + 300_000,
    );
  });

  it('a 1-byte range: 206 = ready, 403/404 = not yet; a 200 returns the whole file', async () => {
    const calls: RequestInit[] = [];
    const answer = (status: number, body: string | null = null) =>
      vi.fn((_: string, init?: RequestInit) => {
        calls.push(init ?? {});
        return Promise.resolve(new Response(body, { status }));
      });
    expect(await probeFile('u', answer(404))).toEqual({ ready: false });
    expect(await probeFile('u', answer(403))).toEqual({ ready: false });
    expect(await probeFile('u', answer(206, 'x'))).toEqual({ ready: true, blob: null });
    const full = await probeFile('u', answer(200, 'whole'));
    expect(full.ready && (await full.blob?.text())).toBe('whole');
    expect(new Headers(calls[0]?.headers).get('Range')).toBe('bytes=0-0');
    expect(calls[0]?.credentials).toBe('omit');
  });

  it('falls back to the legacy full GET when the ranged request is blocked', async () => {
    const fetchFn = vi
      .fn<(url: string, init?: RequestInit) => Promise<Response>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response('file', { status: 200 }));
    const result = await probeFile('u', fetchFn);
    expect(result.ready && (await result.blob?.text())).toBe('file');
    expect(new Headers(fetchFn.mock.calls[1]?.[1]?.headers).get('Range')).toBeNull();
  });

  it('fetchFile fails on an error status; the link tells the format', async () => {
    await expect(fetchFile('u', () => Promise.resolve(new Response(null, { status: 500 })))).rejects.toThrow('500');
    expect(formatOfLink('https://s3.test/x/SSSG.xlsx?X-Amz-Date=1')).toBe('xlsx');
    expect(formatOfLink('https://s3.test/x/w.csv')).toBe('csv');
  });
});
