// Data Generator (legacy google-services/data-generator.vue): the picked dimensions and metrics, the URL
// format, the request and the report's columns. The URL keeps legacy's keys: the scope, `keywords`, and
// `dimensions` / `metrics` as JSON arrays of GA4 apiNames.

import type { LocationQuery } from 'vue-router';
import type { DataGeneratorParams, GaField, GaMetadata } from '../api/data-generator';
import { defaultScope, scopeFromQuery, scopeParams, scopeToQuery, str, type GaScope } from './filters';
import { formatCount, startCase } from './format';
import { numberColumn, textColumn, type GaColumn } from './table';

export interface GeneratorFilters extends GaScope {
  keywords: string;
  /** Picked GA4 apiNames. */
  dimensions: string[];
  metrics: string[];
}

export const generatorDefaults = (today: string): GeneratorFilters => ({
  ...defaultScope(today),
  keywords: '',
  dimensions: [],
  metrics: [],
});

function keysFromQuery(value: unknown): string[] {
  try {
    const parsed: unknown = JSON.parse(str(value));
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string' && k !== '') : [];
  } catch {
    return [];
  }
}

export const generatorFromQuery = (query: LocationQuery, d: GeneratorFilters): GeneratorFilters => ({
  ...scopeFromQuery(query, d),
  keywords: str(query.keywords),
  dimensions: keysFromQuery(query.dimensions),
  metrics: keysFromQuery(query.metrics),
});

export const generatorToQuery = (f: GeneratorFilters): Record<string, string> => ({
  ...scopeToQuery(f),
  ...(f.keywords.trim() ? { keywords: f.keywords.trim() } : {}),
  ...(f.dimensions.length ? { dimensions: JSON.stringify(f.dimensions) } : {}),
  ...(f.metrics.length ? { metrics: JSON.stringify(f.metrics) } : {}),
});

/** Only keys the property's metadata knows (old links may hold fields GA4 no longer has). */
export function knownKeys(keys: readonly string[], fields: readonly GaField[]): string[] {
  const known = new Set(fields.map((f) => f.key));
  return keys.filter((k) => known.has(k));
}

export type GenerateProblem = 'property' | 'metric' | 'dimension' | 'incompatible';

export const PROBLEM_MESSAGES: Readonly<Record<GenerateProblem, string>> = {
  property: 'Please select Property',
  metric: 'Select at least 1 metric',
  dimension: 'Select at least 1 dimension',
  incompatible: 'The selected dimensions & metrics cannot be combined in GA4, please untick one of them',
};

/** Why Generate cannot run, or null. GA4 needs at least one metric; jarvis-api also needs a dimension. */
export function generateProblem(f: GeneratorFilters, compatible: boolean): GenerateProblem | null {
  if (!f.property) return 'property';
  if (!f.metrics.length) return 'metric';
  if (!f.dimensions.length) return 'dimension';
  if (!compatible) return 'incompatible';
  return null;
}

export function generatorParams(f: GeneratorFilters): DataGeneratorParams | null {
  const scope = scopeParams(f);
  if (!scope) return null;
  return {
    ...scope,
    dimensions: [...f.dimensions],
    metrics: [...f.metrics],
    ...(f.keywords.trim() ? { keywords: f.keywords.trim() } : {}),
  };
}

/** Whole-number metrics read like legacy `price` (rounded, grouped); others as GA4 sends them. */
const INTEGER_TYPES = ['TYPE_INTEGER'];
const asSent = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/**
 * The report's columns: the picked dimensions, then the picked metrics, each in the metadata's order (legacy
 * `formatTableStructure`), headed with legacy `startCase` of the apiName.
 */
export function reportColumns(f: Pick<GeneratorFilters, 'dimensions' | 'metrics'>, metadata: GaMetadata): GaColumn[] {
  const dims = metadata.dimensions
    .filter((d) => f.dimensions.includes(d.key))
    .map((d) => textColumn(d.key, startCase(d.key)));
  const metrics = metadata.metrics
    .filter((m) => f.metrics.includes(m.key))
    .map((m) => numberColumn(m.key, startCase(m.key), INTEGER_TYPES.includes(m.type) ? formatCount : asSent));
  return [...dims, ...metrics];
}

export interface FieldGroup {
  category: string;
  fields: GaField[];
}

/** Fields under their category headings, in the metadata's (category-sorted) order. */
export function groupFields(fields: readonly GaField[]): FieldGroup[] {
  const groups: FieldGroup[] = [];
  for (const field of fields) {
    const last = groups.at(-1);
    if (last && last.category === field.category) last.fields.push(field);
    else groups.push({ category: field.category, fields: [field] });
  }
  return groups;
}

/** Name filter of the field lists (case-insensitive, anywhere in the name). */
export const fieldMatches = (field: GaField, text: string): boolean =>
  !text.trim() || field.name.toLowerCase().includes(text.trim().toLowerCase());
