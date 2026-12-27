// The Product Wishlist search form and table with local data, so axe (contrast included) and the keyboard walk
// cover them in a real browser. Same composition as the page, without the API.
import { h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useClientDataset } from '@/platform/data';
import { UiDataTable, UiHighlight, UiPagination, type DataColumn, type DataSort } from '@/ui/primitives';
import ProductWishlistFilters from '../components/ProductWishlistFilters.vue';
import { parseRow } from '../api/wishlist';
import type { WishlistFilters } from '../model/filters';
import { cellText, columns, highlightTerms, sortValue, type WishlistRow } from '../model/rows';

const APPLIED: WishlistFilters = { start: '2026-11-01', end: '2026-11-02', keyword: 'serum' };

const meta = {
  title: 'Features/Product Wishlist',
  component: ProductWishlistFilters,
  args: {
    modelValue: APPLIED,
    timeZone: 'Asia/Jakarta',
    searching: false,
    canExport: true,
    exporting: false,
    hasResults: true,
  },
} satisfies Meta<typeof ProductWishlistFilters>;
export default meta;
type Story = StoryObj<typeof meta>;

const ROWS: WishlistRow[] = Array.from({ length: 23 }, (_, i) =>
  parseRow({
    reference: i % 7 === 0 ? '' : `SOC-${String(1000 + i)}`,
    product_name:
      i % 3 === 0 ? `Brightening Serum No. ${String(i + 1)} with a long product name` : `Serum ${String(i)}`,
    product_attribute: i % 2 ? '30 ml' : `Shade 0${String(i % 5)}`,
    brand: i % 4 ? 'Brand Alpha' : 'Brand Beta',
    total_wishlist: String(400 - i * 13),
  }),
);

export const Results: Story = {
  render: () => ({
    setup() {
      const filters = ref<WishlistFilters>(APPLIED);
      const data = ref<WishlistRow[] | undefined>(ROWS);
      const table = useClientDataset<WishlistRow>(data, { valueFor: sortValue });
      return () =>
        h('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr);gap:16px' }, [
          h(ProductWishlistFilters, {
            modelValue: filters.value,
            'onUpdate:modelValue': (v: WishlistFilters) => (filters.value = v),
            timeZone: 'Asia/Jakarta',
            searching: false,
            canExport: true,
            exporting: false,
            hasResults: true,
          }),
          h(
            UiDataTable<WishlistRow>,
            {
              columns: columns(),
              rows: table.visibleRows.value,
              caption: 'Wishlisted products',
              cellText: (row: WishlistRow, c: DataColumn) => cellText(row, c.key),
              sort: table.sort.value,
              'onUpdate:sort': (v: DataSort | null) => {
                table.setSort(v);
              },
            },
            { cell: ({ text }: { text: string }) => h(UiHighlight, { text, query: highlightTerms(APPLIED) }) },
          ),
          h(UiPagination, {
            page: table.page.value,
            'onUpdate:page': (v: number) => {
              table.setPage(v);
            },
            pageSize: table.pageSize.value,
            'onUpdate:pageSize': (v: number) => {
              table.setPageSize(v);
            },
            total: table.total.value,
          }),
        ]);
    },
  }),
};
