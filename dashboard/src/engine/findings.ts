// Key Findings: sentences filled only from engine results. Each finding says whether it describes the user's
// selection or the enterprise. A selection-specific version is used only when its preconditions hold; otherwise
// the enterprise version is shown and labelled as such. No causal claims.
import type { Table } from './data';
import type { Filters } from './filters';
import { evaluate, evaluateBy } from './metrics';

export interface Finding { id: string; scope: 'selection' | 'enterprise'; title: string; text: string; }
const n0 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const p1 = (v: number) => `${v.toFixed(1)}%`;
/** Concentration needs enough departments for "top 6" to mean something. */
export const MIN_DEPTS_FOR_CONCENTRATION = 10;
export const TOP_N = 6;

export function concentration(t: Table, f: Filters): Omit<Finding, 'scope' | 'id' | 'title'> & { ok: boolean } {
  const rows = evaluateBy(t, 'WF-TO', f, 'Dept_Name').filter((d) => d.result.denominator && d.result.denominator > 0);
  if (rows.length < MIN_DEPTS_FOR_CONCENTRATION) return { ok: false, text: '' };
  rows.sort((a, b) => b.result.value! - a.result.value!);
  const sum = (xs: typeof rows, k: 'numerator' | 'denominator') => xs.reduce((s, x) => s + (x.result[k] ?? 0), 0);
  const top = rows.slice(0, TOP_N), rest = rows.slice(TOP_N);
  const sepT = sum(top, 'numerator'), sepAll = sum(rows, 'numerator'), hcT = sum(top, 'denominator'), hcAll = sum(rows, 'denominator');
  if (sepAll === 0) return { ok: false, text: '' };
  const restRate = 100 * sum(rest, 'numerator') / sum(rest, 'denominator');
  return { ok: true, text:
    `The ${TOP_N} highest-turnover departments of ${rows.length} account for ${p1(100 * sepT / sepAll)} of FY26 separations ` +
    `(${n0(sepT)} of ${n0(sepAll)}) from ${p1(100 * hcT / hcAll)} of average headcount (${n0(hcT)} of ${n0(hcAll)}). ` +
    `Their combined turnover rate is ${p1(100 * sepT / hcT)}, against ${p1(restRate)} for the other ${rest.length}.` };
}

export function keyFindings(t: Table, f: Filters, workforceFilters: Filters, lowIntent: { text: string; scope: 'selection' | 'enterprise' }): Finding[] {
  const filtered = Object.values(workforceFilters).some((v) => v?.length);
  const out: Finding[] = [];
  // 1. Concentration (needs >= 10 departments in the selection, so it falls back once one department is selected)
  const c = filtered ? concentration(t, workforceFilters) : { ok: false, text: '' };
  out.push(c.ok ? { id: 'F-CONC', scope: 'selection', title: 'Where separations concentrate', text: c.text }
    : { id: 'F-CONC', scope: 'enterprise', title: 'Where separations concentrate', text: concentration(t, {}).text });
  // 2. Regrettable voluntary exits
  const reg = (ff: Filters) => {
    const s = evaluate(t, 'WF-REG', ff);
    return s.state === 'valid' || s.state === 'zero'
      ? `${p1(s.value!)} of voluntary separations (${n0(s.numerator!)} of ${n0(s.denominator!)}) were coded regrettable: people the organization wanted to keep.`
      : null;
  };
  const rs = filtered ? reg(workforceFilters) : null;
  out.push(rs ? { id: 'F-REG', scope: 'selection', title: 'Regrettable voluntary exits', text: rs }
    : { id: 'F-REG', scope: 'enterprise', title: 'Regrettable voluntary exits', text: reg({})! });
  // 3. Manager screening (fixed classification; counts managers whose own attributes match)
  const mgr = (ff: Filters) => {
    const m = evaluate(t, 'MG-FLAG', ff), r = evaluate(t, 'MG-RPT', ff);
    if (!(m.state === 'valid' || m.state === 'zero') || !(r.state === 'valid' || r.state === 'zero')) return null;
    const byBu = evaluateBy(t, 'MG-FLAG', ff, 'BU_Name').filter((x) => x.result.value! > 0).sort((a, b) => b.result.value! - a.result.value!);
    const split = byBu.length > 1 ? ` (${byBu.map((x) => `${x.group} ${n0(x.result.value!)}`).join(', ')})` : '';
    return `${n0(m.value!)} managers' teams meet the five-part retention-risk screen${split}. ${p1(r.value!)} of active employees ` +
      `(${n0(r.numerator!)} of ${n0(r.denominator!)}) report to one of them. The screen is a reason to look, not a finding about the managers.`;
  };
  const ms = filtered ? mgr(workforceFilters) : null;
  out.push(ms ? { id: 'F-MGR', scope: 'selection', title: 'Manager screening', text: ms }
    : { id: 'F-MGR', scope: 'enterprise', title: 'Manager screening', text: mgr({})! });
  // 4. Stated intent to stay (survey; display threshold applies)
  out.push({ id: 'F-LIT', scope: lowIntent.scope, title: 'Stated intent to stay', text: lowIntent.text });
  void f;
  return out;
}
