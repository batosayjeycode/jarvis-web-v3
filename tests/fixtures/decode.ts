// Decodes the tagged values in tests/fixtures/legacy/*.json (see manifest.json → encoding).
export function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value === null || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  if (record['$undefined'] === true) return undefined;
  if (typeof record['$number'] === 'string') {
    return { NaN: Number.NaN, Infinity: Infinity, '-Infinity': -Infinity, '-0': -0 }[record['$number']];
  }
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, decode(v)]));
}
