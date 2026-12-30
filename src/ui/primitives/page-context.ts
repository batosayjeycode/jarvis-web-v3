// The shell tells page headers which sidebar menu holds the current page, so the header can show the same icon
// (the page title then reads as part of that menu). Provided by AppShell; without it the header has no icon.
import { computed, inject, provide, type ComputedRef, type InjectionKey } from 'vue';
import type { IconName } from './icons';

const KEY: InjectionKey<ComputedRef<IconName | null>> = Symbol('ui-page-icon');

export const providePageIcon = (icon: () => IconName | null): void => {
  provide(KEY, computed(icon));
};

export const usePageIcon = (): ComputedRef<IconName | null> =>
  inject(
    KEY,
    computed(() => null),
  );
