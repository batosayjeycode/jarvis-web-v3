// The store columns are narrower on phones (Store Name wraps) so the contribution values stay in view.
import { mount } from '@vue/test-utils';
import ContributionTable from '@/features/contribution-dashboard/components/ContributionTable.vue';

const columns = [
  { key: 'store_name', label: 'Store Name' },
  { key: 'store_alias', label: 'Store Alias' },
  { key: 'store_size', label: 'Size' },
  { key: 'Skin_Care', label: 'Skin Care' },
];
const rows = [
  {
    id: '1',
    grandTotal: false,
    cells: {
      store_name: { value: 'Sociolla Orange Groves PIK 2', tone: null },
      store_alias: { value: 'SOG', tone: null },
      store_size: { value: '116', tone: null },
      Skin_Care: { value: '5.48%', tone: null },
    },
  },
];

function widthsAt(tablet: boolean | null): { widths: string[]; phone: boolean } {
  // jsdom has no matchMedia; stub it for the call, then remove it again.
  if (tablet !== null)
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: tablet,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  const w = mount(ContributionTable, { props: { columns, rows, loading: false, caption: 'Category contribution' } });
  vi.unstubAllGlobals();
  return {
    widths: w.findAll('thead th').map((th) => (th.element as HTMLElement).style.width),
    phone: w.classes().includes('contribution-table--phone'),
  };
}

describe('Contribution table store column widths', () => {
  it('keeps the wide store columns from tablet up (and without media queries)', () => {
    expect(widthsAt(true)).toEqual({ widths: ['320px', '150px', '150px', ''], phone: false });
    expect(widthsAt(null)).toEqual({ widths: ['320px', '150px', '150px', ''], phone: false });
  });

  it('narrows them on phones, where Store Name wraps', () => {
    expect(widthsAt(false)).toEqual({ widths: ['140px', '120px', '96px', ''], phone: true });
  });
});
