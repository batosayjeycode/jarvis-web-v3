import fixture from '../../fixtures/legacy/format.numbers.json';
import { decode } from '../../fixtures/decode';
import {
  excelCurrencyFormat,
  formatCsvAmount,
  formatMoney,
  formatNumber,
  formatPrice,
  formatPriceWithSymbol,
  isCurrencyColumn,
  legacyToFixed,
  parseAmount,
  roundAmount,
  type CurrencyMeta,
} from '@/platform/format/number';

type Row = Record<string, unknown>;
const metas = decode(fixture.metas) as Record<string, CurrencyMeta | undefined>;
const rows = decode(fixture.values) as Row[];
const label = (v: unknown): string => (typeof v === 'string' ? JSON.stringify(v) : String(v));

/** Maps each fixture column to the v3 function that must reproduce it. */
const columns: Record<string, (v: unknown) => unknown> = {
  'toFixed(v)': (v) => legacyToFixed(v),
  'toFixed(v, 0)': (v) => legacyToFixed(v, 0),
  'toFixed(v, 2, true)': (v) => legacyToFixed(v, 2, true),
  'toFixed(v, 0, true)': (v) => legacyToFixed(v, 0, true),
  'formatNumber(v)': (v) => formatNumber(v),
  ...Object.fromEntries(
    Object.keys(metas).map((m) => [`formatCurrency(v, ${m})`, (v: unknown) => formatMoney(v, metas[m])]),
  ),
  ...Object.fromEntries(
    Object.keys(metas).map((m) => [`formatCsvAmount(v, ${m})`, (v: unknown) => formatCsvAmount(v, metas[m])]),
  ),
  ...Object.fromEntries(['none', 'sg'].map((m) => [`roundAmount(v, ${m})`, (v: unknown) => roundAmount(v, metas[m])])),
  ...Object.fromEntries(['none', 'sg'].map((m) => [`parseAmount(v, ${m})`, (v: unknown) => parseAmount(v, metas[m])])),
};

describe('number formatting matches legacy (format.numbers.json)', () => {
  for (const [column, fn] of Object.entries(columns)) {
    it.each(rows.map((r) => [label(r['input']), r['input'], r[column]]))(
      `${column} for %s`,
      (_name, input, expected) => {
        expect(fn(input)).toStrictEqual(expected);
      },
    );
  }

  for (const country of ['id', 'vn', 'sg'] as const) {
    const byCountry = decode(fixture.currencyByCountry[country]) as Row[];
    it.each(byCountry.map((r) => [label(r['input']), r]))(`currency() on ${country} for %s`, (_name, r) => {
      const row = r;
      expect(formatPriceWithSymbol(row['input'], country)).toStrictEqual(row['currency(v)']);
      expect(formatPrice(row['input'])).toStrictEqual(row["currency(v, '')"]);
      expect(formatPrice(row['input'], ',')).toStrictEqual(row["currency(v, '', ',')"]);
    });
  }

  it('excelCurrencyFormat', () => {
    for (const [m, expected] of Object.entries(fixture.excelCurrencyFormat))
      expect(excelCurrencyFormat(metas[m])).toBe(expected);
  });

  it('isCurrencyColumn', () => {
    for (const c of fixture.currencyMetaColumns.isCurrencyColumn) {
      expect(isCurrencyColumn(c.meta, c.key)).toBe(c.result);
    }
  });
});
