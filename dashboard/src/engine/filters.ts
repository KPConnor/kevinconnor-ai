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

/** Returns a 0/1 mask of rows matching all filters. Throws FilterError on unknown fields or values. */
export function applyFilters(t: Table, f: Filters): Uint8Array {
  const mask = new Uint8Array(t.rows).fill(1);
  for (const [field, sel] of Object.entries(f)) {
    if (!sel || sel.length === 0) continue;
    const c = t.columns[field];
    if (!c) throw new FilterError(`Unknown filter field: ${field}`);
    if (c.type === 'cat') {
      const codes = new Set<number>();
      for (const v of sel) {
        const k = c.dict.indexOf(String(v));
        if (k < 0) throw new FilterError(`Unknown value "${v}" for ${field}`);
        codes.add(k);
      }
      for (let i = 0; i < t.rows; i++) if (mask[i] && !codes.has(c.values[i])) mask[i] = 0;
    } else if (c.type === 'bool') {
      const want = new Set<number>(sel.map((v) => (v === 'Yes' || v === 1 || v === '1' ? 1 : 0)));
      for (let i = 0; i < t.rows; i++) if (mask[i] && !want.has(c.values[i])) mask[i] = 0;
    } else {
      const want = new Set(sel.map(Number));
      for (let i = 0; i < t.rows; i++) if (mask[i] && !want.has(c.values[i])) mask[i] = 0;
    }
  }
  return mask;
}
