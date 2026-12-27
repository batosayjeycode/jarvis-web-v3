// UiFormField ⇄ control wiring: the field owns the ids; the control reads them so the label,
// hint and error are associated without the page passing ids around.
import { computed, inject, provide, type ComputedRef, type InjectionKey } from 'vue';

export interface FormFieldContext {
  id: string;
  describedBy: ComputedRef<string | undefined>;
  invalid: ComputedRef<boolean>;
  required: ComputedRef<boolean>;
  /** A UiFormField label points at the control (`for`), so it needs no aria-label. */
  labelled: boolean;
}

const KEY: InjectionKey<FormFieldContext> = Symbol('ui-form-field');

export const provideFormField = (ctx: FormFieldContext): void => {
  provide(KEY, ctx);
};

/** Inside a UiFormField: its context. Standalone: the control's own values. */
export function useFormField(own: { id: string; invalid: () => boolean; required: () => boolean }): FormFieldContext {
  return (
    inject(KEY, null) ?? {
      id: own.id,
      describedBy: computed(() => undefined),
      invalid: computed(own.invalid),
      required: computed(own.required),
      labelled: false,
    }
  );
}
