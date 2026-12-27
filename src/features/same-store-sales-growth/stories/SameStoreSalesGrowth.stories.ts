// The SSSG search form, column filters, table and pages with local data, so axe (contrast included) and
// the keyboard walk cover them in a real browser. Same composition as the page, without the API.
import { computed, h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useClientDataset } from '@/platform/data';
import { UiDataTable, UiPagination, type DataColumn, type DataSort } from '@/ui/primitives';
import SssgFilters from '../components/SssgFilters.vue';
import SssgRefine from '../components/SssgRefine.vue';
import { parseRow } from '../api/sssg';
import type { FilterErrors, SssgFilters as Filters } from '../model/filters';
import { applyRefine, emptyRefine, type SssgRefine as Refine } from '../model/refine';
import { cellText, columns, sortValue, type SssgRow } from '../model/rows';

const meta = {
  title: 'Features/Same Store Sales Growth',
  component: SssgFilters,
  args: { modelValue: { startYear: '2024', endYear: '2026' }, errors: {}, searching: false },
} satisfies Meta<typeof SssgFilters>;
export default meta;
type Story = StoryObj<typeof meta>;

const YEARS = [2024, 2025, 2026];
const ROWS: SssgRow[] = Array.from({ length: 23 }, (_, i) =>
  parseRow(
    {
      store_id: `6${String(i).padStart(3, '0')}a`,
      store_name: `Sociolla Store ${String(i + 1)} (S${String(i + 1)})`,
      opening_date: `20${String(10 + (i % 12))}-0${String(1 + (i % 9))}-15T00:00:00.000Z`,
      country: i % 4 === 0 ? 'Vietnam' : 'Indonesia',
      is_active: i % 5 === 0 ? 'No' : 'Yes',
      comp_2024: i % 2 === 0,
      comp_2025: i % 3 !== 0,
      comp_2026: true,
    },
    YEARS,
  ),
);

function page(initialErrors: FilterErrors, initialRefine: Refine) {
  return {
    setup() {
      const filters = ref<Filters>({ startYear: '2024', endYear: '2026' });
      const refine = ref<Refine>(initialRefine);
      const visible = computed(() => applyRefine(ROWS, refine.value, YEARS));
      const table = useClientDataset<SssgRow>(visible, { valueFor: sortValue });
      const cols: DataColumn[] = columns(YEARS);
      return () =>
        h('div', { style: 'display:grid;grid-template-columns:minmax(0,1fr);gap:16px' }, [
          h(SssgFilters, {
            modelValue: filters.value,
            'onUpdate:modelValue': (v: Filters) => (filters.value = v),
            errors: initialErrors,
            searching: false,
          }),
          h(SssgRefine, {
            modelValue: refine.value,
            'onUpdate:modelValue': (v: Refine) => (refine.value = v),
            years: YEARS,
            resultCount: table.total.value,
          }),
          h(UiDataTable<SssgRow>, {
            columns: cols,
            rows: table.visibleRows.value,
            caption: 'SSSG rules by store',
            cellText: (row: SssgRow, c: DataColumn) => cellText(row, c.key),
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
        ]);
    },
  };
}

export const Results: Story = { render: () => page({}, emptyRefine()) };

export const ColumnFiltersApplied: Story = {
  render: () => page({}, { ...emptyRefine(), country: 'indo', activeOnly: true, compYears: [2025] }),
};

export const InvalidYears: Story = {
  render: () =>
    page(
      { startYear: 'Enter a 4-digit year.', endYear: 'The end year must be the same as or after the start year.' },
      emptyRefine(),
    ),
};
