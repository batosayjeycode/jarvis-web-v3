import { h, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { UiButton, UiConfirmDialog, UiDrawer, UiFormField, UiInput, UiModal, UiPopover } from '..';

const meta = {
  title: 'Primitives/Overlays',
  component: UiModal,
  args: { title: 'Edit target', open: false },
} satisfies Meta<typeof UiModal>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Modal: Story = {
  render: () => ({
    setup() {
      const open = ref(true);
      return () => [
        h(UiButton, { onClick: () => (open.value = true) }, () => 'Open modal'),
        h(
          UiModal,
          { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Edit target' },
          {
            default: () => h(UiFormField, { label: 'Monthly target' }, () => h(UiInput, { modelValue: '1000000' })),
            footer: ({ close }: { close: () => void }) => [
              h(UiButton, { onClick: close }, () => 'Cancel'),
              h(UiButton, { variant: 'primary', onClick: close }, () => 'Save'),
            ],
          },
        ),
      ];
    },
  }),
};

export const DangerConfirm: Story = {
  render: () => ({
    setup() {
      const open = ref(true);
      return () => [
        h(UiButton, { variant: 'danger', onClick: () => (open.value = true) }, () => 'Delete schedule'),
        h(UiConfirmDialog, {
          open: open.value,
          'onUpdate:open': (v: boolean) => (open.value = v),
          title: 'Delete schedule?',
          message: 'The daily export stops. This cannot be undone.',
          confirmLabel: 'Delete',
          danger: true,
        }),
      ];
    },
  }),
};

export const Drawer: Story = {
  render: () => ({
    setup() {
      const open = ref(true);
      return () => [
        h(UiButton, { onClick: () => (open.value = true) }, () => 'Open filters'),
        h(UiDrawer, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Filters' }, () =>
          h(UiFormField, { label: 'Brand' }, () => h(UiInput)),
        ),
      ];
    },
  }),
};

export const Popover: Story = {
  render: () => ({
    setup: () => () =>
      h(
        UiPopover,
        { title: 'About this metric' },
        {
          trigger: () => h(UiButton, null, () => 'What is GMV?'),
          default: () => h('p', { style: 'margin:0' }, 'Gross merchandise value: total order value before returns.'),
        },
      ),
  }),
};
