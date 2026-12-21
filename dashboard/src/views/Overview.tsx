// Executive Overview. All figures come from the engine (evaluate / evaluateBy / evaluateSurvey).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Table } from '../engine/data';
import type { Filters } from '../engine/filters';
import { applyFilters } from '../engine/filters';
import { evaluate, evaluateBy } from '../engine/metrics';
import { evaluateSurvey, MIN_RESPONDENTS, type SurveyTable } from '../engine/survey';
import { keyFindings, TOP_N } from '../engine/findings';
import { functionOf, BAND_RULE, POLICY_SUMMARY } from '../engine/policy';
import { KpiCard, Panel, ScopeBadge } from '../ui/components';
import { IconUsers, IconTarget, IconExit, IconStar, IconCoins, IconBars, IconClipboard, IconSwap } from '../ui/icons';
import { DeptChart, type DeptRow } from '../ui/DeptChart';
import { fmtCount, fmtMean, fmtPct, fmtRatio, shown } from '../ui/format';
import type { ViewId } from '../state/url';
import type { MutableRefObject } from 'react';
import type { ReportData } from './common';
import { DataTable } from '../ui/charts';
import { withFmt, type ReportTable, type Fmt } from '../report/report';

const isFiltered = (f: Filters) => Object.values(f).some((v) => v?.length);

