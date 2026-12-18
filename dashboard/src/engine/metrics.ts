import type { Table } from './data';
import { applyFilters, FilterError, type Filters } from './filters';

/** The eight result states required by the consolidated direction (section 4). */
export type ResultState =
  | 'valid' | 'zero' | 'no_data' | 'not_applicable' | 'unsupported' | 'suppressed' | 'invalid' | 'undefined';

export interface MetricResult {
  metric: string; state: ResultState; value: number | null;
  numerator?: number; denominator?: number; message?: string;
}

type Population = 'all_people' | 'active' | 'terminated' | 'avg_headcount';

export interface MetricDef {
  id: string; name: string; unit: 'count' | 'pct' | 'ratio' | 'currency';
  population: Population;
  specRef: string;
  /** Computes numerator/denominator over the filtered mask. denominator undefined => a count. */
  compute(t: Table, mask: Uint8Array): { num: number; den?: number };
}

const col = (t: Table, name: string) => t.columns[name].values;
const isActive = (t: Table) => {
  const c = t.columns['Status']; if (c.type !== 'cat') throw new Error('Status');
  const a = c.dict.indexOf('Active'); return (i: number) => c.values[i] === a;
};

/** Metric registry: every definition lives here once. */
export const METRICS: Record<string, MetricDef> = {
  'WF-HC': {
    id: 'WF-HC', name: 'Headcount (FY-end, active)', unit: 'count', population: 'active',
    specRef: 'Global Rules: Turnover rate (FY-end = DS1)',
    compute(t, m) { const act = isActive(t); let n = 0; for (let i = 0; i < t.rows; i++) if (m[i] && act(i)) n++; return { num: n }; },
  },
  'WF-SEP': {
    id: 'WF-SEP', name: 'Separations (FY26)', unit: 'count', population: 'terminated',
    specRef: 'DS2 Terminations',
    compute(t, m) { const act = isActive(t); let n = 0; for (let i = 0; i < t.rows; i++) if (m[i] && !act(i)) n++; return { num: n }; },
  },
  'WF-TO': {
    id: 'WF-TO', name: 'Turnover rate', unit: 'pct', population: 'avg_headcount',
    specRef: 'Global Rules: Turnover rate = separations / ((FY-start + FY-end headcount)/2) x 100; time-varying attributes use last recorded value (owner decision 2026-12-18)',
    compute(t, m) {
      const act = isActive(t); const start = col(t, 'FY_Start_HC'); let sep = 0, s = 0, e = 0;
      for (let i = 0; i < t.rows; i++) { if (!m[i]) continue; if (start[i]) s++; if (act(i)) e++; else sep++; }
      return { num: sep, den: (s + e) / 2 };
    },
  },
  'WF-REG': {
    id: 'WF-REG', name: 'Regrettable share of voluntary separations', unit: 'pct', population: 'terminated',
    specRef: 'DS2 Regrettable_Flag (Sheet1); share of voluntary exits',
    compute(t, m) {
      const ty = t.columns['Termination_Type'], rg = t.columns['Regrettable_Flag'];
      if (ty.type !== 'cat' || rg.type !== 'cat') throw new Error('schema');
      const vol = ty.dict.indexOf('Vol'), reg = rg.dict.indexOf('Regrettable'); let num = 0, den = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && ty.values[i] === vol) { den++; if (rg.values[i] === reg) num++; }
      return { num, den };
    },
  },
  'MG-FLAG': {
    id: 'MG-FLAG', name: 'Flagged managers (fixed v9.3.1 classification)', unit: 'count', population: 'active',
    specRef: 'Global Rules: Flagged manager (429). Filtering counts the fixed classification; it is never recomputed.',
    compute(t, m) { const f = col(t, 'Is_Flagged_Manager'); let n = 0; for (let i = 0; i < t.rows; i++) if (m[i] && f[i]) n++; return { num: n }; },
  },
  'MG-RPT': {
    id: 'MG-RPT', name: 'Share of selected employees reporting to a flagged manager', unit: 'pct', population: 'active',
    specRef: 'Derived from fixed flag; active employees',
    compute(t, m) {
      const act = isActive(t); const f = col(t, 'Reports_To_Flagged_Manager'); let num = 0, den = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && act(i)) { den++; if (f[i]) num++; }
      return { num, den };
    },
  },
};

export function evaluate(t: Table, metricId: string, filters: Filters): MetricResult {
  const def = METRICS[metricId];
  if (!def) return { metric: metricId, state: 'invalid', value: null, message: `Unknown metric ${metricId}` };
  let mask: Uint8Array;
  try { mask = applyFilters(t, filters); }
  catch (e) { if (e instanceof FilterError) return { metric: metricId, state: 'invalid', value: null, message: e.message }; throw e; }
  let any = false; for (let i = 0; i < t.rows; i++) if (mask[i]) { any = true; break; }
  if (!any) return { metric: metricId, state: 'no_data', value: null, message: 'No employees match the selected filters.' };
  const { num, den } = def.compute(t, mask);
  if (den === undefined) return { metric: metricId, state: num === 0 ? 'zero' : 'valid', value: num, numerator: num };
  if (den === 0) return { metric: metricId, state: 'undefined', value: null, numerator: num, denominator: 0,
    message: 'Not calculable: the selected population has no qualifying denominator.' };
  const value = def.unit === 'pct' ? (100 * num) / den : num / den;
  return { metric: metricId, state: value === 0 ? 'zero' : 'valid', value, numerator: num, denominator: den };
}
