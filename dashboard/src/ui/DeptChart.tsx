// Department turnover: teal bars with a separate Table 8 band badge (unrounded rate) and a small problem-area flag;
// reference line for the selection's overall rate. Bar click drills down within the view. A table view gives keyboard and screen-reader access.
import { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, MarkLineComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { bandOf, problemArea, POLICY_TEXT, type Band, type FunctionKey } from '../engine/policy';
import { fmtCount, fmtPct } from './format';
echarts.use([BarChart, GridComponent, TooltipComponent, MarkLineComponent, SVGRenderer]);

export interface DeptRow { dept: string; bu: string; fn: FunctionKey; rate: number; sep: number; avg: number; }
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const BAND_BG: Record<Band, string> = { High: '--color-band-high', Medium: '--color-band-medium', Low: '--color-band-low-bg' };
const BAND_FG: Record<Band, string> = { High: '#ffffff', Medium: 'var(--color-band-low)', Low: 'var(--color-band-low)' };
export function BandBadge({ band }: { band: Band }) {
  return <span className="inline-block rounded px-1.5 py-px text-[11px] font-bold" style={{ background: `var(${BAND_BG[band]})`, color: BAND_FG[band] }}>{band}</span>;
}

export function DeptChart({ rows, refRate, refLabel, selected, onPick }: {
  rows: DeptRow[]; refRate: number | null; refLabel: string; selected?: string; onPick: (d: DeptRow) => void;
}) {
  const el = useRef<HTMLDivElement>(null); const [asTable, setAsTable] = useState(false);
  useEffect(() => {
    if (!el.current || asTable) return;
    const ch = echarts.getInstanceByDom(el.current) ?? echarts.init(el.current, undefined, { renderer: 'svg' });
    const ink = css('--color-ink'), muted = css('--color-muted'), line = css('--color-line');
    const narrow = el.current.clientWidth < 520;
    const band = (b: Band) => ({ backgroundColor: css(BAND_BG[b]), color: b === 'High' ? '#ffffff' : css('--color-band-low'), borderRadius: 3,
      padding: [3, 6, 2, 6], fontSize: 11, fontWeight: 'bold' as const });
    ch.setOption({
      animation: false, textStyle: { fontFamily: css('--font-sans') },
      grid: { left: 8, right: narrow ? 104 : 118, top: 26, bottom: 4, containLabel: true },
      tooltip: { trigger: 'item', confine: true, formatter: (p: { dataIndex: number }) => {
        const d = rows[p.dataIndex]; const b = bandOf(d.rate);
        return `<b>${d.dept}</b> (${d.bu})<br/>Turnover ${fmtPct(d.rate)}: ${fmtCount(d.sep)} separations ÷ ${fmtCount(d.avg)} average headcount<br/>` +
          `Turnover classification: ${b}${problemArea(d.fn, b) ? ' · designated problem area' : ''}<br/><span style="color:${muted}">${POLICY_TEXT[d.fn]}</span>`; } },
      xAxis: { type: 'value', splitNumber: narrow ? 3 : 6, axisLabel: { formatter: '{value}%', color: muted, fontSize: 12, hideOverlap: true }, splitLine: { lineStyle: { color: line } } },
      yAxis: { type: 'category', inverse: true, data: rows.map((r) => r.dept), axisTick: { show: false }, axisLine: { lineStyle: { color: line } },
        axisLabel: { color: ink, fontSize: narrow ? 12 : 14, formatter: (v: string) => (v === selected ? `{s|${v}}` : v), rich: { s: { fontWeight: 'bold', fontSize: narrow ? 12 : 14, color: ink } } } },
      series: [{
        type: 'bar', barMaxWidth: 26, barCategoryGap: '30%', cursor: 'pointer',
        data: rows.map((r) => ({ value: r.rate, itemStyle: { color: css('--color-teal-500'), opacity: selected && r.dept !== selected ? 0.4 : 1, borderRadius: [0, 3, 3, 0] } })),
        label: { show: true, position: 'right', distance: 6, color: ink,
          formatter: (p: { dataIndex: number }) => { const d = rows[p.dataIndex], b = bandOf(d.rate);
            return `{v|${fmtPct(d.rate)}} {${b}|${b}}${problemArea(d.fn, b) ? ' {f|⚑}' : ''}`; },
          rich: { v: { fontSize: narrow ? 12 : 14, fontWeight: 'bold', color: ink }, High: band('High'), Medium: band('Medium'), Low: band('Low'),
            f: { fontSize: 12, color: css('--color-navy-700') } } },
        markLine: refRate === null ? undefined : { symbol: 'none', silent: true, lineStyle: { color: css('--color-navy-900'), type: 'dashed', width: 1.5 },
          label: { formatter: `${refLabel} ${fmtPct(refRate)}`, position: 'start', distance: 4, color: css('--color-navy-900'), fontSize: 12, fontWeight: 'bold' }, data: [{ xAxis: refRate }] },
      }],
    }, true);
    ch.off('click'); ch.on('click', (p) => onPick(rows[p.dataIndex]));
    // SVG with a viewBox so the printed chart scales to the page column instead of being clipped.
    const fit = () => { const svg = el.current?.querySelector('svg'); if (svg) { svg.setAttribute('viewBox', `0 0 ${ch.getWidth()} ${ch.getHeight()}`); svg.setAttribute('preserveAspectRatio', 'xMinYMin meet'); } };
    fit(); ch.on('finished', fit);
    const ro = new ResizeObserver(() => { ch.resize(); fit(); }); ro.observe(el.current);
    return () => { ro.disconnect(); ch.off('finished', fit); };
  }, [rows, refRate, refLabel, selected, onPick, asTable]);

  const summary = `Turnover by department, ${rows.length} shown, highest ${rows[0] ? `${rows[0].dept} ${fmtPct(rows[0].rate)}` : 'none'}.`;
  return (
    <div>
      {asTable ? (
        <table className="tnum w-full text-left text-sm">
          <caption className="sr-only">{summary}</caption>
          <thead className="text-xs text-muted"><tr><th className="py-1 font-medium">Department</th><th className="pr-3 text-right font-medium">Turnover rate</th><th className="pr-3 text-right font-medium">Separations</th><th className="pr-3 text-right font-medium">Average headcount</th><th className="font-medium">Classification</th></tr></thead>
          <tbody>{rows.map((r) => { const b = bandOf(r.rate); return (
            <tr key={r.dept} className="border-t border-line">
              <td className="py-1 pr-3 align-top"><button type="button" onClick={() => onPick(r)} className="text-left text-blue-600 hover:underline">{r.dept}</button></td>
              <td className="pr-3 text-right">{fmtPct(r.rate)}</td><td className="pr-3 text-right">{fmtCount(r.sep)}</td><td className="pr-3 text-right">{fmtCount(r.avg)}</td><td><BandBadge band={b} />{problemArea(r.fn, b) ? <span className="ml-1.5 text-xs text-ink-2">⚑ designated problem area</span> : ''}</td>
            </tr>); })}</tbody>
        </table>
      ) : <div ref={el} role="img" aria-label={summary} data-testid="dept-chart" style={{ height: Math.max(170, rows.length * 32 + 40) }} />}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
        <ul aria-label="Legend" className="flex flex-wrap items-center gap-2.5">
          {(['High', 'Medium', 'Low'] as Band[]).map((b) => (
            <li key={b} className="flex items-center gap-1"><BandBadge band={b} />{b === 'High' ? '≥ 15%' : b === 'Medium' ? '10 to < 15%' : '< 10%'}</li>))}
          <li><span className="text-navy-700">⚑</span> Designated problem area</li>
        </ul>
        <span className="flex items-center gap-3"><span className="hidden sm:inline print:hidden">Click a bar to drill down</span>
          <button type="button" onClick={() => setAsTable((v) => !v)} className="font-semibold text-blue-600 hover:underline print:hidden">{asTable ? 'Show chart' : 'Show as table'}</button></span>
      </div>
    </div>);
}
