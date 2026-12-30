// Sales Operation Dashboard filters: state, defaults, legacy URL keys and request params (legacy
// b2c-sociolla/sales-new.vue `resetFilter`, `onSearch`, `finalParams`). The URL format is legacy's, so a link
// opens the same search in both apps.

export type PeriodType = 'yearly' | 'monthly' | 'daily';
export type ValueType = 'gross' | 'valid' | 'net';
export type ValueMode = 'before_discount' | 'after_discount';
export type BrandType = '' | 'exclusive' | 'non exclusive';
export type FilterOptionCategory = 'brand' | 'product_variant' | 'default_product_category' | 'product_owner';

export const PERIOD_TYPES: readonly { value: PeriodType; label: string }[] = [
  { value: 'yearly', label: 'Yearly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'daily', label: 'Daily' },
];
export const VALUE_TYPES: readonly { value: ValueType; label: string }[] = [
  { value: 'gross', label: 'Gross' },
  { value: 'valid', label: 'Valid' },
  { value: 'net', label: 'Net' },
];
export const VALUE_MODES: readonly { value: ValueMode; label: string }[] = [
  { value: 'before_discount', label: 'Before Discount' },
  { value: 'after_discount', label: 'After Discount' },
];
export const BRAND_TYPES: readonly { value: BrandType; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'exclusive', label: 'Internal' },
  { value: 'non exclusive', label: 'External' },
];
/** Legacy `activeIns`; Vietnam uses its own two. */
export const activeInOptions = (country: string): readonly string[] =>
  country === 'vn' ? ['sociolla_vn', 'offline_vn'] : ['sociolla', 'review', 'offline', 'lilla'];

/** A picked Filter Option (legacy treeselect node): the id carries its category, e.g. `brand_12`. */
export interface FilterOptionRef {
  id: string;
  label: string;
  /** Legacy `searchCategory`, e.g. "Brand". */
  category: string;
}
export interface StoreRef {
  id: number | string;
  id_store: string;
  store_name: string;
}

export interface DateRangeValue {
  start: string;
  end: string;
}

export interface SodFilters {
  main: DateRangeValue;
  compare: DateRangeValue;
  periodType: PeriodType;
  valueType: ValueType;
  businessUnit: string;
  filterOptions: FilterOptionRef[];
  /** `order_platform` values. */
  platforms: string[];
  stores: StoreRef[];
  activeIn: string[];
  orderTypes: string[];
  valueMode: ValueMode;
  brandType: BrandType;
  groupPlatform: string;
}

/** `yyyy-MM-dd` parts. */
const parts = (date: string): [number, number, number] => {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return [y, m, d];
};
const ymd = (y: number, m: number, d: number): string => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const daysIn = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Legacy `moment(today).subtract(1, 'months')`: the same day last month, or that month's last day. */
export function sameDayLastMonth(date: string): string {
  const [y, m, d] = parts(date);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return ymd(py, pm, Math.min(d, daysIn(py, pm)));
}

export interface FilterDefaults {
  today: string;
  country: string;
  /** The role's single granted business unit, else ''. */
  businessUnit: string;
  /** The role may only see internal brands. */
  internalBrandOnly: boolean;
}

/** Legacy `resetFilter`: MP is this month to today, CP the same span of last month. */
export function defaultFilters(d: FilterDefaults): SodFilters {
  const [y, m] = parts(d.today);
  const compareEnd = sameDayLastMonth(d.today);
  const [cy, cm] = parts(compareEnd);
  return {
    main: { start: ymd(y, m, 1), end: d.today },
    compare: { start: ymd(cy, cm, 1), end: compareEnd },
    periodType: 'monthly',
    valueType: 'gross',
    businessUnit: d.businessUnit,
    filterOptions: [],
    platforms: [],
    stores: [],
    activeIn: [activeInOptions(d.country)[0] ?? 'sociolla'],
    orderTypes: [],
    valueMode: 'before_discount',
    brandType: d.internalBrandOnly ? 'exclusive' : '',
    groupPlatform: '',
  };
}

type Query = Readonly<Record<string, unknown>>;

const str = (v: unknown): string | undefined => {
  const first = Array.isArray(v) ? (v as unknown[])[0] : v;
  return typeof first === 'string' && first !== '' ? first : undefined;
};
const strings = (v: unknown): string[] =>
  (Array.isArray(v) ? (v as unknown[]) : [v]).filter((s): s is string => typeof s === 'string' && s !== '');

