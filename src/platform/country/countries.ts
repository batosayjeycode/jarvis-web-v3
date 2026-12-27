// Countries (tenants) — legacy parity (spec 04 §2, fixture country.json → countryConfig, byHost).

export interface CountryInfo {
  readonly label: string;
  readonly timezone: string;
  readonly currency: string;
  readonly symbol: string;
  readonly phone: string;
}

export const COUNTRY_CONFIG = {
  id: { label: 'Indonesia', timezone: 'Asia/Jakarta', currency: 'IDR', symbol: 'Rp', phone: '+62' },
  vn: { label: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh', currency: 'VND', symbol: '₫', phone: '+84' },
  sg: { label: 'Singapore', timezone: 'Asia/Singapore', currency: 'SGD', symbol: 'S$', phone: '+65' },
} as const satisfies Record<string, CountryInfo>;

export type SupportedCountry = keyof typeof COUNTRY_CONFIG;
export const SUPPORTED_COUNTRIES = Object.keys(COUNTRY_CONFIG) as SupportedCountry[];
export const DEFAULT_COUNTRY: SupportedCountry = 'id';

export const isSupportedCountry = (code: unknown): code is SupportedCountry =>
  typeof code === 'string' && Object.hasOwn(COUNTRY_CONFIG, code);

/** Unknown codes fall back to Indonesia, as legacy does. */
export const countryInfo = (code?: string | null): CountryInfo =>
  isSupportedCountry(code) ? COUNTRY_CONFIG[code] : COUNTRY_CONFIG[DEFAULT_COUNTRY];

export const countryLabel = (code?: string | null): string => countryInfo(code).label;
export const countryTimezone = (code?: string | null): string => countryInfo(code).timezone;

export const countryOptions = (): { value: SupportedCountry; name: string }[] =>
  SUPPORTED_COUNTRIES.map((value) => ({ value, name: COUNTRY_CONFIG[value].label }));

/**
 * legacy `getCountry()`: the first non-id code the host contains. v3 uses it only as the default
 * before a session exists; dates and requests follow the active country (decision D-02).
 */
export function countryFromHost(host: string): SupportedCountry {
  return SUPPORTED_COUNTRIES.find((code) => code !== 'id' && host.includes(code)) ?? DEFAULT_COUNTRY;
}

/** Suffix for per-country role keys (`store-filter-vn`): id → '', anything else → `-<code>`. */
export function countryKeySuffix(code?: string | null, activeCountry?: string | null): string {
  const resolved = code || activeCountry || DEFAULT_COUNTRY;
  return resolved === 'id' ? '' : `-${resolved}`;
}
