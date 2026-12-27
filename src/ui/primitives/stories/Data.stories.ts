import { computed, h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { UiDataTable, UiFormField, UiTagsInput, type DataColumn, type DataSort } from '..';

const meta = {
  title: 'Primitives/Data',
  component: UiDataTable,
  args: { columns: [], rows: [], caption: 'Table' },
} satisfies Meta<typeof UiDataTable>;
export default meta;
type Story = StoryObj<typeof meta>;

interface Row {
  id: string;
  store: string;
  city: string;
  orders: number;
  revenue: string;
}
const COLUMNS: DataColumn[] = [
  { key: 'store', label: 'Store', sortable: true, sticky: true, width: 220 },
  { key: 'city', label: 'City', sortable: true, sticky: true, width: 140 },
  { key: 'orders', label: 'Orders', sortable: true, align: 'end' },
  { key: 'revenue', label: 'Revenue', align: 'end' },
];
const ROWS: Row[] = [
  { id: '1', store: 'Sociolla Pondok Indah', city: 'Jakarta', orders: 1204, revenue: 'Rp 182.400.000' },
  { id: '2', store: 'Sociolla Kota Kasablanka', city: 'Jakarta', orders: 980, revenue: 'Rp 151.200.000' },
  { id: '3', store: 'Sociolla Paris Van Java', city: 'Bandung', orders: 640, revenue: 'Rp 90.050.000' },
];

export const Table: Story = {
  render: () => ({
    setup() {
      const sort = ref<DataSort | null>(null);
      const rows = computed(() => {
        const s = sort.value;
        if (!s) return ROWS;
        const dir = s.direction === 'asc' ? 1 : -1;
        return [...ROWS].sort((a, b) => (a[s.key as keyof Row] > b[s.key as keyof Row] ? dir : -dir));
      });
      return () =>
        h(UiDataTable<Row>, {
          columns: COLUMNS,
          rows: rows.value,
          footRows: [{ id: 't', store: 'Total', city: '', orders: 2824, revenue: 'Rp 423.650.000' }],
          caption: 'Orders by store',
          sort: sort.value,
          'onUpdate:sort': (v: DataSort | null) => (sort.value = v),
        });
    },
  }),
};

export const TableLoading: Story = {
  render: () => () => h(UiDataTable<Row>, { columns: COLUMNS, rows: [], caption: 'Orders by store', loading: true }),
};

export const TagsInput: Story = {
  render: () => ({
    setup() {
      const tags = ref(['Skin Care', 'Make Up']);
      return () =>
        h('div', { style: 'max-width: 420px' }, [
          h(UiFormField, { label: 'Categories', hint: 'Type a category and press Enter' }, () =>
            h(UiTagsInput, {
              label: 'Categories',
              modelValue: tags.value,
              'onUpdate:modelValue': (v: string[]) => (tags.value = v),
            }),
          ),
        ]);
    },
  }),
};
