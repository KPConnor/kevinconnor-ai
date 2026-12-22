// Turnover & Retention. Termination filters apply here (D-T1): on rates they narrow the separations in the numerator only.
import { useEffect, useMemo, useState } from 'react';
import { applyFilters } from '../engine/filters';
import { evaluate } from '../engine/metrics';
import { TOP_N } from '../engine/findings';
import { DEF, LAST_RECORDED, BAND_TEXT, BAND_EXPLAIN, PROBLEM_AREA_EXPLAIN } from '../ui/copy';
import { KpiCard, Panel } from '../ui/components';
import { DeptChart, type DeptRow } from '../ui/DeptChart';
import { Bars, Columns, ChartOrTable } from '../ui/charts';
import { IconTarget, IconExit, IconSwap, IconUsers, IconBars, IconStar } from '../ui/icons';
import { FIELD_LABEL } from '../ui/filters';
import { fmtCount, fmtPct, shown } from '../ui/format';
import type { ReportTable } from '../report/report';
import { breakdown, deptRows, deptToBu, isFiltered, without, kpiReport, deptReport, type ViewProps } from './common';

const BY_FIELDS = ['Last_Performance_Rating', 'Level_Band', 'Market_Position', 'Location', 'Hire_Source', 'FT/PT', 'FLSA_Status', 'Gender', 'Ethnic_Group'] as const;
const OD04 = LAST_RECORDED;
const MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

