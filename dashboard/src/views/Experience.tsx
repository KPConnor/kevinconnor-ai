// Employee Experience & Manager Effectiveness. Three separate survey populations (DS4 annual, DS5 new-hire, DS6 exit);
// never pooled. Survey results show only for 5+ valid respondents (display rule, OD-09).
import { useEffect, useMemo, useState } from 'react';
import { evaluate } from '../engine/metrics';
import { SURVEYS, MIN_RESPONDENTS } from '../engine/survey';
import { KpiCard, Panel } from '../ui/components';
import { Bars, ChartOrTable, DataTable } from '../ui/charts';
import { IconStar, IconUsers, IconClipboard, IconExit, IconFlag, IconTarget } from '../ui/icons';
import { fmtCount, fmtMean, fmtPct, shown } from '../ui/format';
import { withFmt, type ReportTable } from '../report/report';
import { anySuppressed, breakdown, groupsOf, measureLabel, sres, type ViewProps } from './common';

const D_M1 = 'Differences are partly by construction: teams were flagged because turnover was above 20% and mean intent to stay was below 2.8.';

export function Experience({ t, sv, filters, onSurveyState, report }: ViewProps) {
  const [exitMeasure, setExitMeasure] = useState('Manager_Relationship');
  const v = useMemo(() => {
    const t0 = performance.now();
    const S4 = sv.DS4, S5 = sv.DS5, S6 = sv.DS6;
    const k = {
      eng: sres(t, S4, 'mean', 'Engagement_Score', filters), litP: sres(t, S4, 'lit_pct', null, filters), litN: sres(t, S4, 'lit_n', null, filters),
      rr: sres(t, S4, 'rr', null, filters), fyi: sres(t, S5, 'mean', 'First_Year_Intent_to_Stay', filters),
      ltr: sres(t, S6, 'mean', 'Likelihood_to_Recommend_Company', filters), share: evaluate(t, 'MG-FLAG-SHARE', filters), flag: evaluate(t, 'MG-FLAG', filters),
      rpt: evaluate(t, 'MG-RPT', filters),
    };
    const ds4: ReportTable = { id: 'ds4', title: 'Annual survey (DS4): all nine measures', note: `Mean on a 1 to 5 scale over valid respondents; shown for ${MIN_RESPONDENTS}+ respondents. ${SURVEYS.DS4.population}`,
      columns: [{ key: 'group', label: 'Measure', fmt: 'text' }, { key: 'mean', label: 'Mean (1 to 5)', fmt: 'mean' }, { key: 'n', label: 'Valid respondents', fmt: 'count' }],
      rows: S4.measures.map((m) => { const r = sres(t, S4, 'mean', m, filters); return { group: measureLabel(m), mean: r, n: shown(r) ? r.denominator! : r }; }) };
    const means = ds4.rows.map((r) => (r.mean as any)).filter(shown);
    const min = means.length ? Math.min(...means.map((r: any) => r.value)) : null;
    const lowest = min === null ? [] : ds4.rows.filter((r: any) => shown(r.mean) && r.mean.value === min).map((r) => String(r.group));
    const ds5: ReportTable = { id: 'ds5', title: 'New-hire survey (DS5): still employed vs later left', note: `Same respondents split by status at 30 Jun 2026 (a fixed breakdown, not a filter). Mean on a 1 to 5 scale; each group shown for ${MIN_RESPONDENTS}+ respondents. ${SURVEYS.DS5.population}`,
      columns: [{ key: 'group', label: 'Measure', fmt: 'text' }, { key: 'act', label: 'Still employed', fmt: 'mean' }, { key: 'left', label: 'Later left', fmt: 'mean' }, { key: 'nA', label: 'Respondents (employed)', fmt: 'count' }, { key: 'nL', label: 'Respondents (left)', fmt: 'count' }],
      rows: S5.measures.map((m) => {
        const a = sres(t, S5, 'mean', m, { ...filters, Status: ['Active'] }), l = sres(t, S5, 'mean', m, { ...filters, Status: ['Terminated'] });
        return { group: measureLabel(m), act: a, left: l, nA: shown(a) ? a.denominator! : a, nL: shown(l) ? l.denominator! : l };
      }) };
    const ds6m = S6.measures.filter((m) => m !== 'Likelihood_to_Recommend_Company');
    const ds6: ReportTable = { id: 'ds6', title: 'Exit survey (DS6): measures', note: `Mean on a 1 to 5 scale; likelihood to recommend (0 to 10) is shown separately and never averaged with them. ${SURVEYS.DS6.population}`,
      columns: [{ key: 'group', label: 'Measure', fmt: 'text' }, { key: 'mean', label: 'Mean', fmt: 'mean' }, { key: 'n', label: 'Valid respondents', fmt: 'count' }],
      rows: [...ds6m, 'Likelihood_to_Recommend_Company'].map((m) => { const r = sres(t, S6, 'mean', m, filters); return { group: measureLabel(m), mean: r, n: shown(r) ? r.denominator! : r }; }) };
    const reasons = groupsOf(t, 'Termination_Reason', filters);
    const byReason: ReportTable = { id: 'ds6-reason', title: `Exit survey by exit reason: ${measureLabel(exitMeasure).toLowerCase()}`, note: `Exit-survey respondents (voluntary leavers) grouped by recorded exit reason. ${exitMeasure === 'Likelihood_to_Recommend_Company' ? '0 to 10 scale.' : '1 to 5 scale.'} Shown for ${MIN_RESPONDENTS}+ respondents.`,
      columns: [{ key: 'group', label: 'Exit reason', fmt: 'text' }, { key: 'mean', label: 'Mean', fmt: 'mean' }, { key: 'n', label: 'Valid respondents', fmt: 'count' }],
      rows: reasons.map((g) => ({ g, r: sres(t, S6, 'mean', exitMeasure, { ...filters, Termination_Reason: [g] }) }))
        .filter((x) => x.r.state !== 'no_data').map(({ g, r }) => ({ group: String(g), mean: r, n: shown(r) ? r.denominator! : r })) };
    const mgrBu: ReportTable = { id: 'mgr-bu', title: 'Managers flagged for review, by business unit', note: 'Fixed v9.3.1 classification (429), counted on the managers’ own attributes; share = flagged ÷ active people managers in the group.',
      columns: [{ key: 'group', label: 'Business unit', fmt: 'text' }, { key: 'n', label: 'Flagged managers', fmt: 'count' }, { key: 'share', label: 'Share of active people managers', fmt: 'pct' }],
      rows: breakdown(t, 'BU_Name', filters, { n: 'MG-FLAG', share: 'MG-FLAG-SHARE' }).filter((r: any) => r.n.state !== 'no_data').sort((a: any, b: any) => (b.n.value ?? 0) - (a.n.value ?? 0)) };
    const teams = groupsOf(t, 'Reports_To_Flagged_Manager', filters);
    const team: ReportTable = { id: 'teams', title: 'Teams of flagged managers vs other teams', note: `${D_M1} Employees grouped by whether their manager (at exit, for leavers) is flagged.`,
      columns: [{ key: 'group', label: 'Reports to a flagged manager', fmt: 'text' }, { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'mr', label: 'Manager relationship (DS4)', fmt: 'mean' }, { key: 'eng', label: 'Engagement (DS4)', fmt: 'mean' }, { key: 'lit', label: 'Low intent to stay (DS4)', fmt: 'pct' }, { key: 'n', label: 'DS4 respondents', fmt: 'count' }],
      rows: teams.map((g) => {
        const f = { ...filters, Reports_To_Flagged_Manager: [g] }; const eng = sres(t, S4, 'mean', 'Engagement_Score', f);
        return { group: String(g) === 'Yes' ? 'Flagged manager’s team' : 'Other teams', to: evaluate(t, 'WF-TO', f), mr: sres(t, S4, 'mean', 'Manager_Relationship', f), eng, lit: sres(t, S4, 'lit_pct', null, f), n: shown(eng) ? eng.denominator! : eng };
      }) };
    const kpis: ReportTable = { id: 'kpis', title: 'Experience indicators', columns: [{ key: 'group', label: 'Indicator', fmt: 'text' }, { key: 'v', label: 'Value', fmt: 'ratio' }, { key: 'unit', label: 'Unit', fmt: 'text' }, { key: 'n', label: 'Base', fmt: 'count' }],
      rows: [['Engagement (DS4 mean)', k.eng, '1 to 5 mean', 'mean'], ['Low stated intent to stay (DS4)', k.litP, '% of respondents', 'pct'], ['Annual-survey participation', k.rr, '% of active employees', 'pct'],
        ['First-year intent to stay (DS5 mean)', k.fyi, '1 to 5 mean', 'mean'], ['Likelihood to recommend (DS6 mean)', k.ltr, '0 to 10 mean', 'mean'], ['Share of people managers flagged', k.share, '% of active people managers', 'pct']]
        .map(([g, r, u, f]: any) => ({ group: g, v: withFmt(f, r), unit: u, n: shown(r) ? r.denominator ?? null : null })) };
    const all = [...Object.values(k), ...[ds4, ds5, ds6, byReason, team].flatMap((x) => x.rows.flatMap((r) => Object.values(r)))];
    window.__perf.filterMs.push(performance.now() - t0);
    return { k, ds4, lowest, ds5, ds6, byReason, mgrBu, team, kpis, suppressed: anySuppressed(all as any) };
  }, [t, sv, filters, exitMeasure]);

  useEffect(() => onSurveyState(v.suppressed), [v.suppressed, onSurveyState]);
  useEffect(() => {
    report.current = { tables: [v.kpis, v.ds4, v.ds5, v.ds6, v.byReason, v.mgrBu, v.team], definitions: [
      ['Survey means', `Mean of valid responses (missing responses excluded); displayed to one decimal, calculated unrounded. Shown only for ${MIN_RESPONDENTS}+ respondents; this is a display rule for the synthetic demonstration, not protection.`],
      ['Low stated intent to stay', 'DS4 respondents answering 1 or 2 on intent to stay (12 months) ÷ valid respondents. Stated intent, not a prediction of who will leave.'],
      ['Annual-survey participation', 'DS4 respondents ÷ active employees in the selection. Not a score, so no respondent threshold.'],
      ['Flagged managers', 'Fixed v9.3.1 screening classification (429) of managers whose teams meet the five-part retention-risk screen; never recomputed by filters. A reason to look, not a finding about the manager.'],
      ['Teams comparison', D_M1]] };
  }, [v, report]);

  const K = v.k;
  return (
    <div className="space-y-4">
      <section aria-label="Experience indicators" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <KpiCard id="KPI-E-ENG" icon={<IconStar />} title="Employee engagement" result={K.eng} value={fmtMean} sub={<>Annual survey mean, 1 to 5 · {fmtCount(K.eng.denominator ?? 0)} respondents</>}
          info={<>Mean DS4 engagement score over valid respondents in the selection. Shown only for {MIN_RESPONDENTS}+ respondents.</>} />
        <KpiCard id="KPI-E-LIT" icon={<IconUsers />} title="Low stated intent to stay" result={K.litP} value={fmtPct} sub={<>{fmtCount(K.litN.value ?? 0)} of {fmtCount(K.litP.denominator ?? 0)} annual-survey respondents answered 1 or 2</>}
          info={<>DS4 respondents answering 1 or 2 on intent to stay over the next 12 months. Stated intent is an indicator for further analysis, not a prediction of who will leave.</>} />
        <KpiCard id="KPI-E-RR" icon={<IconClipboard />} title="Annual-survey participation" result={K.rr} value={fmtPct} sub={<>{fmtCount(K.rr.numerator ?? 0)} respondents of {fmtCount(K.rr.denominator ?? 0)} active employees</>}
          info={<>DS4 respondents ÷ active employees in the selection. A participation rate, not a score, so no respondent threshold.</>} />
        <KpiCard id="KPI-E-FYI" icon={<IconTarget />} title="New-hire first-year intent to stay" result={K.fyi} value={fmtMean} sub={<>New-hire survey mean, 1 to 5 · {fmtCount(K.fyi.denominator ?? 0)} respondents</>}
          info={<>DS5 mean first-year intent to stay. {SURVEYS.DS5.population}</>} />
        <KpiCard id="KPI-E-LTR" icon={<IconExit />} title="Leavers' likelihood to recommend" result={K.ltr} value={fmtMean} sub={<>Exit survey mean, 0 to 10 · {fmtCount(K.ltr.denominator ?? 0)} respondents</>}
          info={<>DS6 mean likelihood to recommend KPC as an employer, on a 0 to 10 scale. {SURVEYS.DS6.population}</>} />
        <KpiCard id="KPI-E-MGR" icon={<IconFlag />} title="People managers flagged for review" result={K.share} value={fmtPct}
          sub={<>{fmtCount(K.flag.value ?? 0)} of {fmtCount(K.share.denominator ?? 0)} active people managers{shown(K.rpt) ? <> · {fmtPct(K.rpt.value!)} of actives report to one</> : null}</>}
          info={<>Managers whose teams meet the five-part retention-risk screen (fixed classification, 429), ÷ all active people managers, on the managers' own attributes. The denominator includes managers below the 5-report screen minimum. A screen, not a measure of managerial effectiveness.</>} />
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="e-ds4" icon={<IconStar />} title={v.ds4.title} info={<>{v.ds4.note}</>}>
            <ChartOrTable table={v.ds4}><Bars table={v.ds4} label="group" bars={['mean']} maxValue={5} /></ChartOrTable>
            <p data-testid="e-lowest" className="mt-1 text-[13px] text-ink">
              <b>Lowest-rated survey measure</b> <span className="text-ink-2">(not necessarily the most important retention driver)</span>: {v.lowest.length ? v.lowest.join(', ') : 'not available for this selection'}</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="e-teams" icon={<IconFlag />} title={v.team.title} info={<>{v.team.note}</>}>
            <DataTable table={{ ...v.team, note: undefined }} />
            <p className="mt-2 text-[12px] italic text-ink-2">{D_M1} Manager relationship is not a screen input, so it is the more informative comparison.</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="e-ds5" icon={<IconUsers />} title={v.ds5.title} info={<>{v.ds5.note}</>}>
            <ChartOrTable table={v.ds5}><Bars table={v.ds5} label="group" bars={['act', 'left']} maxValue={5} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="e-ds6" icon={<IconExit />} title={v.ds6.title} info={<>{v.ds6.note}</>}>
            <ChartOrTable table={{ ...v.ds6, rows: v.ds6.rows.slice(0, -1) }}><Bars table={{ ...v.ds6, rows: v.ds6.rows.slice(0, -1) }} label="group" bars={['mean']} maxValue={5} /></ChartOrTable>
            <p className="mt-1 text-[13px] text-ink"><b>Likelihood to recommend (0 to 10):</b> {shown(K.ltr) ? fmtMean(K.ltr.value!) : <span className="italic text-ink-2">{K.ltr.state === 'suppressed' ? `Fewer than ${MIN_RESPONDENTS} respondents` : 'Not available'}</span>}</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="e-reason" icon={<IconExit />} title={v.byReason.title} info={<>{v.byReason.note}</>}
            actions={<label className="print:hidden"><span className="sr-only">Exit-survey measure</span>
              <select value={exitMeasure} onChange={(e) => setExitMeasure(e.target.value)} className="rounded-md border border-line bg-surface px-2 py-1 text-[13px]">
                {sv.DS6.measures.map((m) => <option key={m} value={m}>{measureLabel(m)}</option>)}</select></label>}>
            <ChartOrTable table={v.byReason}><Bars table={v.byReason} label="group" bars={['mean']} maxValue={exitMeasure === 'Likelihood_to_Recommend_Company' ? 10 : 5} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="e-mgr-bu" icon={<IconFlag />} title={v.mgrBu.title} info={<>{v.mgrBu.note}</>}>
            <ChartOrTable table={v.mgrBu}><Bars table={v.mgrBu} label="group" bars={['n']} /></ChartOrTable>
          </Panel>
        </div>
      </div>
    </div>);
}
