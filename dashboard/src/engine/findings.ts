// Key Findings: sentences filled only from engine results. Each finding says whether it describes the user's
// selection or the enterprise. A selection-specific version is used only when its preconditions hold; otherwise
// the enterprise version is shown and labelled as such. No causal claims.
import type { Table } from './data';
import type { Filters } from './filters';
import { evaluate, evaluateBy } from './metrics';

export interface Finding { id: string; scope: 'selection' | 'enterprise'; title: string; text: string; }
const n0 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const p1 = (v: number) => `${v.toFixed(1)}%`;
export const TOP_N = 6;

/** Concentration finding (D-3, approved 2026-12-21). Departments with a zero average-headcount denominator are
 *  excluded and counted. Rules by number of departments N in the selection:
 *  N >= 7: the 6 highest-turnover departments vs the rest; N 2-6: the highest-turnover department (all tied
 *  departments if several share the top rate); N = 1: its rate vs the enterprise rate; N = 0: no finding.
 *  No separations in the selection: says so instead of a concentration claim. */
export function concentration(t: Table, f: Filters): { kind: 'top6' | 'top1' | 'single' | 'none' | 'no_separations'; text: string } {
  const all = evaluateBy(t, 'WF-TO', f, 'Dept_Name');
  const rows = all.filter((d) => d.result.denominator !== undefined && d.result.denominator > 0);
  const excluded = all.length - rows.length;
  const exNote = excluded ? ` ${excluded} department${excluded > 1 ? 's' : ''} with no average headcount ${excluded > 1 ? 'are' : 'is'} excluded.` : '';
  if (rows.length === 0) return { kind: 'none', text: 'No department in this selection has an average headcount, so no selection-specific concentration finding is available.' };
  rows.sort((a, b) => b.result.value! - a.result.value! || a.group.localeCompare(b.group));
  const sum = (xs: typeof rows, k: 'numerator' | 'denominator') => xs.reduce((s, x) => s + (x.result[k] ?? 0), 0);
  const sepAll = sum(rows, 'numerator'), hcAll = sum(rows, 'denominator');
  if (rows.length === 1) {
    const d = rows[0], ent = evaluate(t, 'WF-TO', {});
    return { kind: 'single', text: `${d.group} is the only department in this selection. Its turnover rate is ${p1(d.result.value!)} ` +
      `(${n0(d.result.numerator!)} separations from ${n0(d.result.denominator!)} average headcount), against ${p1(ent.value!)} for the enterprise.${exNote}` };
  }
  if (sepAll === 0) return { kind: 'no_separations', text: `None of the ${rows.length} departments in this selection had a separation in FY26, so there is no concentration to report.${exNote}` };
  if (rows.length >= 7) {
    const top = rows.slice(0, TOP_N), rest = rows.slice(TOP_N);
    const sepT = sum(top, 'numerator'), hcT = sum(top, 'denominator');
    const tie = rows[TOP_N - 1].result.value === rows[TOP_N].result.value;
    const restRate = 100 * sum(rest, 'numerator') / sum(rest, 'denominator');
    return { kind: 'top6', text:
      `The ${TOP_N} highest-turnover departments of ${rows.length} account for ${p1(100 * sepT / sepAll)} of FY26 separations ` +
      `(${n0(sepT)} of ${n0(sepAll)}) from ${p1(100 * hcT / hcAll)} of average headcount (${n0(hcT)} of ${n0(hcAll)}). ` +
      `Their combined turnover rate is ${p1(100 * sepT / hcT)}, against ${p1(restRate)} for the other ${rest.length}.` +
      (tie ? ` ${rows[TOP_N - 1].group} and ${rows[TOP_N].group} tie at ${p1(rows[TOP_N].result.value!)}; the tie at the cut-off is broken alphabetically.` : '') + exNote };
  }
  const topRate = rows[0].result.value!;
  const lead = rows.filter((d) => d.result.value === topRate);
  const names = lead.map((d) => d.group);
  const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} (tied)`;
  const sepT = sum(lead, 'numerator'), hcT = sum(lead, 'denominator');
  return { kind: 'top1', text:
    `Of ${rows.length} departments in this selection, ${who} ${names.length === 1 ? 'has' : 'share'} the highest turnover rate (${p1(topRate)}). ` +
    `${names.length === 1 ? 'It accounts' : 'Together they account'} for ${p1(100 * sepT / sepAll)} of the selection's FY26 separations ` +
    `(${n0(sepT)} of ${n0(sepAll)}) and ${p1(100 * hcT / hcAll)} of its average headcount (${n0(hcT)} of ${n0(hcAll)}).${exNote}` };
}

export function keyFindings(t: Table, f: Filters, workforceFilters: Filters, lowIntent: { text: string; scope: 'selection' | 'enterprise' }): Finding[] {
  const filtered = Object.values(workforceFilters).some((v) => v?.length);
  const out: Finding[] = [];
  // 1. Concentration (D-3 rules; always describes the selection when filters are applied)
  out.push({ id: 'F-CONC', scope: filtered ? 'selection' : 'enterprise', title: 'Where separations concentrate', text: concentration(t, filtered ? workforceFilters : {}).text });
  // 2. Regrettable voluntary exits
  const reg = (ff: Filters) => {
    const s = evaluate(t, 'WF-REG', ff);
    return s.state === 'valid' || s.state === 'zero'
      ? `${p1(s.value!)} of voluntary separations (${n0(s.numerator!)} of ${n0(s.denominator!)}) were coded regrettable.`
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
    return `${n0(m.value!)} managers are identified for review because their teams combine high turnover with low stated intent to stay${split}. ${p1(r.value!)} of active employees ` +
      `(${n0(r.numerator!)} of ${n0(r.denominator!)}) report to one of them. A prompt for review, not an assessment of the managers' performance.`;
  };
  const ms = filtered ? mgr(workforceFilters) : null;
  out.push(ms ? { id: 'F-MGR', scope: 'selection', title: 'Managers identified for review', text: ms }
    : { id: 'F-MGR', scope: 'enterprise', title: 'Managers identified for review', text: mgr({})! });
  // 4. Stated intent to stay (survey; display threshold applies)
  out.push({ id: 'F-LIT', scope: lowIntent.scope, title: 'Stated intent to stay', text: lowIntent.text });
  void f;
  return out;
}
