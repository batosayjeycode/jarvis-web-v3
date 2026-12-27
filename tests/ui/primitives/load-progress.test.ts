import { enableAutoUnmount, mount } from '@vue/test-utils';
import { UiLoadProgress } from '@/ui/primitives';

enableAutoUnmount(afterEach);

describe('UiLoadProgress', () => {
  it('announces records loaded of the total and offers Cancel', async () => {
    const w = mount(UiLoadProgress, { props: { loaded: 15_000, total: 42_000 } });
    const bar = w.find('[role="progressbar"]');
    expect(bar.attributes()).toMatchObject({
      'aria-valuenow': '15000',
      'aria-valuemax': '42000',
      'aria-valuetext': 'Loaded 15,000 of 42,000 records',
      'aria-label': 'Loading results',
    });
    expect(w.text()).toContain('Loaded 15,000 of 42,000 records');
    expect(w.find('.ui-load-progress__bar').attributes('style')).toContain('width: 36%');
    await w.find('button').trigger('click');
    expect(w.emitted('cancel')).toHaveLength(1);
  });
});
