import fixture from '../../fixtures/legacy/auth.session.json';
import { STORAGE_KEYS, createAuthStorage } from '@/platform/auth';
import { memoryStorage } from '../../fixtures/memory-storage';

describe('auth storage matches legacy local-storage.js', () => {
  it('uses the shared keys', () => {
    expect({
      USER: STORAGE_KEYS.user,
      IS_FORCE_PASSWORD_CHANGE: STORAGE_KEYS.forcePasswordChange,
      country: STORAGE_KEYS.country,
    }).toEqual(fixture.storageKeys);
  });

  it('getData semantics, including corrupt-value toasts', () => {
    const toasts: string[] = [];
    const storage = createAuthStorage({
      storage: memoryStorage({ obj: '{"a":{"b":1}}', bool: 'false', str: 'plain', bad: '{oops', num: '0' }),
      onCorruptValue: (m) => toasts.push(m),
    });
    for (const { args, result } of fixture.localStorageHelper.getData) {
      const [key, path = null, dflt = null] = args as [string, (string | null)?, unknown?];
      expect(storage.getData(key, path, dflt), JSON.stringify(args)).toStrictEqual(result);
    }
    expect(toasts.map((message) => ({ event: 'toast.error', message }))).toEqual(
      fixture.localStorageHelper.toastsDuringGetData,
    );
  });

  it('setData encodings', () => {
    const mem = memoryStorage();
    const storage = createAuthStorage({ storage: mem });
    for (const { key, input, stored } of fixture.localStorageHelper.setData) {
      storage.setData(key, input);
      expect(mem.getItem(key)).toBe(stored);
    }
  });

  it('clearSession removes the shared session keys only (intentional difference: no clear(), D-05)', () => {
    const mem = memoryStorage({ USER: '{}', IS_FORCE_PASSWORD_CHANGE: 'false', country_code: 'vn', other_app: 'keep' });
    createAuthStorage({ storage: mem }).clearSession();
    expect(mem.snapshot()).toEqual({ other_app: 'keep' });
  });
});
