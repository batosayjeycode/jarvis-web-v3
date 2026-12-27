// The contribution table with every colour band, so axe (CI) and the browser contrast check cover them.
import { h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { DataSort } from '@/ui/primitives';
import ContributionTable from '../components/ContributionTable.vue';
import { buildTable, sortRows } from '../model/table';

const meta = {
  title: 'Features/Contribution Dashboard',
  component: ContributionTable,
  args: { columns: [], rows: [], loading: false, caption: 'Contribution' },
} satisfies Meta<typeof ContributionTable>;
export default meta;
type Story = StoryObj<typeof meta>;

// One store per band against a 20 % Grand Total: +10 %, +30 %, +50 %, +100 %, −10 %, −30 %, −50 %, −100 %.
const values = ['22.00%', '26.00%', '30.00%', '40.00%', '18.00%', '14.00%', '10.00%', '0.00%', '20.00%'];
const table = buildTable({
  data: values.map((v, i) => ({
    store_name: `Sociolla Store ${i + 1}`,
    store_alias: `S${i + 1}`,
    store_size: String(60 + i * 5),
    Skin_Care: v,
    Make_Up: values[(i + 3) % values.length] ?? v,
  })),
  grandtotal: [{ Skin_Care: '20.00%' }, { Make_Up: '20.00%' }],
});

export const AllBands: Story = {
  render: () => ({
    setup() {
      const sort = ref<DataSort | null>(null);
      return () =>
        h(ContributionTable, {
          columns: table.columns,
          rows: sortRows(table.rows, sort.value),
          loading: false,
          caption: 'Category contribution by store',
          sort: sort.value,
          'onUpdate:sort': (v: DataSort | null) => (sort.value = v),
        });
    },
  }),
};
