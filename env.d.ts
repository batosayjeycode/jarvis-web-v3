/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_SSO_BROKER_URL: string;
  readonly VITE_LEGACY_APP_URL?: string;
  readonly VITE_API_MODE: 'real' | 'mock';
  /** ADR-015: set both for hybrid loading, neither for Full Data Loading Mode. */
  readonly DATA_LOAD_THRESHOLD?: string;
  readonly DATA_CHUNK_SIZE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
