// Department turnover: horizontal bars coloured by the frozen Table 8 band (unrounded rate), reference line for the
// selection's overall rate. Bar click drills down within the view. A table view gives keyboard and screen-reader access.
import { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, MarkLineComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { bandOf, problemArea, POLICY_TEXT, type Band, type FunctionKey } from '../engine/policy';
import { fmtCount, fmtPct } from './format';
echarts.use([BarChart, GridComponent, TooltipComponent, MarkLineComponent, CanvasRenderer]);

export interface DeptRow { dept: string; bu: string; fn: FunctionKey; rate: number; sep: number; avg: number; }
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const BAND_VAR: Record<Band, string> = { High: '--color-band-high', Medium: '--color-band-medium', Low: '--color-band-low' };

export function DeptChart({ rows, refRate, refLabel, selected, onPick }: {
  rows: DeptRow[]; refRate: number | null; refLabel: string; selected?: string; onPick: (d: DeptRow) => void;
}) {
  const el = useRef<HTMLDivElement>(null); const [asTable, setAsTable] = useState(false);
  useEffect(() => {
    if (!el.current || asTable) return;
    const ch = echarts.getInstanceByDom(el.current) ?? echarts.init(el.current, undefined, { renderer: 'canvas' });
    const ink = css('--color-ink'), muted = css('--color-muted'), line = css('--color-line');
    ch.setOption({
      animation: false, textStyle: { fontFamily: css('--font-sans') },
      grid: { left: 8, right: 76, top: 28, bottom: 8, containLabel: true },
      tooltip: { trigger: 'item', confine: true, formatter: (p: { dataIndex: number }) => {
        const d = rows[p.dataIndex]; const b = bandOf(d.rate);
        return `<b>${d.dept}</b> (${d.bu})<br/>Turnover ${fmtPct(d.rate)}: ${fmtCount(d.sep)} separations ÷ ${fmtCount(d.avg)} average headcount<br/>` +
          `Table 8 band: ${b}${problemArea(d.fn, b) ? ' · problem area' : ''}<br/><span style="color:${muted}">${POLICY_TEXT[d.fn]}</span>`; } },
      xAxis: { type: 'value', splitNumber: el.current.clientWidth < 520 ? 3 : 6, axisLabel: { formatter: '{value}%', color: muted, hideOverlap: true }, splitLine: { lineStyle: { color: line } } },
      yAxis: { type: 'category', inverse: true, data: rows.map((r) => r.dept), axisTick: { show: false },
        axisLabel: { color: ink, fontSize: 12, fontWeight: (v: string) => (v === selected ? 'bold' : 'normal') } as never },
      series: [{
        type: 'bar', barMaxWidth: 22, cursor: 'pointer',
        data: rows.map((r) => ({ value: r.rate, itemStyle: { color: css(BAND_VAR[bandOf(r.rate)]), opacity: selected && r.dept !== selected ? 0.45 : 1, borderRadius: [0, 3, 3, 0] } })),
        label: { show: true, position: 'right', color: ink, fontSize: 12,
          formatter: (p: { dataIndex: number }) => `${fmtPct(rows[p.dataIndex].rate)}${problemArea(rows[p.dataIndex].fn, bandOf(rows[p.dataIndex].rate)) ? '  ⚑' : ''}` },
        markLine: refRate === null ? undefined : { symbol: 'none', silent: true, lineStyle: { color: css('--color-navy-800'), type: 'dashed', width: 1.5 },
          label: { formatter: `${refLabel} ${fmtPct(refRate)}`, position: 'start', distance: 6, color: css('--color-navy-800'), fontSize: 11 }, data: [{ xAxis: refRate }] },
      }],
    }, true);
    ch.off('click'); ch.on('click', (p) => onPick(rows[p.dataIndex]));
    const ro = new ResizeObserver(() => ch.resize()); ro.observe(el.current);
    return () => ro.disconnect();
  }, [rows, refRate, refLabel, selected, onPick, asTable]);

  const summary = `Turnover by department, ${rows.length} shown, highest ${rows[0] ? `${rows[0].dept} ${fmtPct(rows[0].rate)}` : 'none'}.`;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
        <ul aria-label="Legend" className="flex flex-wrap items-center gap-3">
          {(['High', 'Medium', 'Low'] as Band[]).map((b) => (
            <li key={b} className="flex items-center gap-1"><span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: `var(${BAND_VAR[b]})` }} />
              {b} {b === 'High' ? '≥ 15%' : b === 'Medium' ? '10 to < 15%' : '< 10%'}</li>))}
          <li>⚑ Table 8 problem area</li>
        </ul>
        <button type="button" onClick={() => setAsTable((v) => !v)} className="font-medium text-blue-600 hover:underline">{asTable ? 'Show chart' : 'Show as table'}</button>
      </div>
      {asTable ? (
        <table className="tnum w-full text-left text-sm">
          <caption className="sr-only">{summary}</caption>
          <thead className="text-xs text-muted"><tr><th className="py-1 font-medium">Department</th><th className="font-medium">Rate</th><th className="font-medium">Separations</th><th className="font-medium">Avg headcount</th><th className="font-medium">Table 8</th></tr></thead>
          <tbody>{rows.map((r) => { const b = bandOf(r.rate); return (
            <tr key={r.dept} className="border-t border-line">
              <td className="py-1"><button type="button" onClick={() => onPick(r)} className="text-blue-600 hover:underline">{r.dept}</button></td>
              <td>{fmtPct(r.rate)}</td><td>{fmtCount(r.sep)}</td><td>{fmtCount(r.avg)}</td><td>{b}{problemArea(r.fn, b) ? ' · problem area' : ''}</td>
            </tr>); })}</tbody>
        </table>
      ) : <div ref={el} role="img" aria-label={summary} data-testid="dept-chart" style={{ height: Math.max(180, rows.length * 30 + 40) }} />}
    </div>);
}
