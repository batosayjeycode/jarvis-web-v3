import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import {
  createToastService,
  errorCopy,
  UiBadge,
  UiCard,
  UiEmptyState,
  UiErrorBoundary,
  UiErrorState,
  UiKpiCard,
  UiSkeleton,
  UiStatus,
  UiTag,
  UiToastRegion,
} from '@/ui/primitives';

describe('UiKpiCard', () => {
  it('a rise on a good metric: arrow, sign, good tone and spoken words', () => {
    const w = mount(UiKpiCard, { props: { label: 'GMV', value: 'Rp 1.200.000', delta: 12.5 } });
    expect(w.get('.ui-kpi__value').text()).toBe('Rp 1.200.000');
    const delta = w.get('.ui-kpi__delta');
    expect(delta.classes()).toContain('ui-kpi__delta--good');
    expect(delta.get('[aria-hidden="true"]:not(svg)').text()).toBe('+12,50% vs previous period');
    expect(delta.get('.jv-visually-hidden').text()).toBe('up 12,50% vs previous period');
    expect(delta.find('svg').exists()).toBe(true);
  });

  it('a rise on a bad metric is bad; flat is neutral without an arrow; null hides it', async () => {
    const w = mount(UiKpiCard, { props: { label: 'Cancel rate', value: '3%', delta: 2, positiveIsGood: false } });
    expect(w.get('.ui-kpi__delta').classes()).toContain('ui-kpi__delta--bad');
    await w.setProps({ delta: -2 });
    expect(w.get('.ui-kpi__delta').classes()).toContain('ui-kpi__delta--good');
    expect(w.get('.ui-kpi__delta [aria-hidden="true"]:not(svg)').text()).toContain('−2,00%');
    await w.setProps({ delta: 0 });
    expect(w.get('.ui-kpi__delta').classes()).toContain('ui-kpi__delta--neutral');
    expect(w.get('.ui-kpi__delta').find('svg').exists()).toBe(false);
    await w.setProps({ delta: null });
    expect(w.find('.ui-kpi__delta').exists()).toBe(false);
    await w.setProps({ delta: Number.NaN, value: null });
    expect(w.find('.ui-kpi__delta').exists()).toBe(false);
    expect(w.get('.ui-kpi__value').text()).toBe('–');
  });

  it('loading keeps the label, shows fixed-size skeletons and aria-busy', () => {
    const w = mount(UiKpiCard, { props: { label: 'Orders', value: null, loading: true } });
    expect(w.attributes('aria-busy')).toBe('true');
    expect(w.text()).toContain('Orders');
    expect(w.findAll('.ui-skeleton').map((s) => s.attributes('style'))).toEqual([
      'width: 60%; height: 32px;',
      'width: 40%; height: 18px;',
    ]);
  });
});

describe('UiCard', () => {
  it('renders the title at the chosen heading level, actions and footer', () => {
    const w = mount(UiCard, {
      props: { title: 'Sales', headingLevel: 3 },
      slots: { default: 'Body', actions: '<button>Export</button>', footer: 'Foot' },
    });
    expect(w.get('h3').text()).toBe('Sales');
    expect(w.get('.ui-card__actions button').text()).toBe('Export');
    expect(w.get('footer').text()).toBe('Foot');
    expect(
      mount(UiCard, { slots: { default: 'x' } })
        .find('header')
        .exists(),
    ).toBe(false);
  });
});

describe('empty and error states', () => {
  it('no-match offers one-click Clear filters', async () => {
    const w = mount(UiEmptyState);
    expect(w.text()).toContain('No results match your filters');
    await w.get('button').trigger('click');
    expect(w.emitted('clear-filters')).toHaveLength(1);
  });

  it('first-time has no Clear button; the page supplies the (permission-checked) action', () => {
    const w = mount(UiEmptyState, {
      props: { variant: 'first-time', title: 'No schedules yet' },
      slots: { action: '<a href="/new">Create schedule</a>' },
    });
    expect(w.find('button').exists()).toBe(false);
    expect(w.get('a').text()).toBe('Create schedule');
  });

  it.each([
    [401, false],
    [403, false],
    [404, false],
    [0, true],
    [500, true],
    [null, true],
  ])('status %s: retry offered = %s', (status, retry) => {
    expect(errorCopy(status).retry).toBe(retry);
    const w = mount(UiErrorState, { props: { status } });
    expect(w.attributes('role')).toBe('alert');
    expect(w.find('button').exists()).toBe(retry);
  });

  it('Try again emits retry', async () => {
    const w = mount(UiErrorState);
    await w.get('button').trigger('click');
    expect(w.emitted('retry')).toHaveLength(1);
  });
});

