// Shared plumbing for the four views: props, the report hand-off, and engine-backed table builders.
import type { MutableRefObject } from 'react';
import type { Table } from '../engine/data';
import type { Filters } from '../engine/filters';
import { evaluate, evaluateBy, groupValues, type MetricResult } from '../engine/metrics';
import { evaluateSurvey, type SurveyId, type SurveyMetric, type SurveyTable } from '../engine/survey';
import { functionOf, bandOf, problemArea } from '../engine/policy';
import { withFmt, type ReportTable, type Plain, type Fmt } from '../report/report';
import { BAND_EXPLAIN, PROBLEM_AREA_EXPLAIN } from '../ui/copy';
import type { DeptRow } from '../ui/DeptChart';
import type { ViewId } from '../state/url';
import { valueLabel, optionsFor } from '../ui/filters';

export interface ReportData { tables: ReportTable[]; definitions: [string, string][]; population?: string }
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

/** True when any of the results is suppressed. */
export const anySuppressed = (rs: (MetricResult | string | number | null | undefined)[]) =>
  rs.some((r) => typeof r === 'object' && r !== null && r.state === 'suppressed');

/** UAT-036: the once-per-load pop-up is reserved for when the selection has too few respondents for ANY of the view's
 *  headline survey results: at least one is suppressed and none can be shown. Isolated suppression (one card, or cells in
 *  a breakdown table) is shown inline only. */
export const surveyNotice = (headline: MetricResult[]) =>
  headline.some((r) => r.state === 'suppressed') && !headline.some((r) => r.state === 'valid' || r.state === 'zero');

// ---- Report table builders shared by the four views (UAT remediation 2026-12-22) ----

export interface KpiItem { indicator: string; headline: Plain; hFmt: Fmt; unit: string; support?: Plain; sFmt?: Fmt; supportUnit?: string; detail?: string }
/** KPI sheet in dashboard card order: the headline column holds the figure shown large on the card; the supporting
 *  column holds the card's secondary figure; detail repeats the card's sub-line in words. */
export function kpiReport(id: string, title: string, description: string, items: KpiItem[]): ReportTable {
  return { id, title, description,
    note: 'Headline = the figure shown large on the dashboard card. Supporting = the smaller figure beneath it on the card.',
    columns: [{ key: 'group', label: 'Indicator', fmt: 'text', width: 40 }, { key: 'h', label: 'Headline (as on the dashboard)', fmt: 'ratio', width: 18 }, { key: 'hu', label: 'Headline unit', fmt: 'text', width: 26 },
      { key: 's', label: 'Supporting figure', fmt: 'ratio', width: 16 }, { key: 'su', label: 'Supporting unit', fmt: 'text', width: 30 }, { key: 'd', label: 'Detail', fmt: 'text', width: 70 }],
    rows: items.map((k) => ({ group: k.indicator, h: withFmt(k.hFmt, k.headline), hu: k.unit, s: k.support === undefined ? null : withFmt(k.sFmt ?? 'count', k.support), su: k.supportUnit ?? '', d: k.detail ?? '' })) };
}

/** Department turnover sheet with the dashboard's interpretive context: rank, classification, designated problem area,
 *  whether the department is in the dashboard's highest-turnover list, and the benchmark row. */
export function deptReport(rows: DeptRow[], ref: MetricResult, refLabel: string, topN: number, description: string): ReportTable {
  return { id: 'dept', title: 'Turnover by department', description,
    note: `Ranked by turnover rate, highest first. ${BAND_EXPLAIN} ${PROBLEM_AREA_EXPLAIN} The last row is the ${refLabel.toLowerCase()} turnover rate across all departments, shown on the dashboard as the dashed reference line.`,
    columns: [{ key: 'rank', label: 'Rank', fmt: 'count', width: 7 }, { key: 'group', label: 'Department', fmt: 'text', width: 30 }, { key: 'bu', label: 'Business unit', fmt: 'text', width: 22 },
      { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'band', label: 'Turnover classification', fmt: 'text', width: 14 }, { key: 'pa', label: 'Designated problem area', fmt: 'text', width: 14 },
      { key: 'top', label: `In dashboard top ${topN}`, fmt: 'text', width: 14 }, { key: 'sep', label: 'Separations', fmt: 'count' }, { key: 'ahc', label: 'Average headcount', fmt: 'count' }],
    rows: [...rows.map((d, i) => { const b = bandOf(d.rate); return { rank: i + 1, group: d.dept, bu: d.bu, to: d.rate, band: b, pa: problemArea(d.fn, b) ? 'Yes' : 'No', top: i < topN ? 'Yes' : 'No', sep: d.sep, ahc: d.avg }; }),
      { rank: null, group: `${refLabel} turnover (benchmark, all departments)`, bu: '', to: ref, band: '', pa: '', top: '', sep: ref.state === 'valid' || ref.state === 'zero' ? ref.numerator ?? null : null, ahc: ref.state === 'valid' || ref.state === 'zero' ? ref.denominator ?? null : null }] };
}
