// Shared plumbing for the four views: props, the report hand-off, and engine-backed table builders.
import type { MutableRefObject } from 'react';
import type { Table } from '../engine/data';
import type { Filters } from '../engine/filters';
import { evaluate, evaluateBy, groupValues, type MetricResult } from '../engine/metrics';
import { evaluateSurvey, type SurveyId, type SurveyMetric, type SurveyTable } from '../engine/survey';
import { functionOf } from '../engine/policy';
import type { ReportTable } from '../report/report';
import type { DeptRow } from '../ui/DeptChart';
import type { ViewId } from '../state/url';
import { valueLabel, optionsFor } from '../ui/filters';

export interface ReportData { tables: ReportTable[]; definitions: [string, string][] }
export interface ViewProps {
  t: Table; sv: Record<SurveyId, SurveyTable>; filters: Filters; onFilters: (f: Filters) => void; go: (v: ViewId) => void;
  onSurveyState: (anySuppressed: boolean) => void; report: MutableRefObject<ReportData | null>;
}
export const isFiltered = (f: Filters) => Object.values(f).some((v) => v?.length);
export const without = (f: Filters, ...keys: string[]) => { const n = { ...f }; for (const k of keys) delete n[k]; return n; };

/** Department -> business unit, from the workforce table. */
export function deptToBu(t: Table): Map<string, string> {
  const d = t.columns.Dept_Name, b = t.columns.BU_Name, m = new Map<string, string>();
  if (d.type === 'cat' && b.type === 'cat') for (let i = 0; i < t.rows; i++) if (d.values[i] >= 0 && !m.has(d.dict[d.values[i]])) m.set(d.dict[d.values[i]], b.dict[b.values[i]]);
  return m;
}

/** Turnover by department for the selection (any department filter removed so the ranking stays comparable). */
export function deptRows(t: Table, filters: Filters, bu: Map<string, string>): { rows: DeptRow[]; ref: MetricResult } {
  const noDept = without(filters, 'Dept_Name');
  const rows = evaluateBy(t, 'WF-TO', noDept, 'Dept_Name')
    .filter((d) => d.result.state === 'valid' || d.result.state === 'zero')
    .map((d) => ({ dept: d.group, bu: bu.get(d.group)!, fn: functionOf(bu.get(d.group)!, d.group), rate: d.result.value!, sep: d.result.numerator!, avg: d.result.denominator! }))
    .sort((a, b) => b.rate - a.rate || a.dept.localeCompare(b.dept));
  return { rows, ref: evaluate(t, 'WF-TO', noDept) };
}

/** Groups of a breakdown field: the values selected on that field if it is filtered, otherwise every value in the population. */
export function groupsOf(t: Table, field: string, filters: Filters): (string | number)[] {
  const g = filters[field]?.length ? [...filters[field]] : groupValues(t, field, without(filters, field));
  const order = optionsFor(t, field).map(String);   // display order (tenure bands, pay position, numbers ascending)
  return g.sort((a, b) => order.indexOf(String(a)) - order.indexOf(String(b)));
}

/** One row per group of `field`, with one engine result per metric column (filters + that group). */
export function breakdown(t: Table, field: string, filters: Filters, cols: Record<string, string>, groups = groupsOf(t, field, filters)) {
  return groups.map((g) => {
    const f = { ...filters, [field]: [g] };
    const row: Record<string, MetricResult | string> = { group: valueLabel(field, g) };
    for (const [key, metric] of Object.entries(cols)) row[key] = evaluate(t, metric, f);
    return row;
  });
}

/** Survey result for a filter set (thin wrapper so views read the same everywhere). */
export const sres = (t: Table, s: SurveyTable, metric: SurveyMetric, measure: string | null, f: Filters) => evaluateSurvey(t, s, metric, measure, f);

export const MEASURE_LABEL: Record<string, string> = {
  Engagement_Score: 'Engagement', Job_Satisfaction: 'Job satisfaction', Growth_Opportunities: 'Growth opportunities', Recognition: 'Recognition',
  Work_Life_Balance: 'Work-life balance', Trust_in_Leadership: 'Trust in leadership', Intent_to_Stay_12mo: 'Intent to stay (12 months)',
  Manager_Relationship: 'Manager relationship', Pay_Benefits: 'Pay and benefits', Onboarding_Experience: 'Onboarding experience',
  Role_Clarity: 'Role clarity', Training_Quality: 'Training quality', Manager_Support_First90Days: 'Manager support (first 90 days)',
  Feeling_Welcome: 'Feeling welcome', Preparedness_to_Perform: 'Preparedness to perform', First_Year_Intent_to_Stay: 'First-year intent to stay',
  Likelihood_to_Recommend_Company: 'Likelihood to recommend (0 to 10)',
};
export const measureLabel = (m: string) => MEASURE_LABEL[m] ?? m.replace(/_/g, ' ');

/** True when any of the results is suppressed (drives the once-per-load notice). */
export const anySuppressed = (rs: (MetricResult | string | number | null | undefined)[]) =>
  rs.some((r) => typeof r === 'object' && r !== null && r.state === 'suppressed');
