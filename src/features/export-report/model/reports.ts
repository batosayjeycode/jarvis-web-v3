// The reports of All Sociolla > Export Report (legacy all-sociolla/export-report.vue `export_file_list`): each is
// a background export of one jarvis-api endpoint, with its own filters. Legacy's permission list names 22 reports;
// only these 10 are still offered (the rest were removed from the page). Each report lists only the filters its
// endpoint reads: legacy also showed some the server ignores (see ../README.md).

import type { ExportFormat } from '@/platform/export';

export type ReportKey =
  | 'automation-query'
  | 'automation-query-gwp'
  | 'automation-query-search-keyword'
  | 'automation-query-wishlist'
  | 'automation-query-socobox'
  | 'automation-query-check-user-review'
  | 'automation-query-top-sku'
  | 'offline-order-price-log'
  | 'shopping-cart-cancellation-logs'
  | 'cart-product-log-delete';

/** The form fields a report shows. */
export type Field =
  | 'period'
  | 'brands'
  | 'platforms'
  | 'stores'
  | 'orderTypes'
  | 'valueType'
  | 'valueMode'
  | 'searchFileType'
  | 'periodType'
  | 'trackerSources'
  | 'freebiesId'
  | 'identifier'
  | 'reviewType'
  | 'reviewKeywords'
  | 'reviewFile'
  | 'area'
  | 'numberOfSku';

export interface Report {
  key: ReportKey;
  name: string;
  /** What the report holds, in one line. */
  description: string;
  /** `all-sociolla.export-report-<permission>`. */
  permission: string;
  url: string;
  fields: readonly Field[];
  format: ExportFormat;
  fileName: string;
}

const file = (key: string): string =>
  `Export Report - ${key
    .split('-')
    .map((w) => (w[0] ?? '').toUpperCase() + w.slice(1))
    .join(' ')}`; // legacy startCase(value)

export const REPORTS: readonly Report[] = [
  {
    key: 'automation-query',
    name: 'User Purchase Certain Brand',
    description: 'Users who bought the chosen brands in the period.',
    permission: 'user-purchase-certain-brand',
    url: '/v2/automation-query-user-purchase-certain-brand',
    fields: ['period', 'brands'],
    format: 'csv',
    fileName: file('automation-query'),
  },
  {
    key: 'automation-query-gwp',
    name: 'GWP Order',
    description: 'Orders with a gift with purchase.',
    permission: 'gwp-order',
    url: '/v2/automation-query-gwp',
    fields: ['period', 'platforms', 'stores', 'orderTypes', 'valueType'],
    format: 'csv',
    fileName: file('automation-query-gwp'),
  },
  {
    key: 'automation-query-search-keyword',
    name: 'Search Report',
    description: 'Searched keywords, in total per platform or per period.',
    permission: 'search-keyword',
    url: '/v2/automation-query-search-keyword/list',
    fields: ['period', 'searchFileType', 'periodType', 'trackerSources'],
    format: 'csv',
    fileName: file('automation-query-search-keyword'),
  },
  {
    key: 'automation-query-wishlist',
    name: 'Product Wishlist User',
    description: 'Users who added the chosen brands’ products to their wishlist.',
    permission: 'product-wishlist-user',
    url: '/v2/automation-query-wishlist',
    fields: ['period', 'platforms', 'brands'],
    format: 'csv',
    fileName: file('automation-query-wishlist'),
  },
  {
    key: 'automation-query-socobox',
    name: 'Socobox Report',
    description: 'Socobox reviews of one freebie.',
    permission: 'socobox',
    url: '/v2/automation-query-socobox',
    fields: ['period', 'freebiesId'],
    format: 'csv',
    fileName: file('automation-query-socobox'),
  },
  {
    key: 'automation-query-check-user-review',
    name: 'Check User Review',
    description: 'Which users from a CSV file reviewed the chosen products.',
    permission: 'user-review',
    url: '/v2/automation-query/check-user-review',
    fields: ['period', 'identifier', 'reviewType', 'reviewKeywords', 'reviewFile'],
    format: 'csv',
    fileName: file('automation-query-check-user-review'),
  },
  {
    key: 'automation-query-top-sku',
    name: 'Top SKU Per City or Province',
    description: 'The best-selling SKUs per city or province.',
    permission: 'top-sku',
    url: '/v2/automation-query-top-sku',
    fields: ['period', 'platforms', 'area', 'numberOfSku', 'valueType', 'valueMode'],
    format: 'csv',
    fileName: file('automation-query-top-sku'),
  },
  {
    key: 'offline-order-price-log',
    name: 'Offline Order Price Log',
    description: 'Price changes made on offline store orders.',
    permission: 'offline-order-price-log',
    url: '/v2/all/offline-order-price-logs',
    fields: ['period', 'stores'],
    format: 'csv',
    fileName: file('offline-order-price-log'),
  },
  {
    key: 'shopping-cart-cancellation-logs',
    name: 'Shopping Cart Cancellation Log',
    description: 'Offline store carts that were cancelled.',
    permission: 'shopping-cart-cancellation-logs',
    url: '/v2/all/shopping-cart-cancellation-logs',
    fields: ['period', 'stores'],
    format: 'csv',
    fileName: file('shopping-cart-cancellation-logs'),
  },
  {
    key: 'cart-product-log-delete',
    name: 'Cart Product Log - Delete',
    description: 'Products removed from carts.',
    permission: 'cart-product-log-delete',
    url: '/v2/all/export-report/cart-product-log-delete',
    fields: ['period'],
    format: 'xlsx',
    fileName: 'Cart Product Log - Delete',
  },
];