export function Overview({ t, ds4, filters, onFilters, go, onSurveyState, report }: {
  t: Table; ds4: SurveyTable; filters: Filters; onFilters: (f: Filters) => void; go: (v: ViewId) => void;
  onSurveyState: (anySuppressed: boolean) => void; report?: MutableRefObject<ReportData | null>;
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
      `on intent to stay over the next 12 months. Stated intent, not a prediction of who will leave.`;
    const findings = keyFindings(t, filters, filters, isFiltered(filters) && shown(litP) ? { scope: 'selection', text: litText(litP) } : { scope: 'enterprise', text: litText(entLit) });
    window.__perf.filterMs.push(performance.now() - t0);
    return { pop, k, litN, litP, eng, rows, ref, findings };
  }, [t, ds4, filters, deptBu]);

  const anySuppressed = [v.litN, v.litP, v.eng].some((r) => r.state === 'suppressed');
  // report survey state to the shell, which owns the once-per-page-load notice
  useEffect(() => onSurveyState(anySuppressed), [anySuppressed, onSurveyState]);

  const tables = useMemo((): ReportTable[] => {
    const row = (g: string, r: any, unit: string, f: Fmt) => ({ group: g, v: withFmt(f, r), unit, num: shown(r) ? r.numerator ?? null : null, den: shown(r) ? r.denominator ?? null : null });
    return [
      { id: 'population', title: 'Population', columns: [{ key: 'group', label: 'Measure', fmt: 'text' }, { key: 'v', label: 'Value', fmt: 'count' }],
        rows: v.pop.map(([id, r]) => ({ group: ({ 'WF-OBS': 'People observed in FY26', 'WF-BHC': 'Beginning headcount (1 Jul 2025)', 'WF-AHC': 'Average headcount', 'WF-HC': 'Ending active headcount (30 Jun 2026)', 'WF-SEP': 'FY26 separations' } as Record<string, string>)[id], v: r })) },
      { id: 'kpis', title: 'Key indicators', columns: [{ key: 'group', label: 'Indicator', fmt: 'text' }, { key: 'v', label: 'Value', fmt: 'ratio' }, { key: 'unit', label: 'Unit', fmt: 'text' }, { key: 'num', label: 'Numerator', fmt: 'count' }, { key: 'den', label: 'Denominator', fmt: 'count' }],
        rows: [row('Low stated intent to stay (DS4, %)', v.litP, '% of respondents', 'pct'), row('Turnover rate', v.k['WF-TO'], '%', 'pct'), row('Regrettable share of voluntary exits', v.k['WF-REG'], '%', 'pct'),
          row('Managers flagged for review', v.k['MG-FLAG'], 'managers', 'count'), row('Employees reporting to a flagged manager', v.k['MG-RPT'], '% of active employees', 'pct'), row('Employee engagement (DS4 mean)', v.eng, '1 to 5 mean', 'mean'),
          row('Median compa-ratio', v.k['CP-CR-MED'], 'ratio', 'ratio'), row('Paid below market P50', v.k['CP-BELOW-P50'], '% of active employees', 'pct')] },
      { id: 'dept', title: 'Turnover by department', note: `Table 8 band: ${BAND_RULE}.`, columns: [{ key: 'group', label: 'Department', fmt: 'text' }, { key: 'bu', label: 'Business unit', fmt: 'text' }, { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'sep', label: 'Separations', fmt: 'count' }, { key: 'ahc', label: 'Average headcount', fmt: 'count' }],
        rows: v.rows.map((d) => ({ group: d.dept, bu: d.bu, to: d.rate, sep: d.sep, ahc: d.avg })) },
      { id: 'findings', title: 'Key findings', columns: [{ key: 'group', label: 'Finding', fmt: 'text' }, { key: 'scope', label: 'Scope', fmt: 'text' }, { key: 'text', label: 'Text', fmt: 'text', width: 100 }],
        rows: v.findings.map((f) => ({ group: f.title, scope: f.scope === 'selection' ? 'Your selection' : 'Enterprise', text: f.text })) },
    ];
  }, [v]);
  useEffect(() => { if (report) report.current = { tables, definitions: [
    ['Turnover rate', 'FY26 separations ÷ average headcount × 100; average headcount = (beginning + ending headcount) ÷ 2.'],
    ['Low stated intent to stay', 'DS4 respondents answering 1 or 2 on intent to stay (12 months) ÷ valid respondents. Not a prediction of who will leave.'],
    ['Managers flagged for review', 'Fixed v9.3.1 classification (429) of managers whose teams meet the five-part retention-risk screen. Not a measure of managerial effectiveness.'],
    ['Compa-ratio', 'FTE-equivalent base salary ÷ market P50 for the job.']] }; }, [tables, report]);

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
  const popIcon: Record<string, ReactNode> = { 'WF-OBS': <IconUsers />, 'WF-BHC': <IconUsers />, 'WF-AHC': <IconBars />, 'WF-HC': <IconUsers />, 'WF-SEP': <IconSwap /> };
  const popSub: Record<string, string> = { 'WF-OBS': 'active + separated', 'WF-BHC': '1 Jul 2025', 'WF-AHC': '(beginning + ending) ÷ 2', 'WF-HC': '30 Jun 2026', 'WF-SEP': 'voluntary + involuntary' };
  const attrFiltered = Object.keys(filters).some((k) => filters[k]?.length && !['BU_Name', 'Division_Name', 'Dept_Name'].includes(k));

  return (
    <div className="space-y-4">
      {v.pop[0][1].state === 'no_data' && (
        <p role="status" data-testid="empty-selection" className="rounded-card border border-line bg-surface px-4 py-2 text-sm text-ink-2">
          No people match the selected filters. Remove a filter or use Reset to widen the selection.</p>)}
      <section aria-label="Population" data-testid="population" className="grid grid-cols-2 gap-y-3 rounded-card border border-tint-line bg-tint px-2 py-3 sm:grid-cols-3 xl:grid-cols-5 xl:divide-x xl:divide-tint-line">
        {v.pop.map(([id, r]) => (
          <div key={id} data-testid={id} data-state={r.state} className="flex items-start gap-3 px-3">
            <span className="mt-1 shrink-0 text-navy-700 [&_svg]:h-7 [&_svg]:w-7">{popIcon[id]}</span>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-ink-2">{popLabel[id]}</p>
              <p className="tnum text-[26px] font-bold leading-tight text-ink">{shown(r) ? fmtCount(r.value!) : '—'}</p>
              <p className="text-[12px] text-ink-2">{popSub[id]}</p>
            </div>
          </div>))}
      </section>

      <section aria-label="Key indicators" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <KpiCard id="KPI-LIT" icon={<IconUsers />} title="Low stated intent to stay" result={v.litN} value={fmtCount}
          sub={<>{fmtPct(v.litP.value ?? 0)} of {fmtCount(v.litP.denominator ?? 0)} annual-survey respondents</>}
          info={<>Annual survey (DS4) respondents who answered 1 or 2 on "Intent to stay, next 12 months" (1 to 5 scale), out of all valid respondents in the selection. Respondents are active employees; 31,377 of 48,981 responded. Shown only for 5 or more respondents. Stated intent is an indicator for further analysis, not a prediction of who will leave.</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-TO" icon={<IconTarget />} title="Turnover rate (FY26)" result={K['WF-TO']} value={fmtPct}
          sub={<>{fmtCount(K['WF-TO'].numerator ?? 0)} separations ÷ {fmtCount(K['WF-TO'].denominator ?? 0)} avg. headcount</>}
          info={<>All FY26 separations (voluntary and involuntary) divided by average headcount, (beginning + ending) ÷ 2. Beginning = hired before 1 Jul 2025; ending = active on 30 Jun 2026. Attributes that change over time use the last recorded value.</>}
          drill={{ to: 'Turnover & Retention', onGo: () => go('turnover') }} />
        <KpiCard id="KPI-REG" icon={<IconExit />} title="Regrettable voluntary exits" result={K['WF-REG']} value={fmtPct}
          sub={<>{fmtCount(K['WF-REG'].numerator ?? 0)} of {fmtCount(K['WF-REG'].denominator ?? 0)} voluntary separations</>}
          info={<>Share of voluntary separations coded Regrettable in the termination record (DS2). Involuntary separations are excluded from both numerator and denominator.</>}
          drill={{ to: 'Turnover & Retention', onGo: () => go('turnover') }} />
        <KpiCard id="KPI-MGR" icon={<IconUsers />} title="Managers flagged for review" result={K['MG-FLAG']} value={fmtCount}
          sub={<>Teams meet the 5-part screen{shown(K['MG-RPT']) ? <> · {fmtPct(K['MG-RPT'].value!)} of actives report to one</> : null}</>}
          note={attrFiltered ? 'Counted on the managers’ own attributes; the screen is not recomputed for filtered teams.' : undefined}
          info={<>Flagged for review because the manager's <b>team</b> meets all five parts of the approved retention-risk screen: active manager; at least 5 distinct direct reports in FY26; at least 5 annual-survey respondents on the team; team turnover above 20%; team mean intent to stay below 2.8. Fixed v9.3.1 classification (429), never recomputed by filters.
            <br /><br />Three different things: the managers whose teams meet the screen (the count); the active employees who report to them (the sub-line, out of active employees in the selection); and actual managerial effectiveness, which this screen does not measure. A flag is a reason to look, not evidence of poor management or a cause of turnover.</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-ENG" icon={<IconStar />} title="Employee engagement" result={v.eng} value={fmtMean}
          sub={<>Mean on a 1 to 5 scale · {fmtCount(v.eng.denominator ?? 0)} respondents</>}
          info={<>Mean of the annual survey (DS4) engagement score, 1 to 5, over valid respondents in the selection. Displayed to one decimal; calculated unrounded. Shown only for {MIN_RESPONDENTS} or more respondents.</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-PAY" icon={<IconCoins />} title="Market pay position" result={K['CP-CR-MED']} value={fmtRatio}
          sub={shown(K['CP-BELOW-P50']) ? <>Median compa-ratio · {fmtPct(K['CP-BELOW-P50'].value!)} of actives below market P50</> : undefined}
          info={<>Median compa-ratio of active employees: FTE-equivalent base salary ÷ market P50 for the job (DS1), so part-time pay is comparable. 1.00 = paid at the market midpoint. The second figure is the share of active employees whose FTE-equivalent base is below the market P50. Neither figure on its own shows underpayment. Descriptive only; not a pay-equity analysis.</>}
          drill={{ to: 'Workforce & Compensation', onGo: () => go('workforce') }} />
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="dept-panel" icon={<IconBars />} title={!v.rows.length ? 'Turnover by department' : showAll ? `Turnover by department: all ${v.rows.length}` : `Highest turnover: top ${Math.min(TOP_N, v.rows.length)} of ${v.rows.length} departments`}
            info={<>Turnover = FY26 separations ÷ average headcount, per department, for the current selection. Badges show the frozen Table 8 band ({BAND_RULE}), applied to unrounded rates; bands are the author's illustrative policy, not industry benchmarks. The flag marks a Table 8 problem area: {POLICY_SUMMARY} Hover a bar, or use the table, for separations and average headcount. Click a bar to drill down.</>}
            actions={v.rows.length > TOP_N ? <button type="button" onClick={() => setShowAll((s) => !s)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-blue-600 hover:underline">{showAll ? `Show top ${TOP_N}` : `Show all ${v.rows.length}`} <span aria-hidden="true">›</span></button> : undefined}>
            {v.rows.length ? <DeptChart rows={bars} refRate={shown(v.ref) ? v.ref.value : null} refLabel={refLabel} selected={sel} onPick={pick} />
              : <p data-testid="state" data-state="no_data" className="py-8 text-center text-sm text-muted">No departments match the selected filters.</p>}
            <DataTable table={tables[2]} className="hidden print:block" />
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="findings" icon={<IconClipboard />} title="Key findings" actions={<span className="text-[11px] text-muted">Descriptive of the synthetic data; not causal conclusions</span>}>
            <ul className="divide-y divide-line">
              {v.findings.map((f) => (
                <li key={f.id} data-testid={f.id} data-scope={f.scope} className="py-1.5 first:pt-0 last:pb-0">
                  <div className="border-l-4 border-teal-500 pl-3">
                    <div className="mb-0.5 flex flex-wrap items-center gap-2"><h3 className="text-[15px] font-bold text-ink">{f.title}</h3><ScopeBadge scope={f.scope} filtered={isFiltered(filters)} /></div>
                    <p className="tnum text-[13px] leading-snug text-ink-2">{f.text}</p>
                  </div>
                </li>))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>);
}
