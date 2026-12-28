// User Traffic (legacy google-services/influencer-performance.vue): filters, URL and columns. DE-12376 names:
// Users → Unique User, Transactions → Order Count, Revenue → Order Value; campaign is always included.

import type { LocationQuery } from 'vue-router';
import type { TrafficParams } from '../api/user-traffic';
import { defaultScope, scopeFromQuery, scopeParams, scopeToQuery, str, type GaScope } from './filters';
import { numberColumn, textColumn, type FooterSpec, type GaColumn } from './table';

export interface TrafficFilters extends GaScope {
  /** Find Source / Medium (a GA4 partial regular expression on the server). */
  source: string;
  /** Find Campaign. */
  campaign: string;
}

export const trafficDefaults = (today: string): TrafficFilters => ({
  ...defaultScope(today),
  source: '',
  campaign: '',
});

export const trafficFromQuery = (query: LocationQuery, d: TrafficFilters): TrafficFilters => ({
  ...scopeFromQuery(query, d),
  source: str(query.source_keywords),
  campaign: str(query.campaign_keywords),
});

export const trafficToQuery = (f: TrafficFilters): Record<string, string> => ({
  ...scopeToQuery(f),
  ...(f.source.trim() ? { source_keywords: f.source.trim() } : {}),
  ...(f.campaign.trim() ? { campaign_keywords: f.campaign.trim() } : {}),
});

export function trafficParams(f: TrafficFilters): TrafficParams | null {
  const scope = scopeParams(f);
  if (!scope) return null;
  return {
    ...scope,
    ...(f.source.trim() ? { source_keywords: f.source.trim() } : {}),
    ...(f.campaign.trim() ? { campaign_keywords: f.campaign.trim() } : {}),
  };
}

export const TRAFFIC_COLUMNS: readonly GaColumn[] = [
  textColumn('source_medium', 'Source / Medium'),
  textColumn('campaign', 'Campaign'),
  numberColumn('users', 'Unique User'),
  numberColumn('new_users', 'New Users'),
  numberColumn('transactions', 'Order Count'),
  numberColumn('revenue', 'Order Value'),
];

/** Totals are local and do not apply to Unique User (DE-12376). */
export const TRAFFIC_FOOTER: FooterSpec = { keys: ['new_users', 'transactions', 'revenue'] };
