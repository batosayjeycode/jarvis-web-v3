// Cases follow bradcrumb.vue onSelectOptionCountry / syncCountryCode (spec 04 §1).
import { countrySwitchQuery, syncCountry } from '@/platform/country';

describe('country switch query (legacy onSelectOptionCountry)', () => {
  it('keeps only country_code, section and id', () => {
    expect(
      countrySwitchQuery('vn', { section: 'summary', id: '7', brand: 'x', page: '3', country_code: 'id' }),
    ).toEqual({
      country_code: 'vn',
      section: 'summary',
      id: '7',
    });
    expect(countrySwitchQuery('sg', { brand: 'x' })).toEqual({ country_code: 'sg' });
  });
});

describe('URL ⇄ active country (legacy syncCountryCode)', () => {
  const permitted = ['id', 'vn'];

  it('adopts a permitted URL country that differs from the active one', () => {
    expect(syncCountry({ country_code: 'vn' }, 'id', permitted)).toEqual({ kind: 'adopt', country: 'vn' });
  });

  it('rewrites a non-permitted URL country to the active one, as the first parameter', () => {
    const result = syncCountry({ section: 'a', country_code: 'sg', x: '1' }, 'id', permitted);
    expect(result).toEqual({ kind: 'rewrite', query: { country_code: 'id', section: 'a', x: '1' } });
    expect(result.kind === 'rewrite' && Object.keys(result.query)[0]).toBe('country_code');
  });

  it('adds the active country when the URL has none', () => {
    expect(syncCountry({ section: 'a' }, 'vn', permitted)).toEqual({
      kind: 'rewrite',
      query: { country_code: 'vn', section: 'a' },
    });
  });

  it('does nothing when aligned or before a country is known', () => {
    expect(syncCountry({ country_code: 'id' }, 'id', permitted)).toEqual({ kind: 'none' });
    expect(syncCountry({}, null, permitted)).toEqual({ kind: 'none' });
  });
});
