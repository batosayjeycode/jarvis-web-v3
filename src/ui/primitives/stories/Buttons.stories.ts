import { h } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { UiButton, UiButtonGroup, UiIconButton } from '..';

const meta = {
  title: 'Primitives/Button',
  component: UiButton,
  args: { variant: 'default', size: 'md', loading: false, disabled: false },
  argTypes: {
    variant: {
      control: 'select',
      options: ['default', 'primary', 'outline', 'info', 'success', 'warning', 'danger', 'ghost'],
    },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
  },
  render: (args) => ({ setup: () => () => h(UiButton, args, () => 'Save') }),
} satisfies Meta<typeof UiButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Primary: Story = { args: { variant: 'primary', icon: 'check' } };
export const Loading: Story = { args: { variant: 'primary', loading: true } };
export const Disabled: Story = { args: { disabled: true } };

export const AllVariants: Story = {
  render: () => ({
    setup: () => () =>
      h(
        'div',
        { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        (['default', 'primary', 'outline', 'info', 'success', 'warning', 'danger', 'ghost'] as const).map((variant) =>
          h(UiButton, { variant }, () => variant),
        ),
      ),
  }),
};

export const IconAndGroup: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { style: 'display:flex;gap:16px;align-items:center' }, [
        h(UiIconButton, { icon: 'download', label: 'Download CSV' }),
        h(UiIconButton, { icon: 'pin', label: 'Pin to shortcuts', pressed: true }),
        h(UiButtonGroup, { label: 'Period' }, () => [
          h(UiButton, null, () => 'Day'),
          h(UiButton, { variant: 'primary' }, () => 'Week'),
          h(UiButton, null, () => 'Month'),
        ]),
      ]),
  }),
};
