// ADR-014: main data loads only through an explicit submit().
import { defineComponent, nextTick, ref } from 'vue';
import { flushPromises, mount, enableAutoUnmount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createAppQueryClient } from '@/platform/query/client';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import { ProgressiveDataset, type DatasetSource } from '@/platform/data';
import { must } from '../../helpers/must';

enableAutoUnmount(afterEach);

interface Deferred {
  params: string;
  signal: AbortSignal;
  resolve: (v: string) => void;
  reject: (e: unknown) => void;
}

function setup() {
  const calls: Deferred[] = [];
  const scope = ref('id');
  let api: SearchQuery<string, string> | undefined;
  const Host = defineComponent({
    setup() {
      api = useSearchQuery<string, string>({
        key: (p) => ['test', scope.value, p],
        fetch: (params, signal) =>
          new Promise<string>((resolve, reject) => {
            calls.push({ params, signal, resolve, reject });
          }),
        scope: () => scope.value,
      });
      return () => null;
    },
  });
  const wrapper = mount(Host, { global: { plugins: [[VueQueryPlugin, { queryClient: createAppQueryClient() }]] } });
  return { search: must(api), calls, scope, wrapper };
}

describe('useSearchQuery', () => {
  it('starts idle and requests nothing until submit', async () => {
    const { search, calls } = setup();
    await flushPromises();
    expect(search.status.value).toBe('idle');
    expect(search.applied.value).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('submit sets the applied search, loads, and keeps the result with it', async () => {
    const { search, calls } = setup();
    const done = search.submit('a');
    expect(search.applied.value).toBe('a');
    expect(search.isLoading.value).toBe(true);
    await flushPromises();
    must(calls[0]).resolve('result-a');
    await done;
    expect(search.status.value).toBe('success');
    expect(search.data.value).toBe('result-a');
    expect(search.updatedAt.value).not.toBeNull();
  });

  it('ignores Search while a search is running (no duplicate requests)', async () => {
    const { search, calls } = setup();
    const first = search.submit('a');
    void search.submit('a');
    void search.submit('b');
    await flushPromises();
    expect(calls).toHaveLength(1);
    must(calls[0]).resolve('x');
    await first;
    expect(search.applied.value).toBe('a');
  });

  it('every Search asks the server again, even with the same filters', async () => {
    const { search, calls } = setup();
    const first = search.submit('a');
    await flushPromises();
    must(calls[0]).resolve('x');
    await first;
    const second = search.submit('a');
    await flushPromises();
    expect(calls).toHaveLength(2);
    must(calls[1]).resolve('y');
    await second;
    expect(search.data.value).toBe('y');
  });

  it('a new search clears the old results while it loads', async () => {
    const { search, calls } = setup();
    const first = search.submit('a');
    await flushPromises();
    must(calls[0]).resolve('result-a');
    await first;
    void search.submit('b');
    expect(search.data.value).toBeUndefined();
    expect(search.applied.value).toBe('b');
  });

  it('a scope change (country, tab) aborts, drops results, and fetches nothing', async () => {
    const { search, calls, scope } = setup();
    void search.submit('a');
    await flushPromises();
    scope.value = 'vn';
    await nextTick();
    expect(must(calls[0]).signal.aborted).toBe(true);
    expect(search.status.value).toBe('idle');
    expect(search.applied.value).toBeNull();
    must(calls[0]).resolve('late');
    await flushPromises();
    expect(search.data.value).toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it('errors keep the applied search; retry re-submits it, and only after an error', async () => {
    const { search, calls } = setup();
    await search.retry();
    expect(calls).toHaveLength(0);
    const first = search.submit('a');
    await flushPromises();
    must(calls[0]).reject(new Error('boom'));
    await first;
    expect(search.status.value).toBe('error');
    expect(search.applied.value).toBe('a');
    const again = search.retry();
    await flushPromises();
    expect(must(calls[1]).params).toBe('a');
    must(calls[1]).resolve('ok');
    await again;
    expect(search.status.value).toBe('success');
  });

  it('unmounting aborts the running request', async () => {
    const { search, calls, wrapper } = setup();
    void search.submit('a');
    await flushPromises();
    wrapper.unmount();
    expect(must(calls[0]).signal.aborted).toBe(true);
  });
});

describe('useSearchQuery with progressive loading (ADR-015)', () => {
  function progressive() {
    const requests: { skip: number; limit: number; signal: AbortSignal; resolve: () => void }[] = [];
    let api: SearchQuery<string, ProgressiveDataset<{ id: number }>> | undefined;
    const source: DatasetSource<{ id: number }> = {
      range: (skip, limit, signal) =>
        new Promise((resolve) => {
          requests.push({
            skip,
            limit,
            signal,
            resolve: () => {
              resolve({
                rows: Array.from({ length: Math.min(limit, 25 - skip) }, (_, i) => ({ id: skip + i })),
                total: 25,
              });
            },
          });
        }),
    };
    const Host = defineComponent({
      setup() {
        api = useSearchQuery<string, ProgressiveDataset<{ id: number }>>({
          key: (p) => ['progressive', p],
          fetch: (_p, signal) => ProgressiveDataset.open(source, 10, null, signal),
        });
        return () => null;
      },
    });
    mount(Host, { global: { plugins: [[VueQueryPlugin, { queryClient: createAppQueryClient() }]] } });
    return { search: must(api), requests };
  }

  it('Search loads the first chunk and the total only', async () => {
    const { search, requests } = progressive();
    const done = search.submit('all');
    await flushPromises();
    must(requests[0]).resolve();
    await done;
    expect(requests.map((r) => [r.skip, r.limit])).toEqual([[0, 10]]);
    expect(search.status.value).toBe('success');
    expect(search.data.value?.total).toBe(25);
    expect(search.data.value?.loaded).toBe(10);
  });

  it('Cancel (clear) aborts the first chunk and returns to the initial state', async () => {
    const { search, requests } = progressive();
    void search.submit('all');
    await flushPromises();
    search.clear();
    expect(must(requests[0]).signal.aborted).toBe(true);
    must(requests[0]).resolve();
    await flushPromises();
    expect(search.status.value).toBe('idle');
    expect(search.data.value).toBeUndefined();
  });
});
