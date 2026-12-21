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

/** How termination filters (TERM) apply (D-T1, clarifications C1-C7):
 *  rate   = TERM narrows the separations in the numerator only; the denominator uses ORG/ATTR filters only.
 *  sep    = separation counts and separation shares: TERM narrows the separations (numerator and denominator).
 *  active = active-population metrics: any TERM filter -> not_applicable.
 *  cohort = FY26-hire cohort: any TERM filter -> not_applicable.
 *  Status is never a user filter: on every workforce metric it -> not_applicable (survey metrics keep accepting it). */
export type TermMode = 'rate' | 'sep' | 'active' | 'cohort';
export const TERM_FIELDS = ['Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Eligible_for_Rehire', 'Term_Month'];

export interface MetricDef {
  id: string; name: string; unit: 'count' | 'pct' | 'ratio' | 'currency';
  population: Population;
  specRef: string;
  term: TermMode;
  /** Built-in conditions (C3): a TERM filter whose values exclude one -> not_applicable. */
  requires?: Partial<Record<'Termination_Type' | 'Regrettable_Flag', string>>;
  /** Fields this metric measures; any filter on them -> not_applicable. */
  measures?: string[];
  /** Computes numerator/denominator over the filtered mask. denominator undefined => a count.
   *  stat: the value is a statistic (e.g. a median) over n qualifying rows; n = 0 => not calculable.
   *  sepMask (rate metrics only): the rows whose separations count in the numerator (mask AND the TERM filters). */
  compute(t: Table, mask: Uint8Array, sepMask?: Uint8Array): { num: number; den?: number; stat?: boolean; n?: number };
}

const col = (t: Table, name: string) => t.columns[name].values;
const code = (t: Table, field: string, label: string) => { const c = t.columns[field]; if (c.type !== 'cat') throw new Error('schema'); return { v: c.values, k: c.dict.indexOf(label) }; };
/** Separations (in sepMask, passing keep) / average headcount of mask x 100. */
function rate(t: Table, m: Uint8Array, sm: Uint8Array, keep: (i: number) => boolean) {
  const act = isActive(t); const start = col(t, 'FY_Start_HC'); let sep = 0, s = 0, e = 0;
  for (let i = 0; i < t.rows; i++) {
    if (m[i]) { if (start[i]) s++; if (act(i)) e++; }
    if (sm[i] && !act(i) && keep(i)) sep++;
  }
  return { num: sep, den: (s + e) / 2 };
}
const median = (v: number[]) => { v.sort((a, b) => a - b); const h = v.length >> 1; return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; };
const isActive = (t: Table) => {
  const c = t.columns['Status']; if (c.type !== 'cat') throw new Error('Status');
  const a = c.dict.indexOf('Active'); return (i: number) => c.values[i] === a;
};