export function Turnover({ t, filters, onFilters, report }: ViewProps) {
  const [by, setBy] = useState<(typeof BY_FIELDS)[number]>('Last_Performance_Rating');
  const [showAll, setShowAll] = useState(false);
  const bu = useMemo(() => deptToBu(t), [t]);

  const v = useMemo(() => {
    const t0 = performance.now();
    const ev = (id: string, f = filters) => evaluate(t, id, f);
    const k = Object.fromEntries(['WF-TO', 'T-VTO', 'T-ITO', 'T-RTO', 'T-FYH-EXIT', 'WF-SEP', 'WF-REG'].map((id) => [id, ev(id)]));
    const rehire = filters.Eligible_for_Rehire?.length ? ev('T-SEP-SHARE-Eligible_for_Rehire') : ev('T-SEP-SHARE-Eligible_for_Rehire', { ...filters, Eligible_for_Rehire: ['N'] });
    const dept = deptRows(t, filters, bu);
    const reason: ReportTable = { id: 'reasons', title: 'Separations by reason', description: 'Leavers by recorded reason for leaving: count and percentage of all leavers in the selection.', note: 'Percentage of separations = leavers with the reason ÷ all leavers in the selection. Other separation filters apply to both. It describes who left, not how likely each group is to leave. Click a bar to select that reason.',
      columns: [{ key: 'group', label: 'Reason', fmt: 'text' }, { key: 'n', label: 'Separations', fmt: 'count' }, { key: 'share', label: 'Percentage of separations', fmt: 'pct' }],
      rows: breakdown(t, 'Termination_Reason', filters, { n: 'WF-SEP', share: 'T-SEP-SHARE-Termination_Reason' })
        .sort((a, b) => ((b.n as any).value ?? 0) - ((a.n as any).value ?? 0)) };
    const months: ReportTable = { id: 'months', title: 'Separations by month (FY26)', description: 'Number of leavers in each month of FY26.', note: 'Counts only. Headcount is recorded at the start and end of the year, not monthly, so no monthly rate is shown. The synthetic data has little monthly seasonality; real workforces often show peaks around pay, bonus and other organizational cycles.',
      columns: [{ key: 'group', label: 'Month', fmt: 'text' }, { key: 'n', label: 'Separations', fmt: 'count' }],
      rows: (filters.Term_Month?.length ? filters.Term_Month.map(String) : (t.columns.Term_Month as any).dict as string[]).map((m) => {
        const r = ev('WF-SEP', { ...filters, Term_Month: [m] }); const [y, mo] = m.split('-');
        return { group: `${MONTHS[(+mo + 5) % 12]} ${y.slice(2)}`, n: r };
      }) };
    const byLabel = FIELD_LABEL[by].toLowerCase();
    const byTable: ReportTable = { id: 'by-attr', title: `Turnover rate by ${byLabel}`, description: `Turnover rate within each ${byLabel}, with its separations and average headcount (the breakdown selected on the dashboard).`, note: `Turnover rate within each ${byLabel} = separations ÷ average headcount for that ${byLabel}. ${OD04} Descriptive, not causal.`,
      columns: [{ key: 'group', label: FIELD_LABEL[by], fmt: 'text' }, { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'sep', label: 'Separations', fmt: 'count' }, { key: 'ahc', label: 'Average headcount', fmt: 'count' }],
      rows: breakdown(t, by, filters, { to: 'WF-TO', sep: 'WF-SEP', ahc: 'WF-AHC' }) };
    const tenure: ReportTable = { id: 'tenure', title: 'Tenure mix: separations vs active employees', description: 'For each length-of-service band: its percentage of leavers and its percentage of active employees.', note: `Compares who left with who stayed: a band that makes up a larger percentage of leavers than of active employees is over-represented among leavers. These are percentages of each group, not turnover rates. ${OD04}`,
      columns: [{ key: 'group', label: 'Tenure (years)', fmt: 'text' }, { key: 'sep', label: 'Percentage of separations', fmt: 'pct' }, { key: 'act', label: 'Percentage of active employees', fmt: 'pct' }, { key: 'n', label: 'Separations', fmt: 'count' }],
      rows: breakdown(t, 'Tenure_Band', filters, { sep: 'T-SEP-SHARE-Tenure_Band', act: 'W-SHARE-Tenure_Band', n: 'WF-SEP' }) };
    const rv = (filters.Eligible_for_Rehire ?? []).map(String);
    const rehireTitle = rv.length === 1 && rv[0] === 'Y' ? 'Leavers eligible for rehire' : rv.length === 2 ? 'Leavers, selected rehire eligibility' : 'Leavers not eligible for rehire';
    const pnd = (r: any) => (shown(r) ? `${fmtCount(r.numerator)} ÷ ${fmtCount(r.denominator)} average headcount` : '');
    const sepOf = (r: any) => (shown(r) ? r.numerator ?? null : null);
    const kpiTable = kpiReport('kpis', 'Turnover indicators', 'The six indicator cards on this view: headline rate, supporting count and the base behind each.', [
      { indicator: 'Turnover rate (FY26)', headline: k['WF-TO'], hFmt: 'pct', unit: '% of average headcount', support: sepOf(k['WF-TO']), supportUnit: 'separations', detail: pnd(k['WF-TO']) },
      { indicator: 'Voluntary turnover rate', headline: k['T-VTO'], hFmt: 'pct', unit: '% of average headcount', support: sepOf(k['T-VTO']), supportUnit: 'voluntary separations', detail: pnd(k['T-VTO']) },
      { indicator: 'Involuntary turnover rate', headline: k['T-ITO'], hFmt: 'pct', unit: '% of average headcount', support: sepOf(k['T-ITO']), supportUnit: 'involuntary separations', detail: pnd(k['T-ITO']) },
      { indicator: 'Regrettable turnover rate', headline: k['T-RTO'], hFmt: 'pct', unit: '% of average headcount', support: k['WF-REG'], sFmt: 'pct', supportUnit: 'regrettable percentage of voluntary exits', detail: pnd(k['T-RTO']) },
      { indicator: 'First-year exit rate (FY26 hires)', headline: k['T-FYH-EXIT'], hFmt: 'pct', unit: '% of FY26 hires', support: sepOf(k['T-FYH-EXIT']), supportUnit: 'FY26 hires who left',
        detail: shown(k['T-FYH-EXIT']) ? `${fmtCount(k['T-FYH-EXIT'].numerator!)} of ${fmtCount(k['T-FYH-EXIT'].denominator!)} FY26 hires left in FY26` : '' },
      { indicator: rehireTitle, headline: rehire, hFmt: 'pct', unit: '% of leavers', support: sepOf(rehire), supportUnit: 'leavers', detail: shown(rehire) ? `${fmtCount(rehire.numerator!)} of ${fmtCount(rehire.denominator!)} separations` : '' },
    ]);
    const refLabel = isFiltered(without(filters, 'Dept_Name')) ? 'Selection' : 'Enterprise';
    const deptTable = deptReport(dept.rows, dept.ref, refLabel, TOP_N, `Turnover rate for every department in the selection (${dept.rows.length}), with rank, classification, designated problem area and benchmark.`);
    window.__perf.filterMs.push(performance.now() - t0);
    return { k, rehire, rehireTitle, dept, reason, months, byTable, tenure, kpiTable, deptTable };
  }, [t, filters, bu, by]);

  useEffect(() => {
    report.current = { tables: [v.kpiTable, v.deptTable, v.reason, v.months, v.byTable, v.tenure],
      population: 'All people employed at KPC during FY26 who match the filters. Separation filters (type, reason, regrettable status, rehire eligibility, month) narrow the leavers counted; rates keep the whole selection’s average headcount as the denominator.',
      definitions: [
      ['Average headcount', DEF.averageHc], ['Separations', DEF.separations], ['Turnover rate', DEF.turnover], ['Voluntary turnover rate', DEF.voluntary], ['Involuntary turnover rate', DEF.involuntary],
      ['Regrettable turnover rate', DEF.regrettable], ['Regrettable percentage of voluntary exits', DEF.regrettableShare], ['First-year exit rate', DEF.fyHire], ['Rehire eligibility', DEF.rehire],
      ['Percentage of separations', DEF.sepShare], ['Separation filters', 'Termination type, reason, regrettable status, rehire eligibility and month narrow the leavers counted. Turnover rates keep the whole selection’s average headcount as the denominator; percentages of separations apply the filters to both parts. Active employee measures do not use them.'],
      ['Turnover classification (High / Medium / Low)', BAND_EXPLAIN], ['Designated problem area', PROBLEM_AREA_EXPLAIN], ['Employee attributes', DEF.attributes]] };
  }, [v, report]);

  const K = v.k;
  const sel = filters.Dept_Name?.length === 1 ? String(filters.Dept_Name[0]) : undefined;
  let bars: DeptRow[] = showAll ? v.dept.rows : v.dept.rows.slice(0, TOP_N);
  if (!showAll && sel && !bars.some((r) => r.dept === sel)) { const s = v.dept.rows.find((r) => r.dept === sel); if (s) bars = [...bars, s]; }
  const pick = (d: DeptRow) => {
    const m = applyFilters(t, { Dept_Name: [d.dept] }); const c = t.columns.Division_Name; let div: string | null = null;
    if (c.type === 'cat') for (let i = 0; i < t.rows; i++) if (m[i]) { div = c.dict[c.values[i]]; break; }
    onFilters({ ...filters, BU_Name: [d.bu], ...(div ? { Division_Name: [div] } : {}), Dept_Name: [d.dept] });
  };
  const rateSub = (r: typeof K['WF-TO']) => <>{fmtCount(r.numerator ?? 0)} ÷ {fmtCount(r.denominator ?? 0)} avg. headcount</>;
  const termOn = ['Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Eligible_for_Rehire', 'Term_Month'].some((x) => filters[x]?.length);

  return (
    <div className="space-y-4 print:space-y-2">
      {termOn && <p className="rounded-card border border-line bg-surface px-4 py-2 text-[13px] text-ink-2">Separation filters narrow the <b>leavers</b> counted; turnover rates keep the whole selection’s average headcount as the denominator.</p>}
      <section aria-label="Turnover indicators" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
        <KpiCard id="KPI-T-TO" icon={<IconTarget />} title="Turnover rate (FY26)" result={K['WF-TO']} value={fmtPct} sub={rateSub(K['WF-TO'])}
          info={<>Separations during FY26 ÷ average headcount × 100, where average headcount = (headcount on 1 Jul 2025 + headcount on 30 Jun 2026) ÷ 2. Separation filters narrow the leavers counted, not the headcount.</>} />
        <KpiCard id="KPI-T-VTO" icon={<IconExit />} title="Voluntary turnover rate" result={K['T-VTO']} value={fmtPct} sub={rateSub(K['T-VTO'])}
          info={<>Employees who voluntarily left ÷ average headcount × 100. Not applicable when the termination type filter excludes voluntary exits.</>} />
        <KpiCard id="KPI-T-ITO" icon={<IconSwap />} title="Involuntary turnover rate" result={K['T-ITO']} value={fmtPct} sub={rateSub(K['T-ITO'])}
          info={<>Employees whose employment KPC ended ÷ average headcount × 100. Not applicable when the termination type filter excludes involuntary exits.</>} />
        <KpiCard id="KPI-T-RTO" icon={<IconStar />} title="Regrettable turnover rate" result={K['T-RTO']} value={fmtPct}
          sub={<>{rateSub(K['T-RTO'])}{shown(K['WF-REG']) ? <> · {fmtPct(K['WF-REG'].value!)} of voluntary exits were regrettable</> : null}</>}
          info={<>Regrettable turnover rate: regrettable voluntary exits ÷ average headcount × 100. Regrettable percentage of voluntary exits: regrettable voluntary exits ÷ all voluntary exits × 100. An exit is regrettable when the employee left voluntarily (not retirement) and was rated 4 or 5, or rated 3 in a high-demand job.</>} />
        <KpiCard id="KPI-T-FYH" icon={<IconUsers />} title="First-year exit rate (FY26 hires)" result={K['T-FYH-EXIT']} value={fmtPct}
          sub={<>{fmtCount(K['T-FYH-EXIT'].numerator ?? 0)} of {fmtCount(K['T-FYH-EXIT'].denominator ?? 0)} FY26 hires left in FY26</>}
          info={<>Employees hired during FY26 (on or after 1 Jul 2025) who left by 30 Jun 2026 ÷ all FY26 hires × 100. Separation filters do not apply, because the denominator is a hiring group, not leavers.</>} />
        <KpiCard id="KPI-T-REHIRE" icon={<IconExit />} title={v.rehireTitle} result={v.rehire} value={fmtPct}
          sub={<>{fmtCount(v.rehire.numerator ?? 0)} of {fmtCount(v.rehire.denominator ?? 0)} separations</>}
          info={<>{DEF.rehire.replace('Rehire eligibility: ', '')}</>} />
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12 print:grid-cols-12 print:gap-2">
        <div className="break-inside-avoid xl:col-span-7 print:col-span-7">
          <Panel id="t-dept" icon={<IconBars />} title={!v.dept.rows.length ? 'Turnover by department' : showAll ? `Turnover by department: all ${v.dept.rows.length}` : `Highest turnover: top ${Math.min(TOP_N, v.dept.rows.length)} of ${v.dept.rows.length} departments`}
            info={<>Turnover rate for each department in the selection. The badge is the department’s turnover classification ({BAND_TEXT}); ⚑ marks a designated problem area. {PROBLEM_AREA_EXPLAIN} Click a bar to drill down; use Undo drill-down to return.</>}
            actions={v.dept.rows.length > TOP_N ? <button type="button" onClick={() => setShowAll((s) => !s)} className="text-[13px] font-semibold text-blue-600 hover:underline print:hidden">{showAll ? `Show top ${TOP_N}` : `Show all ${v.dept.rows.length}`} ›</button> : undefined}>
            {v.dept.rows.length ? <DeptChart rows={bars} refRate={shown(v.dept.ref) ? v.dept.ref.value : null} refLabel={isFiltered(without(filters, 'Dept_Name')) ? 'Selection' : 'Enterprise'} selected={sel} onPick={pick} />
              : <p data-testid="state" data-state="no_data" className="py-8 text-center text-sm text-muted">No departments match the selected filters.</p>}
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-5 print:col-span-5">
          <Panel id="t-reasons" icon={<IconExit />} title="Separations by reason" info={<>{v.reason.note}</>}>
            <ChartOrTable table={v.reason}><Bars table={v.reason} label="group" bars={['share']} onPick={(r) => onFilters({ ...filters, Termination_Reason: [String(r.group)] })} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="t-by" icon={<IconTarget />} title={v.byTable.title} info={<>{v.byTable.note}</>}
            actions={<label className="text-[13px] print:hidden"><span className="sr-only">Group by</span>
              <select value={by} onChange={(e) => setBy(e.target.value as typeof by)} className="rounded-md border border-line bg-surface px-2 py-1 text-[13px]">
                {BY_FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}</select></label>}>
            <ChartOrTable table={v.byTable}><Bars table={v.byTable} label="group" bars={['to']} refValue={shown(K['WF-TO']) ? K['WF-TO'].value : null} refLabel={isFiltered(filters) ? 'Selection' : 'Enterprise'} /></ChartOrTable>
            <p className="mt-1 text-[11px] text-ink-2">{OD04} Descriptive, not causal.</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="t-tenure" icon={<IconUsers />} title={v.tenure.title} info={<>{v.tenure.note}</>}>
            <ChartOrTable table={v.tenure}><Bars table={v.tenure} label="group" bars={['sep', 'act']} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-12 print:col-span-12">
          <Panel id="t-months" icon={<IconBars />} title={v.months.title} info={<>{v.months.note}</>}>
            <ChartOrTable table={v.months}><Columns table={v.months} label="group" value="n" /></ChartOrTable>
            <p className="mt-1 text-[11px] text-ink-2 print:hidden">{v.months.note}</p>
          </Panel>
        </div>
      </div>
    </div>);
}

