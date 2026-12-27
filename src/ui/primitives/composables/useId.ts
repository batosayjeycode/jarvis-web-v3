import { useId as vueUseId } from 'vue';

/** A stable, SSR-safe id with a readable prefix (Vue's useId, which needs a component instance). */
export const useUiId = (prefix: string): string => `${prefix}-${vueUseId()}`;