describe('UiErrorBoundary', () => {
  it('a throwing child shows the fallback while siblings stay; Retry remounts and resets', async () => {
    const broken = ref(true);
    const resets: number[] = [];
    const errors: unknown[] = [];
    const Bomb = defineComponent({
      setup: () => () => {
        if (broken.value) throw new Error('boom');
        return h('p', { class: 'ok' }, 'Recovered');
      },
    });
    const w = mount(
      defineComponent({
        setup: () => () => [
          h('p', { class: 'sibling' }, 'Sibling'),
          h(UiErrorBoundary, { onReset: () => resets.push(1), onError: (e: unknown) => errors.push(e) }, () => h(Bomb)),
        ],
      }),
    );
    await flushPromises();
    expect(w.find('.sibling').exists()).toBe(true);
    expect(w.find('[role="alert"]').exists()).toBe(true);
    expect(errors).toHaveLength(1);
    broken.value = false;
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(resets).toEqual([1]);
    expect(w.get('.ok').text()).toBe('Recovered');
  });

  it('a new resetKey (e.g. route) clears the error', async () => {
    const broken = ref(true);
    const routeKey = ref('/a');
    const Bomb = defineComponent({
      setup: () => () => {
        if (broken.value) throw new Error('boom');
        return h('p', { class: 'ok' }, 'Fine');
      },
    });
    const w = mount(
      defineComponent({ setup: () => () => h(UiErrorBoundary, { resetKey: routeKey.value }, () => h(Bomb)) }),
    );
    await flushPromises();
    expect(w.find('[role="alert"]').exists()).toBe(true);
    broken.value = false;
    routeKey.value = '/b';
    await flushPromises();
    expect(w.find('.ok').exists()).toBe(true);
  });
});

describe('status, tag, badge, skeleton', () => {
  it('status = icon + text + colour class', () => {
    const w = mount(UiStatus, { props: { tone: 'warning', label: 'Delayed' } });
    expect(w.classes()).toContain('ui-status--warning');
    expect(w.find('svg').exists()).toBe(true);
    expect(w.text()).toBe('Delayed');
  });

  it('tag remove button is named after the tag', async () => {
    const w = mount(UiTag, { props: { label: 'Brand: Wardah', removable: true } });
    await w.get('button[aria-label="Remove Brand: Wardah"]').trigger('click');
    expect(w.emitted('remove')).toHaveLength(1);
    expect(
      mount(UiTag, { props: { label: 'x' } })
        .find('button')
        .exists(),
    ).toBe(false);
  });

  it('badge tone and skeleton size', () => {
    expect(mount(UiBadge, { props: { tone: 'danger' }, slots: { default: '3' } }).classes()).toContain(
      'jv-badge--danger',
    );
    const s = mount(UiSkeleton, { props: { width: '40px', height: '40px', circle: true } });
    expect(s.attributes()).toMatchObject({
      'aria-hidden': 'true',
      style: 'width: 40px; height: 40px; border-radius: 50%;',
    });
  });
});

describe('toast service and region', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('expires after the duration; a repeat restarts the timer instead of stacking', () => {
    const t = createToastService({ duration: 2000 });
    t.show('error', 'Network error');
    vi.advanceTimersByTime(1500);
    t.show('error', 'Network error');
    expect(t.toasts.value).toHaveLength(1);
    vi.advanceTimersByTime(1500);
    expect(t.toasts.value).toHaveLength(1);
    vi.advanceTimersByTime(500);
    expect(t.toasts.value).toHaveLength(0);
  });

  it('caps the stack, dropping the oldest; dismiss removes one', () => {
    const t = createToastService({ max: 2 });
    t.show('error', 'a');
    t.show('success', 'b');
    t.show('error', 'c');
    expect(t.toasts.value.map((x) => x.message)).toEqual(['b', 'c']);
    t.dismiss(t.toasts.value[0]?.id ?? -1);
    expect(t.toasts.value.map((x) => x.message)).toEqual(['c']);
  });

  it('region: errors are alerts, successes status; × emits dismiss', async () => {
    const w = mount(UiToastRegion, {
      props: {
        toasts: [
          { id: 1, kind: 'error', message: 'Failed' },
          { id: 2, kind: 'success', message: 'Saved' },
        ],
      },
    });
    expect(w.get('[role="alert"]').text()).toContain('Error: Failed');
    expect(w.get('[role="status"]').text()).toContain('Success: Saved');
    await w.get('[role="status"] button[aria-label="Dismiss"]').trigger('click');
    expect(w.emitted('dismiss')).toEqual([[2]]);
  });
});
