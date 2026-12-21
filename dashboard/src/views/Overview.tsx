// Executive Overview. All figures come from the engine (evaluate / evaluateBy / evaluateSurvey).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Table } from '../engine/data';
import type { Filters } from '../engine/filters';
import { applyFilters } from '../engine/filters';
import { evaluate, evaluateBy } from '../engine/metrics';
import { evaluateSurvey, MIN_RESPONDENTS, type SurveyTable } from '../engine/survey';
import { keyFindings, TOP_N } from '../engine/findings';
import { functionOf, BAND_RULE } from '../engine/policy';
import { KpiCard, Panel, ScopeBadge } from '../ui/components';
import { DeptChart, type DeptRow } from '../ui/DeptChart';
import { fmtCount, fmtMean, fmtPct, fmtRatio, shown } from '../ui/format';
import type { ViewId } from '../state/url';

const isFiltered = (f: Filters) => Object.values(f).some((v) => v?.length);

export function Overview({ t, ds4, filters, onFilters, go, onSurveyState }: {
  t: Table; ds4: SurveyTable; filters: Filters; onFilters: (f: Filters) => void; go: (v: ViewId) => void;
  onSurveyState: (anySuppressed: boolean) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const deptBu = useMemo(() => {
    const d = t.columns.Dept_Name, b = t.columns.BU_Name, m = new Map<string, string>();
    if (d.type === 'cat' && b.type === 'cat') for (let i = 0; i < t.rows; i++) if (d.values[i] >= 0 && !m.has(d.dict[d.values[i]])) m.set(d.dict[d.values[i]], b.dict[b.values[i]]);
    return m;
  }, [t]);

  const v = useMemo(() => {
    const t0 = performance.now();
    const ev = (id: string) => evaluate(t, id, filters);
    const pop = ['WF-OBS', 'WF-BHC', 'WF-AHC', 'WF-HC', 'WF-SEP'].map((id) => [id, ev(id)] as const);
    const k = Object.fromEntries(['WF-TO', 'WF-REG', 'MG-FLAG', 'MG-RPT', 'CP-CR-MED', 'CP-BELOW-P50'].map((id) => [id, ev(id)]));
    const hrMask = applyFilters(t, filters);
    const litN = evaluateSurvey(t, ds4, 'lit_n', null, filters, hrMask), litP = evaluateSurvey(t, ds4, 'lit_pct', null, filters, hrMask);
    const eng = evaluateSurvey(t, ds4, 'mean', 'Engagement_Score', filters, hrMask);
    const noDept = { ...filters }; delete noDept.Dept_Name;
    const rows: DeptRow[] = evaluateBy(t, 'WF-TO', noDept, 'Dept_Name')
      .filter((d) => d.result.state === 'valid' || d.result.state === 'zero')
      .map((d) => ({ dept: d.group, bu: deptBu.get(d.group)!, fn: functionOf(deptBu.get(d.group)!, d.group), rate: d.result.value!, sep: d.result.numerator!, avg: d.result.denominator! }))
      .sort((a, b) => b.rate - a.rate || a.dept.localeCompare(b.dept));
    const ref = evaluate(t, 'WF-TO', noDept);
    const entLit = evaluateSurvey(t, ds4, 'lit_pct', null, {});
    const litText = (r: typeof litP) => `${fmtPct(r.value!)} of annual-survey respondents (${fmtCount(r.numerator!)} of ${fmtCount(r.denominator!)}) answered 1 or 2 ` +
      `on intent to stay over the next 12 months. This is stated intent, not a prediction of who will leave.`;
    const findings = keyFindings(t, filters, filters, isFiltered(filters) && shown(litP) ? { scope: 'selection', text: litText(litP) } : { scope: 'enterprise', text: litText(entLit) });
    window.__perf.filterMs.push(performance.now() - t0);
    return { pop, k, litN, litP, eng, rows, ref, findings };
  }, [t, ds4, filters, deptBu]);

  const anySuppressed = [v.litN, v.litP, v.eng].some((r) => r.state === 'suppressed');
  // report survey state to the shell, which owns the once-per-page-load notice
  useEffect(() => onSurveyState(anySuppressed), [anySuppressed, onSurveyState]);

  const pick = useCallback((d: DeptRow) => {
    const div = (() => { const m = applyFilters(t, { Dept_Name: [d.dept] }); const c = t.columns.Division_Name;
      if (c.type === 'cat') for (let i = 0; i < t.rows; i++) if (m[i]) return c.dict[c.values[i]]; return null; })();
    onFilters({ ...filters, BU_Name: [d.bu], ...(div ? { Division_Name: [div] } : {}), Dept_Name: [d.dept] });
  }, [t, filters, onFilters]);

  const sel = filters.Dept_Name?.length === 1 ? String(filters.Dept_Name[0]) : undefined;
  let bars = showAll ? v.rows : v.rows.slice(0, TOP_N);
  if (!showAll && sel && !bars.some((r) => r.dept === sel)) { const s = v.rows.find((r) => r.dept === sel); if (s) bars = [...bars, s]; }
  const others = { ...filters }; delete others.Dept_Name;
  const refLabel = isFiltered(others) ? 'Selection' : 'Enterprise';
  const K = v.k;
  const popLabel: Record<string, string> = { 'WF-OBS': 'People observed in FY26', 'WF-BHC': 'Beginning headcount', 'WF-AHC': 'Average headcount', 'WF-HC': 'Ending active headcount', 'WF-SEP': 'FY26 separations' };
  const popSub: Record<string, string> = { 'WF-OBS': 'active + separated', 'WF-BHC': '1 Jul 2025', 'WF-AHC': '(beginning + ending) ÷ 2', 'WF-HC': '30 Jun 2026', 'WF-SEP': 'voluntary + involuntary' };
  const attrFiltered = Object.keys(filters).some((k) => filters[k]?.length && !['BU_Name', 'Division_Name', 'Dept_Name'].includes(k));

  return (
    <div className="space-y-4">
      {v.pop[0][1].state === 'no_data' && (
        <p role="status" data-testid="empty-selection" className="rounded-card border border-line bg-surface px-4 py-2 text-sm text-ink-2">
          No people match the selected filters. Remove a filter or use Reset to widen the selection.</p>)}
      <section aria-label="Population" data-testid="population" className="flex flex-wrap gap-px overflow-hidden rounded-card border border-line bg-line">
        {v.pop.map(([id, r]) => (
          <div key={id} data-testid={id} data-state={r.state} className="min-w-36 flex-1 basis-40 bg-surface px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{popLabel[id]}</p>
            <p className="tnum mt-0.5 text-xl font-semibold text-ink">{shown(r) ? fmtCount(r.value!) : '—'}</p>
            <p className="text-[11px] text-muted">{popSub[id]}</p>
          </div>))}
      </section>

      <section aria-label="Key indicators" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard id="KPI-LIT" title="Low stated intent to stay" result={v.litN} value={fmtCount}
          sub={<>{fmtPct(v.litP.value ?? 0)} of {fmtCount(v.litP.denominator ?? 0)} annual-survey respondents answered 1 or 2</>}
          info={<>Annual survey (DS4) respondents who answered 1 or 2 on "Intent to stay, next 12 months" (1 to 5 scale), out of all valid respondents in the selection. Respondents are active employees; 31,377 of 48,981 responded. Shown only for 5 or more respondents. Stated intent is an indicator for further analysis, not a prediction of who will leave.</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-TO" title="Turnover rate (FY26)" result={K['WF-TO']} value={fmtPct}
          sub={<>{fmtCount(K['WF-TO'].numerator ?? 0)} separations ÷ {fmtCount(K['WF-TO'].denominator ?? 0)} average headcount</>}
          info={<>All FY26 separations (voluntary and involuntary) divided by average headcount, (beginning + ending) ÷ 2. Beginning = hired before 1 Jul 2025; ending = active on 30 Jun 2026. Attributes that change over time use the last recorded value.</>}
          drill={{ to: 'Turnover & Retention', onGo: () => go('turnover') }} />
        <KpiCard id="KPI-REG" title="Regrettable voluntary exits" result={K['WF-REG']} value={fmtPct}
          sub={<>{fmtCount(K['WF-REG'].numerator ?? 0)} of {fmtCount(K['WF-REG'].denominator ?? 0)} voluntary separations</>}
          info={<>Share of voluntary separations coded Regrettable in the termination record (DS2). Involuntary separations are excluded from both numerator and denominator.</>}
          drill={{ to: 'Turnover & Retention', onGo: () => go('turnover') }} />
        <KpiCard id="KPI-MGR" title="Managers whose teams meet the retention-risk screen" result={K['MG-FLAG']} value={fmtCount}
          sub={shown(K['MG-RPT']) ? <>{fmtPct(K['MG-RPT'].value!)} of selected active employees report to one</> : undefined}
          note={attrFiltered ? 'Counted on the managers’ own attributes; the screen is not recomputed for filtered teams.' : undefined}
          info={<>Fixed v9.3.1 classification (429 managers), never recomputed by filters. A manager is flagged when all five hold: active manager; at least 5 distinct direct reports in FY26; at least 5 annual-survey respondents on the team; team turnover above 20%; team mean intent to stay below 2.8. A reason to look, not a finding about the manager. The sub-line's denominator is active employees in the selection.</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-ENG" title="Employee engagement" result={v.eng} value={fmtMean}
          sub={<>Mean on a 1 to 5 scale · {fmtCount(v.eng.denominator ?? 0)} respondents</>}
          info={<>Mean of the annual survey (DS4) engagement score, 1 to 5, over valid respondents in the selection. Displayed to one decimal; calculated unrounded. Shown only for {MIN_RESPONDENTS} or more respondents.</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-PAY" title="Market pay position" result={K['CP-CR-MED']} value={fmtRatio}
          sub={shown(K['CP-BELOW-P50']) ? <>Median compa-ratio · {fmtPct(K['CP-BELOW-P50'].value!)} of actives paid below market P50</> : undefined}
          info={<>Median compa-ratio of active employees: FTE-equivalent base salary ÷ market P50 for the job (DS1), so part-time pay is comparable. 1.00 = paid at the market midpoint. Descriptive only; not a pay-equity analysis.</>}
          drill={{ to: 'Workforce & Compensation', onGo: () => go('workforce') }} />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <Panel id="dept-panel" title={!v.rows.length ? 'Turnover by department' : showAll ? `Turnover by department: all ${v.rows.length}` : `Highest turnover: top ${Math.min(TOP_N, v.rows.length)} of ${v.rows.length} departments`}
            actions={<div className="flex items-center gap-3 text-xs">
              <span className="text-muted">Click a bar to drill down</span>
              {v.rows.length > TOP_N && <button type="button" onClick={() => setShowAll((s) => !s)} className="font-medium text-blue-600 hover:underline">{showAll ? `Show top ${TOP_N}` : `Show all ${v.rows.length}`}</button>}</div>}>
            {v.rows.length ? <DeptChart rows={bars} refRate={shown(v.ref) ? v.ref.value : null} refLabel={refLabel} selected={sel} onPick={pick} />
              : <p data-testid="state" data-state="no_data" className="py-8 text-center text-sm text-muted">No departments match the selected filters.</p>}
            <p className="mt-2 text-[11px] text-muted">Colours follow the frozen Table 8 bands ({BAND_RULE}), applied to unrounded rates. Bands are the author's illustrative policy, not industry benchmarks.</p>
          </Panel>
        </div>
        <div className="xl:col-span-2">
          <Panel id="findings" title="Key findings">
            <ul className="space-y-3">
              {v.findings.map((f) => (
                <li key={f.id} data-testid={f.id} data-scope={f.scope} className="border-l-2 border-teal-600 pl-3">
                  <div className="mb-0.5 flex flex-wrap items-center gap-2"><h3 className="text-[13px] font-semibold text-ink">{f.title}</h3><ScopeBadge scope={f.scope} filtered={isFiltered(filters)} /></div>
                  <p className="tnum text-[13px] leading-relaxed text-ink-2">{f.text}</p>
                </li>))}
            </ul>
            <p className="mt-3 text-[11px] text-muted">Findings describe what the synthetic data shows. They are not causal conclusions.</p>
          </Panel>
        </div>
      </div>
    </div>);
}
