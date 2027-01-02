// Page state for All Sociolla > Export Report. There is no data on the page: the user picks a report, fills its
// filters and exports; the export dialog queues the background export the worker emails (legacy sent it at
// once, to the user's email). The chosen report is kept in the URL (`?report=`) so a link opens it. Option
// lists load only when the chosen report needs them. See ../README.md.

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { getConfig } from '@/platform/config';
import { countryTimezone } from '@/platform/country';
import type { ExportPlan } from '@/platform/export';
import { todayIn } from '@/platform/format/date-presets';
import { hasAccess } from '@/platform/rbac';
import {
  brandsQueryKey,
  citiesQueryKey,
  fetchBrands,
  fetchCities,
  fetchPlatforms,
  fetchProvinces,
  fetchStores,
  fetchTrackerSources,
  fetchOrderTypes,
  orderTypesQueryKey,
  platformsQueryKey,
  provincesQueryKey,
  storesQueryKey,
  trackerSourcesQueryKey,
  type BrandOption,
  type PlaceOption,
  type PlatformOption,
  type StoreOption,
} from '@/features/resources';
import { uploadCsv, UploadError } from '../api/export-report';
import {
  defaultFilters,
  optionsNeeded,
  problems,
  REPORTS,
  reportOf,
  requestParams,
  roleKeyOf,
  type Field,
  type Report,
  type ReportFilters,
} from '../model/reports';

export const MENU_NAME = 'all_sociolla_export_report';

export interface ExportReportPage {
  /** Reports the role may see (read or export-data), in legacy order. */
  reports: ComputedRef<Report[]>;
  report: ComputedRef<Report | undefined>;
  chooseReport: (key: string | null) => Promise<void>;
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  timeZone: ComputedRef<string>;
  filters: Ref<ReportFilters>;
  /** Shown after Export is pressed with something missing. */
  errors: Ref<Partial<Record<Field, string>>>;
  brands: UseQueryReturnType<BrandOption[], Error>;
  platforms: UseQueryReturnType<PlatformOption[], Error>;
  stores: UseQueryReturnType<StoreOption[], Error>;
  orderTypes: UseQueryReturnType<string[], Error>;
  trackerSources: UseQueryReturnType<string[], Error>;
  cities: UseQueryReturnType<PlaceOption[], Error>;
  provinces: UseQueryReturnType<PlaceOption[], Error>;
  uploadsEnabled: boolean;
  uploading: Ref<boolean>;
  uploadError: Ref<string | null>;
  upload: (file: File) => Promise<void>;
  exportPlan: ComputedRef<ExportPlan | null>;
  exportOpen: Ref<boolean>;
  /** Checks the filters; opens the export dialog when they are complete. */
  startExport: () => void;
  reset: () => void;
}

export function useExportReport(): ExportReportPage {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();
  const http = () => session.http();

  const can = (roleKey: string, action: string): boolean => hasAccess(session.state.session, roleKey, action);
  const canConfigure = computed(() => can('general-config.user-roles', 'read'));
  const country = computed(() => session.state.activeCountry ?? 'id');
  const timeZone = computed(() => countryTimezone(country.value));

  // Legacy lists a report with read or export-data; only export-data can export it.
  const reports = computed(() => REPORTS.filter((r) => can(roleKeyOf(r), 'read') || can(roleKeyOf(r), 'export-data')));
  const report = computed(() => {
    const r = reportOf(route.query['report']);
    return r && reports.value.includes(r) ? r : undefined;
  });
  const canExport = computed(() => (report.value ? can(roleKeyOf(report.value), 'export-data') : false));

  const fresh = (): ReportFilters => defaultFilters(todayIn(timeZone.value));
  const filters = ref<ReportFilters>(fresh());
  const errors = ref<Partial<Record<Field, string>>>({});
  // Another report starts from its defaults (legacy resetFilter on change).
  watch(
    () => [report.value?.key, country.value] as const,
    () => {
      filters.value = fresh();
      errors.value = {};
      uploadError.value = null;
    },
  );
  // A fixed field clears its message.
  watch(filters, (f) => {
    if (!report.value || !Object.keys(errors.value).length) return;
    errors.value = problems(report.value, f);
  });

  async function chooseReport(key: string | null): Promise<void> {
    const query = { ...route.query };
    if (key) query['report'] = key;
    else delete query['report'];
    await router.replace({ path: route.path, query });
  }

  const needs = computed(() => optionsNeeded(report.value));
  const option = <T>(
    key: () => readonly unknown[],
    fetch: (signal: AbortSignal) => Promise<T[]>,
    name: Parameters<typeof needs.value.has>[0],
  ) =>
    useQuery({
      queryKey: computed(key),
      queryFn: ({ signal }) => fetch(signal),
      enabled: computed(() => needs.value.has(name)),
      staleTime: Infinity,
    });
  const brands = option(
    () => brandsQueryKey(country.value),
    (s) => fetchBrands(http(), s),
    'brands',
  );
  const platforms = option(
    () => platformsQueryKey(country.value),
    (s) => fetchPlatforms(http(), s),
    'platforms',
  );
  const stores = option(
    () => storesQueryKey(country.value),
    (s) => fetchStores(http(), s),
    'stores',
  );
  const orderTypes = option(
    () => orderTypesQueryKey(country.value),
    (s) => fetchOrderTypes(http(), s),
    'orderTypes',
  );
  const trackerSources = option(
    () => trackerSourcesQueryKey(country.value),
    (s) => fetchTrackerSources(http(), s),
    'trackerSources',
  );
  const cities = option(
    () => citiesQueryKey(country.value),
    (s) => fetchCities(http(), s),
    'places',
  );
  const provinces = option(
    () => provincesQueryKey(country.value),
    (s) => fetchProvinces(http(), s),
    'places',
  );

  const apiBase = getConfig().VITE_SOCO_PUBLIC_API_URL;
  const uploading = ref(false);
  const uploadError = ref<string | null>(null);
  async function upload(file: File): Promise<void> {
    uploading.value = true;
    uploadError.value = null;
    try {
      const key = await uploadCsv(apiBase, file);
      filters.value = { ...filters.value, reviewFile: { key, name: file.name } };
    } catch (e) {
      uploadError.value = e instanceof UploadError ? e.message : 'The file could not be uploaded. Please try again.';
    } finally {
      uploading.value = false;
    }
  }

  const exportPlan = computed<ExportPlan | null>(() => {
    const r = report.value;
    if (!r) return null;
    const params = requestParams(r, filters.value, stores.data.value ?? []);
    return {
      fileName: r.fileName,
      roleKey: roleKeyOf(r),
      formats: [r.format],
      strategy: 'server',
      server: { request: () => ({ url: r.url, params }) },
    };
  });
  const exportOpen = ref(false);
  function startExport(): void {
    const r = report.value;
    if (!r || !canExport.value) return;
    errors.value = problems(r, filters.value);
    if (Object.keys(errors.value).length) return;
    exportOpen.value = true;
  }

  function reset(): void {
    filters.value = fresh();
    errors.value = {};
    uploadError.value = null;
  }

  return {
    reports,
    report,
    chooseReport,
    canExport,
    canConfigure,
    timeZone,
    filters,
    errors,
    brands,
    platforms,
    stores,
    orderTypes,
    trackerSources,
    cities,
    provinces,
    uploadsEnabled: apiBase !== '',
    uploading,
    uploadError,
    upload,
    exportPlan,
    exportOpen,
    startExport,
    reset,
  };
}
