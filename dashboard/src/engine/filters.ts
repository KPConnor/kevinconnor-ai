import type { Table } from './data';

/** Multi-select filter state: field -> selected values (labels). Empty/absent = no filter on that field. */
export type Filters = Record<string, (string | number)[]>;

/** Fields a user may filter on (workforce). Every one applies to every workforce metric. */
export const WORKFORCE_FILTER_FIELDS = [
  'BU_Name', 'Division_Name', 'Dept_Name', 'Job_Code', 'Level_Band', 'FT/PT', 'FLSA_Status', 'Location', 'Geo_Tier',
  'Gender', 'Ethnic_Group', 'Tenure_Band', 'Hire_Source', 'Market_Position', 'Last_Performance_Rating', 'Market_Demand',
  'Status', 'Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Is_Manager', 'Is_Flagged_Manager',
  'Reports_To_Flagged_Manager',
] as const;

export class FilterError extends Error {}

/** Per-field masks are memoized per table (pure function of field + selected values), so the many evaluate() calls a
 *  view makes for one filter state don't rescan the same columns. Bounded: oldest entries are dropped past MAX_CACHED. */
const MAX_CACHED = 256;
const cache = new WeakMap<Table, Map<string, Uint8Array>>();

function fieldMask(t: Table, field: string, sel: (string | number)[]): Uint8Array {
  let m = cache.get(t); if (!m) { m = new Map(); cache.set(t, m); }
  const key = field + '\u0000' + sel.map(String).sort().join('\u0001');
  const hit = m.get(key); if (hit) return hit;
  const c = t.columns[field];
  if (!c) throw new FilterError(`Unknown filter field: ${field}`);
  const out = new Uint8Array(t.rows);
  if (c.type === 'cat') {
    const codes = new Uint8Array(c.dict.length + 1);
    for (const v of sel) {
      const k = c.dict.indexOf(String(v));
      if (k < 0) throw new FilterError(`Unknown value "${v}" for ${field}`);
      codes[k] = 1;
    }
    for (let i = 0; i < t.rows; i++) { const v = c.values[i]; out[i] = v >= 0 ? codes[v] : 0; }
  } else if (c.type === 'bool') {
    const want = new Set<number>(sel.map((v) => (v === 'Yes' || v === 1 || v === '1' ? 1 : 0)));
    for (let i = 0; i < t.rows; i++) out[i] = want.has(c.values[i]) ? 1 : 0;
  } else {
    const want = new Set(sel.map(Number));
    for (let i = 0; i < t.rows; i++) out[i] = want.has(c.values[i]) ? 1 : 0;
  }
  if (m.size >= MAX_CACHED) m.delete(m.keys().next().value!);
  m.set(key, out);
  return out;
}

/** Returns a 0/1 mask of rows matching all filters (a fresh array). Throws FilterError on unknown fields or values. */
export function applyFilters(t: Table, f: Filters): Uint8Array {
  const mask = new Uint8Array(t.rows).fill(1);
  for (const [field, sel] of Object.entries(f)) {
    if (!sel || sel.length === 0) continue;
    const fm = fieldMask(t, field, sel);
    for (let i = 0; i < t.rows; i++) mask[i] &= fm[i];
  }
  return mask;
}
