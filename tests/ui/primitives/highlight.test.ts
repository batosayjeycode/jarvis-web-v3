// UiHighlight: plain-text marks for one or several terms (legacy span-highlight without v-html).
import { mount } from '@vue/test-utils';
import { UiHighlight, highlightParts } from '@/ui/primitives';

const marked = (text: string, query: string | string[]) =>
  highlightParts(text, query)
    .map((p) => (p.hit ? `[${p.text}]` : p.text))
    .join('');

describe('highlightParts', () => {
  it('marks every occurrence, any case, keeping the original text', () => {
    expect(marked('Serum Glow serum', 'SERUM')).toBe('[Serum] Glow [serum]');
    expect(marked('abc', '')).toBe('abc');
    expect(marked('', 'a')).toBe('');
  });

  it('marks several terms; the longest wins where they overlap (legacy order)', () => {
    expect(marked('Hydrating Toner', ['toner', 'hydra'])).toBe('[Hydra]ting [Toner]');
    expect(marked('skincare skin', ['skin', 'skincare'])).toBe('[skincare] [skin]');
    expect(marked('a.b*c', ['.', '*'])).toBe('a[.]b[*]c');
    expect(marked('Glow', ['  ', 'x'])).toBe('Glow');
  });

  it('ignores accents both ways and keeps the original characters', () => {
    expect(marked('Café Crème', ['cafe', 'CREME'])).toBe('[Café] [Crème]');
    expect(marked('Cafe', 'café')).toBe('[Cafe]');
  });
});

describe('UiHighlight', () => {
  it('renders matches in <mark> and never as markup', () => {
    const w = mount(UiHighlight, { props: { text: '<b>Glow</b> glow', query: ['glow'] } });
    expect(w.findAll('mark').map((m) => m.text())).toEqual(['Glow', 'glow']);
    expect(w.find('b').exists()).toBe(false);
    expect(w.text()).toBe('<b>Glow</b> glow');
  });
});