/** Metric registry: every definition lives here once. */
export const METRICS: Record<string, MetricDef> = {
  'WF-HC': {
    term: 'active',
    id: 'WF-HC', name: 'Headcount (FY-end, active)', unit: 'count', population: 'active',
    specRef: 'Global Rules: Turnover rate (FY-end = DS1)',
    compute(t, m) { const act = isActive(t); let n = 0; for (let i = 0; i < t.rows; i++) if (m[i] && act(i)) n++; return { num: n }; },
  },
  'WF-SEP': {
    term: 'sep',
    id: 'WF-SEP', name: 'Separations (FY26)', unit: 'count', population: 'terminated',
    specRef: 'DS2 Terminations',
    compute(t, m) { const act = isActive(t); let n = 0; for (let i = 0; i < t.rows; i++) if (m[i] && !act(i)) n++; return { num: n }; },
  },
  'WF-TO': {
    term: 'rate',
    id: 'WF-TO', name: 'Turnover rate', unit: 'pct', population: 'avg_headcount',
    specRef: 'Global Rules: Turnover rate = separations / ((FY-start + FY-end headcount)/2) x 100; time-varying attributes use last recorded value (owner decision 2026-12-18)',
    compute(t, m, sm = m) { return rate(t, m, sm, () => true); },
  },
  'WF-REG': {
    term: 'sep', requires: { Termination_Type: 'Vol' }, measures: ['Regrettable_Flag'],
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
  'WF-OBS': {
    term: 'active',
    id: 'WF-OBS', name: 'People observed in FY26 (active + separated)', unit: 'count', population: 'all_people',
    specRef: 'DS1 + DS2 rows',
    compute(t, m) { let n = 0; for (let i = 0; i < t.rows; i++) if (m[i]) n++; return { num: n }; },
  },
  'WF-BHC': {
    term: 'active',
    id: 'WF-BHC', name: 'Beginning headcount (2025-07-01)', unit: 'count', population: 'all_people',
    specRef: 'Global Rules: Turnover rate (FY-start = hired before 2025-07-01)',
    compute(t, m) { const s = col(t, 'FY_Start_HC'); let n = 0; for (let i = 0; i < t.rows; i++) if (m[i] && s[i]) n++; return { num: n }; },
  },
  'WF-AHC': {
    term: 'active',
    id: 'WF-AHC', name: 'Average headcount (FY-start + FY-end) / 2', unit: 'count', population: 'avg_headcount',
    specRef: 'Global Rules: Turnover rate denominator',
    compute(t, m) {
      const act = isActive(t); const s = col(t, 'FY_Start_HC'); let a = 0, e = 0;
      for (let i = 0; i < t.rows; i++) { if (!m[i]) continue; if (s[i]) a++; if (act(i)) e++; }
      return { num: (a + e) / 2 };
    },
  },
  'WF-VSEP': {
    term: 'sep', requires: { Termination_Type: 'Vol' },
    id: 'WF-VSEP', name: 'Voluntary separations (FY26)', unit: 'count', population: 'terminated',
    specRef: 'DS2 Termination_Type = Vol',
    compute(t, m) {
      const ty = t.columns['Termination_Type']; if (ty.type !== 'cat') throw new Error('schema');
      const vol = ty.dict.indexOf('Vol'); let n = 0; for (let i = 0; i < t.rows; i++) if (m[i] && ty.values[i] === vol) n++; return { num: n };
    },
  },
  'WF-REGN': {
    term: 'sep', requires: { Termination_Type: 'Vol', Regrettable_Flag: 'Regrettable' },
    id: 'WF-REGN', name: 'Regrettable voluntary separations', unit: 'count', population: 'terminated',
    specRef: 'DS2 Regrettable_Flag = Regrettable, Termination_Type = Vol',
    compute(t, m) {
      const ty = t.columns['Termination_Type'], rg = t.columns['Regrettable_Flag'];
      if (ty.type !== 'cat' || rg.type !== 'cat') throw new Error('schema');
      const vol = ty.dict.indexOf('Vol'), reg = rg.dict.indexOf('Regrettable'); let n = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && ty.values[i] === vol && rg.values[i] === reg) n++;
      return { num: n };
    },
  },
  'CP-CR-MED': {
    term: 'active',
    id: 'CP-CR-MED', name: 'Median compa-ratio, active employees (FTE base / P50)', unit: 'ratio', population: 'active',
    specRef: 'DS1 Compa_Ratio = FTE_Base_Salary / P50_Salary (FTE-equivalent, so part-time pay is comparable)',
    compute(t, m) {
      const act = isActive(t); const c = col(t, 'Compa_Ratio'); const v: number[] = [];
      for (let i = 0; i < t.rows; i++) if (m[i] && act(i) && !Number.isNaN(c[i])) v.push(c[i]);
      if (!v.length) return { num: 0, stat: true, n: 0 };
      v.sort((a, b) => a - b); const h = v.length >> 1;
      return { num: v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2, stat: true, n: v.length };
    },
  },
  'CP-BELOW-P50': {
    term: 'active',
    id: 'CP-BELOW-P50', name: 'Share of active employees paid below market P50 (FTE base)', unit: 'pct', population: 'active',
    specRef: 'DS1 Market_Position in {Salary < P25, P25 <= Salary < P50}',
    compute(t, m) {
      const act = isActive(t); const mp = t.columns['Market_Position']; if (mp.type !== 'cat') throw new Error('schema');
      const below = new Set([mp.dict.indexOf('Salary < P25'), mp.dict.indexOf('P25 <= Salary < P50')]); let num = 0, den = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && act(i) && mp.values[i] >= 0) { den++; if (below.has(mp.values[i])) num++; }
      return { num, den };
    },
  },
  'MG-FLAG': {
    term: 'active',
    id: 'MG-FLAG', name: 'Flagged managers (fixed v9.3.1 classification)', unit: 'count', population: 'active',
    specRef: 'Global Rules: Flagged manager (429). Filtering counts the fixed classification; it is never recomputed.',
    compute(t, m) { const f = col(t, 'Is_Flagged_Manager'); let n = 0; for (let i = 0; i < t.rows; i++) if (m[i] && f[i]) n++; return { num: n }; },
  },
  'MG-RPT': {
    term: 'active',
    id: 'MG-RPT', name: 'Share of selected employees reporting to a flagged manager', unit: 'pct', population: 'active',
    specRef: 'Derived from fixed flag; active employees',
    compute(t, m) {
      const act = isActive(t); const f = col(t, 'Reports_To_Flagged_Manager'); let num = 0, den = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && act(i)) { den++; if (f[i]) num++; }
      return { num, den };
    },
  },
  'T-VTO': {
    term: 'rate', requires: { Termination_Type: 'Vol' },
    id: 'T-VTO', name: 'Voluntary turnover rate', unit: 'pct', population: 'avg_headcount',
    specRef: 'Voluntary separations / average headcount x 100 (registry 2026-12-21, D-T1)',
    compute(t, m, sm = m) { const ty = code(t, 'Termination_Type', 'Vol'); return rate(t, m, sm, (i) => ty.v[i] === ty.k); },
  },
  'T-ITO': {
    term: 'rate', requires: { Termination_Type: 'Inv' },
    id: 'T-ITO', name: 'Involuntary turnover rate', unit: 'pct', population: 'avg_headcount',
    specRef: 'Involuntary separations / average headcount x 100',
    compute(t, m, sm = m) { const ty = code(t, 'Termination_Type', 'Inv'); return rate(t, m, sm, (i) => ty.v[i] === ty.k); },
  },
  'T-RTO': {
    term: 'rate', requires: { Termination_Type: 'Vol', Regrettable_Flag: 'Regrettable' },
    id: 'T-RTO', name: 'Regrettable turnover rate', unit: 'pct', population: 'avg_headcount',
    specRef: 'Voluntary regrettable separations / average headcount x 100',
    compute(t, m, sm = m) {
      const ty = code(t, 'Termination_Type', 'Vol'), rg = code(t, 'Regrettable_Flag', 'Regrettable');
      return rate(t, m, sm, (i) => ty.v[i] === ty.k && rg.v[i] === rg.k);
    },
  },
  'T-FYH-EXIT': {
    term: 'cohort',
    id: 'T-FYH-EXIT', name: 'FY26-hire exit rate', unit: 'pct', population: 'all_people',
    specRef: 'FY26 hires (hired on or after 2025-07-01) who separated in FY26 / FY26 hires (D-T2)',
    compute(t, m) {
      const act = isActive(t); const start = col(t, 'FY_Start_HC'); let num = 0, den = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && !start[i]) { den++; if (!act(i)) num++; }
      return { num, den };
    },
  },
  'MG-FLAG-SHARE': {
    term: 'active',
    id: 'MG-FLAG-SHARE', name: 'Share of active people managers flagged for review', unit: 'pct', population: 'active',
    specRef: 'Flagged managers / active people managers (anyone named as a manager in DS1 or DS2), managers\' own attributes',
    compute(t, m) {
      const act = isActive(t); const mg = col(t, 'Is_Manager'), f = col(t, 'Is_Flagged_Manager'); let num = 0, den = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && act(i) && mg[i]) { den++; if (f[i]) num++; }
      return { num, den };
    },
  },
  'CP-FTE-MED': {
    term: 'active',
    id: 'CP-FTE-MED', name: 'Median FTE base salary, active employees', unit: 'currency', population: 'active',
    specRef: 'DS1 FTE_Base_Salary (annualized full-time rate)',
    compute(t, m) {
      const act = isActive(t); const c = col(t, 'FTE_Base_Salary'); const v: number[] = [];
      for (let i = 0; i < t.rows; i++) if (m[i] && act(i) && !Number.isNaN(c[i])) v.push(c[i]);
      return v.length ? { num: median(v), stat: true, n: v.length } : { num: 0, stat: true, n: 0 };
    },
  },
  'CP-INCR-MEAN': {
    term: 'active',
    id: 'CP-INCR-MEAN', name: 'Mean last annual salary increase (percentage points), active employees', unit: 'ratio', population: 'active',
    specRef: 'DS1 Last_Annual_Salary_Increase_% (stored as a decimal fraction; x 100 = percentage points)',
    compute(t, m) {
      const act = isActive(t); const c = col(t, 'Last_Annual_Salary_Increase_%'); let s = 0, n = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && act(i) && !Number.isNaN(c[i])) { s += c[i]; n++; }
      return { num: n ? (100 * s) / n : 0, stat: true, n };
    },
  },
};

