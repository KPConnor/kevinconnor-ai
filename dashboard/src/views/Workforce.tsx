// Workforce & Compensation. Descriptive only: not a pay-equity analysis (OD-02, D-W1). Market comparisons use FTE base.
import { useEffect, useMemo, useState } from 'react';
import { evaluate } from '../engine/metrics';
import { KpiCard, Panel } from '../ui/components';
import { Bars, ChartOrTable } from '../ui/charts';
import { IconUsers, IconCoins, IconBars, IconStar, IconTarget, IconSwap } from '../ui/icons';
import { FIELD_LABEL } from '../ui/filters';
import { fmtCount, fmtPct, fmtRatio } from '../ui/format';
import { withFmt, type ReportTable } from '../report/report';
import { breakdown, type ViewProps } from './common';

const MIX_FIELDS = ['Level_Band', 'Tenure_Band', 'FT/PT', 'FLSA_Status', 'Location', 'Hire_Source', 'Gender', 'Ethnic_Group', 'Last_Performance_Rating', 'Market_Position'] as const;
const D_W1 = 'Descriptive only, not a pay-equity analysis. Gender and ethnicity filters apply to every figure, but no pay comparison by gender or ethnicity is shown.';
const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const pp = (v: number) => `${v.toFixed(1)}%`;

