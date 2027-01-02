// zod/mini: this file is on the start-up path, and the full zod build roughly doubles the entry chunk.
import { z } from 'zod/mini';
import {
  CHUNK_SIZE_VAR,
  LoadingConfigError,
  resolveLoadingStrategy,
  THRESHOLD_VAR,
  type LoadingStrategy,
} from './data/loading-strategy';

const envSchema = z.object({
  VITE_API_BASE_URL: z.url(),
  VITE_SSO_BROKER_URL: z.url(),
  VITE_API_MODE: z._default(z.enum(['real', 'mock']), 'real'),
  /** Origin of the legacy app for routes not rebuilt yet; '' = same origin (coexistence behind nginx). */
  VITE_LEGACY_APP_URL: z._default(z.union([z.literal(''), z.url()]), ''),
  /** SOCO public API (legacy MS_SOCO_PUBLIC_API_URL): signs file uploads. '' = uploads are not offered. */
  VITE_SOCO_PUBLIC_API_URL: z._default(z.union([z.literal(''), z.url()]), ''),
  /** Records per request (ADR-015), default 10000. DATA_LOAD_THRESHOLD is retired and reported if set. */
  [THRESHOLD_VAR]: z.optional(z.unknown()),
  [CHUNK_SIZE_VAR]: z.optional(z.unknown()),
});

export type AppConfig = Omit<z.infer<typeof envSchema>, typeof THRESHOLD_VAR | typeof CHUNK_SIZE_VAR> & {
  loadingStrategy: LoadingStrategy;
};

/** Thrown at start-up; main.ts shows its message instead of the app. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

let cached: AppConfig | null = null;

/** Validated runtime configuration. Throws with every invalid variable listed. */
export function getConfig(env: Record<string, unknown> = import.meta.env): AppConfig {
  if (cached && env === import.meta.env) return cached;
  const problems: string[] = [];
  const result = envSchema.safeParse(env);
  if (!result.success) problems.push(z.prettifyError(result.error));
  let loadingStrategy: LoadingStrategy | null = null;
  try {
    loadingStrategy = resolveLoadingStrategy(env[CHUNK_SIZE_VAR], env[THRESHOLD_VAR]);
  } catch (e) {
    if (!(e instanceof LoadingConfigError)) throw e;
    problems.push(...e.problems.map((p) => `✖ ${p}`));
  }
  if (!result.success || loadingStrategy === null) {
    throw new ConfigError(`Invalid environment configuration:\n${problems.join('\n')}`);
  }
  const { [THRESHOLD_VAR]: _threshold, [CHUNK_SIZE_VAR]: _chunk, ...rest } = result.data;
  const config: AppConfig = { ...rest, loadingStrategy };
  if (env === import.meta.env) cached = config;
  return config;
}
