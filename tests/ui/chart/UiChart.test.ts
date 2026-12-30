import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import UiChart from '@/ui/chart/UiChart.vue';
import type { ChartSpec } from '@/ui/chart/chart';

// ECharts itself is not run in jsdom: the lazy chunk is replaced by a stand-in that shows the option it got.
const loads = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/ui/chart/echarts', () => {
  loads.count += 1;
  return {
    default: defineComponent({
      props: { option: { type: Object, required: true }, autoresize: { type: [Boolean, Object], default: false } },
      setup: (props) => () =>
        h(
          'div',
          {
            class: 'echarts-stub',
            'data-autoresize': JSON.stringify(props.autoresize),
            'data-decal': String((props.option as { aria: { decal: { show: boolean } } }).aria.decal.show),
            'data-animation': String((props.option as { animation: boolean }).animation),
          },
          JSON.stringify(props.option.color),
        ),
    }),
  };
});

const spec: ChartSpec = {
  kind: 'line',
  categories: ['1 Nov', '2 Nov'],
  series: [
    { name: 'Visitors', values: [1200, 1300] },
    { name: 'Buyers', values: [30, null] },
  ],
};

const mountChart = async (props: Partial<InstanceType<typeof UiChart>['$props']> = {}) => {
  const wrapper = mount(UiChart, { props: { spec, title: 'Daily visitors', ...props }, attachTo: document.body });
  await flushPromises();
  await flushPromises();
  return wrapper;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('UiChart', () => {
  it('loads ECharts lazily and draws with the theme palette, resizing throttled at 100 ms', async () => {
    document.documentElement.style.setProperty('--jv-chart-1', '#257de0');
    document.documentElement.style.setProperty('--jv-chart-2', '#f47230');
    const wrapper = await mountChart();
    const plot = wrapper.find('.echarts-stub');
    expect(plot.exists()).toBe(true);
    expect(plot.text()).toBe('["#257de0","#f47230"]');
    expect(plot.attributes('data-autoresize')).toBe('{"throttle":100}');
    expect(plot.attributes('data-decal')).toBe('false');
    expect(plot.attributes('data-animation')).toBe('true');
    expect(loads.count).toBe(1);
    document.documentElement.style.removeProperty('--jv-chart-1');
    document.documentElement.style.removeProperty('--jv-chart-2');
  });

  it('has a title and a text alternative; the drawing itself is hidden from assistive tech', async () => {
    const wrapper = await mountChart();
    expect(wrapper.find('figcaption').text()).toBe('Daily visitors');
    // HTML allows figcaption only as the figure's first or last child (Vue warns otherwise).
    expect(wrapper.element.tagName).toBe('FIGURE');
    expect(wrapper.element.firstElementChild?.tagName).toBe('FIGCAPTION');
    const img = wrapper.find('[role="img"]');
    expect(img.attributes('aria-label')).toBe(
      'Daily visitors. Line chart, 2 series, 2 categories. Use "View as table" for the values.',
    );
    expect(img.attributes('style')).toContain('height: 320px');
  });

  it('"View as table" shows the same values with the same format, and hides again', async () => {
    const wrapper = await mountChart({ format: (v: number) => `${String(v)} pax` });
    const toggle = wrapper.get('button');
    expect(toggle.text()).toBe('View as table');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(wrapper.find('table').exists()).toBe(false);

    await toggle.trigger('click');
    expect(toggle.text()).toBe('Hide table');
    expect(toggle.attributes('aria-expanded')).toBe('true');
    const table = wrapper.get('table');
    expect(document.getElementById(toggle.attributes('aria-controls') ?? '')?.contains(table.element)).toBe(true);
    expect(table.find('caption').text()).toBe('Daily visitors');
    expect(table.findAll('thead th').map((th) => th.text())).toEqual(['Category', 'Visitors', 'Buyers']);
    expect(table.findAll('tbody tr').map((tr) => tr.findAll('td, th').map((c) => c.text()))).toEqual([
      ['1 Nov', '1200 pax', '30 pax'],
      ['2 Nov', '1300 pax', ''],
    ]);

    await toggle.trigger('click');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('a spec it cannot draw shows why, with no plot and no table toggle', async () => {
    const wrapper = await mountChart({ spec: { ...spec, kind: 'pie' } });
    expect(wrapper.get('[role="alert"]').text()).toBe(
      "This chart can't be shown: A pie chart shows exactly one series.",
    );
    expect(wrapper.find('[role="img"]').exists()).toBe(false);
    expect(wrapper.find('button').exists()).toBe(false);
  });

  it('no categories: "No data to show."', async () => {
    const wrapper = await mountChart({ spec: { kind: 'bar', categories: [], series: [{ name: 'A', values: [] }] } });
    expect(wrapper.text()).toContain('No data to show.');
    expect(wrapper.find('[role="img"]').exists()).toBe(false);
    expect(wrapper.find('button').exists()).toBe(false);
  });

  it('loading: a skeleton at the plot height, no plot and no toggle', async () => {
    const wrapper = await mountChart({ loading: true, height: '200px' });
    expect(wrapper.find('[role="img"]').exists()).toBe(false);
    expect(wrapper.find('button').exists()).toBe(false);
    expect(wrapper.html()).toContain('200px');
  });

  it('texture under forced colours / high contrast; no motion when reduced motion is asked', async () => {
    const matching = new Set(['(prefers-contrast: more)', '(prefers-reduced-motion: reduce)']);
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: matching.has(query),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      const wrapper = await mountChart();
      const plot = wrapper.get('.echarts-stub');
      expect(plot.attributes('data-decal')).toBe('true');
      expect(plot.attributes('data-animation')).toBe('false');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('can keep its caption for screen readers only, and let a wide plot scroll sideways', async () => {
    const plain = await mountChart();
    expect(plain.find('.ui-chart__scroll').exists()).toBe(false);
    expect(plain.find('figcaption .jv-visually-hidden').exists()).toBe(false);
    plain.unmount();

    const wrapper = await mountChart({ captionHidden: true, minPlotWidth: 900 });
    expect(wrapper.find('figcaption .jv-visually-hidden').text()).toBe('Daily visitors');
    const scroll = wrapper.find('.ui-chart__scroll');
    expect(scroll.attributes('tabindex')).toBe('0');
    expect(scroll.attributes('aria-label')).toBe('Daily visitors, scrolls sideways');
    expect(scroll.find('.ui-chart__plot').attributes('style')).toContain('min-width: 900px');
    expect(wrapper.find('.ui-chart__toggle').exists()).toBe(true);
  });
});
