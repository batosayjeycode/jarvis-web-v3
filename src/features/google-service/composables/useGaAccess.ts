// Permission checks of a Google Service tab.

import { computed, type ComputedRef } from 'vue';
import { useSessionStore } from '@/app/session';
import { hasAccess } from '@/platform/rbac';

export interface GaAccess {
  canExport: ComputedRef<boolean>;
  canConfigure: ComputedRef<boolean>;
  country: ComputedRef<string>;
}

export function useGaAccess(roleKey: string): GaAccess {
  const session = useSessionStore();
  const can = (key: string, action: string): boolean => hasAccess(session.state.session, key, action);
  return {
    canExport: computed(() => can(roleKey, 'export-data')),
    canConfigure: computed(() => can('general-config.user-roles', 'read')),
    country: computed(() => session.state.activeCountry ?? 'id'),
  };
}
