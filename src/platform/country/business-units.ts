// Business units — legacy parity (spec 04 §3, fixture country.json → businessUnit*).
//
// Legacy reads the country from `?country_code`; v3 passes the active country explicitly (the
// country store keeps the URL and the active country equal, spec 04 v3 contract).

export const ONLINE_BU_BY_COUNTRY: Readonly<Record<string, string>> = { id: 'SBI', vn: 'SBV', sg: 'SBSON' };
export const OFFLINE_BU_BY_COUNTRY: Readonly<Record<string, string>> = { id: 'SRI', vn: 'SRV', sg: 'SBSOF' };
/** orders.order_platform values of the main (non-Lilla) offline store channel. */
export const OFFLINE_STORE_PLATFORMS: readonly string[] = ['offline_store', 'offline_store_sg'];

const ONLINE_CODES = Object.values(ONLINE_BU_BY_COUNTRY);
const OFFLINE_CODES = Object.values(OFFLINE_BU_BY_COUNTRY);

export const isOfflineBusinessUnit = (code: unknown): boolean =>
  typeof code === 'string' && [...OFFLINE_CODES, 'LILLA_OFFLINE'].includes(code);
export const isOnlineBusinessUnit = (code: unknown): boolean => typeof code === 'string' && ONLINE_CODES.includes(code);
export const isOfflineStorePlatform = (platform: unknown): boolean =>
  typeof platform === 'string' && OFFLINE_STORE_PLATFORMS.includes(platform);

export interface BusinessUnitOption {
  label: string;
  value: string;
}

/** The page a business-unit filter is shown on: some codes depend on it. */
export interface BusinessUnitContext {
  country: string;
  path: string;
  section?: string | null;
}

/** Ordered `{ code: label }`; '' is the ALL option. Insertion order is the display order. */
export type BusinessUnitLabels = Record<string, string>;

const normalizeCountry = (country: string | null | undefined): string => (country || 'id').toLowerCase();

/** legacy `businessUnitsLabel(showAll)`. */
export function businessUnitsLabel(ctx: BusinessUnitContext, showAll = false): BusinessUnitLabels {
  const country = normalizeCountry(ctx.country);
  const { path, section } = ctx;
  const excludeB2b = ['b2c-sociolla', 'item-order-synced'].some((p) => path.includes(p));
  const excludeCommerce =
    path.includes('item-order-synced') || (path.includes('financial-report') && section === 'gross-profit');
  const excludeLilla = path.includes('financial-report') && section === 'revenue-monitor';

  if (showAll) {
    // Country-agnostic catalogue for the role editor: a grant is not scoped to one country.
    const all: BusinessUnitLabels = {
      '': 'ALL',
      SBI: 'ONLINE',
      SRI: 'OFFLINE',
      LILLA: 'LILLA ONLINE',
      LILLA_OFFLINE: 'LILLA OFFLINE',
      SBV: 'ONLINE VN',
      SRV: 'OFFLINE VN',
      SBSON: 'ONLINE SG',
      SBSOF: 'OFFLINE SG',
    };
    if (!excludeB2b) all['B2B'] = 'B2B';
    if (!excludeCommerce && country !== 'vn') all['Sociocommerce'] = 'SOCIOCOMMERCE';
    return all;
  }

  if (country === 'vn') return { '': 'ALL', SBV: 'ONLINE', SRV: 'OFFLINE' };
  if (country === 'sg') return { '': 'ALL', SBSON: 'ONLINE', SBSOF: 'OFFLINE' };
  if (country !== 'id') return { '': 'ALL' };

  const labels: BusinessUnitLabels = { '': 'ALL', SBI: 'ONLINE', SRI: 'OFFLINE' };
  if (!excludeLilla) {
    labels['LILLA'] = 'LILLA ONLINE';
    labels['LILLA_OFFLINE'] = 'LILLA OFFLINE';
  }
  if (!excludeB2b) labels['B2B'] = 'B2B';
  if (!excludeCommerce) labels['Sociocommerce'] = 'SOCIOCOMMERCE';
  return labels;
}

const toOptions = (labels: BusinessUnitLabels): BusinessUnitOption[] =>
  Object.entries(labels).map(([value, label]) => ({ label, value }));

/** legacy `businessUnits` computed: every country's codes, no permission filter. */
export const businessUnitOptions = (ctx: BusinessUnitContext): BusinessUnitOption[] =>
  toOptions(businessUnitsLabel(ctx, true));

/** legacy `businessUnitFinal(code)`: remaps an online/offline code to the given country's scheme. */
export function remapBusinessUnit(code: string | null | undefined, country: string): string {
  const c = normalizeCountry(country);
  if (code && OFFLINE_CODES.includes(code)) return OFFLINE_BU_BY_COUNTRY[c] ?? code;
  if (code && ONLINE_CODES.includes(code)) return ONLINE_BU_BY_COUNTRY[c] ?? code;
  return code || '';
}

/** legacy `businessUnitFinal(codes[], showAll)`: the matching options, or `[ALL]` when none match. */
export function businessUnitFinal(
  codes: readonly string[],
  ctx: BusinessUnitContext,
  showAll = false,
): BusinessUnitOption[] {
  const matches = businessUnitOptions(ctx).filter((bu) =>
    codes.includes(showAll ? bu.value : remapBusinessUnit(bu.value, ctx.country)),
  );
  return matches.length ? matches : [{ label: 'ALL', value: '' }];
}

/** The `b2c-sociolla.data-visibility:business-unit` grant, a CSV such as "SBI,SRI". */
export const parseBusinessUnitGrant = (value: unknown): string[] =>
  (typeof value === 'string' && value ? value : '').split(',').filter(Boolean);

export interface BusinessUnitScope {
  /** Granted codes, raw. */
  permissions: string[];
  /** The single granted code remapped to the country, or '' (legacy `businessUnitPerm`). */
  perm: string;
  /** Filter options narrowed to the grant (legacy `businessUnitsFilter`). */
  filter: BusinessUnitOption[];
}

/**
 * legacy `businessUnitPermissions` / `businessUnitPerm` / `businessUnitsFilter`.
 * Parity: the filter compares RAW codes, so a VN user granted `SBI` gets an empty filter while
 * `perm` says `SBV`. Decision D-03 proposes remapping first; change it here with a test when decided.
 */
export function businessUnitScope(grant: unknown, ctx: BusinessUnitContext): BusinessUnitScope {
  const permissions = parseBusinessUnitGrant(grant);
  const perm = remapBusinessUnit(permissions.length === 1 ? permissions[0] : '', ctx.country);
  const filter = toOptions(businessUnitsLabel(ctx)).filter((o) => !permissions.length || permissions.includes(o.value));
  if (!filter.some((o) => o.value === '') && filter.length > 1) filter.unshift({ label: 'ALL', value: '' });
  return { permissions, perm, filter };
}
