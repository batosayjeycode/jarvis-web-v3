import { mount } from '@vue/test-utils';
import HomeClock from '@/features/home/components/HomeClock.vue';

afterEach(() => {
  vi.useRealTimers();
});

describe('home clock', () => {
  it('shows time, date and day progress; ticks light up to the current second and advance each second', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 28, 12, 0, 30));
    const wrapper = mount(HomeClock);
    expect(wrapper.get('.home-clock__hhmm').text()).toBe('12:00');
    expect(wrapper.get('.home-clock__ss').text()).toBe('30');
    // Weekday and date on two lines, so the text stays inside the tick ring.
    expect(wrapper.findAll('.home-clock__date > span').map((s) => s.text())).toEqual(['Monday', '28 December 2026']);
    expect(wrapper.get('.home-clock__day-value').text()).toBe('50%');
    expect(wrapper.findAll('.home-clock__tick')).toHaveLength(60);
    expect(wrapper.findAll('.home-clock__tick.is-lit')).toHaveLength(31);
    expect(wrapper.findAll('.home-clock__tick.is-now')).toHaveLength(1);
    // The ring is decoration; the time is real text.
    expect(wrapper.get('svg').attributes('aria-hidden')).toBe('true');

    vi.advanceTimersByTime(1000);
    await wrapper.vm.$nextTick();
    expect(wrapper.get('.home-clock__ss').text()).toBe('31');
    expect(wrapper.findAll('.home-clock__tick.is-lit')).toHaveLength(32);
    wrapper.unmount();
  });
});
