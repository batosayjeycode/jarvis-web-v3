// Compares URL query records the way pages need it: same keys and values (a value is a string, or a
// string array for a repeated key). Pages use it to tell their own URL writes from outside navigation.
import type { LocationQuery } from 'vue-router';

type QueryRecord = LocationQuery | Readonly<Record<string, string>>;

export function sameQuery(a: QueryRecord, b: QueryRecord): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
}
