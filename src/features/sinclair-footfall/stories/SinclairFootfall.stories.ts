// The Footfall search form, table and chart with local sample data, so axe (contrast included) and the keyboard
// walk cover them in a real browser. Same composition as the page, without the API.
import { computed, h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useClientDataset } from '@/platform/data';
import { formatPrice } from '@/platform/format/number';
import { UiDataTable, UiPagination, type DataColumn, type DataSort } from '@/ui/primitives';
import { UiChart } from '@/ui/chart';
import FootfallFilters from '../components/FootfallFilters.vue';
import type { FootfallFilters as Filters } from '../model/filters';
import {
  buildBlocks,
  cellText,
  chartSpec,
  footRow,
  headerGroups,
  sortValue,
  storeColumns,
  sumRows,
  tableColumns,
  type FootfallResponse,
  type FootfallRow,
} from '../model/report';

const STORES = [
  { id: 1, id_store: 'm1', store_name: 'Sociolla Pondok Indah (PIM)', store_alias: 'PIM' },
  { id: 2, id_store: 'm2', store_name: 'Sociolla Kota Kasablanka (KOKAS)', store_alias: 'KOKAS' },
];
const APPLIED: Filters = {
  start: '2026-11-01',
  end: '2026-11-14',
  period: 'daily',
  compareStart: '2026-10-25',
  compareEnd: '2026-10-31',
  stores: STORES.map(({ id_store, store_name, store_alias }) => ({ id_store, store_name, store_alias })),
};

const wave = (i: number, base: number): number => Math.round(base + 180 * Math.sin(i / 2));
const DATA = Array.from({ length: 14 }, (_, i) => ({
  created_at: `2026-11-${String(i + 1).padStart(2, '0')}`,
  enter_pim: String(wave(i, 1200)),
  exit_pim: String(wave(i, 1170)),
  enter_kokas: String(wave(i + 3, 900)),
  exit_kokas: String(wave(i + 3, 880)),
}));
const total = (key: string): number => DATA.reduce((a, r) => a + Number(r[key as keyof (typeof DATA)[number]]), 0);
const RESPONSE: FootfallResponse = {
  data: DATA,
  data_compare: [],
  grand_total: Object.fromEntries(['enter_pim', 'exit_pim', 'enter_kokas', 'exit_kokas'].map((k) => [k, total(k)])),
  grand_total_compare: {},
};

const meta = {
  title: 'Features/Sinclair Footfall',
  component: FootfallFilters,
  args: {
    modelValue: APPLIED,
    timeZone: 'Asia/Jakarta',
    stores: STORES,
    storesLoading: false,
    searching: false,
    canExport: true,
    exporting: false,
    hasResults: true,
  },
} satisfies Meta<typeof FootfallFilters>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Results: Story = {
  render: () => ({
    setup() {
      const filters = ref<Filters>(APPLIED);
      const columns = storeColumns(APPLIED, RESPONSE);
      const [block] = buildBlocks(APPLIED, RESPONSE, columns);
      const rows = ref<FootfallRow[] | undefined>(block?.rows);
      const table = useClientDataset<FootfallRow>(rows, { valueFor: sortValue });
      const foot = computed(() => [
        footRow('subtotal', 'Subtotal', sumRows(table.visibleRows.value, columns)),
        footRow('total', 'Total', block?.total ?? {}),
      ]);
      return () =>
        h('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr);gap:16px' }, [
          h(FootfallFilters, {
            modelValue: filters.value,
            'onUpdate:modelValue': (v: Filters) => (filters.value = v),
            timeZone: 'Asia/Jakarta',
            stores: STORES,
            storesLoading: false,
            searching: false,
            canExport: true,
            exporting: false,
            hasResults: true,
          }),
          h('h2', { style: 'margin:0;font-size:14px' }, block?.heading),
          h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:24px' }, [
            h('div', { style: 'min-width:0' }, [
              h(UiDataTable<FootfallRow>, {
                columns: tableColumns(columns),
                headerGroups: headerGroups(columns),
                rows: table.visibleRows.value,
                footRows: foot.value,
                caption: block?.heading ?? 'Footfall',
                cellText: (row: FootfallRow, c: DataColumn) => cellText(row, c.key),
                sort: table.sort.value,
                'onUpdate:sort': (v: DataSort | null) => {
                  table.setSort(v);
                },
              }),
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
            ]),
            h('div', { style: 'min-width:0' }, [
              h(UiChart, {
                spec: chartSpec(block?.rows ?? [], columns),
                title: block?.chartTitle ?? 'Footfall',
                format: (v: number) => formatPrice(v),
              }),
            ]),
          ]),
        ]);
    },
  }),
};

export const CompareForm: Story = { args: { modelValue: { ...APPLIED, period: 'custom', stores: [] } } };
