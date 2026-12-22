// Employee Experience & Manager Effectiveness. Three separate survey populations (DS4 annual, DS5 new hire, DS6 exit);
// never pooled. Survey results show only for 5+ valid respondents (display rule, OD-09).
import { useEffect, useMemo, useState } from 'react';
import { evaluate } from '../engine/metrics';
import { MIN_RESPONDENTS } from '../engine/survey';
import { KpiCard, Panel } from '../ui/components';
import { Bars, ChartOrTable, DataTable } from '../ui/charts';
import { IconStar, IconUsers, IconClipboard, IconExit, IconFlag, IconTarget } from '../ui/icons';
import { fmtCount, fmtMean, fmtPct, shown } from '../ui/format';
import type { ReportTable } from '../report/report';
import { surveyNotice, breakdown, groupsOf, measureLabel, sres, kpiReport, type ViewProps } from './common';
import { DEF, DS_POP, MANAGER_SCREEN, MANAGER_CAVEAT, SCALE_1_5, SCALE_0_10, SURVEY_THRESHOLD, LAST_RECORDED } from '../ui/copy';

const D_M1 = 'Differences are partly by construction: these teams were identified because turnover was above 20% and average intent to stay was below 2.8.';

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
    const ds4: ReportTable = { id: 'ds4', title: 'Annual engagement survey: all nine measures', description: 'Average score and number of respondents for each of the nine annual survey measures, plus the lowest-rated measure.', note: `${DS_POP.DS4} ${SCALE_1_5} ${SURVEY_THRESHOLD}`,
      columns: [{ key: 'group', label: 'Measure', fmt: 'text' }, { key: 'mean', label: 'Average score (1 to 5)', fmt: 'mean' }, { key: 'n', label: 'Valid respondents', fmt: 'count' }],
      rows: S4.measures.map((m) => { const r = sres(t, S4, 'mean', m, filters); return { group: measureLabel(m), mean: r, n: shown(r) ? r.denominator! : r }; }) };
    const means = ds4.rows.map((r) => (r.mean as any)).filter(shown);
    const min = means.length ? Math.min(...means.map((r: any) => r.value)) : null;
    const lowest = min === null ? [] : ds4.rows.filter((r: any) => shown(r.mean) && r.mean.value === min).map((r) => String(r.group));
    const ds5: ReportTable = { id: 'ds5', title: 'New hire survey: still employed vs later left', description: 'New hire survey average scores for each measure, split between respondents still employed at 30 Jun 2026 and those who later left.', note: `${DS_POP.DS5} The split by employment status at 30 Jun 2026 is fixed, not a filter. ${SCALE_1_5} Each group is shown for ${MIN_RESPONDENTS} or more respondents.`,
      columns: [{ key: 'group', label: 'Measure', fmt: 'text' }, { key: 'act', label: 'Score: still employed', fmt: 'mean' }, { key: 'left', label: 'Score: later left', fmt: 'mean' }, { key: 'nA', label: 'Respondents (employed)', fmt: 'count' }, { key: 'nL', label: 'Respondents (left)', fmt: 'count' }],
      rows: S5.measures.map((m) => {
        const a = sres(t, S5, 'mean', m, { ...filters, Status: ['Active'] }), l = sres(t, S5, 'mean', m, { ...filters, Status: ['Terminated'] });
        return { group: measureLabel(m), act: a, left: l, nA: shown(a) ? a.denominator! : a, nL: shown(l) ? l.denominator! : l };
      }) };
    const ds6m = S6.measures.filter((m) => m !== 'Likelihood_to_Recommend_Company');
    const ds6: ReportTable = { id: 'ds6', title: 'Exit survey: all measures', description: 'Exit survey average score and number of respondents for each measure; likelihood to recommend uses its own 0 to 10 scale.', note: `${DS_POP.DS6} ${SCALE_1_5} ${SCALE_0_10}`,
      columns: [{ key: 'group', label: 'Measure', fmt: 'text' }, { key: 'mean', label: 'Average score', fmt: 'mean' }, { key: 'n', label: 'Valid respondents', fmt: 'count' }],
      rows: [...ds6m, 'Likelihood_to_Recommend_Company'].map((m) => { const r = sres(t, S6, 'mean', m, filters); return { group: measureLabel(m), mean: r, n: shown(r) ? r.denominator! : r }; }) };
    const reasons = groupsOf(t, 'Termination_Reason', filters);
    const byReason: ReportTable = { id: 'ds6-reason', title: `Exit survey by reason for leaving: ${measureLabel(exitMeasure).toLowerCase()}`, description: 'Exit survey average score for the measure selected on the dashboard, by recorded reason for leaving.', note: `Exit survey respondents (voluntary leavers) grouped by their recorded reason for leaving. ${exitMeasure === 'Likelihood_to_Recommend_Company' ? SCALE_0_10 : SCALE_1_5} Shown for ${MIN_RESPONDENTS} or more respondents.`,
      columns: [{ key: 'group', label: 'Exit reason', fmt: 'text' }, { key: 'mean', label: 'Average score', fmt: 'mean' }, { key: 'n', label: 'Valid respondents', fmt: 'count' }],
      rows: reasons.map((g) => ({ g, r: sres(t, S6, 'mean', exitMeasure, { ...filters, Termination_Reason: [g] }) }))
        .filter((x) => x.r.state !== 'no_data').map(({ g, r }) => ({ group: String(g), mean: r, n: shown(r) ? r.denominator! : r })) };
    const mgrBu: ReportTable = { id: 'mgr-bu', title: 'Managers identified for review, by business unit', description: 'Number of managers identified for review in each business unit, and their percentage of the unit’s active people managers.', note: `${MANAGER_SCREEN} Counted on the managers’ own attributes. Percentage = managers identified ÷ active people managers in the unit. ${MANAGER_CAVEAT}`,
      columns: [{ key: 'group', label: 'Business unit', fmt: 'text' }, { key: 'n', label: 'Managers identified for review', fmt: 'count' }, { key: 'share', label: 'Percentage of active people managers', fmt: 'pct' }],
      rows: breakdown(t, 'BU_Name', filters, { n: 'MG-FLAG', share: 'MG-FLAG-SHARE' }).filter((r: any) => r.n.state !== 'no_data').sort((a: any, b: any) => (b.n.value ?? 0) - (a.n.value ?? 0)) };
    const teams = groupsOf(t, 'Reports_To_Flagged_Manager', filters);
    const team: ReportTable = { id: 'teams', title: 'Teams of managers identified for review vs other teams', description: 'Turnover and annual survey results for employees of managers identified for review, compared with all other employees.', note: `${D_M1} Employees are grouped by whether their manager (at exit, for leavers) is identified for review. Survey columns use annual survey respondents.`,
      columns: [{ key: 'group', label: 'Team', fmt: 'text' }, { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'mr', label: 'Manager relationship score (1 to 5)', fmt: 'mean' }, { key: 'eng', label: 'Engagement score (1 to 5)', fmt: 'mean' }, { key: 'lit', label: 'Low intent to stay (% of respondents)', fmt: 'pct' }, { key: 'n', label: 'Annual survey respondents', fmt: 'count' }],
      rows: teams.map((g) => {
        const f = { ...filters, Reports_To_Flagged_Manager: [g] }; const eng = sres(t, S4, 'mean', 'Engagement_Score', f);
        return { group: String(g) === 'Yes' ? 'Manager identified for review' : 'Other teams', to: evaluate(t, 'WF-TO', f), mr: sres(t, S4, 'mean', 'Manager_Relationship', f), eng, lit: sres(t, S4, 'lit_pct', null, f), n: shown(eng) ? eng.denominator! : eng };
      }) };
    const nOf = (r: any) => (shown(r) ? r.denominator ?? null : null);
    const kpis = kpiReport('kpis', 'Experience indicators', 'The six indicator cards on this view: headline figure, supporting figure and the base behind each.', [
      { indicator: 'Employee engagement score', headline: k.eng, hFmt: 'mean', unit: 'average score on a 1 to 5 scale', support: nOf(k.eng), supportUnit: 'respondents' },
      { indicator: 'Low stated intent to stay', headline: k.litP, hFmt: 'pct', unit: '% of annual survey respondents scoring 1 or 2', support: k.litN, supportUnit: 'respondents scoring 1 or 2',
        detail: shown(k.litP) ? `${fmtCount(k.litN.value!)} of ${fmtCount(k.litP.denominator!)} respondents` : '' },
      { indicator: 'Annual survey participation', headline: k.rr, hFmt: 'pct', unit: '% of active employees', support: shown(k.rr) ? k.rr.numerator ?? null : null, supportUnit: 'respondents',
        detail: shown(k.rr) ? `${fmtCount(k.rr.numerator!)} respondents of ${fmtCount(k.rr.denominator!)} active employees` : '' },
      { indicator: 'New hire first-year intent to stay score', headline: k.fyi, hFmt: 'mean', unit: 'average score on a 1 to 5 scale', support: nOf(k.fyi), supportUnit: 'respondents' },
      { indicator: 'Leavers’ likelihood to recommend score', headline: k.ltr, hFmt: 'mean', unit: 'average score on a 0 to 10 scale', support: nOf(k.ltr), supportUnit: 'respondents' },
      { indicator: 'People managers identified for review', headline: k.share, hFmt: 'pct', unit: '% of active people managers', support: k.flag, supportUnit: 'managers identified for review',
        detail: shown(k.rpt) ? `${fmtPct(k.rpt.value!)} of active employees report to a manager identified for review` : '' },
      { indicator: 'Lowest-rated annual survey measure (not necessarily the most important retention driver)', headline: lowest.length ? lowest.join(', ') : 'Not available for this selection', hFmt: 'text', unit: '' },
    ]);
    window.__perf.filterMs.push(performance.now() - t0);
    return { k, ds4, lowest, ds5, ds6, byReason, mgrBu, team, kpis, suppressed: surveyNotice([k.eng, k.litP, k.fyi, k.ltr]) };
  }, [t, sv, filters, exitMeasure]);

  useEffect(() => onSurveyState(v.suppressed), [v.suppressed, onSurveyState]);
  useEffect(() => {
    report.current = { tables: [v.kpis, v.ds4, v.ds5, v.ds6, v.byReason, v.mgrBu, v.team],
      population: 'Three separate survey groups, never combined: annual survey respondents (active employees), new hire survey respondents and exit survey respondents (voluntary leavers), each matching the filters. Manager figures use the managers’ own attributes.',
      definitions: [
      ['Annual engagement survey', DS_POP.DS4], ['New hire survey', DS_POP.DS5], ['Exit survey', DS_POP.DS6],
      ['Survey scale (1 to 5)', SCALE_1_5], ['Likelihood to recommend (0 to 10)', SCALE_0_10], ['Survey scores', DEF.surveyMean], ['Survey display rule', DEF.threshold],
      ['Employee engagement score', DEF.engagement], ['Low stated intent to stay', DEF.lowIntent], ['Annual survey participation', DEF.participation],
      ['Lowest-rated measure', 'The annual survey measure with the lowest average in the selection (ties are all named). Low scores do not by themselves show which factor matters most for retention.'],
      ['Managers identified for review', DEF.flagged], ['Percentage of people managers identified for review', DEF.flaggedShare], ['Employees reporting to managers identified for review', DEF.reporting],
      ['Teams of managers identified for review vs other teams', D_M1], ['Employee attributes', LAST_RECORDED]] };
  }, [v, report]);

  const K = v.k;
  return (
    <div className="space-y-4 print:space-y-2">
      <section aria-label="Experience indicators" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
        <KpiCard id="KPI-E-ENG" icon={<IconStar />} title="Employee engagement score" result={K.eng} value={fmtMean} sub={<>Average score on a 1 to 5 scale · {fmtCount(K.eng.denominator ?? 0)} respondents</>}
          info={<>Average annual survey engagement score. {SCALE_1_5} A score of 3 is neutral; no approved target or threshold applies. {SURVEY_THRESHOLD}</>} />
        <KpiCard id="KPI-E-LIT" icon={<IconUsers />} title="Low stated intent to stay" result={K.litP} value={fmtPct} sub={<>{fmtCount(K.litN.value ?? 0)} of {fmtCount(K.litP.denominator ?? 0)} annual survey respondents</>}
          info={<>Percentage of annual survey respondents who scored intent to stay over the next 12 months as 1 (very unfavorable) or 2 (unfavorable). It indicates where to follow up; it does not predict who will leave. {SURVEY_THRESHOLD}</>} />
        <KpiCard id="KPI-E-RR" icon={<IconClipboard />} title="Annual survey participation" result={K.rr} value={fmtPct} sub={<>{fmtCount(K.rr.numerator ?? 0)} respondents of {fmtCount(K.rr.denominator ?? 0)} active employees</>}
          info={<>Annual survey respondents ÷ active employees in the selection. It is a response rate, not a score, so the five-respondent minimum does not apply.</>} />
        <KpiCard id="KPI-E-FYI" icon={<IconTarget />} title="New hire first-year intent to stay score" result={K.fyi} value={fmtMean} sub={<>Average score on a 1 to 5 scale · {fmtCount(K.fyi.denominator ?? 0)} respondents</>}
          info={<>Average new hire survey score for intent to stay through the first year. {DS_POP.DS5} {SCALE_1_5}</>} />
        <KpiCard id="KPI-E-LTR" icon={<IconExit />} title="Leavers’ likelihood to recommend score" result={K.ltr} value={fmtMean} sub={<>Average score on a 0 to 10 scale · {fmtCount(K.ltr.denominator ?? 0)} respondents</>}
          info={<>{SCALE_0_10} {DS_POP.DS6}</>} />
        <KpiCard id="KPI-E-MGR" icon={<IconFlag />} title="People managers identified for review" result={K.share} value={fmtPct}
          sub={<>{fmtCount(K.flag.value ?? 0)} of {fmtCount(K.share.denominator ?? 0)} active people managers{shown(K.rpt) ? <> · {fmtPct(K.rpt.value!)} of active employees report to these managers</> : null}</>}
          info={<>{MANAGER_SCREEN} The percentage is of all active people managers in the selection, including managers whose teams are too small to be eligible. {MANAGER_CAVEAT}</>} />
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12 print:grid-cols-12 print:gap-2">
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="e-ds4" icon={<IconStar />} title={v.ds4.title} info={<>{v.ds4.note}</>}>
            <ChartOrTable table={v.ds4}><Bars table={v.ds4} label="group" bars={['mean']} maxValue={5} /></ChartOrTable>
            <p data-testid="e-lowest" className="mt-1 text-[13px] text-ink">
              <b>Lowest-rated survey measure</b> <span className="text-ink-2">(not necessarily the most important retention driver)</span>: {v.lowest.length ? v.lowest.join(', ') : 'not available for this selection'}</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="e-teams" icon={<IconFlag />} title={v.team.title} info={<>{v.team.note}</>}>
            <DataTable table={{ ...v.team, note: undefined }} />
            <p className="mt-2 text-[12px] italic text-ink-2">{D_M1} Manager relationship is not one of the criteria, so it is the more informative comparison.</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="e-ds5" icon={<IconUsers />} title={v.ds5.title} info={<>{v.ds5.note}</>}>
            <ChartOrTable table={v.ds5}><Bars table={v.ds5} label="group" bars={['act', 'left']} maxValue={5} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="e-ds6" icon={<IconExit />} title={v.ds6.title} info={<>{v.ds6.note}</>}>
            <ChartOrTable table={{ ...v.ds6, rows: v.ds6.rows.slice(0, -1) }}><Bars table={{ ...v.ds6, rows: v.ds6.rows.slice(0, -1) }} label="group" bars={['mean']} maxValue={5} /></ChartOrTable>
            <p className="mt-1 text-[13px] text-ink"><b>Likelihood to recommend score (0 to 10):</b> {shown(K.ltr) ? fmtMean(K.ltr.value!) : <span className="italic text-ink-2">{K.ltr.state === 'suppressed' ? `Fewer than ${MIN_RESPONDENTS} respondents` : 'Not available'}</span>}</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="e-reason" icon={<IconExit />} title={v.byReason.title} info={<>{v.byReason.note}</>}
            actions={<label className="print:hidden"><span className="sr-only">Exit survey measure</span>
              <select value={exitMeasure} onChange={(e) => setExitMeasure(e.target.value)} className="rounded-md border border-line bg-surface px-2 py-1 text-[13px]">
                {sv.DS6.measures.map((m) => <option key={m} value={m}>{measureLabel(m)}</option>)}</select></label>}>
            <ChartOrTable table={v.byReason}><Bars table={v.byReason} label="group" bars={['mean']} maxValue={exitMeasure === 'Likelihood_to_Recommend_Company' ? 10 : 5} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="e-mgr-bu" icon={<IconFlag />} title={v.mgrBu.title} info={<>{v.mgrBu.note}</>}>
            <ChartOrTable table={v.mgrBu}><Bars table={v.mgrBu} label="group" bars={['n']} /></ChartOrTable>
          </Panel>
        </div>
      </div>
    </div>);
}
