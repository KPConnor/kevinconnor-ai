// Turnover & Retention. Termination filters apply here (D-T1): on rates they narrow the separations in the numerator only.
import { useEffect, useMemo, useState } from 'react';
import { applyFilters } from '../engine/filters';
import { evaluate } from '../engine/metrics';
import { TOP_N } from '../engine/findings';
import { BAND_RULE, POLICY_SUMMARY } from '../engine/policy';
import { KpiCard, Panel } from '../ui/components';
import { DeptChart, type DeptRow } from '../ui/DeptChart';
import { Bars, Columns, ChartOrTable } from '../ui/charts';
import { IconTarget, IconExit, IconSwap, IconUsers, IconBars, IconStar } from '../ui/icons';
import { FIELD_LABEL } from '../ui/filters';
import { fmtCount, fmtPct, shown } from '../ui/format';
import type { ReportTable } from '../report/report';
import { breakdown, deptRows, deptToBu, isFiltered, without, type ViewProps } from './common';

const BY_FIELDS = ['Last_Performance_Rating', 'Level_Band', 'Market_Position', 'Location', 'Hire_Source', 'FT/PT', 'FLSA_Status', 'Gender', 'Ethnic_Group'] as const;
const OD04 = 'Attributes are the last recorded value: at exit for leavers, at 30 Jun 2026 for actives (OD-04).';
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
    const reason: ReportTable = { id: 'reasons', title: 'Separations by reason', note: 'Share = separations with the reason ÷ all separations in the selection (other termination filters apply to both).',
      columns: [{ key: 'group', label: 'Reason', fmt: 'text' }, { key: 'n', label: 'Separations', fmt: 'count' }, { key: 'share', label: 'Share of separations', fmt: 'pct' }],
      rows: breakdown(t, 'Termination_Reason', filters, { n: 'WF-SEP', share: 'T-SEP-SHARE-Termination_Reason' })
        .sort((a, b) => ((b.n as any).value ?? 0) - ((a.n as any).value ?? 0)) };
    const months: ReportTable = { id: 'months', title: 'Separations by month (FY26)', note: 'Counts only: there are no monthly headcount denominators, so no monthly rate is shown.',
      columns: [{ key: 'group', label: 'Month', fmt: 'text' }, { key: 'n', label: 'Separations', fmt: 'count' }],
      rows: (filters.Term_Month?.length ? filters.Term_Month.map(String) : (t.columns.Term_Month as any).dict as string[]).map((m) => {
        const r = ev('WF-SEP', { ...filters, Term_Month: [m] }); const [y, mo] = m.split('-');
        return { group: `${MONTHS[(+mo + 5) % 12]} ${y.slice(2)}`, n: r };
      }) };
    const byTable: ReportTable = { id: 'by-attr', title: `Turnover rate by ${FIELD_LABEL[by].toLowerCase()}`, note: `Turnover = separations ÷ average headcount within each group. ${OD04}`,
      columns: [{ key: 'group', label: FIELD_LABEL[by], fmt: 'text' }, { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'sep', label: 'Separations', fmt: 'count' }, { key: 'ahc', label: 'Average headcount', fmt: 'count' }],
      rows: breakdown(t, by, filters, { to: 'WF-TO', sep: 'WF-SEP', ahc: 'WF-AHC' }) };
    const tenure: ReportTable = { id: 'tenure', title: 'Tenure mix: separations vs active employees', note: `Share of the selection's separations and of its active employees in each tenure band. Not a rate by band (D-T2). ${OD04}`,
      columns: [{ key: 'group', label: 'Tenure (years)', fmt: 'text' }, { key: 'sep', label: 'Share of separations', fmt: 'pct' }, { key: 'act', label: 'Share of active employees', fmt: 'pct' }, { key: 'n', label: 'Separations', fmt: 'count' }],
      rows: breakdown(t, 'Tenure_Band', filters, { sep: 'T-SEP-SHARE-Tenure_Band', act: 'W-SHARE-Tenure_Band', n: 'WF-SEP' }) };
    const kpiTable: ReportTable = { id: 'kpis', title: 'Turnover indicators', columns: [{ key: 'group', label: 'Indicator', fmt: 'text' }, { key: 'v', label: 'Value', fmt: 'pct' }, { key: 'num', label: 'Numerator', fmt: 'count' }, { key: 'den', label: 'Denominator', fmt: 'count' }],
      rows: [['Turnover rate', k['WF-TO']], ['Voluntary turnover rate', k['T-VTO']], ['Involuntary turnover rate', k['T-ITO']], ['Regrettable turnover rate', k['T-RTO']], ['FY26-hire exit rate', k['T-FYH-EXIT']], ['Regrettable share of voluntary exits', k['WF-REG']], ['Leavers not eligible for rehire', rehire]]
        .map(([g, r]: any) => ({ group: g, v: r, num: shown(r) ? r.numerator ?? null : null, den: shown(r) ? r.denominator ?? null : null })) };
    const deptTable: ReportTable = { id: 'dept', title: 'Turnover by department', note: `Table 8 band: ${BAND_RULE}.`,
      columns: [{ key: 'group', label: 'Department', fmt: 'text' }, { key: 'bu', label: 'Business unit', fmt: 'text' }, { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'sep', label: 'Separations', fmt: 'count' }, { key: 'ahc', label: 'Average headcount', fmt: 'count' }],
      rows: dept.rows.map((d) => ({ group: d.dept, bu: d.bu, to: d.rate, sep: d.sep, ahc: d.avg })) };
    window.__perf.filterMs.push(performance.now() - t0);
    return { k, rehire, dept, reason, months, byTable, tenure, kpiTable, deptTable };
  }, [t, filters, bu, by]);

  useEffect(() => {
    report.current = { tables: [v.kpiTable, v.deptTable, v.reason, v.months, v.byTable, v.tenure], definitions: [
      ['Turnover rate', 'FY26 separations ÷ average headcount × 100; average headcount = (beginning + ending headcount) ÷ 2. Termination filters narrow the separations only (D-T1).'],
      ['Voluntary / involuntary / regrettable turnover', 'Separations of that type ÷ average headcount × 100.'],
      ['FY26-hire exit rate', 'FY26 hires (hired on or after 1 Jul 2025) who separated in FY26 ÷ all FY26 hires. Termination filters do not apply.'],
      ['Share of separations', 'Separations in the group ÷ all separations in the selection.'],
      ['Attributes', OD04]] };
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
    <div className="space-y-4">
      {termOn && <p className="rounded-card border border-line bg-surface px-4 py-2 text-[13px] text-ink-2">Termination filters narrow the <b>separations</b> counted; rates keep the whole selection's average headcount as the denominator.</p>}
      <section aria-label="Turnover indicators" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <KpiCard id="KPI-T-TO" icon={<IconTarget />} title="Turnover rate (FY26)" result={K['WF-TO']} value={fmtPct} sub={rateSub(K['WF-TO'])}
          info={<>FY26 separations ÷ average headcount, (beginning + ending) ÷ 2. Termination filters narrow the separations only.</>} />
        <KpiCard id="KPI-T-VTO" icon={<IconExit />} title="Voluntary turnover rate" result={K['T-VTO']} value={fmtPct} sub={rateSub(K['T-VTO'])}
          info={<>Voluntary separations ÷ average headcount. Not applicable when the termination type filter excludes voluntary exits.</>} />
        <KpiCard id="KPI-T-ITO" icon={<IconSwap />} title="Involuntary turnover rate" result={K['T-ITO']} value={fmtPct} sub={rateSub(K['T-ITO'])}
          info={<>Involuntary separations ÷ average headcount. Not applicable when the termination type filter excludes involuntary exits.</>} />
        <KpiCard id="KPI-T-RTO" icon={<IconStar />} title="Regrettable turnover rate" result={K['T-RTO']} value={fmtPct}
          sub={<>{rateSub(K['T-RTO'])}{shown(K['WF-REG']) ? <> · {fmtPct(K['WF-REG'].value!)} of voluntary exits</> : null}</>}
          info={<>Voluntary separations coded Regrettable ÷ average headcount. The second figure is the regrettable share of voluntary separations.</>} />
        <KpiCard id="KPI-T-FYH" icon={<IconUsers />} title="FY26-hire exit rate" result={K['T-FYH-EXIT']} value={fmtPct}
          sub={<>{fmtCount(K['T-FYH-EXIT'].numerator ?? 0)} of {fmtCount(K['T-FYH-EXIT'].denominator ?? 0)} FY26 hires left in FY26</>}
          info={<>Early attrition: people hired on or after 1 Jul 2025 who separated by 30 Jun 2026, out of all FY26 hires. A cohort measure, so termination filters don't apply.</>} />
        <KpiCard id="KPI-T-REHIRE" icon={<IconExit />} title="Leavers not eligible for rehire" result={v.rehire} value={fmtPct}
          sub={<>{fmtCount(v.rehire.numerator ?? 0)} of {fmtCount(v.rehire.denominator ?? 0)} separations</>}
          info={<>Share of separations coded not eligible for rehire (rating 2 or below, or exit for attendance, misconduct or performance). With a rehire filter, the share is for the selected value.</>} />
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="break-inside-avoid xl:col-span-7">
          <Panel id="t-dept" icon={<IconBars />} title={!v.dept.rows.length ? 'Turnover by department' : showAll ? `Turnover by department: all ${v.dept.rows.length}` : `Highest turnover: top ${Math.min(TOP_N, v.dept.rows.length)} of ${v.dept.rows.length} departments`}
            info={<>Turnover per department for the selection. Badges: frozen Table 8 band ({BAND_RULE}); flag = Table 8 problem area: {POLICY_SUMMARY} Click a bar to drill down.</>}
            actions={v.dept.rows.length > TOP_N ? <button type="button" onClick={() => setShowAll((s) => !s)} className="text-[13px] font-semibold text-blue-600 hover:underline print:hidden">{showAll ? `Show top ${TOP_N}` : `Show all ${v.dept.rows.length}`} ›</button> : undefined}>
            {v.dept.rows.length ? <DeptChart rows={bars} refRate={shown(v.dept.ref) ? v.dept.ref.value : null} refLabel={isFiltered(without(filters, 'Dept_Name')) ? 'Selection' : 'Enterprise'} selected={sel} onPick={pick} />
              : <p data-testid="state" data-state="no_data" className="py-8 text-center text-sm text-muted">No departments match the selected filters.</p>}
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-5">
          <Panel id="t-reasons" icon={<IconExit />} title="Separations by reason" info={<>{v.reason.note}</>}>
            <ChartOrTable table={v.reason}><Bars table={v.reason} label="group" bars={['share']} onPick={(r) => onFilters({ ...filters, Termination_Reason: [String(r.group)] })} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="t-by" icon={<IconTarget />} title={v.byTable.title} info={<>{v.byTable.note}</>}
            actions={<label className="text-[13px] print:hidden"><span className="sr-only">Group by</span>
              <select value={by} onChange={(e) => setBy(e.target.value as typeof by)} className="rounded-md border border-line bg-surface px-2 py-1 text-[13px]">
                {BY_FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}</select></label>}>
            <ChartOrTable table={v.byTable}><Bars table={v.byTable} label="group" bars={['to']} refValue={shown(K['WF-TO']) ? K['WF-TO'].value : null} refLabel={isFiltered(filters) ? 'Selection' : 'Enterprise'} /></ChartOrTable>
            <p className="mt-1 text-[11px] text-ink-2 print:hidden">{OD04} Descriptive, not causal.</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="t-tenure" icon={<IconUsers />} title={v.tenure.title} info={<>{v.tenure.note}</>}>
            <ChartOrTable table={v.tenure}><Bars table={v.tenure} label="group" bars={['sep', 'act']} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-12">
          <Panel id="t-months" icon={<IconBars />} title={v.months.title} info={<>{v.months.note}</>}>
            <ChartOrTable table={v.months}><Columns table={v.months} label="group" value="n" /></ChartOrTable>
            <p className="mt-1 text-[11px] text-ink-2 print:hidden">{v.months.note}</p>
          </Panel>
        </div>
      </div>
    </div>);
}