/** Generic group shares (C4, C5). The group is the filter on <Field>; without it -> not_applicable. */
function shareDef(id: string): MetricDef | null {
  const m = /^(T-SEP-SHARE|W-SHARE)-(.+)$/.exec(id); if (!m) return null;
  const field = m[2]; const sep = m[1] === 'T-SEP-SHARE';
  return {
    id, field, term: sep ? 'sep' : 'active', unit: 'pct', population: sep ? 'terminated' : 'active',
    name: sep ? `Share of separations by ${field}` : `Share of active employees by ${field}`,
    specRef: sep ? 'Registry clarification C4' : 'Registry clarification C5',
    compute(t: Table, m: Uint8Array, gm?: Uint8Array) {   // gm = rows in the group (filters incl. the group field)
      const act = isActive(t); let num = 0, den = 0;
      for (let i = 0; i < t.rows; i++) if (m[i] && (sep ? !act(i) : act(i))) { den++; if (gm![i]) num++; }
      return { num, den };
    },
  } as MetricDef & { field: string };
}

const has = (f: Filters, k: string) => !!f[k]?.length;
const na = (metric: string, message: string): MetricResult => ({ metric, state: 'not_applicable', value: null, message });

export function evaluate(t: Table, metricId: string, filters: Filters): MetricResult {
  const share = shareDef(metricId);
  const def = METRICS[metricId] ?? share;
  if (!def) return { metric: metricId, state: 'invalid', value: null, message: `Unknown metric ${metricId}` };
  try { applyFilters(t, filters); }                                   // unknown field or value -> invalid (priority 1)
  catch (e) { if (e instanceof FilterError) return { metric: metricId, state: 'invalid', value: null, message: e.message }; throw e; }
  const groupField = share ? (share as MetricDef & { field: string }).field : null;
  if (groupField && !t.columns[groupField]) return { metric: metricId, state: 'invalid', value: null, message: `Unknown field ${groupField}` };
  // not_applicable rules (C1, C3, C5-C7)
  if (has(filters, 'Status')) return na(metricId, 'Status is not a filter for workforce metrics.');
  const term = TERM_FIELDS.filter((k) => has(filters, k) && k !== groupField);
  if (term.length && (def.term === 'active' || def.term === 'cohort'))
    return na(metricId, `This metric covers ${def.term === 'cohort' ? 'the FY26-hire cohort' : 'active employees'}; it doesn't use: ${term.join(', ')}.`);
  for (const k of def.measures ?? []) if (has(filters, k)) return na(metricId, `${k} is what this metric measures, so it can't also be a filter.`);
  for (const [k, need] of Object.entries(def.requires ?? {})) if (has(filters, k) && !filters[k].map(String).includes(need!))
    return na(metricId, `This metric counts ${k} = ${need} only; the selected ${k} excludes it.`);
  if (groupField && !has(filters, groupField)) return na(metricId, `No ${groupField} group selected.`);
  // population (ORG/ATTR) and separation (TERM) masks
  const pop: Filters = {}; const termF: Filters = {};
  for (const [k, v] of Object.entries(filters)) { if (!v?.length || k === groupField) continue; (TERM_FIELDS.includes(k) ? termF : pop)[k] = v; }
  const popMask = applyFilters(t, pop);
  let any = false; for (let i = 0; i < t.rows; i++) if (popMask[i]) { any = true; break; }
  if (!any) return { metric: metricId, state: 'no_data', value: null, message: 'No employees match the selected filters.' };
  if (groupField) {
    const base = def.term === 'sep' ? and(popMask, applyFilters(t, termF)) : popMask;
    return resultFrom(def, metricId, def.compute(t, base, and(base, applyFilters(t, { [groupField]: filters[groupField] }))));
  }
  if (def.term === "rate") return resultFrom(def, metricId, def.compute(t, popMask, and(popMask, applyFilters(t, termF))));
  if (def.term === 'sep') return resultFrom(def, metricId, def.compute(t, and(popMask, applyFilters(t, termF))));
  return resultFrom(def, metricId, def.compute(t, popMask));
}
function and(a: Uint8Array, b: Uint8Array) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] & b[i]; return o; }

