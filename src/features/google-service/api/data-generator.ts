// Data Generator (legacy google-services/data-generator.vue), under /digital-marketings/google-analytics/:
//   metadata       { dimensions: [...], metrics: [...] } of one property: `key` (GA4 apiName), `value` (name),
//                  `category`, `description`; metrics also `type` (TYPE_INTEGER, TYPE_FLOAT, ...).
//   compatibility  which dimensions/metrics can no longer be added to the current selection.
//   data-generator the report: `is_load_all=1` loads every row (DE-12376); without it, plus the worker fields,
//                  it queues the background CSV (worker ga-data-generator).
// Arrays go as `dimensions[]=a&dimensions[]=b`, as legacy sends them.

import { z } from 'zod';
import type { HttpClient } from '@/platform/http';
import type { GaScopeParams } from '../model/filters';
import { getData, gaRow, type GaRow } from './common';
import { GA_BASE } from './audience';

export const DATA_GENERATOR_ENDPOINT = `${GA_BASE}data-generator`;
export const DATA_GENERATOR_ROLE = 'digital-marketing.data-generator';

export interface GaField {
  key: string;
  name: string;
  category: string;
  description: string;
  /** Metrics only. */
  type: string;
}

export interface GaMetadata {
  dimensions: GaField[];
  metrics: GaField[];
}

const text = z.string().catch('');
const field = z
  .object({ key: z.string(), value: text, category: text, description: text, type: text.optional() })
  .transform((f): GaField => ({
    key: f.key,
    name: f.value || f.key,
    category: f.category,
    description: f.description,
    type: f.type ?? '',
  }));
// Legacy sorts each list by category (stable, so GA's order stays within a category).
const byCategory = (a: GaField, b: GaField): number => a.category.localeCompare(b.category);
const metadataSchema = z
  .object({ dimensions: z.array(field).catch([]), metrics: z.array(field).catch([]) })
  .transform((m): GaMetadata => ({
    dimensions: [...m.dimensions].sort(byCategory),
    metrics: [...m.metrics].sort(byCategory),
  }));

export const fetchMetadata = (http: HttpClient, propertyId: string, signal?: AbortSignal): Promise<GaMetadata> =>
  getData(http, `${GA_BASE}metadata`, { property_id: propertyId }, metadataSchema, signal);

export interface GaCompatibility {
  compatible: boolean;
  dimensions: string[];
  metrics: string[];
}

const keys = z.array(z.string()).catch([]);
const compatibilitySchema = z
  .object({ is_compatible: z.boolean().catch(true), incompatible_dimensions: keys, incompatible_metrics: keys })
  .transform((c): GaCompatibility => ({
    compatible: c.is_compatible,
    dimensions: c.incompatible_dimensions,
    metrics: c.incompatible_metrics,
  }));

export interface GaSelection {
  property_id: string;
  dimensions: readonly string[];
  metrics: readonly string[];
}

export const fetchCompatibility = (
  http: HttpClient,
  selection: GaSelection,
  signal?: AbortSignal,
): Promise<GaCompatibility> =>
  getData(
    http,
    `${GA_BASE}compatibility`,
    { property_id: selection.property_id, dimensions: [...selection.dimensions], metrics: [...selection.metrics] },
    compatibilitySchema,
    signal,
    // A background check while ticking: its failure must not toast (legacy only logged it).
    { silent: true, skipCancellation: true },
  );

export interface DataGeneratorParams extends GaScopeParams {
  dimensions: string[];
  metrics: string[];
  keywords?: string;
}

const reportSchema = z.object({ data: z.array(gaRow).catch([]) }).transform((d) => d.data);

export const fetchReport = (http: HttpClient, params: DataGeneratorParams, signal?: AbortSignal): Promise<GaRow[]> =>
  getData(http, DATA_GENERATOR_ENDPOINT, { ...params, is_load_all: 1 }, reportSchema, signal);
