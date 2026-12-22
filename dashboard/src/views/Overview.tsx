// Executive Overview. All figures come from the engine (evaluate / evaluateBy / evaluateSurvey).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Table } from '../engine/data';
import type { Filters } from '../engine/filters';
import { applyFilters } from '../engine/filters';
import { evaluate, evaluateBy } from '../engine/metrics';
import { evaluateSurvey, MIN_RESPONDENTS, type SurveyTable } from '../engine/survey';
import { keyFindings, TOP_N } from '../engine/findings';
import { functionOf } from '../engine/policy';
import { KpiCard, Panel, ScopeBadge } from '../ui/components';
import { IconUsers, IconTarget, IconExit, IconStar, IconCoins, IconBars, IconClipboard, IconSwap } from '../ui/icons';
import { DeptChart, type DeptRow } from '../ui/DeptChart';
import { fmtCount, fmtMean, fmtPct, fmtRatio, shown } from '../ui/format';
import type { ViewId } from '../state/url';
import type { MutableRefObject } from 'react';
import type { ReportData } from './common';
import type { ReportTable } from '../report/report';
import { DEF, BAND_EXPLAIN, PROBLEM_AREA_EXPLAIN, BAND_TEXT, MANAGER_SCREEN, MANAGER_CAVEAT, SCALE_1_5, SURVEY_THRESHOLD } from '../ui/copy';
import { kpiReport, deptReport, surveyNotice } from './common';

const isFiltered = (f: Filters) => Object.values(f).some((v) => v?.length);
const popLabel: Record<string, string> = { 'WF-OBS': 'People observed in FY26', 'WF-BHC': 'Beginning headcount', 'WF-AHC': 'Average headcount', 'WF-HC': 'Ending active headcount', 'WF-SEP': 'FY26 separations' };
const popIcon: Record<string, ReactNode> = { 'WF-OBS': <IconUsers />, 'WF-BHC': <IconUsers />, 'WF-AHC': <IconBars />, 'WF-HC': <IconUsers />, 'WF-SEP': <IconSwap /> };
const popSub: Record<string, string> = { 'WF-OBS': 'active + separated', 'WF-BHC': '1 Jul 2025', 'WF-AHC': '(beginning + ending) ÷ 2', 'WF-HC': '30 Jun 2026', 'WF-SEP': 'voluntary + involuntary' };
const POP_DEF: Record<string, string> = { 'WF-OBS': DEF.observed, 'WF-BHC': DEF.beginningHc, 'WF-AHC': DEF.averageHc, 'WF-HC': DEF.endingHc, 'WF-SEP': DEF.separations };

