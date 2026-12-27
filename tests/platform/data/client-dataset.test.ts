// ADR-015: rows held in memory are sorted, paged and resized locally (the in-memory engine of the progressive table).
import { defineComponent, nextTick } from 'vue';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createAppQueryClient } from '@/platform/query/client';
import { useSearchQuery } from '@/platform/query/search';
import { compareValues, pageCountOf, sortClientRows, useClientDataset, type ClientDataset } from '@/platform/data';
import { must } from '../../helpers/must';

enableAutoUnmount(afterEach);

interface Row {
  id: string;
  name: string | null;
  qty: number;
}
const makeRows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i),
    name: i % 10 === 0 ? null : `Item ${n - i}`,
    qty: (i * 7919) % 1000,
  }));

function setup(dataset: Row[]) {
  let fetches = 0;
  let api: { table: ClientDataset<Row>; submit: () => Promise<void> } | undefined;
  const Host = defineComponent({
    setup() {
      const search = useSearchQuery<string, Row[]>({
        key: (p) => ['test-dataset', p],
        fetch: () => {
          fetches += 1;
          return Promise.resolve(dataset);
        },
      });
      api = { table: useClientDataset(search.data), submit: () => search.submit('all') };
      return () => null;
    },
  });
  mount(Host, { global: { plugins: [[VueQueryPlugin, { queryClient: createAppQueryClient() }]] } });
  return { ...must(api), fetches: () => fetches };
}

describe('compareValues and sortClientRows', () => {
  it('numbers by value, text in natural order, empty values last in both directions, stable', () => {
    expect(compareValues(2, 10)).toBeLessThan(0);
    expect(compareValues('Item 2', 'item 10')).toBeLessThan(0);
    const rows = [
      { id: 'a', v: 'b' },
      { id: 'b', v: null },
      { id: 'c', v: 'a' },
      { id: 'd', v: 'a' },
    ];
    expect(sortClientRows(rows, { key: 'v', direction: 'asc' }).map((r) => r.id)).toEqual(['c', 'd', 'a', 'b']);
    expect(sortClientRows(rows, { key: 'v', direction: 'desc' }).map((r) => r.id)).toEqual(['a', 'c', 'd', 'b']);
    expect(sortClientRows(rows, null)).not.toBe(rows);
  });

  it('page count is at least 1', () => {
    expect(pageCountOf(0, 10)).toBe(1);
    expect(pageCountOf(101, 10)).toBe(11);
  });
});

describe('useClientDataset with useSearchQuery (rows held in memory)', () => {
  it('loads once on Search; sort, every page operation and page size never fetch again', async () => {
    const { table, submit, fetches } = setup(makeRows(1234));
    expect(fetches()).toBe(0);
    await submit();
    await flushPromises();
    expect(fetches()).toBe(1);
    expect(table.total.value).toBe(1234);
    expect(table.pageCount.value).toBe(124);
    expect(table.visibleRows.value.map((r) => r.id)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

    table.setPage(2);
    expect(must(table.visibleRows.value[0]).id).toBe('10');
    table.setPage(124);
    expect(table.visibleRows.value).toHaveLength(4);
    table.setPage(999);
    expect(table.page.value).toBe(124);
    table.setPage(0);
    expect(table.page.value).toBe(1);

    table.setPageSize(100);
    expect(table.pageCount.value).toBe(13);
    expect(table.visibleRows.value).toHaveLength(100);
    table.setPageSize(0);
    expect(table.pageSize.value).toBe(100);

    table.setPage(5);
    table.setSort({ key: 'qty', direction: 'desc' });
    expect(table.page.value).toBe(1);
    const qtys = table.sortedRows.value.map((r) => r.qty);
    expect(qtys).toEqual([...qtys].sort((a, b) => b - a));
    table.setSort({ key: 'name', direction: 'asc' });
    expect(table.sortedRows.value.at(-1)?.name).toBeNull();

    await nextTick();
    expect(fetches()).toBe(1);
  });

  it('a new Search returns to page 1 and replaces the dataset', async () => {
    const { table, submit, fetches } = setup(makeRows(50));
    await submit();
    await flushPromises();
    table.setPage(3);
    await submit();
    await flushPromises();
    expect(fetches()).toBe(2);
    expect(table.page.value).toBe(1);
  });

  it('resetView: no sort, the initial page size, page 1 (Reset), without fetching', async () => {
    const { table, submit, fetches } = setup(makeRows(500));
    await submit();
    await flushPromises();
    table.setSort({ key: 'qty', direction: 'desc' });
    table.setPageSize(25);
    table.setPage(4);
    table.resetView();
    expect(table.sort.value).toBeNull();
    expect(table.pageSize.value).toBe(10);
    expect(table.page.value).toBe(1);
    expect(fetches()).toBe(1);
  });

  it('holds and sorts a large dataset entirely in memory (200,000 rows)', async () => {
    const { table, submit } = setup(makeRows(200_000));
    await submit();
    await flushPromises();
    table.setSort({ key: 'qty', direction: 'asc' });
    table.setPageSize(100);
    table.setPage(2000);
    expect(table.total.value).toBe(200_000);
    expect(table.visibleRows.value).toHaveLength(100);
    expect(table.page.value).toBe(2000);
  });
});