export const reportOf = (key: unknown): Report | undefined => REPORTS.find((r) => r.key === key);
export const roleKeyOf = (report: Report): string => `all-sociolla.export-report-${report.permission}`;

// ---- filter values -------------------------------------------------------------------------------------------

export type ValueType = 'gross' | 'valid' | 'net';
export type ValueMode = 'before-discount' | 'after-discount';
export type SearchFileType = '' | 'total by platform' | 'per period';
export type PeriodType = '' | 'daily' | 'monthly' | 'yearly';
export type Identifier = 'id' | 'email';
export type ReviewType = 'reference' | 'product_name';
export type Area = 'city' | 'province';

export interface ReportFilters {
  start: string;
  end: string;
  /** Brand Mongo ids (`id_brand`). */
  brands: string[];
  /** `order_platform` values. */
  platforms: string[];
  /** Store MySQL ids (the list's `id`). */
  stores: string[];
  orderTypes: string[];
  valueType: ValueType;
  valueMode: ValueMode;
  searchFileType: SearchFileType;
  periodType: PeriodType;
  trackerSources: string[];
  freebiesId: string;
  identifier: Identifier;
  reviewType: ReviewType;
  reviewKeywords: string[];
  /** The uploaded CSV's S3 key, and the file's name for the screen. */
  reviewFile: { key: string; name: string } | null;
  area: Area;
  cities: string[];
  provinces: string[];
  numberOfSku: string;
}

