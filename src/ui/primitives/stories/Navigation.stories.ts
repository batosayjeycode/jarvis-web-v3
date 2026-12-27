import { h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { UiButton, UiDropdownMenu, UiFilterBar, UiFormField, UiSelect, UiTabs, UiTooltip } from '..';

const meta = {
  title: 'Primitives/Navigation',
  component: UiTabs,
  args: { tabs: [], label: 'Sections', modelValue: '' },
} satisfies Meta<typeof UiTabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Tabs: Story = {
  render: () => ({
    setup() {
      const active = ref('summary');
      return () =>
        h(
          UiTabs,
          {
            tabs: [
              { value: 'summary', label: 'Summary' },
              { value: 'detail', label: 'Detail' },
              { value: 'export', label: 'Export', disabled: true },
            ],
            label: 'Report sections',
            modelValue: active.value,
            'onUpdate:modelValue': (v: string) => (active.value = v),
          },
          { summary: () => h('p', 'Summary panel'), detail: () => h('p', 'Detail panel') },
        );
    },
  }),
};

export const RowActionsAndTooltip: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { style: 'display:flex;gap:16px;align-items:center' }, [
        h(UiDropdownMenu, {
          items: [
            { key: 'edit', label: 'Edit', icon: 'edit' },
            { key: 'download', label: 'Download', icon: 'download' },
            { key: 'delete', label: 'Delete', icon: 'trash', danger: true, separated: true },
          ],
        }),
        h(UiTooltip, { content: 'Gross merchandise value' }, () => h(UiButton, { size: 'sm' }, () => 'GMV')),
      ]),
  }),
};

export const FilterBar: Story = {
  render: () => ({
    setup() {
      const filters = ref([
        { key: 'brand', label: 'Brand', value: 'Wardah' },
        { key: 'country', label: 'Country', value: 'Vietnam' },
      ]);
      const country = ref<string | null>('vn');
      return () =>
        h(
          UiFilterBar,
          {
            filters: filters.value,
            resultCount: 120,
            onRemove: (key: string) => (filters.value = filters.value.filter((f) => f.key !== key)),
            'onClear-all': () => (filters.value = []),
          },
          () =>
            h('div', { style: 'width:220px' }, [
              h(UiFormField, { label: 'Country' }, () =>
                h(UiSelect, {
                  options: [
                    { value: 'id', label: 'Indonesia' },
                    { value: 'vn', label: 'Vietnam' },
                  ],
                  modelValue: country.value,
                  'onUpdate:modelValue': (v: string | null) => (country.value = v),
                }),
              ),
            ]),
        );
    },
  }),
};
