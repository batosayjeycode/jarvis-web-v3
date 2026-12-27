import { h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { UiDateRangePicker, UiFormField, UiMultiSelect, type DateRangeValue, type MultiOption } from '..';
import type { CompareMode, DatePresetKey } from '@/platform/format/date-presets';

const meta = {
  title: 'Primitives/Pickers',
  component: UiMultiSelect,
  args: { options: [] },
} satisfies Meta<typeof UiMultiSelect>;
export default meta;
type Story = StoryObj<typeof meta>;

const BRANDS: MultiOption[] = [
  { value: 'wardah', label: 'Wardah', group: 'Local' },
  { value: 'emina', label: 'Emina', group: 'Local' },
  { value: 'somethinc', label: 'Somethinc', group: 'Local' },
  { value: 'cosrx', label: 'COSRX', group: 'Korean' },
  { value: 'laneige', label: 'Laneige', group: 'Korean', disabled: true },
];

const CATEGORIES: MultiOption[] = [
  {
    value: 'skincare',
    label: 'Skincare',
    children: [
      { value: 'serum', label: 'Serum' },
      { value: 'toner', label: 'Toner' },
      { value: 'moisturizer', label: 'Moisturizer' },
    ],
  },
  {
    value: 'makeup',
    label: 'Makeup',
    children: [
      {
        value: 'lips',
        label: 'Lips',
        children: [
          { value: 'lipstick', label: 'Lipstick' },
          { value: 'gloss', label: 'Lip Gloss' },
        ],
      },
      { value: 'eyes', label: 'Eyes' },
    ],
  },
];

const multi = (
  label: string,
  props: { options: MultiOption[]; mode?: 'flat' | 'tree'; placeholder?: string },
  initial: string[] = [],
) => ({
  setup() {
    const value = ref<string[]>(initial);
    return () =>
      h('div', { style: 'max-width: 320px' }, [
        h(UiFormField, { label }, () =>
          h(UiMultiSelect, {
            label,
            modelValue: value.value,
            'onUpdate:modelValue': (v: string[]) => (value.value = v),
            ...props,
          }),
        ),
        h('p', `Value: ${JSON.stringify(value.value)}`),
      ]);
  },
});

export const MultiSelectGrouped: Story = {
  render: () => multi('Brand', { options: BRANDS, placeholder: 'All brands' }, ['cosrx']),
};

export const MultiSelectTree: Story = {
  render: () => multi('Category', { options: CATEGORIES, mode: 'tree', placeholder: 'All categories' }, ['lips']),
};

export const MultiSelectLarge: Story = {
  render: () =>
    multi('SKU', {
      options: Array.from({ length: 1000 }, (_, i) => ({
        value: `sku${i}`,
        label: `SKU ${String(i).padStart(4, '0')}`,
      })),
      placeholder: 'All SKUs',
    }),
};

export const DateRange: Story = {
  render: () => ({
    setup() {
      const value = ref<DateRangeValue | null>(null);
      const preset = ref<DatePresetKey | null>(null);
      const compare = ref<CompareMode | null>(null);
      return () =>
        h('div', { style: 'max-width: 420px' }, [
          h(UiFormField, { label: 'Period' }, () =>
            h(UiDateRangePicker, {
              timeZone: 'Asia/Jakarta',
              allowCompare: true,
              modelValue: value.value,
              'onUpdate:modelValue': (v: DateRangeValue | null) => (value.value = v),
              preset: preset.value,
              'onUpdate:preset': (v: DatePresetKey | null) => (preset.value = v),
              compare: compare.value,
              'onUpdate:compare': (v: CompareMode | null) => (compare.value = v),
            }),
          ),
          h('p', `Value: ${JSON.stringify({ ...value.value, preset: preset.value, compare: compare.value })}`),
        ]);
    },
  }),
};
