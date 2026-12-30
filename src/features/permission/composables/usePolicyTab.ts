// Password Policy Config tab state. Legacy loaded the rows when the tab opened (there are no filters), so this tab
// does too, instead of waiting for a Search (ADR-014 is about filtered lists). A saved value replaces its row in
// place: the PUT answers with the stored row, so nothing is fetched again.

import { useQuery } from '@tanstack/vue-query';
import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import { fetchPolicies, POLICY_KEY, updatePolicy } from '../api/permission';
import { ruleOf, valueProblem, type PolicyRow } from '../model/password-policy';

export interface PolicyTab {
  canEdit: ComputedRef<boolean>;
  rows: ComputedRef<PolicyRow[]>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<unknown>;
  retry: () => void;
  /** The row being saved. */
  savingId: Ref<string | null>;
  /** Saves a new value; resolves true when stored. */
  save: (row: PolicyRow, value: string) => Promise<boolean>;
}

export function usePolicyTab(): PolicyTab {
  const session = useSessionStore();
  const query = useQuery({
    queryKey: ['general-config', 'password-policy'],
    queryFn: ({ signal }) => fetchPolicies(session.http(), signal),
  });

  // Values saved on this visit, by id, over what the list returned.
  const saved = ref(new Map<string, PolicyRow>());
  const rows = computed(() => (query.data.value ?? []).map((r) => saved.value.get(r.id) ?? r));

  const savingId = ref<string | null>(null);
  async function save(row: PolicyRow, value: string): Promise<boolean> {
    if (savingId.value) return false;
    const problem = valueProblem(row.key, value);
    if (problem) {
      session.toastError(problem);
      return false;
    }
    const clean = String(Number(value.trim()));
    savingId.value = row.id;
    try {
      const stored = await updatePolicy(session.http(), row, clean);
      saved.value = new Map(saved.value).set(row.id, { ...row, value: stored.value });
      session.toastSuccess(`${ruleOf(row.key).label} saved.`);
      return true;
    } catch {
      session.toastError(`${ruleOf(row.key).label} could not be saved. Please try again.`);
      return false;
    } finally {
      savingId.value = null;
    }
  }

  return {
    canEdit: computed(() => hasAccess(session.state.session, POLICY_KEY, 'update')),
    rows,
    isLoading: computed(() => query.isPending.value),
    error: computed(() => query.error.value),
    retry: () => {
      void query.refetch();
    },
    savingId,
    save,
  };
}
