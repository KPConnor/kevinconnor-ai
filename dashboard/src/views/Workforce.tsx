// Workforce & Compensation. Descriptive only: not a pay-equity analysis (OD-02, D-W1). Market comparisons use FTE base.
import { useEffect, useMemo, useState } from 'react';
import { evaluate } from '../engine/metrics';
import { KpiCard, Panel } from '../ui/components';
import { Bars, ChartOrTable } from '../ui/charts';
import { IconUsers, IconCoins, IconBars, IconStar, IconTarget, IconSwap } from '../ui/icons';
import { FIELD_LABEL } from '../ui/filters';
import { fmtCount, fmtPct, fmtRatio, shown } from '../ui/format';
import type { ReportTable } from '../report/report';
import { breakdown, kpiReport, type ViewProps } from './common';
import { DEF, LAST_RECORDED } from '../ui/copy';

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
    const comp: ReportTable = { id: 'mix', title: `Workforce composition by ${FIELD_LABEL[mix].toLowerCase()}`, description: `Active employees in each ${FIELD_LABEL[mix].toLowerCase()} group and their percentage of the selection (the breakdown selected on the dashboard).`, note: 'Active employees at 30 Jun 2026. Percentage = active employees in the group ÷ all active employees in the selection.',
      columns: [{ key: 'group', label: FIELD_LABEL[mix], fmt: 'text' }, { key: 'share', label: 'Percentage of active employees', fmt: 'pct' }, { key: 'n', label: 'Active employees', fmt: 'count' }],
      rows: breakdown(t, mix, filters, { share: `W-SHARE-${mix}`, n: 'WF-HC' }) };
    const cr: ReportTable = { id: 'cr-level', title: 'Median compa-ratio by job level', description: 'Median compa-ratio, median FTE-equivalent salary and percentage paid below market P50, for active employees at each job level.', note: `${DEF.compa} ${DEF.fte} Active employees.`,
      columns: [{ key: 'group', label: 'Job level', fmt: 'text' }, { key: 'cr', label: 'Median compa-ratio', fmt: 'ratio' }, { key: 'fte', label: 'Median FTE-equivalent salary', fmt: 'currency' }, { key: 'below', label: 'Below market P50', fmt: 'pct' }, { key: 'n', label: 'Active employees', fmt: 'count' }],
      rows: breakdown(t, 'Level_Band', filters, { cr: 'CP-CR-MED', fte: 'CP-FTE-MED', below: 'CP-BELOW-P50', n: 'WF-HC' }) };
    const incr: ReportTable = { id: 'incr-rating', title: 'Last annual increase and distribution by performance rating', description: 'Average merit increase and percentage of active employees at each performance rating (1 to 5).', note: 'Average last annual salary increase, in percent, and percentage of active employees, for each last performance rating (1 lowest to 5 highest). Increases are differentiated by rating by design, so ratings 1 and 2 receive little or none.',
      columns: [{ key: 'group', label: 'Performance rating', fmt: 'text' }, { key: 'incr', label: 'Average last increase (%)', fmt: 'pp' }, { key: 'share', label: 'Percentage of active employees', fmt: 'pct' }, { key: 'n', label: 'Active employees', fmt: 'count' }],
      rows: breakdown(t, 'Last_Performance_Rating', filters, { incr: 'CP-INCR-MEAN', share: 'W-SHARE-Last_Performance_Rating', n: 'WF-HC' }) };
    const mkt: ReportTable = { id: 'market', title: 'Pay vs market position: employees and turnover', description: 'For each position of pay against the market range: percentage of active employees and turnover rate within that pay position.', note: `Pay position compares FTE-equivalent salary with the job's market range (P25, P50 and P75 points). Turnover within each pay position = its separations ÷ its average headcount. ${LAST_RECORDED} Descriptive, not causal.`,
      columns: [{ key: 'group', label: 'Pay vs market', fmt: 'text' }, { key: 'share', label: 'Percentage of active employees', fmt: 'pct' }, { key: 'to', label: 'Turnover rate', fmt: 'pct' }, { key: 'n', label: 'Active employees', fmt: 'count' }],
      rows: breakdown(t, 'Market_Position', filters, { share: 'W-SHARE-Market_Position', to: 'WF-TO', n: 'WF-HC' }) };
    const sel = (filters.Last_Performance_Rating ?? []).map(Number).sort((a, b) => a - b);
    const hiTitle = sel.length ? `Rated ${sel.join(sel.length === 2 ? ' or ' : ', ')}` : 'Rated 4 or 5';
    const kpis = kpiReport('kpis', 'Workforce and pay indicators', 'The six indicator cards on this view: headline figure, supporting figure and the base behind each.', [
      { indicator: 'Active headcount', headline: k.hc, hFmt: 'count', unit: 'active employees on 30 Jun 2026' },
      { indicator: 'Median FTE-equivalent salary', headline: k.fte, hFmt: 'currency', unit: 'USD per year', support: shown(k.fte) ? k.fte.denominator ?? null : null, supportUnit: 'active employees with pay data' },
      { indicator: 'Median compa-ratio', headline: k.cr, hFmt: 'ratio', unit: 'ratio to market P50 (1.00 = midpoint)' },
      { indicator: 'Paid below market P50', headline: k.below, hFmt: 'pct', unit: '% of active employees', support: shown(k.below) ? k.below.numerator ?? null : null, supportUnit: 'active employees below P50' },
      { indicator: 'Average last annual increase', headline: k.incr, hFmt: 'pp', unit: 'percent' },
      { indicator: hiTitle, headline: k.hi, hFmt: 'pct', unit: '% of active employees', support: shown(k.hi) ? k.hi.numerator ?? null : null, supportUnit: 'active employees' },
    ]);
    window.__perf.filterMs.push(performance.now() - t0);
    return { k, comp, cr, incr, mkt, kpis, hiTitle };
  }, [t, filters, mix]);

  useEffect(() => {
    report.current = { tables: [v.kpis, v.comp, v.cr, v.incr, v.mkt],
      population: 'Active employees on 30 Jun 2026 who match the filters; turnover by pay position also counts FY26 leavers.',
      definitions: [
      ['Active headcount', DEF.endingHc], ['Workforce composition', DEF.composition], ['FTE-equivalent salary', DEF.fte], ['Market P50', DEF.p50], ['Compa-ratio', DEF.compa],
      ['Paid below market P50', DEF.belowP50], ['Last annual increase', DEF.increase], ['Performance rating', 'Last performance rating, 1 (lowest) to 5 (highest).'],
      ['Turnover rate', `${DEF.turnover} ${DEF.averageHc}`], ['Employee attributes', LAST_RECORDED], ['Scope', D_W1]] };
  }, [v, report]);

  const K = v.k;
  return (
    <div className="space-y-4 print:space-y-2">
      <section aria-label="Workforce indicators" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
        <KpiCard id="KPI-W-HC" icon={<IconUsers />} title="Active headcount" result={K.hc} value={fmtCount} sub={<>Active employees on 30 Jun 2026</>}
          info={<>Active employees on 30 Jun 2026 in the selection.</>} />
        <KpiCard id="KPI-W-FTE" icon={<IconCoins />} title="Median FTE-equivalent salary" result={K.fte} value={usd} sub={<>Active employees · {fmtCount(K.fte.denominator ?? 0)} with pay data</>}
          info={<>Median base salary of active employees, with part-time salaries restated as full time so all pay is comparable.</>} />
        <KpiCard id="KPI-W-CR" icon={<IconTarget />} title="Median compa-ratio" result={K.cr} value={fmtRatio} sub={<>FTE-equivalent salary ÷ market P50 · 1.00 = market midpoint</>}
          info={<>{DEF.compa} The figure is the median across active employees. Descriptive only; not a pay-equity analysis.</>} />
        <KpiCard id="KPI-W-BELOW" icon={<IconBars />} title="Paid below market P50" result={K.below} value={fmtPct} sub={<>{fmtCount(K.below.numerator ?? 0)} of {fmtCount(K.below.denominator ?? 0)} active employees</>}
          info={<>{DEF.belowP50.replace('Paid below market P50: active employees', 'Percentage of active employees')}</>} />
        <KpiCard id="KPI-W-INCR" icon={<IconSwap />} title="Average last annual increase" result={K.incr} value={pp} sub={<>Active employees · differentiated by rating</>}
          info={<>Average merit increase of active employees from the March 2026 cycle. Increases are differentiated by performance rating, so ratings 1 and 2 receive little or none.</>} />
        <KpiCard id="KPI-W-HI" icon={<IconStar />} title={v.hiTitle} result={K.hi} value={fmtPct}
          sub={<>{fmtCount(K.hi.numerator ?? 0)} of {fmtCount(K.hi.denominator ?? 0)} active employees</>}
          info={<>Percentage of active employees whose last performance rating (1 lowest to 5 highest) is {filters.Last_Performance_Rating?.length ? 'one of the selected ratings' : '4 or 5'}.</>} />
      </section>
      <p className="rounded-card border border-line bg-surface px-4 py-2 text-[13px] text-ink-2">{D_W1}</p>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12 print:grid-cols-12 print:gap-2">
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="w-mix" icon={<IconUsers />} title={v.comp.title} info={<>{v.comp.note}</>}
            actions={<label className="print:hidden"><span className="sr-only">Composition by</span>
              <select value={mix} onChange={(e) => setMix(e.target.value as typeof mix)} className="rounded-md border border-line bg-surface px-2 py-1 text-[13px]">
                {MIX_FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}</select></label>}>
            <ChartOrTable table={v.comp}><Bars table={v.comp} label="group" bars={['share']} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="w-cr" icon={<IconTarget />} title={v.cr.title} info={<>{v.cr.note}</>}>
            <ChartOrTable table={v.cr}><Bars table={v.cr} label="group" bars={['cr']} refValue={1} refLabel="Market midpoint" maxValue={1.4} /></ChartOrTable>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="w-incr" icon={<IconSwap />} title={v.incr.title} info={<>{v.incr.note}</>}>
            <ChartOrTable table={v.incr}><Bars table={v.incr} label="group" bars={['incr']} /></ChartOrTable>
            <p className="mt-1 text-[11px] text-ink-2 print:hidden">{v.incr.note}</p>
          </Panel>
        </div>
        <div className="break-inside-avoid xl:col-span-6 print:col-span-6">
          <Panel id="w-market" icon={<IconCoins />} title={v.mkt.title} info={<>{v.mkt.note}</>}>
            <ChartOrTable table={v.mkt}><Bars table={v.mkt} label="group" bars={['share', 'to']} /></ChartOrTable>
            <p className="mt-1 text-[11px] text-ink-2 print:hidden">Bars: percentage of active employees, and turnover rate. Descriptive, not causal.</p>
          </Panel>
        </div>
      </div>
    </div>);
}
