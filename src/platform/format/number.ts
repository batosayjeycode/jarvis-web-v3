// Number and currency formatting — legacy parity (spec 06, fixture format.numbers.json).
//
// Inputs are `unknown` on purpose: table cells receive whatever the API sent (numbers, numeric
// strings, '', null). Each function reproduces the legacy coercion exactly, including the quirks
// listed in decision D-07; when D-07 is decided, change the function AND add an
// "intentional difference" test next to the fixture test.

export type CountryCode = 'id' | 'vn' | 'sg' | (string & {});

/** Backend `currency_meta` (jarvis-api helpers/currencyHelper.js). */
export interface CurrencyMeta {
  decimal_places?: number;
  thousand_separator?: string;
  decimal_separator?: string;
  rounding?: number;
  columns?: string[];
  footer_columns?: string[];
}

const groupThousands = (digits: string, separator: string): string =>
  digits.replace(/(\d)(?=(\d\d\d)+(?!\d))/g, `$1${separator}`);

/** legacy `currency(value, '', delimiter)`: integer, grouped, no symbol. Cell type `price`. */
export function formatPrice(value: unknown, delimiter = '.'): string {
  let rounded: number | string = Math.round(Number(value));
  if (Number.isNaN(rounded)) rounded = '0';
  return groupThousands(rounded.toString(), delimiter);
}

/**
 * legacy `currency(value)` with symbol. The symbol depends on the URL country: vn → suffix '₫',
 * every other country → prefix 'Rp' (SG included — quirk, D-07). '0' never gets a symbol.
 */
export function formatPriceWithSymbol(value: unknown, country: CountryCode, delimiter = '.'): string {
  const res = formatPrice(value, delimiter);
  if (res === '0') return '0';
  return country === 'vn' ? `${res} ₫` : `Rp ${res}`;
}

/** legacy `formatCurrency(value, meta)` (DE-12080). Cell type `currency`. */
export function formatMoney(value: unknown, meta?: CurrencyMeta | null): string {
  if (!meta) return formatPrice(value);
  const thousandSeparator = meta.thousand_separator || '.';
  if (!meta.decimal_places) return formatPrice(value, thousandSeparator);
  const number = Number(value);
  const [int = '0', dec = ''] = (Number.isNaN(number) ? 0 : number).toFixed(meta.decimal_places).split('.');
  return `${groupThousands(int, thousandSeparator)}${meta.decimal_separator || ','}${dec}`;
}

/**
 * legacy `toFixed(value, total, useComma)`.
 * - useComma = false → a rounded number (cell type `number_without_decimal` uses this with 2 places).
 * - useComma = true  → text with ',' decimals; values ≥ 1000 get '.' grouping, negatives never do (D-07).
 */
export function legacyToFixed(value: unknown, total = 2, useComma = false): number | string {
  if (!value) {
    return total && useComma ? (0).toFixed(total).replaceAll('.', ',') : 0;
  }
  const factor = 10 ** total;
  const number = Math.round(Number(value) * factor) / factor;
  if (!useComma) return number;
  if (number >= 1000) {
    const floor = Math.floor(number);
    if (total > 0) {
      return `${formatPrice(floor)},${(number - floor).toFixed(total).replace('0.', '')}`;
    }
    return formatPrice(floor);
  }
  return (number || 0).toFixed(total).replaceAll('.', ',');
}

/** Cell type `number` (and `number_or_text` for numeric values). */
export const formatDecimal = (value: unknown, places = 2): string => String(legacyToFixed(value, places, true));

/** Cell type `percentage`. */
export const formatPercent = (value: unknown): string => `${formatDecimal(value, 2)}%`;

/** legacy `formatNumber`: number rounded to 2 decimals; NaN-ish input → 0 or NaN exactly as legacy. */
export function formatNumber(value: unknown): number {
  return Number.isNaN(Number(value)) ? 0 : Number(Number.parseFloat(String(value)).toFixed(2));
}

// ---- currency_meta helpers (legacy util/currency-meta.js) ---------------------------------------

export const isCurrencyColumn = (meta: CurrencyMeta | null | undefined, key: string): boolean =>
  Boolean(meta && (meta.columns?.includes(key) || meta.footer_columns?.includes(key)));

export const parseAmount = (value: unknown, meta?: CurrencyMeta | null): number =>
  // No radix, like legacy parseInt(value): '0x1A' → 26. Parity first.
  meta?.decimal_places ? Number.parseFloat(String(value)) : Number.parseInt(String(value));

export function roundAmount(value: unknown, meta?: CurrencyMeta | null): number {
  const number = Number(value) || 0;
  if (!meta?.decimal_places) return Math.round(number);
  const rounding = meta.rounding ?? Number.NaN; // legacy divides by undefined → NaN; parity
  const steps = Math.round(Number((number / rounding).toPrecision(15)));
  return Number((steps * rounding).toFixed(meta.decimal_places));
}

/** CSV cell text for money: '.' decimal, no grouping, padded, never rounded (backend CurrencyHelper.formatCsv). */
export function formatCsvAmount<T>(value: T, meta?: CurrencyMeta | null): T | string {
  if (!meta || value === null || value === undefined || value === '') return value;
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value).trim());
  if (!match) return value;
  const [, sign = '', integer = '', fraction = ''] = match;
  const decimals = fraction.replace(/0+$/, '').padEnd(meta.decimal_places || 0, '0');
  const isZero = !/[1-9]/.test(integer + fraction);
  return `${isZero ? '' : sign}${integer}${decimals ? `.${decimals}` : ''}`;
}

export const excelCurrencyFormat = (meta?: CurrencyMeta | null): string =>
  meta?.decimal_places && meta.decimal_places > 0 ? `#,##0.${'0'.repeat(meta.decimal_places)}` : '#,##0';
