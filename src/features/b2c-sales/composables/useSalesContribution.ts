// Sales Contribution cards: their state (kept in the URL as legacy's `arr_duplicate_sales_contribution`) and
// their data. Cards that show /sales-contributions elements share one request per Search; each visual-insight
// element has its own, made when a card first shows it after a Search (never before a Search, ADR-014).

import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQueries } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { isOfflineBusinessUnit } from '@/platform/country/business-units';
import { fetchContributions, fetchVisualInsight, type SplitRows } from '../api/sales-operation';
import { cardsFromQuery, cardsToQuery, defaultCard, elementOf, type ContributionCard } from '../model/contribution';
import type { SalesOperation } from './useSalesOperation';

const URL_KEY = 'arr_duplicate_sales_contribution';

export interface SourceState {
  data: SplitRows | undefined;
  loading: boolean;
  error: unknown;
  retry: () => void;
}

export interface SalesContribution {
  cards: Ref<ContributionCard[]>;
  update: (index: number, change: Partial<ContributionCard>) => void;
  duplicate: (index: number) => void;
  remove: (index: number) => void;
  /** The data of an element's source for the current Search. */
  source: (element: string) => SourceState;
  offline: ComputedRef<boolean>;
}

export function useSalesContribution(page: SalesOperation): SalesContribution {
  const route = useRoute();
  const router = useRouter();
  const session = useSessionStore();
  const offline = computed(() => isOfflineBusinessUnit(page.applied.value?.filters.businessUnit));

  const cards = ref<ContributionCard[]>(cardsFromQuery(route.query[URL_KEY]) ?? [defaultCard(false)]);

  function write(): void {
    const value = cardsToQuery(cards.value);
    if (route.query[URL_KEY] === value) return;
    void router.replace({ path: route.path, query: { ...route.query, [URL_KEY]: value } });
  }
  // Legacy: each Search splits the cards by Store (offline unit) or Platform, unless a link set them.
  watch(
    () => page.applied.value?.id,
    (id) => {
      if (id === undefined || route.query[URL_KEY]) return;
      cards.value = cards.value.map((c) => ({ ...c, split: defaultCard(offline.value).split }));
    },
  );

  const update = (index: number, change: Partial<ContributionCard>): void => {
    cards.value = cards.value.map((c, i) => (i === index ? { ...c, ...change } : c));
    write();
  };
  const duplicate = (index: number): void => {
    const card = cards.value[index];
    if (!card) return;
    cards.value = [...cards.value.slice(0, index + 1), { ...card }, ...cards.value.slice(index + 1)];
    write();
  };
  const remove = (index: number): void => {
    if (cards.value.length < 2) return;
    cards.value = cards.value.filter((_, i) => i !== index);
    write();
  };

  // One query per distinct source the cards show, keyed by the Search, so a new Search asks again.
  const sources = computed(() => [...new Set(cards.value.map((c) => elementOf(c.element).source))]);
  const queries = useQueries({
    queries: computed(() =>
      sources.value.map((source) => ({
        queryKey: ['b2c-sales', 'sod', 'contribution', page.country.value, page.applied.value?.id ?? 0, source],
        queryFn: ({ signal }: { signal: AbortSignal }) => {
          const a = page.applied.value;
          if (!a) throw new Error('No search');
          return source === 'contributions'
            ? fetchContributions(session.http(), a.params, signal)
            : fetchVisualInsight(session.http(), a.params, source, signal);
        },
        enabled: page.applied.value !== null && page.active.value.has('sales_contribution'),
        staleTime: Infinity,
        gcTime: 5 * 60_000,
        retry: 0,
      })),
    ),
  });

  function source(element: string): SourceState {
    const i = sources.value.indexOf(elementOf(element).source);
    const q = queries.value[i];
    return {
      data: q?.data,
      loading: q?.isPending === true && q.fetchStatus !== 'idle',
      error: q?.error ?? null,
      retry: () => void q?.refetch(),
    };
  }

  return { cards, update, duplicate, remove, source, offline };
}
