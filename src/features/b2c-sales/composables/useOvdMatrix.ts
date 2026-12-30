// Order Value Distribution matrix (legacy modal "Order Value Distribution Matrix"): the ranges of the active
// country, with add, edit and delete by permission. After a change the list and the OVD chart load again.

import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { useQuery, type UseQueryReturnType } from '@tanstack/vue-query';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';
import {
  createOvdRange,
  deleteOvdRange,
  fetchOvdRanges,
  OVD_MATRIX_KEY,
  updateOvdRange,
  type OvdRange,
  type OvdRangeInput,
} from '../api/sales-operation';
import type { SalesOperation } from './useSalesOperation';

export interface OvdMatrix {
  canRead: ComputedRef<boolean>;
  canAdd: ComputedRef<boolean>;
  canEdit: ComputedRef<boolean>;
  canDelete: ComputedRef<boolean>;
  open: Ref<boolean>;
  ranges: UseQueryReturnType<OvdRange[], Error>;
  busy: Ref<boolean>;
  /** Resolves true when saved. `id` null adds a range. */
  save: (id: string | null, range: OvdRangeInput) => Promise<boolean>;
  remove: (range: OvdRange) => Promise<boolean>;
}

export function useOvdMatrix(page: SalesOperation): OvdMatrix {
  const session = useSessionStore();
  const can = (action: string): boolean => hasAccess(session.state.session, OVD_MATRIX_KEY, action);
  const open = ref(false);
  const busy = ref(false);

  const ranges = useQuery({
    queryKey: computed(() => ['b2c-sales', 'ovd-matrix', page.country.value]),
    queryFn: ({ signal }) => fetchOvdRanges(session.http(), signal),
    enabled: computed(() => open.value && can('read')),
    staleTime: 0,
  });

  async function afterChange(message: string): Promise<void> {
    session.toastSuccess(message);
    const listed = await ranges.refetch();
    if (listed.isError)
      session.toastError('Your change was saved, but the list could not be refreshed. Please reopen this window.');
    await page.reloadOvd();
  }

  async function run(work: () => Promise<void>, done: string, failed: string): Promise<boolean> {
    if (busy.value) return false;
    busy.value = true;
    try {
      await work();
    } catch {
      session.toastError(failed);
      return false;
    } finally {
      busy.value = false;
    }
    await afterChange(done);
    return true;
  }

  return {
    canRead: computed(() => can('read')),
    canAdd: computed(() => can('write')),
    canEdit: computed(() => can('update')),
    canDelete: computed(() => can('delete')),
    open,
    ranges,
    busy,
    save: (id, range) =>
      id === null
        ? run(
            () => createOvdRange(session.http(), range),
            `Range “${range.label}” added.`,
            'The range could not be saved. Please try again.',
          )
        : run(
            () => updateOvdRange(session.http(), id, range),
            `Range “${range.label}” updated.`,
            'The range could not be updated. Please try again.',
          ),
    remove: (range) =>
      run(
        () => deleteOvdRange(session.http(), range.id),
        `Range “${range.label}” deleted.`,
        'The range could not be deleted. Please try again.',
      ),
  };
}
