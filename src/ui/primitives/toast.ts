// Toast service (legacy vue-toasted: error + show). Same kind + message while visible restarts
// its timer instead of stacking a duplicate (the HTTP layer can fire the same error many times).
import { readonly, ref, type DeepReadonly, type Ref } from 'vue';

export type ToastKind = 'error' | 'success';
export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

export interface ToastService {
  toasts: Readonly<Ref<DeepReadonly<Toast[]>>>;
  show: (kind: ToastKind, message: string) => void;
  dismiss: (id: number) => void;
}

export function createToastService({ duration = 2000, max = 5 } = {}): ToastService {
  const toasts = ref<Toast[]>([]);
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  let nextId = 0;

  function dismiss(id: number): void {
    clearTimeout(timers.get(id));
    timers.delete(id);
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }
  function schedule(id: number): void {
    clearTimeout(timers.get(id));
    timers.set(
      id,
      setTimeout(() => {
        dismiss(id);
      }, duration),
    );
  }
  function show(kind: ToastKind, message: string): void {
    const existing = toasts.value.find((t) => t.kind === kind && t.message === message);
    if (existing) {
      schedule(existing.id);
      return;
    }
    const id = ++nextId;
    toasts.value = [...toasts.value, { id, kind, message }];
    schedule(id);
    while (toasts.value.length > max) {
      const oldest = toasts.value[0];
      if (oldest) dismiss(oldest.id);
    }
  }

  return { toasts: readonly(toasts), show, dismiss };
}
