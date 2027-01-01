// The table search marks: the browser paints matching words in the body cells (CSS Custom Highlight API). The
// test stands in for the API, which jsdom lacks, and reads back the ranges the table registered.
import { mount, flushPromises } from '@vue/test-utils';
import { h } from 'vue';
import UiDataTable from '@/ui/primitives/UiDataTable.vue';
import { SEARCH_MARK } from '@/ui/primitives/composables/useTextMarks';

class FakeHighlight extends Set<Range> {}
const registry = new Map<string, FakeHighlight>();

beforeAll(() => {
  vi.stubGlobal('Highlight', FakeHighlight);
  vi.stubGlobal('CSS', { highlights: registry });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const marks = (): string[] => [...(registry.get(SEARCH_MARK) ?? [])].map((r) => r.toString());
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

describe('UiDataTable highlight', () => {
  it('marks the words in body cells, also inside custom cell content, never in footer rows', async () => {
    const w = mount(UiDataTable, {
      attachTo: document.body,
      props: {
        caption: 'Stores',
        columns: [
          { key: 'name', label: 'Store' },
          { key: 'city', label: 'City' },
          { key: 'no', label: 'No', marks: false },
        ],
        rows: [
          { id: '1', name: 'Sociolla Pondok Indah', city: 'Jakarta', no: 'Sociolla' },
          { id: '2', name: 'Sociolla Paris Van Java', city: 'Bandung', no: 'Sociolla' },
        ],
        footRows: [{ id: 't', name: 'Total Sociolla', city: '' }],
        highlight: 'sociolla jak',
      },
      slots: {
        cell: ({ row, column, text }: { row: { id: string }; column: { key: string }; text: string }) =>
          column.key === 'name' && row.id === '2' ? h('a', { href: '#' }, text) : text,
      },
    });
    await flushPromises();
    await frame();
    expect(marks()).toEqual(['Sociolla', 'Jak', 'Sociolla']);

    await w.setProps({ highlight: '' });
    await flushPromises();
    expect(marks()).toEqual([]);
    w.unmount();
  });
});
