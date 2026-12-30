// Runs exports and keeps background export jobs (the reusable mechanism; the per-menu choice lives in each
// page's ExportPlan, see platform/export/plan.ts).
//
// Client exports build the file in the browser and save it at once. Server exports queue a backend job and
// add a card to the export tray; the store then waits for the file (platform/export/poll.ts) and saves it.
// Unlike legacy: waiting backs off and stops at a deadline, pauses while the tab is hidden, stops when its
// card is closed, and survives a reload (jobs are kept in this tab's sessionStorage).

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { useSessionStore } from '@/app/session';
import { tabStorage } from '@/platform/auth';
import { checkFreshAccess } from '@/platform/rbac';
import {
  chooseStrategy,
  csvBlob,
  exportFileName,
  fetchFile,
  pollDelay,
  probeFile,
  saveBlob,
  startServerExport,
  waitDeadline,
  xlsxBlob,
  type ExportFormat,
  type ExportPlan,
  type ExportStrategy,
} from '@/platform/export';

export const JOBS_STORAGE_KEY = 'JARVIS_V3_EXPORT_JOBS';
export const NO_PERMISSION_MESSAGE = 'You no longer have permission to export this data.';

export type ExportJobStatus = 'waiting' | 'saving' | 'done' | 'link' | 'expired' | 'failed';

export interface ExportJob {
  id: string;
  fileName: string;
  format: ExportFormat;
  url: string;
  email: string;
  startedAt: number;
  deadline: number;
  attempt: number;
  status: ExportJobStatus;
}

export interface ExportChoice {
  format: ExportFormat;
  fileName: string;
  email: string;
}

type StoredJob = Pick<ExportJob, 'id' | 'fileName' | 'format' | 'url' | 'email' | 'startedAt' | 'deadline' | 'attempt'>;

function readStored(): StoredJob[] {
  try {
    const raw: unknown = JSON.parse(tabStorage.getItem(JOBS_STORAGE_KEY) ?? '[]');
    return Array.isArray(raw)
      ? raw.filter(
          (j): j is StoredJob =>
            typeof j === 'object' &&
            j !== null &&
            typeof (j as StoredJob).id === 'string' &&
            typeof (j as StoredJob).url === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

export const useExportStore = defineStore('exports', () => {
  const session = useSessionStore();
  const jobs = ref<ExportJob[]>([]);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let sequence = 0;

  const persist = (): void => {
    const waiting: StoredJob[] = jobs.value
      .filter((j) => j.status === 'waiting')
      .map(({ id, fileName, format, url, email, startedAt, deadline, attempt }) => ({
        id,
        fileName,
        format,
        url,
        email,
        startedAt,
        deadline,
        attempt,
      }));
    try {
      tabStorage.setItem(JOBS_STORAGE_KEY, JSON.stringify(waiting));
    } catch {
      // Storage blocked: the jobs still run until the page reloads.
    }
  };

  const find = (id: string): ExportJob | undefined => jobs.value.find((j) => j.id === id);
  const update = (id: string, patch: Partial<ExportJob>): void => {
    const job = find(id);
    if (job) Object.assign(job, patch);
    persist();
  };
  const hidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';

  function schedule(id: string, delay: number): void {
    clearTimeout(timers.get(id));
    timers.set(
      id,
      setTimeout(() => {
        void check(id);
      }, delay),
    );
  }

  async function check(id: string): Promise<void> {
    timers.delete(id);
    const job = find(id);
    if (job?.status !== 'waiting') return;
    if (Date.now() > job.deadline) {
      update(id, { status: 'expired' });
      return;
    }
    if (hidden()) return; // resumed by the visibilitychange listener
    let result: Awaited<ReturnType<typeof probeFile>>;
    try {
      result = await probeFile(job.url);
    } catch {
      result = { ready: false };
    }
    if (find(id)?.status !== 'waiting') return; // closed meanwhile
    if (!result.ready) {
      update(id, { attempt: job.attempt + 1 });
      schedule(id, pollDelay(job.attempt));
      return;
    }
    update(id, { status: 'saving' });
    try {
      const blob = result.blob ?? (await fetchFile(job.url));
      saveBlob(blob, `${job.fileName}.${job.format}`);
      update(id, { status: 'done' });
    } catch {
      // The file exists but the browser may not read it (CORS): offer the link instead.
      update(id, { status: 'link' });
    }
  }

  function addJob(input: Omit<ExportJob, 'id' | 'attempt' | 'status' | 'deadline' | 'startedAt'>): ExportJob {
    sequence += 1;
    const startedAt = Date.now();
    const job: ExportJob = {
      ...input,
      id: `${String(startedAt)}-${String(sequence)}`,
      startedAt,
      deadline: waitDeadline(input.url, startedAt),
      attempt: 0,
      status: 'waiting',
    };
    jobs.value.push(job);
    persist();
    schedule(job.id, pollDelay(0));
    return job;
  }

  /** Closes a card; a job still waiting stops checking. */
  function dismiss(id: string): void {
    clearTimeout(timers.get(id));
    timers.delete(id);
    jobs.value = jobs.value.filter((j) => j.id !== id);
    persist();
  }

  /** Re-checks a job now (the card's "Check now"). */
  function checkNow(id: string): void {
    if (find(id)?.status === 'waiting') schedule(id, 0);
  }

  // Reload: pick the waiting jobs of this tab up again.
  for (const stored of readStored()) {
    jobs.value.push({ ...stored, status: 'waiting' });
    schedule(stored.id, 0);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (hidden()) return;
      for (const job of jobs.value) if (job.status === 'waiting' && !timers.has(job.id)) schedule(job.id, 0);
    });
  }

  /** Audit parity: legacy logs `pre_download_csv` before an export; now for both strategies. */
  function logExport(): void {
    session
      .http()
      .post('/user-logs/visit', { url_track: window.location.href, action: 'pre_download_csv' }, { silent: true })
      .catch(() => undefined);
  }

  /**
   * Runs one export. Throws with a message for the dialog (no permission, too large, bad email...).
   * Resolves with the strategy that ran.
   */
  async function run(plan: ExportPlan, choice: ExportChoice): Promise<ExportStrategy> {
    const strategy = chooseStrategy(plan, choice.format);
    const http = session.http();
    if (!(await checkFreshAccess(http, plan.roleKey, plan.action))) throw new Error(NO_PERMISSION_MESSAGE);
    logExport();

    if (strategy === 'client') {
      const source = plan.client;
      if (!source) throw new Error('This export is not available.');
      const rows = await source.rows();
      const blob = choice.format === 'xlsx' ? await xlsxBlob(rows, source.xlsx) : csvBlob(rows);
      saveBlob(blob, exportFileName(choice.fileName, choice.format));
      return strategy;
    }

    const source = plan.server;
    if (!source) throw new Error('This export is not available.');
    const { url } = await startServerExport(http, source.request(choice.format), choice);
    addJob({
      fileName: choice.fileName.trim() || plan.fileName,
      format: choice.format,
      url,
      email: choice.email.trim(),
    });
    return strategy;
  }

  return {
    jobs: computed(() => jobs.value),
    run,
    dismiss,
    checkNow,
    /** For tests. */
    _check: check,
  };
});