export const VALUE_TYPES = [
  { value: 'gross', label: 'Gross' },
  { value: 'valid', label: 'Valid' },
  { value: 'net', label: 'Net' },
] as const;
export const VALUE_MODES = [
  { value: 'before-discount', label: 'Before Discount' },
  { value: 'after-discount', label: 'After Discount' },
] as const;
/** GET /v2/automation-query-search-keyword/file-type answers this fixed list (no request needed). */
export const SEARCH_FILE_TYPES = [
  { value: 'total by platform', label: 'Total by Platform' },
  { value: 'per period', label: 'Per Period' },
] as const;
export const PERIOD_TYPES = [
  { value: 'daily', label: 'Daily' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
] as const;
export const IDENTIFIERS = [
  { value: 'id', label: 'ID' },
  { value: 'email', label: 'Email' },
] as const;
export const REVIEW_TYPES = [
  { value: 'reference', label: 'Reference' },
  { value: 'product_name', label: 'Product Name' },
] as const;
export const AREAS = [
  { value: 'city', label: 'City' },
  { value: 'province', label: 'Province' },
] as const;

/** Legacy defaults: this month so far, Valid, Before Discount, identifier ID, review type Reference, City. */
export function defaultFilters(today: string): ReportFilters {
  return {
    start: `${today.slice(0, 8)}01`,
    end: today,
    brands: [],
    platforms: [],
    stores: [],
    orderTypes: [],
    valueType: 'valid',
    valueMode: 'before-discount',
    searchFileType: '',
    periodType: '',
    trackerSources: [],
    freebiesId: '',
    identifier: 'id',
    reviewType: 'reference',
    reviewKeywords: [],
    reviewFile: null,
    area: 'city',
    cities: [],
    provinces: [],
    numberOfSku: '',
  };
}

/** An offline store platform: GWP Order then filters by store too (legacy). */
export const isOfflinePlatform = (platform: string): boolean =>
  platform.includes('offline_store') || platform.includes('sociolla_store');

export interface StoreRef {
  /** MySQL id: the form's value. */
  id: number | string;
  /** Mongo id: what the reports filter by. */
  id_store: string;
}

/** Whether a report shows a field now (GWP shows Stores only with an offline store platform). */
export function shows(report: Report, field: Field, f: ReportFilters): boolean {
  if (!report.fields.includes(field)) return false;
  if (report.key === 'automation-query-gwp' && field === 'stores') return f.platforms.some(isOfflinePlatform);
  if (field === 'periodType') return f.searchFileType === 'per period';
  return true;
}

/** What is missing or wrong, by field; empty when the report can be exported. */
export function problems(report: Report, f: ReportFilters): Partial<Record<Field, string>> {
  const out: Partial<Record<Field, string>> = {};
  if (!f.start || !f.end) out.period = 'Choose the period.';
  if (shows(report, 'freebiesId', f) && !f.freebiesId.trim()) out.freebiesId = 'Enter the freebies ID.';
  if (shows(report, 'reviewFile', f) && !f.reviewFile) out.reviewFile = 'Upload the CSV file of users.';
  if (shows(report, 'numberOfSku', f) && f.numberOfSku.trim() && !/^[1-9]\d*$/.test(f.numberOfSku.trim()))
    out.numberOfSku = 'Enter a whole number above 0, or leave it empty for 100.';
  return out;
}

/** The request parameters of a report (legacy `params`, keeping only what the endpoint reads). */
export function requestParams(report: Report, f: ReportFilters, stores: readonly StoreRef[]): Record<string, unknown> {
  const p: Record<string, unknown> = { start_date: f.start, end_date: f.end };
  const on = (field: Field): boolean => shows(report, field, f);
  const list = (key: string, values: readonly string[]): void => {
    if (values.length) p[key] = [...values];
  };
  if (on('brands')) list('brands', f.brands);
  if (on('platforms')) list('platform', f.platforms);
  if (on('stores') && f.stores.length) {
    // Both queries compare with the order's Mongo store id: GWP reads `store`, the store logs `store_mongoid`.
    const mongoIds = stores.filter((s) => f.stores.includes(String(s.id))).map((s) => s.id_store);
    p[report.key === 'automation-query-gwp' ? 'store' : 'store_mongoid'] = mongoIds;
  }
  if (on('orderTypes')) list('order_type', f.orderTypes);
  if (on('valueType')) p.value_type = f.valueType;
  if (on('valueMode')) p.value_mode = f.valueMode;
  if (on('searchFileType') && f.searchFileType) p.file_type = f.searchFileType;
  if (on('periodType') && f.periodType) p.period_type = f.periodType;
  if (on('trackerSources')) list('source', f.trackerSources);
  if (on('freebiesId')) p.freebies_id = f.freebiesId.trim();
  if (on('identifier')) p.identifier = f.identifier;
  if (on('reviewType')) p.review_type = f.reviewType;
  if (on('reviewKeywords')) list('keywords', f.reviewKeywords);
  if (on('reviewFile') && f.reviewFile) p.filename = f.reviewFile.key;
  if (on('area')) {
    p.area = f.area;
    if (f.area === 'city') list('city', f.cities);
    else list('province', f.provinces);
  }
  if (on('numberOfSku') && f.numberOfSku.trim()) p.number_of_sku = Number(f.numberOfSku.trim());
  return p;
}

/** The option lists a report needs (loaded when it is chosen, never before). */
export function optionsNeeded(
  report: Report | undefined,
): Set<'brands' | 'platforms' | 'stores' | 'orderTypes' | 'trackerSources' | 'places'> {
  const out = new Set<'brands' | 'platforms' | 'stores' | 'orderTypes' | 'trackerSources' | 'places'>();
  for (const field of report?.fields ?? []) {
    if (
      field === 'brands' ||
      field === 'platforms' ||
      field === 'stores' ||
      field === 'orderTypes' ||
      field === 'trackerSources'
    )
      out.add(field);
    if (field === 'area') out.add('places');
  }
  return out;
}
