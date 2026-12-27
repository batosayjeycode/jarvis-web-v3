import { enableAutoUnmount, mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { UiPagination } from '@/ui/primitives';

enableAutoUnmount(afterEach);

function host(total = 1234, maxPageSize?: number) {
  const page = ref(1);
  const rejected: string[] = [];
  const pageSize = ref(10);
  const w = mount(
    defineComponent({
      setup: () => () =>
        h(UiPagination, {
          total,
          ...(maxPageSize === undefined ? {} : { maxPageSize }),
          page: page.value,
          pageSize: pageSize.value,
          'onUpdate:page': (v: number) => (page.value = v),
          'onUpdate:pageSize': (v: number) => (pageSize.value = v),
          onNotice: (m: string) => rejected.push(m),
        }),
    }),
    { attachTo: document.body },
  );
  return { w, page, pageSize, rejected };
}

const text = (el: Element): string => el.textContent.replace(/\s+/g, ' ').trim();

describe('UiPagination (legacy layout: Display … / N result(s) · Prev [page] / M Next)', () => {
  it('shows the rows choice and the total on the left, Prev / page / count / Next on the right', () => {
    const { w } = host();
    const left = w.find('.ui-pagination__size');
    expect(
      left.findAll(':scope > label, :scope > span:not(.jv-visually-hidden)').map((el) => text(el.element)),
    ).toEqual(['Display', '/ 1,234 result(s)']);
    const size = left.find<HTMLInputElement>('input');
    expect(size.element.value).toBe('10');
    expect(left.find(`label[for="${String(size.attributes('id'))}"]`).text()).toBe('Display');
    expect(
      w
        .find('nav')
        .findAll(':scope > button, :scope > span')
        .map((el) => text(el.element)),
    ).toEqual(['Previous page', '/ 124', 'Next page']);
    expect(w.find<HTMLInputElement>('input.ui-pagination__go-input').element.value).toBe('1');
    expect(w.find('nav').attributes('aria-label')).toBe('Pagination');
  });

  it('Prev / Next step one page and are disabled at the ends', async () => {
    const { w, page } = host(25);
    const prev = w.find('.ui-pagination__step--prev');
    const next = w.find('.ui-pagination__step--next');
    // Visible "Prev" / "Next"; screen readers hear "Previous page" / "Next page".
    expect([prev.text(), next.text()]).toEqual(['Previous page', 'Next page']);
    expect([prev.find('.jv-visually-hidden').text(), next.find('.jv-visually-hidden').text()]).toEqual([
      'ious page',
      'page',
    ]);
    expect(prev.attributes('disabled')).toBeDefined();
    await next.trigger('click');
    await next.trigger('click');
    expect(page.value).toBe(3);
    expect(next.attributes('disabled')).toBeDefined();
    expect(prev.attributes('disabled')).toBeUndefined();
    await prev.trigger('click');
    expect(page.value).toBe(2);
  });

  it('one page or none: no Prev / Next (legacy shows them only when total > rows per page)', () => {
    expect(host(10).w.find('nav').exists()).toBe(false);
    expect(host(0).w.text()).toContain('/ 0 result(s)');
  });

  it('the page field selects any existing page; after the last it stays with a notice; other input is restored', async () => {
    const { w, page, rejected } = host();
    const input = w.find<HTMLInputElement>('input.ui-pagination__go-input');
    await input.setValue('57');
    await input.trigger('keydown', { key: 'Enter' });
    expect(page.value).toBe(57);
    await input.setValue('124');
    await input.trigger('blur');
    expect(page.value).toBe(124);
    await input.setValue('125');
    await input.trigger('keydown', { key: 'Enter' });
    expect([page.value, input.element.value]).toEqual([124, '124']);
    expect(rejected).toEqual(["Page 125 doesn't exist. The last page is 124."]);
    for (const bad of ['0', '-1', '2.5', 'abc', '']) {
      await input.setValue(bad);
      await input.trigger('keydown', { key: 'Enter' });
      expect([page.value, input.element.value]).toEqual([124, '124']);
    }
    expect(rejected).toHaveLength(1);
    expect(w.find(`label[for="${String(input.attributes('id'))}"]`).text()).toBe('Go to page');
  });

  it('Display is free text: a whole number applies on Enter or blur; anything else restores the current value', async () => {
    const { w, pageSize } = host();
    const size = w.find<HTMLInputElement>('.ui-pagination__size-input');
    await size.setValue('35');
    expect(pageSize.value).toBe(10); // typing alone applies nothing
    await size.trigger('keydown', { key: 'Enter' });
    expect(pageSize.value).toBe(35);
    await w.vm.$nextTick();
    expect(text(w.find('nav').element)).toContain('/ 36');
    await size.setValue('7');
    await size.trigger('blur');
    expect(pageSize.value).toBe(7);
    for (const bad of ['0', '-5', '2.5', 'abc', '', '1e999']) {
      await size.setValue(bad);
      await size.trigger('keydown', { key: 'Enter' });
      expect([pageSize.value, size.element.value]).toEqual([7, '7']);
    }
  });

  it('no maxPageSize: no upper limit', async () => {
    const { w, pageSize } = host();
    const size = w.find<HTMLInputElement>('.ui-pagination__size-input');
    await size.setValue(' 20000 ');
    await size.trigger('keydown', { key: 'Enter' });
    expect(pageSize.value).toBe(20_000);
    expect(text(w.find('.jv-visually-hidden').element)).toBe('Rows per page. Press Enter to apply.');
  });

  it('maxPageSize 100: up to 100 applies, above it restores the current value and says why', async () => {
    const { w, pageSize, rejected } = host(1234, 100);
    const size = w.find<HTMLInputElement>('.ui-pagination__size-input');
    await size.setValue('100');
    await size.trigger('keydown', { key: 'Enter' });
    expect(pageSize.value).toBe(100);
    await size.setValue('101');
    await size.trigger('blur');
    expect([pageSize.value, size.element.value]).toEqual([100, '100']);
    expect(rejected).toEqual(['Display can show at most 100 rows per page.']);
    await size.setValue('abc'); // other invalid input is restored without a notice
    await size.trigger('keydown', { key: 'Enter' });
    expect(rejected).toHaveLength(1);
    expect(text(w.find('.ui-pagination__size .jv-visually-hidden').element)).toBe(
      'Rows per page, 1 to 100. Press Enter to apply.',
    );
  });
});