function jsonList(v: unknown): unknown[] {
  const s = str(v);
  if (s === undefined) return [];
  try {
    const parsed: unknown = JSON.parse(s);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = (v: unknown, fallback: string): string => {
  const s = str(v);
  return s && DATE.test(s) ? s : fallback;
};
const oneOf = <T extends string>(v: unknown, list: readonly { value: T }[], fallback: T): T => {
  const s = str(v) ?? '';
  return list.find((o) => o.value === s)?.value ?? fallback;
};

const CATEGORY_PREFIXES: readonly FilterOptionCategory[] = [
  'default_product_category',
  'product_variant',
  'product_owner',
  'brand',
];
/** The category of a Filter Option id, e.g. `brand_12` → brand; null for a group or unknown node. */
export function categoryOf(id: string): FilterOptionCategory | null {
  return CATEGORY_PREFIXES.find((c) => id.startsWith(`${c}_`)) ?? null;
}

/** URL → filters, over the defaults (legacy `onNavigationChange` + `onSetFilterSearch`). */
export function filtersFromQuery(query: Query, defaults: SodFilters, internalBrandOnly = false): SodFilters {
  const brandType = oneOf(query.brand_type, BRAND_TYPES, defaults.brandType);
  return {
    main: { start: date(query.start_date_new, defaults.main.start), end: date(query.end_date_new, defaults.main.end) },
    compare: {
      start: date(query.start_date_compare_new, defaults.compare.start),
      end: date(query.end_date_compare_new, defaults.compare.end),
    },
    periodType: oneOf(query.period_type_new, PERIOD_TYPES, defaults.periodType),
    valueType: oneOf(query.value_type, VALUE_TYPES, defaults.valueType),
    businessUnit: query.business_unit === undefined ? defaults.businessUnit : (str(query.business_unit) ?? ''),
    filterOptions: jsonList(query.filter_option_search).flatMap((n) =>
      isRecord(n) && typeof n.id === 'string' && categoryOf(n.id)
        ? [
            {
              id: n.id,
              label: typeof n.label === 'string' ? n.label : n.id,
              category: typeof n.searchCategory === 'string' ? n.searchCategory : '',
            },
          ]
        : [],
    ),
    platforms: jsonList(query.platform).flatMap((p) =>
      isRecord(p) && typeof p.order_platform === 'string' ? [p.order_platform] : typeof p === 'string' ? [p] : [],
    ),
    stores: jsonList(query.store).flatMap((s) =>
      isRecord(s) && typeof s.id_store === 'string' && (typeof s.id === 'number' || typeof s.id === 'string')
        ? [{ id: s.id, id_store: s.id_store, store_name: typeof s.store_name === 'string' ? s.store_name : s.id_store }]
        : [],
    ),
    activeIn:
      query.active_in === undefined
        ? defaults.activeIn
        : jsonList(query.active_in).flatMap((a) =>
            isRecord(a) && typeof a.value === 'string' ? [a.value] : typeof a === 'string' ? [a] : [],
          ),
    orderTypes: strings(query.order_type),
    valueMode: oneOf(query.value_mode, VALUE_MODES, defaults.valueMode),
    // A role limited to internal brands always searches internal brands (legacy and jarvis-api force it).
    brandType: internalBrandOnly ? 'exclusive' : brandType,
    groupPlatform: str(query.group_platform) ?? '',
  };
}

/** Filters → URL query (legacy `onSearch`): empty values are left out; `brand_type` is always written. */
export function filtersToQuery(f: SodFilters): Record<string, string | string[]> {
  const q: Record<string, string | string[]> = {
    section: 'sales-operation-dashboard',
    start_date_new: f.main.start,
    end_date_new: f.main.end,
    start_date_compare_new: f.compare.start,
    end_date_compare_new: f.compare.end,
    period_type_new: f.periodType,
    value_type: f.valueType,
    value_mode: f.valueMode,
    brand_type: f.brandType,
  };
  if (f.businessUnit) q.business_unit = f.businessUnit;
  if (f.groupPlatform) q.group_platform = f.groupPlatform;
  if (f.filterOptions.length)
    q.filter_option_search = JSON.stringify(
      f.filterOptions.map((o) => ({ id: o.id, label: o.label, searchCategory: o.category })),
    );
  if (f.platforms.length) q.platform = JSON.stringify(f.platforms.map((p) => ({ id: p, order_platform: p })));
  if (f.stores.length)
    q.store = JSON.stringify(f.stores.map(({ id, id_store, store_name }) => ({ id, id_store, store_name })));
  if (f.activeIn.length) q.active_in = JSON.stringify(f.activeIn.map((v) => ({ label: v, value: v })));
  if (f.orderTypes.length) q.order_type = [...f.orderTypes];
  return q;
}

/** What every Sales Operation Dashboard request sends (legacy `finalParams` for this tab). */
export interface SodParams {
  start_date: string;
  end_date: string;
  start_date_compare: string;
  end_date_compare: string;
  period_type: PeriodType;
  value_type: ValueType;
  value_mode: ValueMode;
  business_unit?: string;
  brand_type?: Exclude<BrandType, ''>;
  group_platform?: string;
  platform?: string[];
  platform_ids?: string[];
  store?: (number | string)[];
  store_mongoid?: string[];
  active_in?: string[];
  order_type?: string[];
  brands?: string[];
  default_product_categories?: string[];
  product_variants?: string[];
  product_owners?: string[];
}

const PARAM_OF: Readonly<Record<FilterOptionCategory, keyof SodParams>> = {
  brand: 'brands',
  default_product_category: 'default_product_categories',
  product_variant: 'product_variants',
  product_owner: 'product_owners',
};

export function requestParams(f: SodFilters): SodParams {
  const p: SodParams = {
    start_date: f.main.start,
    end_date: f.main.end,
    start_date_compare: f.compare.start,
    end_date_compare: f.compare.end,
    period_type: f.periodType,
    value_type: f.valueType,
    value_mode: f.valueMode,
  };
  if (f.businessUnit) p.business_unit = f.businessUnit;
  if (f.brandType) p.brand_type = f.brandType;
  if (f.groupPlatform) p.group_platform = f.groupPlatform;
  if (f.platforms.length) {
    p.platform = [...f.platforms];
    p.platform_ids = [...f.platforms]; // /v2/platforms ids are the order_platform values
  }
  if (f.stores.length) {
    p.store = f.stores.map((s) => s.id);
    p.store_mongoid = f.stores.map((s) => s.id_store);
  }
  if (f.activeIn.length) p.active_in = [...f.activeIn];
  if (f.orderTypes.length) p.order_type = [...f.orderTypes];
  for (const o of f.filterOptions) {
    const category = categoryOf(o.id);
    if (!category) continue;
    const key = PARAM_OF[category] as 'brands';
    (p[key] ??= []).push(o.id.slice(category.length + 1));
  }
  return p;
}
