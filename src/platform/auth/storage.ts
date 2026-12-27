// The ONLY module that touches localStorage (lint rule). Keys and encodings are shared with the
// legacy app on the same origin during cutover (spec 01 §1, fixture auth.session.json →
// localStorageHelper), so a login or logout in either app is seen by the other.

export const STORAGE_KEYS = {
  user: 'USER',
  forcePasswordChange: 'IS_FORCE_PASSWORD_CHANGE',
  country: 'country_code',
} as const;

export const CORRUPT_STORAGE_MESSAGE = 'Something went wrong, contact administrator';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface AuthStorageOptions {
  storage?: StorageLike;
  /** Called when a stored value is not valid JSON (legacy shows an error toast). */
  onCorruptValue?: (message: string) => void;
}

const getPath = (value: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (cur, key) => (cur !== null && typeof cur === 'object' ? (cur as Record<string, unknown>)[key] : undefined),
      value,
    );

export interface AuthStorage {
  getData: (key: string, path?: string | null, defaultValue?: unknown) => unknown;
  setData: (key: string, value: object | string | number | boolean) => void;
  getUser: () => Record<string, unknown> | null;
  setUser: (user: Record<string, unknown>) => void;
  getForcePasswordChange: () => unknown;
  setForcePasswordChange: (value: boolean | string) => void;
  getCountry: () => string | null;
  setCountry: (code: string) => void;
  clearSession: () => void;
}

export function createAuthStorage({
  storage = window.localStorage,
  onCorruptValue,
}: AuthStorageOptions = {}): AuthStorage {
  /**
   * legacy `getData(key, path, default)`: JSON-parses; a falsy parse result (false, 0) returns the
   * RAW string, so a stored "false" reads back as the string "false". Invalid JSON → raw string.
   */
  function getData(key: string, path: string | null = null, defaultValue: unknown = null): unknown {
    const raw = storage.getItem(key);
    if (!raw) return raw || defaultValue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      onCorruptValue?.(CORRUPT_STORAGE_MESSAGE);
    }
    if (path && parsed) {
      const value = getPath(parsed, path);
      return value === undefined ? defaultValue : value;
    }
    return parsed || raw || defaultValue;
  }

  /** legacy `setData`: objects as JSON, everything else via toString(). */
  function setData(key: string, value: object | string | number | boolean): void {
    storage.setItem(key, typeof value === 'object' ? JSON.stringify(value) : value.toString());
  }

  return {
    getData,
    setData,
    getUser: (): Record<string, unknown> | null => {
      const value = getData(STORAGE_KEYS.user);
      return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
    },
    setUser: (user: Record<string, unknown>): void => {
      setData(STORAGE_KEYS.user, user);
    },
    /** "true"/"false" string flag, read raw (legacy compares against 'false'). */
    getForcePasswordChange: (): unknown => getData(STORAGE_KEYS.forcePasswordChange),
    setForcePasswordChange: (value: boolean | string): void => {
      setData(STORAGE_KEYS.forcePasswordChange, value);
    },
    getCountry: (): string | null => storage.getItem(STORAGE_KEYS.country),
    setCountry: (code: string): void => {
      storage.setItem(STORAGE_KEYS.country, code);
    },
    /**
     * Logout. Legacy calls `localStorage.clear()`, wiping every key on the shared origin. v3 removes
     * the session keys explicitly (spec 01 v3 contract, decision D-05); legacy still sees a logout.
     */
    clearSession: (): void => {
      for (const key of Object.values(STORAGE_KEYS)) storage.removeItem(key);
    },
  };
}

/** Keys whose change in another tab or app means the session changed (storage event sync). */
export const isSessionStorageKey = (key: string | null): boolean =>
  key === null || key === STORAGE_KEYS.user || key === STORAGE_KEYS.country;

/** v3-only UI preferences: device-wide, kept across logins (not session data, so logout leaves them). */
const SIDEBAR_PINNED_KEY = 'JARVIS_V3_SIDEBAR_PINNED';
export const preferenceStorage = {
  /** null when never set. */
  getSidebarPinned: (storage: Pick<Storage, 'getItem'> = window.localStorage): boolean | null => {
    const raw = storage.getItem(SIDEBAR_PINNED_KEY);
    return raw === 'true' ? true : raw === 'false' ? false : null;
  },
  setSidebarPinned: (pinned: boolean, storage: Pick<Storage, 'setItem'> = window.localStorage): void => {
    try {
      storage.setItem(SIDEBAR_PINNED_KEY, String(pinned));
    } catch {
      // Storage full or blocked: the choice still applies until the page reloads.
    }
  },
};

/** Per-tab flags (sessionStorage), e.g. the one-time reload after a stale chunk. Not shared with legacy. */
export const tabStorage: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: (key) => sessionStorage.getItem(key),
  setItem: (key, value) => {
    sessionStorage.setItem(key, value);
  },
};
