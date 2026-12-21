// Technical proof of concept (not the final UI): shared engine, filters, drill-down, chart-to-filter,
// survey panel computed from synthetic survey rows with the 5+ display threshold (OD-09). Visual design comes from the approved renders later.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { parseTable, type Table } from './engine/data';
import { applyFilters, type Filters } from './engine/filters';
import { evaluate, type MetricResult } from './engine/metrics';
import { parseSurvey, evaluateSurvey, formatSurveyMean, OnceNotice, INSUFFICIENT_TITLE, INSUFFICIENT_MESSAGE, type RawSurvey, type SurveyTable, type SurveyMetric } from './engine/survey';
echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

declare global { interface Window { __perf: { loadMs?: number; filterMs: number[] } } }
window.__perf = { filterMs: [] };

const FILTER_FIELDS = ['Gender', 'Ethnic_Group', 'Level_Band', 'Tenure_Band', 'Last_Performance_Rating', 'Market_Position'];

function labels(t: Table, f: string): string[] {
  const c = t.columns[f];
  if (c.type === 'cat') return [...c.dict].sort();
  if (c.type === 'num') return [...new Set(Array.from(c.values).filter((v) => !Number.isNaN(v)))].sort((a, b) => a - b).map(String);
  return ['Yes', 'No'];
}
const fmt = (r: MetricResult, unit: string) =>
  r.state === 'valid' || r.state === 'zero' ? (unit === 'pct' ? `${r.value!.toFixed(1)}%` : r.value!.toLocaleString())
  : ({ no_data: 'No data', undefined: 'Not calculable', not_applicable: 'N/A', suppressed: 'Protected', invalid: 'Invalid', unsupported: 'Unsupported' } as Record<string, string>)[r.state];

