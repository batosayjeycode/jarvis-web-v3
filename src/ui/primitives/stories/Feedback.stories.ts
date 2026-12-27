import { h } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import {
  UiBadge,
  UiCard,
  UiEmptyState,
  UiErrorState,
  UiKpiCard,
  UiSkeleton,
  UiSpinner,
  UiStatus,
  UiTag,
  UiToastRegion,
} from '..';

const meta = { title: 'Primitives/Feedback', component: UiKpiCard, args: { label: 'GMV', value: null } } satisfies Meta<
  typeof UiKpiCard
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const KpiCards: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px' }, [
        h(UiKpiCard, { label: 'GMV', value: 'Rp 1.204.500.000', delta: 12.5 }),
        h(UiKpiCard, { label: 'Cancel rate', value: '3,2%', delta: 0.8, positiveIsGood: false }),
        h(UiKpiCard, { label: 'Orders', value: '18.240', delta: 0 }),
        h(UiKpiCard, { label: 'AOV', value: null, loading: true }),
      ]),
  }),
};

export const Card: Story = {
  render: () => ({
    setup: () => () =>
      h(
        UiCard,
        { title: 'Sales by brand' },
        { default: () => h('p', 'Body content'), footer: () => 'Updated 5 min ago' },
      ),
  }),
};

export const States: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:16px' }, [
        h(UiEmptyState),
        h(UiEmptyState, {
          variant: 'first-time',
          title: 'No schedules yet',
          description: 'Create one to export data daily.',
        }),
        h(UiErrorState, { status: 500 }),
        h(UiErrorState, { status: 403 }),
        h('div', { style: 'display:grid;gap:8px' }, [
          h(UiSkeleton, { width: '60%', height: '24px' }),
          h(UiSkeleton, { height: '120px' }),
        ]),
        h(UiSpinner, { label: 'Loading orders', size: 24 }),
      ]),
  }),
};

export const StatusTagsBadges: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { style: 'display:flex;gap:16px;flex-wrap:wrap;align-items:center' }, [
        h(UiStatus, { tone: 'success', label: 'Completed' }),
        h(UiStatus, { tone: 'warning', label: 'Delayed' }),
        h(UiStatus, { tone: 'danger', label: 'Failed' }),
        h(UiStatus, { tone: 'info', label: 'Running' }),
        h(UiStatus, { label: 'Not started' }),
        h(UiTag, { label: 'Brand: Wardah', removable: true }),
        h(UiBadge, null, () => '12'),
        h(UiBadge, { tone: 'danger' }, () => '3 errors'),
      ]),
  }),
};

export const Toasts: Story = {
  render: () => ({
    setup: () => () =>
      h(UiToastRegion, {
        toasts: [
          { id: 1, kind: 'error', message: 'Update Password failed' },
          { id: 2, kind: 'success', message: 'Update Password Succeed' },
        ],
      }),
  }),
};
