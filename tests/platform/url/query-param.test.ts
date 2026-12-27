import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { readQueryParam, useQueryParam, writeQueryParam } from '@/platform/url';

describe('readQueryParam / writeQueryParam', () => {
  const opts = { fallback: 'summary', allowed: ['summary', 'detail'] } as const;

  it('reads the value, the first of repeats, or the fallback', () => {
    expect(readQueryParam({ section: 'detail' }, 'section', opts)).toBe('detail');
    expect(readQueryParam({ section: ['detail', 'summary'] }, 'section', opts)).toBe('detail');
    expect(readQueryParam({}, 'section', opts)).toBe('summary');
    expect(readQueryParam({ section: '' }, 'section', opts)).toBe('summary');
    expect(readQueryParam({ section: 'hacked' }, 'section', opts)).toBe('summary');
    expect(readQueryParam({ q: 'x' }, 'q', { fallback: '' })).toBe('x');
  });

  it('writes in place keeping order; the fallback removes the parameter', () => {
    const q = { country_code: 'id', section: 'summary', page: '2' };
    expect(Object.keys(writeQueryParam(q, 'section', 'detail', 'summary'))).toEqual([
      'country_code',
      'section',
      'page',
    ]);
    expect(writeQueryParam(q, 'section', 'summary', 'summary')).toEqual({ country_code: 'id', page: '2' });
    expect(writeQueryParam({}, 'q', 'lip', '')).toEqual({ q: 'lip' });
  });
});

describe('useQueryParam', () => {
  it('binds a value to the URL with router.replace', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/r', component: { render: () => null } }],
    });
    await router.push('/r?country_code=id');
    const historyLength = window.history.length;
    let section: ReturnType<typeof useQueryParam<'summary' | 'detail'>> | undefined;
    mount(
      defineComponent({
        setup() {
          section = useQueryParam('section', { fallback: 'summary', allowed: ['summary', 'detail'] });
          return () => h('p');
        },
      }),
      { global: { plugins: [router] } },
    );
    expect(section?.value).toBe('summary');
    if (section) section.value = 'detail';
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/r?country_code=id&section=detail');
    expect(section?.value).toBe('detail');
    expect(window.history.length).toBe(historyLength);
  });
});
