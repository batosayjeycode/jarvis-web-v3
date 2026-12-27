import { mount } from '@vue/test-utils';
import { UiDataTable, type DataColumn } from '@/ui/primitives';

const columns: DataColumn[] = [
  { key: 'date', label: 'Date' },
  { key: 'enter_a', label: 'Enter', align: 'end' },
  { key: 'exit_a', label: 'Exit', align: 'end' },
  { key: 'enter_b', label: 'Enter', align: 'end' },
  { key: 'exit_b', label: 'Exit', align: 'end' },
];
const rows = [{ id: '1', date: '01/Nov/2026', enter_a: '1', exit_a: '2', enter_b: '3', exit_b: '4' }];

describe('UiDataTable header groups', () => {
  it('a group row above the labels: each group spans its columns, a blank group is a plain cell', () => {
    const wrapper = mount(UiDataTable, {
      props: {
        columns,
        rows,
        caption: 'Footfall',
        headerGroups: [
          { label: '', span: 1 },
          { label: 'Store A', span: 2 },
          { label: 'Store B', span: 2 },
        ],
      },
    });
    const [groupRow, labelRow] = wrapper.findAll('thead tr');
    expect(groupRow?.findAll('td').map((c) => c.attributes('colspan'))).toEqual(['1']);
    expect(groupRow?.findAll('th').map((c) => [c.text(), c.attributes('scope'), c.attributes('colspan')])).toEqual([
      ['Store A', 'colgroup', '2'],
      ['Store B', 'colgroup', '2'],
    ]);
    expect(labelRow?.findAll('th').map((c) => c.text())).toEqual(['Date', 'Enter', 'Exit', 'Enter', 'Exit']);
    // <colgroup> elements tie the group header to its columns for screen readers.
    expect(wrapper.findAll('colgroup').map((c) => c.attributes('span'))).toEqual(['1', '2', '2']);
  });

  it('without header groups: one header row and no colgroups', () => {
    const wrapper = mount(UiDataTable, { props: { columns, rows, caption: 'Footfall' } });
    expect(wrapper.findAll('thead tr')).toHaveLength(1);
    expect(wrapper.findAll('colgroup')).toHaveLength(0);
  });
});
