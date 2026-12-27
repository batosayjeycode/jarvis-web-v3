// The SOCO Product search form and table (pinned columns, highlights) with local data, so axe (contrast
// included) and the keyboard walk cover them in a real browser. Same composition as the page, without the API.
import { h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useClientDataset } from '@/platform/data';
import {
  UiButton,
  UiButtonGroup,
  UiDataTable,
  UiHighlight,
  UiPagination,
  type DataColumn,
  type DataSort,
} from '@/ui/primitives';
import SocoProductFilters from '../components/SocoProductFilters.vue';
import { parseRow } from '../api/soco-product';
import { activeInOptions, type SocoFilters } from '../model/filters';
import { cellText, columns, highlightTerms, sortValue, type SocoRow } from '../model/rows';

const APPLIED: SocoFilters = {
  keywords: ['serum'],
  filterBy: 'concern',
  keywordFilter: ['acne'],
  activeIn: ['sociolla', 'lilla'],
};

const meta = {
  title: 'Features/SOCO Product',
  component: SocoProductFilters,
  args: {
    modelValue: APPLIED,
    activeInOptions: activeInOptions('id'),
    searching: false,
    canExport: true,
    exporting: false,
    hasResults: true,
  },
} satisfies Meta<typeof SocoProductFilters>;
export default meta;
type Story = StoryObj<typeof meta>;

const ROWS: SocoRow[] = Array.from({ length: 23 }, (_, i) =>
  parseRow({
    id: 5000 + i,
    id_product_attribute: `a${String(i)}`,
    reference: `SOC-${String(1000 + i)}`,
    ean13: `899${String(7000000000 + i)}`,
    product_name:
      i % 3 === 0 ? `Brightening Serum No. ${String(i + 1)} with a long product name` : `Daily Toner ${String(i + 1)}`,
    product_attribute: i % 2 ? '30 ml' : 'Shade 0' + String(i % 5),
    brand: i % 4 ? 'Brand Alpha' : 'Brand Beta',
    product_classification: 'Main',
    sellable_in_sociolla: i % 5 !== 0,
    sellable_in_lilla: i % 2 === 0,
    sellable_in_offline_store: true,
    enabled_in_review: i % 3 !== 1,
    enabled_in_event_microsite: false,
    total_review: 17 * i,
    registered_date: `2024-0${String(1 + (i % 9))}-1${String(i % 9)}T08:30:00.000Z`,
    category_default: 'Skincare',
    tree_categories: 'Skincare > Serum & Essence',
    level_1_category: 'Skincare',
    concern: i % 2 ? 'Acne, Dullness' : 'Dryness',
  }),
);

function page(initialFrozen: boolean) {
  return {
    setup() {
      const filters = ref<SocoFilters>(APPLIED);
      const frozen = ref(initialFrozen);
      const data = ref<SocoRow[] | undefined>(ROWS);
      const table = useClientDataset<SocoRow>(data, { valueFor: sortValue });
      const toggle = (value: boolean, label: string) =>
        h(
          UiButton,
          {
            size: 'sm',
            variant: frozen.value === value ? 'primary' : 'default',
            'aria-pressed': frozen.value === value,
            onClick: () => (frozen.value = value),
          },
          () => label,
        );
      return () =>
        h('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr);gap:16px' }, [
          h(SocoProductFilters, {
            modelValue: filters.value,
            'onUpdate:modelValue': (v: SocoFilters) => (filters.value = v),
            activeInOptions: activeInOptions('id'),
            searching: false,
            canExport: true,
            exporting: false,
            hasResults: true,
          }),
          h(UiButtonGroup, { label: 'Pinned columns' }, () => [toggle(true, 'Freeze'), toggle(false, 'Unfreeze')]),
          h(
            UiDataTable<SocoRow>,
            {
              columns: columns(frozen.value),
              rows: table.visibleRows.value,
              caption: 'SOCO products',
              cellText: (row: SocoRow, c: DataColumn) => cellText(row, c.key),
              sort: table.sort.value,
              'onUpdate:sort': (v: DataSort | null) => {
                table.setSort(v);
              },
            },
            {
              cell: ({ column, text }: { column: DataColumn; text: string }) =>
                h(UiHighlight, { text, query: highlightTerms(column.key, APPLIED) }),
            },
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
  };
}

export const Results: Story = { render: () => page(true) };

export const Unfrozen: Story = { render: () => page(false) };
