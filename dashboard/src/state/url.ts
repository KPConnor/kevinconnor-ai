// URL-hash state: #/<view>?Field=value&Field=value2 . Shareable, reload-safe, back-button correct, no server.
import type { Filters } from '../engine/filters';

export const VIEWS = ['overview', 'turnover', 'experience', 'workforce'] as const;
export type ViewId = (typeof VIEWS)[number];
export const VIEW_NAMES: Record<ViewId, string> = {
  overview: 'Executive Overview', turnover: 'Turnover & Retention',
  experience: 'Employee Experience & Manager Effectiveness', workforce: 'Workforce & Compensation',
};
/** Numeric fields: URL values are parsed as numbers. */
const NUMERIC = new Set(['Job_Code', 'Level_Band', 'Last_Performance_Rating', 'Geo_Tier']);

export interface AppState { view: ViewId; filters: Filters; }

export function parseHash(hash: string): AppState {
  const h = hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const view = (VIEWS as readonly string[]).includes(path) ? (path as ViewId) : 'overview';
  const filters: Filters = {};
  for (const [k, v] of new URLSearchParams(query)) {
    const val = NUMERIC.has(k) && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
    (filters[k] ??= []).push(val);
  }
  return { view, filters };
}

export function toHash({ view, filters }: AppState): string {
  const q = new URLSearchParams();
  for (const k of Object.keys(filters).sort()) for (const v of filters[k] ?? []) q.append(k, String(v));
  const s = q.toString();
  return `#/${view}${s ? '?' + s : ''}`;
}
