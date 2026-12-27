import { h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { UiFormField, UiInput, UiSearchInput, UiSelect, UiTextarea } from '..';

const meta = { title: 'Primitives/Form', component: UiFormField, args: { label: 'Email' } } satisfies Meta<
  typeof UiFormField
>;
export default meta;
type Story = StoryObj<typeof meta>;

const COUNTRIES = [
  { value: 'id', label: 'Indonesia', group: 'Asia' },
  { value: 'vn', label: 'Vietnam', group: 'Asia' },
  { value: 'sg', label: 'Singapore', group: 'Asia', disabled: true },
];

export const Fields: Story = {
  render: () => ({
    setup() {
      const email = ref('');
      const password = ref('secret');
      const note = ref('');
      const country = ref<string | null>(null);
      return () =>
        h('div', { style: 'display:grid;gap:16px;max-width:360px' }, [
          h(UiFormField, { label: 'Email', hint: 'Your work address', required: true }, () =>
            h(UiInput, {
              modelValue: email.value,
              'onUpdate:modelValue': (v: string) => (email.value = v),
              type: 'email',
            }),
          ),
          h(UiFormField, { label: 'Password' }, () =>
            h(UiInput, {
              modelValue: password.value,
              'onUpdate:modelValue': (v: string) => (password.value = v),
              type: 'password',
              revealable: true,
            }),
          ),
          h(UiFormField, { label: 'Country' }, () =>
            h(UiSelect, {
              options: COUNTRIES,
              modelValue: country.value,
              'onUpdate:modelValue': (v: string | null) => (country.value = v),
            }),
          ),
          h(UiFormField, { label: 'Note' }, () =>
            h(UiTextarea, { modelValue: note.value, 'onUpdate:modelValue': (v: string) => (note.value = v) }),
          ),
        ]);
    },
  }),
};

export const WithError: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { style: 'max-width:360px' }, [
        h(UiFormField, { label: 'Target', error: 'Enter a number above 0' }, () => h(UiInput, { modelValue: '-5' })),
      ]),
  }),
};

export const Search: Story = {
  render: () => ({
    setup() {
      const q = ref('serum');
      return () =>
        h('div', { style: 'max-width:360px' }, [
          h(UiSearchInput, {
            modelValue: q.value,
            'onUpdate:modelValue': (v: string) => (q.value = v),
            label: 'Search products',
          }),
        ]);
    },
  }),
};