export function Overview({ t, ds4, filters, onFilters, go, onSurveyState, report }: {
  t: Table; ds4: SurveyTable; filters: Filters; onFilters: (f: Filters) => void; go: (v: ViewId) => void;
  onSurveyState: (notice: boolean) => void; report?: MutableRefObject<ReportData | null>;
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
    const litText = (r: typeof litP) => `${fmtPct(r.value!)} of annual survey respondents (${fmtCount(r.numerator!)} of ${fmtCount(r.denominator!)}) scored intent to stay ` +
      `over the next 12 months as 1 or 2. Stated intent indicates where to follow up; it does not predict who will leave.`;
    const findings = keyFindings(t, filters, filters, isFiltered(filters) && shown(litP) ? { scope: 'selection', text: litText(litP) } : { scope: 'enterprise', text: litText(entLit) });
    window.__perf.filterMs.push(performance.now() - t0);
    return { pop, k, litN, litP, eng, rows, ref, findings };
  }, [t, ds4, filters, deptBu]);

  // pop-up only when no headline survey result can be shown (UAT-036); the shell owns the once-per-page-load notice
  const notice = surveyNotice([v.litP, v.eng]);
  useEffect(() => onSurveyState(notice), [notice, onSurveyState]);

  const others = { ...filters }; delete others.Dept_Name;
  const refLabel = isFiltered(others) ? 'Selection' : 'Enterprise';
  const tables = useMemo((): ReportTable[] => {
    const p = (r: any, k: 'numerator' | 'denominator') => (shown(r) ? r[k] ?? null : null);
    const K = v.k;
    return [
      { id: 'population', title: 'Population', description: 'The workforce behind every figure: people observed, beginning, average and ending headcount, and separations for the selection.',
        columns: [{ key: 'group', label: 'Measure', fmt: 'text', width: 40 }, { key: 'v', label: 'Value', fmt: 'count' }, { key: 'd', label: 'Definition', fmt: 'text', width: 90 }],
        rows: v.pop.map(([id, r]) => ({ group: popLabel[id] + (popSub[id] ? ` (${popSub[id]})` : ''), v: r, d: POP_DEF[id] })) },
      kpiReport('kpis', 'Key indicators', 'The six dashboard indicator cards: headline figure, supporting figure and the base behind each.', [
        { indicator: 'Low stated intent to stay', headline: v.litP, hFmt: 'pct', unit: '% of annual survey respondents scoring 1 or 2', support: v.litN, sFmt: 'count', supportUnit: 'respondents scoring 1 or 2',
          detail: shown(v.litP) ? `${fmtCount(v.litP.numerator!)} of ${fmtCount(v.litP.denominator!)} annual survey respondents` : '' },
        { indicator: 'Turnover rate (FY26)', headline: K['WF-TO'], hFmt: 'pct', unit: '% of average headcount', support: p(K['WF-TO'], 'numerator'), sFmt: 'count', supportUnit: 'separations',
          detail: shown(K['WF-TO']) ? `${fmtCount(K['WF-TO'].numerator!)} separations ÷ ${fmtCount(K['WF-TO'].denominator!)} average headcount` : '' },
        { indicator: 'Regrettable voluntary exits', headline: K['WF-REG'], hFmt: 'pct', unit: '% of voluntary separations', support: p(K['WF-REG'], 'numerator'), sFmt: 'count', supportUnit: 'regrettable voluntary separations',
          detail: shown(K['WF-REG']) ? `${fmtCount(K['WF-REG'].numerator!)} of ${fmtCount(K['WF-REG'].denominator!)} voluntary separations` : '' },
        { indicator: 'Managers identified for review', headline: K['MG-FLAG'], hFmt: 'count', unit: 'managers', support: K['MG-RPT'], sFmt: 'pct', supportUnit: '% of active employees reporting to a manager identified for review',
          detail: 'Identified because the team has high turnover and low stated intent to stay; a prompt for review, not a performance assessment.' },
        { indicator: 'Employee engagement score', headline: v.eng, hFmt: 'mean', unit: 'average score on a 1 to 5 scale (3 = neutral)', support: p(v.eng, 'denominator'), sFmt: 'count', supportUnit: 'respondents' },
        { indicator: 'Market pay position', headline: K['CP-CR-MED'], hFmt: 'ratio', unit: 'median compa-ratio (1.00 = market midpoint)', support: K['CP-BELOW-P50'], sFmt: 'pct', supportUnit: '% of active employees paid below market P50' },
      ]),
      deptReport(v.rows, v.ref, refLabel, TOP_N, `Turnover rate for every department in the selection (${v.rows.length}), with rank, classification, designated problem area and the benchmark the dashboard chart compares against.`),
      { id: 'findings', title: 'Key findings', description: 'The four Key Findings as shown on the dashboard, each labeled as your selection or enterprise context.',
        note: 'Findings describe the synthetic data; they are not causal conclusions.',
        columns: [{ key: 'group', label: 'Finding', fmt: 'text', width: 30 }, { key: 'scope', label: 'Scope', fmt: 'text', width: 22 }, { key: 'text', label: 'Text', fmt: 'text', width: 110 }],
        rows: v.findings.map((f) => ({ group: f.title, scope: f.scope === 'selection' ? 'Your selection' : 'Enterprise context', text: f.text })) },
    ];
  }, [v, refLabel]);
  useEffect(() => { if (report) report.current = { tables, population: 'All people employed at KPC during FY26 who match the filters; survey figures use the annual survey respondents among them.', definitions: [
    ['Beginning headcount', DEF.beginningHc], ['Ending headcount', DEF.endingHc], ['Average headcount', DEF.averageHc], ['People observed in FY26', DEF.observed],
    ['Separations', DEF.separations], ['Turnover rate', DEF.turnover], ['Voluntary and involuntary turnover', `${DEF.voluntary} ${DEF.involuntary}`],
    ['Regrettable voluntary exits', DEF.regrettableShare + ' ' + DEF.regrettable], ['Low stated intent to stay', DEF.lowIntent],
    ['Employee engagement score', DEF.engagement], ['Survey scale', DEF.scale15], ['Survey display rule', DEF.threshold], ['Managers identified for review', DEF.flagged], ['Employees reporting to managers identified for review', DEF.reporting],
    ['Compa-ratio', DEF.compa], ['FTE-equivalent salary', DEF.fte], ['Market P50', DEF.p50], ['Paid below market P50', DEF.belowP50],
    ['Turnover classification (High / Medium / Low)', BAND_EXPLAIN], ['Designated problem area', PROBLEM_AREA_EXPLAIN], ['Employee attributes', DEF.attributes]] }; }, [tables, report]);

  const pick = useCallback((d: DeptRow) => {
    const div = (() => { const m = applyFilters(t, { Dept_Name: [d.dept] }); const c = t.columns.Division_Name;
      if (c.type === 'cat') for (let i = 0; i < t.rows; i++) if (m[i]) return c.dict[c.values[i]]; return null; })();
    onFilters({ ...filters, BU_Name: [d.bu], ...(div ? { Division_Name: [div] } : {}), Dept_Name: [d.dept] });
  }, [t, filters, onFilters]);

  const sel = filters.Dept_Name?.length === 1 ? String(filters.Dept_Name[0]) : undefined;
  let bars = showAll ? v.rows : v.rows.slice(0, TOP_N);
  if (!showAll && sel && !bars.some((r) => r.dept === sel)) { const s = v.rows.find((r) => r.dept === sel); if (s) bars = [...bars, s]; }
  const K = v.k;
  const attrFiltered = Object.keys(filters).some((k) => filters[k]?.length && !['BU_Name', 'Division_Name', 'Dept_Name'].includes(k));

  return (
    <div className="space-y-4 print:space-y-2">
      {v.pop[0][1].state === 'no_data' && (
        <p role="status" data-testid="empty-selection" className="rounded-card border border-line bg-surface px-4 py-2 text-sm text-ink-2">
          No people match the selected filters. Remove a filter or use Reset to widen the selection.</p>)}
      <section aria-label="Population" data-testid="population" className="grid grid-cols-2 gap-y-3 rounded-card border border-tint-line bg-tint px-2 py-3 sm:grid-cols-3 xl:grid-cols-5 xl:divide-x xl:divide-tint-line print:grid-cols-5 print:divide-x print:py-2">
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

      <section aria-label="Key indicators" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
        <KpiCard id="KPI-LIT" icon={<IconUsers />} title="Low stated intent to stay" result={v.litP} value={fmtPct}
          sub={<>{fmtCount(v.litN.value ?? 0)} of {fmtCount(v.litP.denominator ?? 0)} annual survey respondents</>}
          info={<>Percentage of annual survey respondents who scored intent to stay over the next 12 months as 1 (very unfavorable) or 2 (unfavorable). It indicates where to follow up; it does not predict who will leave. No approved threshold defines a concerning level. {SURVEY_THRESHOLD}</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-TO" icon={<IconTarget />} title="Turnover rate (FY26)" result={K['WF-TO']} value={fmtPct}
          sub={<>{fmtCount(K['WF-TO'].numerator ?? 0)} separations ÷ {fmtCount(K['WF-TO'].denominator ?? 0)} avg. headcount</>}
          info={<>Separations during FY26 ÷ average headcount × 100, where average headcount = (headcount on 1 Jul 2025 + headcount on 30 Jun 2026) ÷ 2. KPC's High, Medium and Low turnover classification applies to departments, so the overall rate is not classified.</>}
          drill={{ to: 'Turnover & Retention', onGo: () => go('turnover') }} />
        <KpiCard id="KPI-REG" icon={<IconExit />} title="Regrettable voluntary exits" result={K['WF-REG']} value={fmtPct}
          sub={<>{fmtCount(K['WF-REG'].numerator ?? 0)} of {fmtCount(K['WF-REG'].denominator ?? 0)} voluntary separations</>}
          info={<>Regrettable voluntary exits ÷ all voluntary exits × 100. An exit is regrettable when the employee left voluntarily (not retirement) and was rated 4 or 5, or rated 3 in a high-demand job.</>}
          drill={{ to: 'Turnover & Retention', onGo: () => go('turnover') }} />
        <KpiCard id="KPI-MGR" icon={<IconUsers />} title="Managers identified for review" result={K['MG-FLAG']} value={fmtCount}
          sub={<>High team turnover and low intent to stay{shown(K['MG-RPT']) ? <> · {fmtPct(K['MG-RPT'].value!)} of active employees report to these managers</> : null}</>}
          note={attrFiltered ? 'Counted on the managers’ own attributes; the review criteria are not rerun for filtered teams.' : undefined}
          info={<>{MANAGER_SCREEN}<br /><br />{MANAGER_CAVEAT}</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-ENG" icon={<IconStar />} title="Employee engagement score" result={v.eng} value={fmtMean}
          sub={<>Average score on a 1 to 5 scale · {fmtCount(v.eng.denominator ?? 0)} respondents</>}
          info={<>Average annual survey engagement score. {SCALE_1_5} A score of 3 is neutral; no approved target or threshold applies. Shown only for {MIN_RESPONDENTS} or more respondents.</>}
          drill={{ to: 'Employee Experience', onGo: () => go('experience') }} />
        <KpiCard id="KPI-PAY" icon={<IconCoins />} title="Market pay position" result={K['CP-CR-MED']} value={fmtRatio}
          sub={shown(K['CP-BELOW-P50']) ? <>Median compa-ratio · {fmtPct(K['CP-BELOW-P50'].value!)} of active employees below market P50</> : undefined}
          info={<>Median compa-ratio: FTE-equivalent salary ÷ the market midpoint (P50) for the job, across active employees; 1.00 means paid at the midpoint. The percentage below market P50 is the proportion of active employees paid below their job's midpoint. Neither figure, by itself, indicates underpayment; this is not a pay-equity analysis.</>}
          drill={{ to: 'Workforce & Compensation', onGo: () => go('workforce') }} />
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12 print:grid-cols-12 print:gap-2">
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="dept-panel" icon={<IconBars />} title={!v.rows.length ? 'Turnover by department' : showAll ? `Turnover by department: all ${v.rows.length}` : `Highest turnover: top ${Math.min(TOP_N, v.rows.length)} of ${v.rows.length} departments`}
            info={<>Turnover rate for each department in the selection. The badge is the department's turnover classification ({BAND_TEXT}); the ⚑ marks a designated problem area. {PROBLEM_AREA_EXPLAIN} The dashed line is the overall rate. Hover a bar for separations and average headcount; click it to drill down.</>}
            actions={v.rows.length > TOP_N ? <button type="button" onClick={() => setShowAll((s) => !s)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-blue-600 hover:underline print:hidden">{showAll ? `Show top ${TOP_N}` : `Show all ${v.rows.length}`} <span aria-hidden="true">›</span></button> : undefined}>
            {v.rows.length ? <DeptChart rows={bars} refRate={shown(v.ref) ? v.ref.value : null} refLabel={refLabel} selected={sel} onPick={pick} />
              : <p data-testid="state" data-state="no_data" className="py-8 text-center text-sm text-muted">No departments match the selected filters.</p>}
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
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