export function Workforce({ t, filters, report }: ViewProps) {
  const [mix, setMix] = useState<(typeof MIX_FIELDS)[number]>('Level_Band');
  const v = useMemo(() => {
    const t0 = performance.now();
    const ev = (id: string) => evaluate(t, id, filters);
    const hi = filters.Last_Performance_Rating?.length ? ev('W-SHARE-Last_Performance_Rating') : evaluate(t, 'W-SHARE-Last_Performance_Rating', { ...filters, Last_Performance_Rating: [4, 5] });
    const k = { hc: ev('WF-HC'), fte: ev('CP-FTE-MED'), cr: ev('CP-CR-MED'), below: ev('CP-BELOW-P50'), incr: ev('CP-INCR-MEAN'), hi };
    const comp: ReportTable = { id: 'mix', title: `Workforce composition by ${FIELD_LABEL[mix].toLowerCase()}`, note: 'Active employees at 30 Jun 2026; share = employees in the group ÷ active employees in the selection.',
      columns: [{ key: 'group', label: FIELD_LABEL[mix], fmt: 'text' }, { key: 'share', label: 'Share of active employees', fmt: 'pct' }, { key: 'n', label: 'Active employees', fmt: 'count' }],
      rows: breakdown(t, mix, filters, { share: `W-SHARE-${mix}`, n: 'WF-HC' }) };
    const cr: ReportTable = { id: 'cr-level', title: 'Median compa-ratio by job level', note: 'Compa-ratio = FTE-equivalent base salary ÷ market P50 for the job; 1.00 = market midpoint. Active employees.',
      columns: [{ key: 'group', label: 'Job level', fmt: 'text' }, { key: 'cr', label: 'Median compa-ratio', fmt: 'ratio' }, { key: 'fte', label: 'Median FTE base', fmt: 'currency' }, { key: 'below', label: 'Below market P50', fmt: 'pct' }, { key: 'n', label: 'Active employees', fmt: 'count' }],
      rows: breakdown(t, 'Level_Band', filters, { cr: 'CP-CR-MED', fte: 'CP-FTE-MED', below: 'CP-BELOW-P50', n: 'WF-HC' }) };
    const incr: ReportTable = { id: 'incr-rating', title: 'Last annual increase and distribution by performance rating', note: 'Mean last annual salary increase (percentage points) and share of active employees, by last performance rating. Merit is differentiated by design, so ratings 1 and 2 are near zero.',
      columns: [{ key: 'group', label: 'Performance rating', fmt: 'text' }, { key: 'incr', label: 'Mean last increase (%)', fmt: 'pp' }, { key: 'share', label: 'Share of active employees', fmt: 'pct' }, { key: 'n', label: 'Active employees', fmt: 'count' }],
      rows: breakdown(t, 'Last_Performance_Rating', filters, { incr: 'CP-INCR-MEAN', share: 'W-SHARE-Last_Performance_Rating', n: 'WF-HC' }) };
    const mkt: ReportTable = { id: 'market', title: 'Pay vs market position: share of employees and turnover', note: 'Position of FTE-equivalent base salary against the job’s market range. Turnover = separations ÷ average headcount within each group; attributes are the last recorded value (OD-04). Descriptive, not causal.',
      columns: [{ key: 'group', label: 'Pay vs market', fmt: 'text' }, { key: 'share', label: 'Share of active employees', fmt: 'pct' }, { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'n', label: 'Active employees', fmt: 'count' }],
      rows: breakdown(t, 'Market_Position', filters, { share: 'W-SHARE-Market_Position', to: 'WF-TO', n: 'WF-HC' }) };
    const kpis: ReportTable = { id: 'kpis', title: 'Workforce and pay indicators', columns: [{ key: 'group', label: 'Indicator', fmt: 'text' }, { key: 'v', label: 'Value', fmt: 'ratio' }, { key: 'unit', label: 'Unit', fmt: 'text' }],
      rows: [['Active headcount', k.hc, 'employees', 'count'], ['Median FTE base salary', k.fte, 'USD', 'currency'], ['Median compa-ratio', k.cr, 'ratio to market P50', 'ratio'], ['Paid below market P50', k.below, '% of active employees', 'pct'],
        ['Mean last annual increase', k.incr, 'percent', 'pp'], [filters.Last_Performance_Rating?.length ? 'Share in selected rating(s)' : 'Rated 4 or 5', k.hi, '% of active employees', 'pct']]
        .map(([g, r, u, f]: any) => ({ group: g, v: withFmt(f, r), unit: u })) };
    window.__perf.filterMs.push(performance.now() - t0);
    return { k, comp, cr, incr, mkt, kpis };
  }, [t, filters, mix]);

  useEffect(() => {
    report.current = { tables: [v.kpis, v.comp, v.cr, v.incr, v.mkt], definitions: [
      ['Compa-ratio', 'FTE-equivalent base salary ÷ market P50 for the job, so part-time pay is comparable. 1.00 = market midpoint.'],
      ['Below market P50', 'Share of active employees whose FTE-equivalent base is below the job’s market P50. Neither this nor the compa-ratio shows underpayment on its own.'],
      ['Mean last annual increase', 'Mean of the last annual salary increase, active employees, in percentage points.'],
      ['Scope', D_W1]] };
  }, [v, report]);

  const K = v.k;
  return (
    <div className="space-y-4">
      <section aria-label="Workforce indicators" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <KpiCard id="KPI-W-HC" icon={<IconUsers />} title="Active headcount" result={K.hc} value={fmtCount} sub={<>Active employees on 30 Jun 2026</>}
          info={<>Employees with Status Active at the FY26 snapshot, in the selection.</>} />
        <KpiCard id="KPI-W-FTE" icon={<IconCoins />} title="Median FTE base salary" result={K.fte} value={usd} sub={<>Active employees · {fmtCount(K.fte.denominator ?? 0)} with pay data</>}
          info={<>Median annualized full-time base salary of active employees, so part-time pay is comparable. With an even count, the mean of the two middle values.</>} />
        <KpiCard id="KPI-W-CR" icon={<IconTarget />} title="Median compa-ratio" result={K.cr} value={fmtRatio} sub={<>FTE base ÷ market P50 · 1.00 = market midpoint</>}
          info={<>Median of FTE-equivalent base salary ÷ market P50 for the job, active employees. Descriptive; not a pay-equity analysis.</>} />
        <KpiCard id="KPI-W-BELOW" icon={<IconBars />} title="Paid below market P50" result={K.below} value={fmtPct} sub={<>{fmtCount(K.below.numerator ?? 0)} of {fmtCount(K.below.denominator ?? 0)} active employees</>}
          info={<>Share of active employees whose FTE-equivalent base is below the job's market P50. On its own this does not show underpayment: new and developing employees are often paid below midpoint by design.</>} />
        <KpiCard id="KPI-W-INCR" icon={<IconSwap />} title="Mean last annual increase" result={K.incr} value={pp} sub={<>Active employees · differentiated by rating</>}
          info={<>Mean last annual salary increase of active employees (stored as a fraction; shown in percent).</>} />
        <KpiCard id="KPI-W-HI" icon={<IconStar />} title={filters.Last_Performance_Rating?.length ? 'In the selected rating(s)' : 'Rated 4 or 5'} result={K.hi} value={fmtPct}
          sub={<>{fmtCount(K.hi.numerator ?? 0)} of {fmtCount(K.hi.denominator ?? 0)} active employees</>}
          info={<>Share of active employees by last performance rating (1 to 5). With a rating filter, the share is for the selected ratings.</>} />
      </section>
      <p className="rounded-card border border-line bg-surface px-4 py-2 text-[13px] text-ink-2">{D_W1}</p>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="w-mix" icon={<IconUsers />} title={v.comp.title} info={<>{v.comp.note}</>}
            actions={<label className="print:hidden"><span className="sr-only">Composition by</span>
              <select value={mix} onChange={(e) => setMix(e.target.value as typeof mix)} className="rounded-md border border-line bg-surface px-2 py-1 text-[13px]">
                {MIX_FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}</select></label>}>
            <ChartOrTable table={v.comp}><Bars table={v.comp} label="group" bars={['share']} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="w-cr" icon={<IconTarget />} title={v.cr.title} info={<>{v.cr.note}</>}>
            <ChartOrTable table={v.cr}><Bars table={v.cr} label="group" bars={['cr']} refValue={1} refLabel="Market midpoint" maxValue={1.4} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="w-incr" icon={<IconSwap />} title={v.incr.title} info={<>{v.incr.note}</>}>
            <ChartOrTable table={v.incr}><Bars table={v.incr} label="group" bars={['incr']} /></ChartOrTable>
            <p className="mt-1 text-[11px] text-ink-2 print:hidden">{v.incr.note}</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6">
          <Panel id="w-market" icon={<IconCoins />} title={v.mkt.title} info={<>{v.mkt.note}</>}>
            <ChartOrTable table={v.mkt}><Bars table={v.mkt} label="group" bars={['share', 'to']} /></ChartOrTable>
            <p className="mt-1 text-[11px] text-ink-2 print:hidden">Bars: share of active employees, and turnover rate. Descriptive, not causal.</p>
          </Panel>
        </div>
      </div>
    </div>);
}