export default function App() {
  const [t, setT] = useState<Table | null>(null);
  const [sv, setSv] = useState<SurveyTable[] | null>(null);
  const notice = useRef(new OnceNotice());
  const [f, setF] = useState<Filters>({});
  const [popup, setPopup] = useState(false);
  const chartEl = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t0 = performance.now();
    Promise.all(['hr', 'survey_rows_ds4', 'survey_rows_ds5', 'survey_rows_ds6'].map((n) => fetch(`data/${n}.json`).then((r) => r.json())))
      .then(([hr, ...s]) => {
        const ht = parseTable(hr); setT(ht); setSv((s as RawSurvey[]).map((r) => parseSurvey(r, ht, hr.build)));
        window.__perf.loadMs = performance.now() - t0;
      });
  }, []);

  const view = useMemo(() => {
    if (!t || !sv) return null;
    const t0 = performance.now();
    const k = ['WF-HC', 'WF-SEP', 'WF-TO', 'WF-REG', 'MG-FLAG', 'MG-RPT'].map((id) => [id, evaluate(t, id, f)] as const);
    // department turnover for the bar chart, within current filters except the department itself
    const base = { ...f }; delete base.Dept_Name;
    const mask = applyFilters(t, base); const dc = t.columns['Dept_Name']; const depts = new Set<string>();
    if (dc.type === 'cat') for (let i = 0; i < t.rows; i++) if (mask[i] && dc.values[i] >= 0) depts.add(dc.dict[dc.values[i]]);
    const bars = [...depts].map((d) => [d, evaluate(t, 'WF-TO', { ...base, Dept_Name: [d] })] as const)
      .filter(([, r]) => r.state === 'valid' || r.state === 'zero').sort((a, b) => b[1].value! - a[1].value!).slice(0, 15);
    const hrMask = applyFilters(t, f);   // one workforce filter pass shared by every survey metric
    const panel: [string, number, SurveyMetric, string | null][] = [
      ['DS4 Intent to stay (mean, 1–5)', 0, 'mean', 'Intent_to_Stay_12mo'], ['DS4 Engagement (mean, 1–5)', 0, 'mean', 'Engagement_Score'],
      ['DS4 Low intent to stay (answered 1–2)', 0, 'lit_n', null], ['DS4 Low intent to stay %', 0, 'lit_pct', null],
      ['DS5 First-year intent to stay (mean)', 1, 'mean', 'First_Year_Intent_to_Stay'], ['DS6 Manager relationship (exit, mean)', 2, 'mean', 'Manager_Relationship']];
    const survey = panel.map(([label, i, m, meas]) => [label, m, evaluateSurvey(t, sv[i], m, meas, f, hrMask)] as const);
    window.__perf.filterMs.push(performance.now() - t0);
    return { k, bars, survey };
  }, [t, sv, f]);

  const blocked = !!view?.survey.some(([, , r]) => r.state === 'suppressed');
  useEffect(() => { if (notice.current.shouldShow(blocked)) setPopup(true); }, [blocked]);

  useEffect(() => {
    if (!chartEl.current || !view) return;
    const ch = echarts.getInstanceByDom(chartEl.current) ?? echarts.init(chartEl.current);
    ch.setOption({ grid: { left: 220, right: 20, top: 10, bottom: 20 }, tooltip: {},
      xAxis: { type: 'value', name: '%' }, yAxis: { type: 'category', inverse: true, data: view.bars.map(([d]) => d) },
      series: [{ type: 'bar', data: view.bars.map(([, r]) => +r.value!.toFixed(1)) }] }, true);
    ch.off('click'); ch.on('click', (p) => setF((o) => ({ ...o, Dept_Name: [String(p.name)] })));
  }, [view]);

  if (!t || !view) return <p className="p-6">Loading…</p>;
  const set = (k: string, v: string) => setF((o) => {
    const n = { ...o };
    if (!v) delete n[k]; else n[k] = [isNaN(Number(v)) || k.endsWith('_Name') ? v : Number(v)];
    if (k === 'BU_Name') { delete n.Division_Name; delete n.Dept_Name; }
    if (k === 'Division_Name') delete n.Dept_Name;
    return n;
  });
  const orgOptions = (field: string, parent?: string) => {
    const m = applyFilters(t, parent && f[parent] ? { [parent]: f[parent] } : {}); const c = t.columns[field]; const s = new Set<string>();
    if (c.type === 'cat') for (let i = 0; i < t.rows; i++) if (m[i] && c.values[i] >= 0) s.add(c.dict[c.values[i]]);
    return [...s].sort();
  };
  const units: Record<string, string> = { 'WF-TO': 'pct', 'WF-REG': 'pct', 'MG-RPT': 'pct' };
  const names: Record<string, string> = { 'WF-HC': 'Headcount', 'WF-SEP': 'Separations', 'WF-TO': 'Turnover', 'WF-REG': 'Regrettable (of voluntary)', 'MG-FLAG': 'Flagged managers', 'MG-RPT': 'Reporting to flagged mgr' };
  return (
    <div className="p-6 font-sans text-slate-800 max-w-6xl mx-auto">
      <h1 className="text-xl font-semibold">KPC Workforce Intelligence: technical proof of concept</h1>
      <p className="text-sm text-slate-500 mb-4">Synthetic data (KPC v9.3.1). Not the final design.</p>
      <div className="flex flex-wrap gap-2 mb-4 text-sm">
        {([['BU_Name', undefined], ['Division_Name', 'BU_Name'], ['Dept_Name', 'Division_Name']] as const).map(([k, p]) => (
          <select key={k} aria-label={k} className="border rounded p-1" value={String(f[k]?.[0] ?? '')} onChange={(e) => set(k, e.target.value)}>
            <option value="">All {k.replace('_Name', '')}</option>{orgOptions(k, p).map((v) => <option key={v}>{v}</option>)}
          </select>))}
        {FILTER_FIELDS.map((k) => (
          <select key={k} aria-label={k} className="border rounded p-1" value={String(f[k]?.[0] ?? '')} onChange={(e) => set(k, e.target.value)}>
            <option value="">All {k}</option>{labels(t, k).map((v) => <option key={v}>{v}</option>)}
          </select>))}
        <button className="border rounded px-2" onClick={() => setF({})}>Reset</button>
      </div>
      <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-4">
        {view.k.map(([id, r]) => (
          <div key={id} data-testid={id} className="border rounded p-2">
            <div className="text-xs text-slate-500">{names[id]}</div>
            <div className="text-lg font-semibold">{fmt(r, units[id] ?? 'count')}</div>
            {r.message && <div className="text-xs text-amber-700">{r.message}</div>}
          </div>))}
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="md:col-span-2 border rounded p-2"><div className="text-sm font-medium">Turnover by department (click a bar to filter)</div>
          <div ref={chartEl} style={{ height: 420 }} /></div>
        <div className="border rounded p-2" data-testid="survey-panel"><div className="text-sm font-medium mb-2">Survey results (synthetic; shown for 5+ respondents)</div>
          {view.survey.map(([label, m, r]) => (
            <div key={label} className="mb-2"><div className="text-xs text-slate-500">{label}</div>
              {r.state === 'valid' || r.state === 'zero'
                ? <div className="text-lg font-semibold">{m === 'mean' ? formatSurveyMean(r.value!) : m === 'lit_pct' ? `${r.value!.toFixed(1)}%` : r.value!.toLocaleString()}
                    {r.denominator !== undefined && <span className="text-xs text-slate-500"> n={r.denominator.toLocaleString()}</span>}</div>
                : <div className="text-sm text-amber-800" data-testid="survey-state" data-state={r.state}>{r.state === 'suppressed' ? 'Fewer than 5 respondents' : r.message}</div>}
            </div>))}
        </div>
      </div>
      {popup && (
        <div role="dialog" aria-modal="true" aria-labelledby="ct" className="fixed inset-0 bg-black/30 flex items-center justify-center">
          <div className="bg-white rounded p-4 max-w-md shadow">
            <h2 id="ct" className="font-semibold mb-2">{INSUFFICIENT_TITLE}</h2>
            {INSUFFICIENT_MESSAGE.split('\n').map((l) => <p key={l} className="text-sm mb-2">{l}</p>)}
            <button className="border rounded px-3 py-1" onClick={() => setPopup(false)} autoFocus>OK</button>
          </div>
        </div>)}
    </div>);
}
