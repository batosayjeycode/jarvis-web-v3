// Rows held in memory (ADR-015): one complete dataset, sorted and paged in memory by
// useClientDataset, shown with UiDataTable + UiPagination. No sort or page change can fetch.
import { h, shallowRef } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { UiDataTable, UiLoadProgress, UiPagination, type DataColumn, type DataSort } from '@/ui/primitives';
import { useClientDataset } from '@/platform/data';

const meta = { title: 'Patterns/Client dataset' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

interface Row {
  id: string;
  sku: string;
  brand: string;
  qty: number;
}
const BRANDS = ['Wardah', 'Emina', 'Somethinc', 'Avoskin', 'Skintific', 'Make Over'];
const ROWS: Row[] = Array.from({ length: 1234 }, (_, i) => ({
  id: String(i + 1),
  sku: `SKU-${String(i + 1).padStart(5, '0')}`,
  brand: BRANDS[i % BRANDS.length] ?? '',
  qty: (i * 7919) % 1000,
}));
const COLUMNS: DataColumn[] = [
  { key: 'sku', label: 'SKU', sortable: true },
  { key: 'brand', label: 'Brand', sortable: true },
  { key: 'qty', label: 'Quantity', sortable: true, align: 'end' },
];

export const AllRowsInMemory: Story = {
  render: () => ({
    setup() {
      const table = useClientDataset(shallowRef<readonly Row[]>(ROWS));
      return () =>
        h('div', [
          h(UiDataTable<Row>, {
            columns: COLUMNS,
            rows: table.visibleRows.value,
            caption: 'Stock by SKU',
            sort: table.sort.value,
            'onUpdate:sort': (v: DataSort | null) => {
              table.setSort(v);
            },
          }),
          h(UiPagination, {
            total: table.total.value,
            page: table.page.value,
            pageSize: table.pageSize.value,
            'onUpdate:page': table.setPage,
            'onUpdate:pageSize': table.setPageSize,
          }),
        ]);
    },
  }),
};

/** Hybrid loading in progress: the rest arrives in chunks; Cancel returns to the initial state. */
export const ChunkedLoadInProgress: Story = {
  render: () => () => h(UiLoadProgress, { loaded: 15_000, total: 42_000 }),
};