function resultFrom(def: MetricDef, metricId: string, r: ReturnType<MetricDef['compute']>): MetricResult {
  const { num, den } = r;
  if (r.stat) return r.n ? { metric: metricId, state: 'valid', value: num, denominator: r.n }
    : { metric: metricId, state: 'undefined', value: null, message: 'Not calculable: no qualifying employees in the selection.' };
  if (den === undefined) return { metric: metricId, state: num === 0 ? 'zero' : 'valid', value: num, numerator: num };
  if (den === 0) return { metric: metricId, state: 'undefined', value: null, numerator: num, denominator: 0,
    message: 'Not calculable: the selected population has no qualifying denominator.' };
  const value = def.unit === 'pct' ? (100 * num) / den : num / den;
  return { metric: metricId, state: value === 0 ? 'zero' : 'valid', value, numerator: num, denominator: den };
}

/** Distinct values of a field among rows matching the population (ORG/ATTR) filters, in display order. */
export function groupValues(t: Table, field: string, filters: Filters): (string | number)[] {
  const c = t.columns[field]; const pop: Filters = {};
  for (const [k, v] of Object.entries(filters)) if (v?.length && !TERM_FIELDS.includes(k) && k !== 'Status') pop[k] = v;
  const m = applyFilters(t, pop); const s = new Set<number>();
  for (let i = 0; i < t.rows; i++) if (m[i]) { const v = c.values[i]; if (c.type === 'cat' ? v >= 0 : !Number.isNaN(v)) s.add(v); }
  if (c.type === 'bool') return [...s].sort().reverse().map((v) => (v ? 'Yes' : 'No'));
  if (c.type === 'num') return [...s].sort((a, b) => a - b);
  return [...s].map((k) => c.dict[k]);
}

/** One metric per value of a grouping field (e.g. turnover by department). Exactly evaluate() with the group added as a
 *  filter on that field (replacing any filter on it), so grouped charts and single values can't disagree.
 *  Groups with no matching population are omitted. */
export function evaluateBy(t: Table, metricId: string, filters: Filters, groupField: string): { group: string; result: MetricResult }[] {
  if (!t.columns[groupField]) throw new Error(`evaluateBy: unknown group field ${groupField}`);
  return groupValues(t, groupField, filters).map((g) => ({ group: String(g), result: evaluate(t, metricId, { ...filters, [groupField]: [g] }) }))
    .filter((x) => x.result.state !== 'no_data');
}
