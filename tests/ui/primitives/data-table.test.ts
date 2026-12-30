import { mount } from '@vue/test-utils';
import { h } from 'vue';
import { must } from '../../helpers/must';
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

describe('UiDataTable row details', () => {
  const detail = { detail: ({ row }: { row: { id: string } }) => h('p', { class: 'd' }, `More about ${row.id}`) };

  it('without a detail slot there is no toggle column', () => {
    const wrapper = mount(UiDataTable, { props: { columns, rows, caption: 'Footfall' } });
    expect(wrapper.find('.ui-table__toggle').exists()).toBe(false);
    expect(wrapper.findAll('thead th')).toHaveLength(columns.length);
  });

  it('a last-column toggle opens a full-width row under its row, wired with aria-expanded / aria-controls', async () => {
    const wrapper = mount(UiDataTable, {
      props: { columns, rows, caption: 'Footfall', detailLabel: (r: { id: string }) => `Details for ${r.id}` },
      slots: detail,
    });
    expect(wrapper.find('thead th:last-child').text()).toBe('Details');
    const toggle = wrapper.findAll('.ui-table__toggle')[0];
    expect(toggle?.attributes('aria-expanded')).toBe('false');
    expect(toggle?.attributes('aria-controls')).toBeUndefined();
    expect(toggle?.attributes('aria-label')).toBe(`Details for ${must(rows[0]).id}`);
    await toggle?.trigger('click');
    const opened = wrapper.find('.ui-table__detail');
    expect(toggle?.attributes('aria-expanded')).toBe('true');
    expect(opened.attributes('id')).toBe(toggle?.attributes('aria-controls'));
    expect(opened.find('td').attributes('colspan')).toBe(String(columns.length + 1));
    expect(opened.text()).toBe(`More about ${must(rows[0]).id}`);
    // The details sit right after their row.
    const bodyRows = wrapper.findAll('tbody tr');
    expect(bodyRows[1]?.classes()).toContain('ui-table__detail');
    await toggle?.trigger('click');
    expect(wrapper.find('.ui-table__detail').exists()).toBe(false);
  });

  it('hasDetail limits the toggle to some rows; rows that leave the list close', async () => {
    const two = [...rows, { ...must(rows[0]), id: '2' }];
    const wrapper = mount(UiDataTable, {
      props: { columns, rows: two, caption: 'Footfall', hasDetail: (r: { id: string }) => r.id === '1' },
      slots: detail,
    });
    expect(wrapper.findAll('.ui-table__toggle')).toHaveLength(1);
    expect(wrapper.findAll('tbody td.ui-table__toggle-cell')).toHaveLength(2); // the column stays aligned
    await wrapper.find('.ui-table__toggle').trigger('click');
    expect(wrapper.find('.ui-table__detail').exists()).toBe(true);
    await wrapper.setProps({ rows: two.slice(1) });
    await wrapper.setProps({ rows: two });
    expect(wrapper.find('.ui-table__detail').exists()).toBe(false);
  });

  it('v-model:expanded opens and closes rows from outside, and reports the toggles', async () => {
    const two = [...rows, { ...must(rows[0]), id: '2' }];
    const updates: (readonly string[])[] = [];
    const wrapper = mount(UiDataTable, {
      props: {
        columns,
        rows: two,
        caption: 'Footfall',
        expanded: ['1', '2'],
        'onUpdate:expanded': (v: readonly string[]) => updates.push(v),
      },
      slots: detail,
    });
    expect(wrapper.findAll('.ui-table__detail')).toHaveLength(2);
    await wrapper.findAll('.ui-table__toggle')[0]?.trigger('click');
    expect(updates.at(-1)).toEqual(['2']);
    await wrapper.setProps({ expanded: [] });
    expect(wrapper.findAll('.ui-table__detail')).toHaveLength(0);
  });

  it('a column marked `expands` carries the toggle before its text; no extra column', async () => {
    const marked = columns.map((c) => (c.key === 'exit_a' ? { ...c, expands: true } : c));
    const wrapper = mount(UiDataTable, { props: { columns: marked, rows, caption: 'Footfall' }, slots: detail });
    expect(wrapper.findAll('thead th')).toHaveLength(columns.length);
    expect(wrapper.find('.ui-table__toggle-cell').exists()).toBe(false);
    const cell = must(wrapper.findAll('tbody tr')[0]).findAll('td')[1];
    const toggle = cell?.find('.ui-table__expander > button.ui-table__toggle');
    expect(toggle?.exists()).toBe(true);
    expect(cell?.find('.ui-table__expander-main').text()).toBe('2');
    // The header label lines up with the text after the toggle.
    expect(wrapper.findAll('thead th')[2]?.find('.ui-table__head-space').exists()).toBe(true);
    await toggle?.trigger('click');
    expect(wrapper.find('.ui-table__detail td').attributes('colspan')).toBe(String(columns.length));
  });
});

describe('UiDataTable sticky header', () => {
  it('only a table that asks for it scrolls in its own box with the header pinned', () => {
    const plain = mount(UiDataTable, { props: { columns, rows, caption: 'Footfall' } });
    expect(plain.classes()).not.toContain('ui-table--sticky-head');
    const sticky = mount(UiDataTable, { props: { columns, rows, caption: 'Footfall', stickyHeader: true } });
    expect(sticky.classes()).toContain('ui-table--sticky-head');
    // The header stays in the table's one scroll region, so the columns still line up with the body.
    expect(sticky.findAll('[role="region"]')).toHaveLength(1);
    expect(sticky.find('[role="region"] table thead').exists()).toBe(true);
  });
});
