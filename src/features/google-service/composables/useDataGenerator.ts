// Data Generator tab state. Two sub-tabs, as legacy (`section=saved-query` for the second):
//   Data Preview  pick GA4 dimensions and metrics of a property, then Generate (ADR-014). The report holds
//                 every row; page, Display and sort are local. Each tick re-checks which fields still combine
//                 (greyed out otherwise); the report itself only runs on Generate. Save Query stores the
//                 generated query; Export queues the legacy background CSV.
//   Saved Query   the saved queries of a property whose period lies in the Period, filtered by keyword. Apply
//                 Search opens Data Preview with that query and generates it; Delete asks first.
// Switching sub-tab opens it in its default state (legacy DE-12313).

import { computed, nextTick, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { todayIn } from '@/platform/format/date-presets';
import type { ExportPlan } from '@/platform/export';
import { useClientDataset, type ClientDataset } from '@/platform/data';
import { useSearchQuery, type SearchQuery } from '@/platform/query/search';
import type { GaRow } from '../api/common';
import {
  DATA_GENERATOR_ENDPOINT,
  DATA_GENERATOR_ROLE,
  fetchCompatibility,
  fetchMetadata,
  fetchReport,
  type DataGeneratorParams,
  type GaMetadata,
} from '../api/data-generator';
import {
  deleteSavedQuery,
  fetchSavedQueries,
  saveQuery,
  type SavedQuery,
  type SavedQueryFilter,
} from '../api/saved-query';
import {
  generateProblem,
  generatorDefaults,
  generatorFromQuery,
  generatorParams,
  generatorToQuery,
  knownKeys,
  PROBLEM_MESSAGES,
  reportColumns,
  type GeneratorFilters,
} from '../model/data-generator';
import type { GaProperty } from '../model/filters';
import {
  appliedSaved,
  newSavedQuery,
  savedDefaults,
  savedQueryFilter,
  savedRow,
  SAVED_COLUMNS,
  type SavedFilters,
} from '../model/saved-query';
import { sortValueFor, searchTextFor, type GaColumn } from '../model/table';
import { SAVED_QUERY_SECTION } from '../model/tabs';
import { useGaAccess } from './useGaAccess';
import { useGaForm } from './useGaForm';
import { useGaProperties } from './useGaProperties';

export type GeneratorView = 'preview' | 'saved';

export interface AppliedReport {
  filters: GeneratorFilters;
  params: DataGeneratorParams;
  columns: GaColumn[];
}

export interface AppliedSavedSearch {
  filters: SavedFilters;
  filter: SavedQueryFilter;
}

export interface Incompatible {
  dimensions: ReadonlySet<string>;
  metrics: ReadonlySet<string>;
}

export interface DataGenerator {
  view: ComputedRef<GeneratorView>;
  changeView: (view: GeneratorView) => Promise<void>;
  properties: UseQueryReturnType<GaProperty[], Error>;
  timeZone: ComputedRef<string>;
  canExport: ComputedRef<boolean>;
  notify: (message: string) => void;
  // Data Preview
  filters: Ref<GeneratorFilters>;
  metadata: UseQueryReturnType<GaMetadata, Error>;
  incompatible: Readonly<Ref<Incompatible>>;
  toggle: (kind: 'dimensions' | 'metrics', key: string, on: boolean) => void;
  report: SearchQuery<AppliedReport, GaRow[]>;
  reportTable: ClientDataset<GaRow>;
  filtersChanged: ComputedRef<boolean>;
  exportPlan: ComputedRef<ExportPlan | null>;
  generate: (known?: GaMetadata) => Promise<void>;
  resetPreview: () => Promise<void>;
  saving: Readonly<Ref<boolean>>;
  save: (name: string) => Promise<boolean>;
  // Saved Query
  savedFilters: Ref<SavedFilters>;
  saved: SearchQuery<AppliedSavedSearch, SavedQuery[]>;
  savedTable: ClientDataset<GaRow>;
  savedColumns: readonly GaColumn[];
  searchSaved: () => Promise<void>;
  resetSaved: () => void;
  /** The saved query being applied (its `_id`): only that row's Apply Search shows loading. */
  applyingId: Readonly<Ref<string | null>>;
  apply: (id: string) => Promise<void>;
  /** The saved query being deleted (its `_id`): only that row's Delete shows loading. */
  deletingId: Readonly<Ref<string | null>>;
  remove: (id: string) => Promise<boolean>;
}

const NO_INCOMPATIBLE: Incompatible = { dimensions: new Set(), metrics: new Set() };

export function useDataGenerator(): DataGenerator {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();
  const access = useGaAccess(DATA_GENERATOR_ROLE);
  const properties = useGaProperties();
  const notify = (message: string): void => {
    session.toastError(message);
  };

  const view = computed<GeneratorView>(() => (route.query.section === SAVED_QUERY_SECTION ? 'saved' : 'preview'));

  // ---- Data Preview -------------------------------------------------------------------------------------
  const form = useGaForm<GeneratorFilters>({
    // The preview's URL has no section; on Saved Query the URL is only the section, so the preview resets.
    section: () => '',
    defaults: generatorDefaults,
    fromQuery: generatorFromQuery,
    toQuery: generatorToQuery,
    properties: properties.data,
  });
  const filters = form.filters;
  const timeZone = form.timeZone;

  const propertyId = computed(() => (view.value === 'preview' ? (filters.value.property?.id ?? null) : null));
  const metadataKey = (id: string) => ['google-service', 'metadata', id] as const;
  const metadata = useQuery({
    queryKey: computed(() => metadataKey(propertyId.value ?? '')),
    queryFn: ({ signal }) => fetchMetadata(session.http(), propertyId.value ?? '', signal),
    enabled: computed(() => propertyId.value !== null),
    staleTime: Infinity,
  });

  function toggle(kind: 'dimensions' | 'metrics', key: string, on: boolean): void {
    const current = filters.value[kind];
    const next = on ? (current.includes(key) ? current : [...current, key]) : current.filter((k) => k !== key);
    filters.value = { ...filters.value, [kind]: next };
  }

  // Compatibility: re-checked on every change of the picked fields (latest answer wins).
  const incompatible = shallowRef<Incompatible>(NO_INCOMPATIBLE);
  const compatible = ref(true);
  let checkId = 0;
  async function checkCompatibility(f: GeneratorFilters): Promise<boolean> {
    const id = ++checkId;
    if (!f.property || (!f.dimensions.length && !f.metrics.length)) {
      incompatible.value = NO_INCOMPATIBLE;
      compatible.value = true;
      return true;
    }
    try {
      const result = await fetchCompatibility(session.http(), {
        property_id: f.property.id,
        dimensions: f.dimensions,
        metrics: f.metrics,
      });
      if (id !== checkId) return compatible.value;
      incompatible.value = { dimensions: new Set(result.dimensions), metrics: new Set(result.metrics) };
      compatible.value = result.compatible;
      if (!result.compatible) notify(PROBLEM_MESSAGES.incompatible);
      return result.compatible;
    } catch {
      return compatible.value; // legacy: a failed check changes nothing
    }
  }
  watch(
    () =>
      view.value === 'preview'
        ? JSON.stringify([filters.value.property?.id, filters.value.dimensions, filters.value.metrics])
        : null,
    (key, previous) => {
      if (key !== null && key !== previous) void checkCompatibility(filters.value);
    },
    { immediate: true },
  );

  const report = useSearchQuery<AppliedReport, GaRow[]>({
    key: (a) => ['google-service', 'data-generator', access.country.value, a.params],
    fetch: (a, signal) => fetchReport(session.http(), a.params, signal),
    scope: () => [access.country.value, view.value],
  });
  const reportColumnsNow = computed(() => report.applied.value?.columns ?? []);
  const reportTable = useClientDataset<GaRow>(report.data, {
    valueFor: (row, key) => sortValueFor(reportColumnsNow.value)(row, key),
    searchText: (row) => searchTextFor(reportColumnsNow.value)(row),
  });

  const filtersChanged = computed(() => {
    const applied = report.applied.value;
    return applied !== null && form.differs(applied.filters, filters.value);
  });

  let generating = false;
  /** Generate; `known` is the property's metadata when the caller already has it (Apply Search). */
  async function generate(known?: GaMetadata): Promise<void> {
    if (generating || report.isLoading.value) return;
    const meta = known ?? metadata.data.value;
    // Only fields the property still has (a link may name fields GA4 dropped).
    const f: GeneratorFilters = {
      ...filters.value,
      dimensions: meta ? knownKeys(filters.value.dimensions, meta.dimensions) : [...filters.value.dimensions],
      metrics: meta ? knownKeys(filters.value.metrics, meta.metrics) : [...filters.value.metrics],
    };
    const problem = generateProblem(f, compatible.value);
    const params = generatorParams(f);
    if (problem || !params || !meta) {
      notify(PROBLEM_MESSAGES[problem ?? 'metric']);
      return;
    }
    generating = true;
    try {
      reportTable.resetView();
      filters.value = f;
      await form.persist(f);
      await report.submit({ filters: f, params, columns: reportColumns(f, meta) });
    } finally {
      generating = false;
    }
  }

  async function resetPreview(): Promise<void> {
    report.clear();
    reportTable.resetView();
    await form.resetForm();
  }

  // Legacy onDownloadCsv: the background CSV (worker ga-data-generator) of the generated report, in the
  // table's order; no paging.
  const exportPlan = computed<ExportPlan | null>(() => {
    const applied = report.applied.value;
    if (!applied || !report.data.value?.length) return null;
    return {
      fileName: 'Data analytics',
      roleKey: DATA_GENERATOR_ROLE,
      formats: ['csv'],
      server: {
        request: () => {
          const sort = reportTable.sort.value;
          const order = sort ? { order_by: sort.key, order_by_type: sort.direction.toUpperCase() } : {};
          return { url: DATA_GENERATOR_ENDPOINT, params: { ...applied.params, ...order } };
        },
      },
    };
  });

  const saving = ref(false);
  async function save(name: string): Promise<boolean> {
    const applied = report.applied.value;
    const body = applied ? newSavedQuery(name, applied.filters, timeZone.value) : null;
    if (!body || !body.name) return false;
    saving.value = true;
    try {
      await saveQuery(session.http(), body);
      session.toastSuccess('Query saved');
      return true;
    } catch {
      notify('The query could not be saved. Please try again.');
      return false;
    } finally {
      saving.value = false;
    }
  }

  // ---- Saved Query --------------------------------------------------------------------------------------
  const savedFilters = ref<SavedFilters>(savedDefaults(todayIn(timeZone.value)));
  watch(
    [properties.data, () => savedFilters.value.property] as const,
    ([list, property]) => {
      const first = list?.[0];
      if (!property && first) savedFilters.value = { ...savedFilters.value, property: { ...first } };
    },
    { immediate: true },
  );

  const saved = useSearchQuery<AppliedSavedSearch, SavedQuery[]>({
    key: (a) => ['google-service', 'saved-queries', a.filter],
    fetch: (a, signal) => fetchSavedQueries(session.http(), a.filter, signal),
    scope: () => [access.country.value, view.value],
  });
  const savedRows = computed(() =>
    saved.data.value?.map((q) => savedRow(q, properties.data.value ?? [], timeZone.value)),
  );
  const savedTable = useClientDataset<GaRow>(savedRows, {
    valueFor: sortValueFor(SAVED_COLUMNS),
    searchText: searchTextFor(SAVED_COLUMNS),
  });

  async function searchSaved(): Promise<void> {
    if (saved.isLoading.value) return;
    const snapshot: SavedFilters = { ...savedFilters.value };
    const filter = savedQueryFilter(snapshot, timeZone.value);
    if (!filter) {
      notify(PROBLEM_MESSAGES.property);
      return;
    }
    savedTable.resetView();
    await saved.submit({ filters: snapshot, filter });
  }

  function resetSaved(): void {
    saved.clear();
    savedTable.resetView();
    savedFilters.value = { ...savedDefaults(todayIn(timeZone.value)), property: properties.data.value?.[0] ?? null };
  }

  const baseQuery = (): Record<string, string> => {
    const code = route.query.country_code;
    return typeof code === 'string' && code ? { country_code: code } : {};
  };

  async function changeView(next: GeneratorView): Promise<void> {
    if (next === view.value) return;
    resetSaved();
    reportTable.resetView();
    await router.push({
      path: route.path,
      query: { ...baseQuery(), ...(next === 'saved' ? { section: SAVED_QUERY_SECTION } : {}) },
    });
  }

  const applyingId = ref<string | null>(null);
  async function apply(id: string): Promise<void> {
    const query = saved.data.value?.find((q) => q._id === id);
    // One apply at a time: it ends on Data Preview, so a second one would race it.
    if (!query || applyingId.value !== null) return;
    if (!query.property_id) {
      notify("This saved query was made for Universal Analytics and can't be applied in GA4, please delete it");
      return;
    }
    applyingId.value = id;
    try {
      const meta = await fetchMetadata(session.http(), query.property_id);
      const result = appliedSaved(query, properties.data.value ?? [], meta, timeZone.value);
      if (!result) return;
      // Data Preview with the saved period, property and keyword; then tick the saved fields and generate.
      await router.push({
        path: route.path,
        query: { ...baseQuery(), ...generatorToQuery({ ...result.filters, dimensions: [], metrics: [] }) },
      });
      await nextTick();
      filters.value = result.filters;
      if (!result.filters.metrics.length) {
        notify('This saved query has no metrics that exist in GA4, please pick new ones');
        return;
      }
      if (result.skipped > 0) {
        session.toastSuccess(`${String(result.skipped)} saved field(s) no longer exist in GA4 and were skipped`);
      }
      if (!(await checkCompatibility(result.filters))) return;
      await generate(meta);
    } catch {
      notify('Failed to load the saved query, please try again');
    } finally {
      applyingId.value = null;
    }
  }

  const deletingId = ref<string | null>(null);
  async function remove(id: string): Promise<boolean> {
    if (deletingId.value !== null) return false;
    deletingId.value = id;
    try {
      await deleteSavedQuery(session.http(), id);
      session.toastSuccess('Saved query deleted');
      // The same search again (legacy lists again after a delete), without the deleted query.
      const again = saved.applied.value;
      if (again) await saved.submit(again);
      return true;
    } catch {
      notify('Delete Failed');
      return false;
    } finally {
      deletingId.value = null;
    }
  }

  return {
    view,
    changeView,
    properties,
    timeZone,
    canExport: access.canExport,
    notify,
    filters,
    metadata,
    incompatible,
    toggle,
    report,
    reportTable,
    filtersChanged,
    exportPlan,
    generate,
    resetPreview,
    saving,
    save,
    savedFilters,
    saved,
    savedTable,
    savedColumns: SAVED_COLUMNS,
    searchSaved,
    resetSaved,
    applyingId,
    apply,
    deletingId,
    remove,
  };
}
