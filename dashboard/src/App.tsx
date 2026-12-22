// KPC Workforce Intelligence: app shell (header, view tabs, filter sidebar, URL-hash state, once-per-load survey notice).
// Each view declares the filters it uses; the others stay in the URL and show as "not applicable on this view" chips.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseTable, type Table } from './engine/data';
import { applyFilters, FilterError, type Filters } from './engine/filters';
import { parseSurvey, OnceNotice, INSUFFICIENT_TITLE, INSUFFICIENT_MESSAGE, type RawSurvey, type SurveyTable } from './engine/survey';
import { parseHash, toHash, VIEWS, VIEW_NAMES, type AppState, type ViewId } from './state/url';
import { OVERVIEW_ATTRS, ORG_FIELDS, TERM_ATTRS, FIELD_LABEL, FilterSidebar, OrgBreadcrumb, ActiveFilters, jobTitles, filterText } from './ui/filters';
import { IconBuilding, IconInfo, IconMenu, IconChevronDown, IconExit, IconStar, IconCoins } from './ui/icons';
import { Dialog } from './ui/components';
import { Overview } from './views/Overview';
import { Turnover } from './views/Turnover';
import { Experience } from './views/Experience';
import { Workforce } from './views/Workforce';
import type { ReportData } from './views/common';
import { downloadWorkbook, DATASET, PERIOD, DISCLOSURE } from './report/report';
import { BAND_TEXT, SCALE_1_5, SCALE_0_10, MANAGER_SCREEN, MANAGER_CAVEAT } from './ui/copy';

// __KPC_DATA: data inlined by prep/make_standalone.py for the single-file desktop copy (no fetch from file://).
declare global { interface Window { __perf: { loadMs?: number; filterMs: number[] }; __KPC_DATA?: Record<string, any> } }
window.__perf = { filterMs: [] };

/** Filters each view uses (V-4). Others in the URL are shown as "not applicable", never silently applied or dropped. */
const OVERVIEW_FIELDS = new Set<string>([...ORG_FIELDS, ...OVERVIEW_ATTRS]);
const VIEW_FIELDS: Record<ViewId, Set<string>> = {
  overview: OVERVIEW_FIELDS, turnover: new Set<string>([...ORG_FIELDS, ...OVERVIEW_ATTRS, ...TERM_ATTRS]),
  experience: OVERVIEW_FIELDS, workforce: OVERVIEW_FIELDS,
};
const VIEW_ICON = { overview: <IconBuilding />, turnover: <IconExit />, experience: <IconStar />, workforce: <IconCoins /> };

function useHashState(): [AppState, (s: AppState) => void] {
  const [s, setS] = useState(() => parseHash(location.hash));
  useEffect(() => { const h = () => setS(parseHash(location.hash)); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  // update state synchronously (controlled inputs must not flicker), then the URL; hashchange re-parses the same state
  const set = useCallback((n: AppState) => { setS(n); const h = toHash(n); if (h !== location.hash) location.hash = h; }, []);
  return [s, set];
}

export default function App() {
  const [t, setT] = useState<Table | null>(null);
  const [sv, setSv] = useState<Record<'DS4' | 'DS5' | 'DS6', SurveyTable> | null>(null);
  const report = useRef<ReportData | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [build, setBuild] = useState<string>('');
  const [printHelp, setPrintHelp] = useState(false);
  const [state, setState] = useHashState();
  const [sidebar, setSidebar] = useState(() => matchMedia('(min-width: 1024px)').matches);
  const [about, setAbout] = useState(false);
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState(false);
  const once = useRef(new OnceNotice());

  useEffect(() => {
    const t0 = performance.now();
    Promise.all(['hr', 'survey_rows_ds4', 'survey_rows_ds5', 'survey_rows_ds6'].map((n) => window.__KPC_DATA?.[n] ? Promise.resolve(window.__KPC_DATA[n]) : fetch(`data/${n}.json`).then((r) => { if (!r.ok) throw new Error(`${n}: HTTP ${r.status}`); return r.json(); })))
      .then(([hr, s4, s5, s6]) => { const ht = parseTable(hr); setBuild(String(hr.build ?? '')); setSv({ DS4: parseSurvey(s4 as RawSurvey, ht, hr.build), DS5: parseSurvey(s5 as RawSurvey, ht, hr.build), DS6: parseSurvey(s6 as RawSurvey, ht, hr.build) }); setT(ht); window.__perf.loadMs = performance.now() - t0; })
      .catch((e) => setErr(String(e)));
  }, []);

  // Split URL filters: applied (valid and used by this view), not applicable here, invalid (unknown field/value).
  const split = useMemo(() => {
    const applied: Filters = {}; const invalid = new Set<string>();
    if (!t) return { applied, invalid };
    for (const [k, v] of Object.entries(state.filters)) {
      if (!v?.length) continue;
      try { applyFilters(t, { [k]: v }); } catch (e) { if (e instanceof FilterError) { invalid.add(k); continue; } throw e; }
      if (VIEW_FIELDS[state.view].has(k)) applied[k] = v;
    }
    return { applied, invalid };
  }, [t, state.filters, state.view]);
  const titles = useMemo(() => (t ? jobTitles(t) : new Map<string, string>()), [t]);

  const valid = useMemo(() => Object.fromEntries(Object.entries(state.filters).filter(([k]) => !split.invalid.has(k))), [state.filters, split]);
  const setFilters = useCallback((f: Filters) => setState({ ...state, filters: f }), [state, setState]);
  const go = useCallback((v: ViewId) => setState({ ...state, view: v }), [state, setState]);
  // UAT-030: chart drill-downs are undoable without the browser Back button. A view only sees the filters that apply to
  // it, so a drill keeps every other filter (not applicable here or invalid) as it was. Each step records the filters
  // before and after; Undo is offered only while the current filters are still the result of the last drill.
  const [drills, setDrills] = useState<{ before: Filters; after: Filters; label: string }[]>([]);
  const same = (a: Filters, b: Filters) => JSON.stringify(Object.entries(a).filter(([, v]) => v?.length).sort()) === JSON.stringify(Object.entries(b).filter(([, v]) => v?.length).sort());
  const onDrill = useCallback((f: Filters) => {
    const kept = Object.fromEntries(Object.entries(state.filters).filter(([k]) => !(k in split.applied)));
    const after = { ...kept, ...f };
    const changed = Object.keys(f).filter((k) => JSON.stringify(f[k]) !== JSON.stringify(split.applied[k]));
    const label = changed.map((k) => `${FIELD_LABEL[k] ?? k}: ${filterText(k, f[k] ?? [], titles)}`).join(', ');
    setDrills((d) => [...(d.length && same(d[d.length - 1].after, state.filters) ? d : []), { before: state.filters, after, label }]);
    setState({ ...state, filters: after });
  }, [state, setState, split, titles]);
  const lastDrill = drills.length && same(drills[drills.length - 1].after, state.filters) ? drills[drills.length - 1] : null;
  const undoDrill = useCallback(() => {
    if (!lastDrill) return; setDrills((d) => d.slice(0, -1)); setState({ ...state, filters: lastDrill.before });
  }, [lastDrill, state, setState]);
  const onSurveyState = useCallback((s: boolean) => { if (once.current.shouldShow(s)) setNotice(true); }, []);

  const vp = { t: t!, sv: sv!, filters: split.applied, onFilters: onDrill, go, onSurveyState, report };
  const scope = useMemo(() => {
    const on: string[] = [], na: string[] = [];
    for (const [k, v] of Object.entries(state.filters)) {
      if (!v?.length || split.invalid.has(k)) continue;
      (VIEW_FIELDS[state.view].has(k) ? on : na).push(`${FIELD_LABEL[k] ?? k}: ${filterText(k, v, titles)}`);
    }
    return { view: VIEW_NAMES[state.view], filters: on, notApplicable: na, generated: new Date().toLocaleString('en-US') };
  }, [state, split, titles]);
  const exportXlsx = useCallback(async () => {
    if (!report.current) return; setExporting(true); setExportErr(null);
    try { await downloadWorkbook({ ...scope, build, population: report.current.population, generated: new Date().toLocaleString('en-US') }, report.current.tables, report.current.definitions); }
    catch (e) { setExportErr(`Excel export failed: ${e}`); } finally { setExporting(false); }
  }, [scope, build]);

  if (err) return <p role="alert" className="p-6 text-sm">Couldn't load the data: {err}</p>;
  if (!t || !sv) return <p className="p-6 text-sm text-muted" aria-live="polite">Loading synthetic workforce data…</p>;

  const tabs = (mobile: boolean) => VIEWS.map((v) => (
    <a key={v} href={toHash({ view: v, filters: state.filters })} aria-current={state.view === v ? 'page' : undefined} onClick={() => setMenu(false)}
      className={mobile
        ? `block rounded-md px-3 py-2 text-[15px] font-medium ${state.view === v ? 'bg-teal-600 text-white' : 'text-navy-200 hover:bg-navy-800 hover:text-white'}`
        : `whitespace-nowrap rounded-md px-4 py-2 text-[15px] font-semibold ${state.view === v ? 'bg-teal-600 text-white shadow-sm' : 'text-navy-200 hover:bg-navy-800 hover:text-white'}`}>
      {VIEW_NAMES[v]}</a>));

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy-900 text-white print:hidden">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 lg:px-6">
          <button type="button" onClick={() => setSidebar((o) => !o)} aria-expanded={sidebar} aria-controls="sidebar"
            aria-label={sidebar ? 'Hide filters' : 'Show filters'} className="rounded-md border border-navy-700 p-1.5 text-navy-200 hover:text-white lg:hidden">
            <IconMenu />
          </button>
          <div className="mr-auto xl:mr-0">
            <p className="text-xl font-bold leading-tight tracking-tight sm:text-[28px]">KPC Workforce Intelligence</p>
            <p className="text-sm font-medium text-teal-300 sm:text-[17px]">Human-Led. AI-Enabled.</p>
          </div>
          <nav aria-label="Views" className="order-last hidden w-full gap-1 sm:flex xl:order-none xl:ml-4 xl:mr-auto xl:w-auto">{tabs(false)}</nav>
          <button type="button" onClick={() => setAbout(true)}
            className="inline-flex items-center gap-2 rounded-md border border-navy-300/70 px-3 py-1.5 text-sm font-semibold text-white hover:bg-navy-800">
            Methodology <IconInfo /></button>
          <div className="relative w-full sm:hidden">
            <button type="button" aria-expanded={menu} aria-controls="view-menu" onClick={() => setMenu((m) => !m)}
              className="flex w-full items-center justify-between rounded-md bg-navy-800 px-3 py-2 text-[15px] font-semibold">
              <span><span className="sr-only">View: </span>{VIEW_NAMES[state.view]}</span><IconChevronDown /></button>
            {menu && <nav id="view-menu" aria-label="Views menu" className="absolute inset-x-0 top-full z-50 mt-1 space-y-0.5 rounded-md bg-navy-900 p-1.5 shadow-xl">{tabs(true)}</nav>}
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        {(
          <aside id="sidebar" className={`${sidebar ? '' : 'hidden lg:block'} print:!hidden fixed inset-y-0 left-0 z-40 w-80 shrink-0 p-0 lg:static lg:z-auto lg:w-72 lg:p-3 lg:pr-0`}>
            <div className="relative flex h-full flex-col overflow-hidden bg-navy-900 shadow-xl lg:sticky lg:top-3 lg:h-[calc(100vh-1.5rem)] lg:max-h-[56rem] lg:rounded-xl">
              <div className="absolute right-2 top-4 z-20 lg:hidden"><button type="button" onClick={() => setSidebar(false)} className="px-2 text-2xl leading-none text-navy-200" aria-label="Close filters">×</button></div>
              <FilterSidebar t={t} filters={valid} applicable={VIEW_FIELDS[state.view]} onChange={setFilters} onReset={() => setFilters({})} />
            </div>
          </aside>)}
        <main className="min-w-0 flex-1 space-y-2.5 p-3 lg:px-4 lg:py-3 print:p-0">
          <p className="rounded-lg border border-tint-line bg-tint px-4 py-1.5 text-[13px] text-ink-2 print:hidden">
            <strong className="font-semibold text-ink">Synthetic data.</strong> KPC v9.3.2 · FY26 (1 Jul 2025 to 30 Jun 2026) · No real employees are represented.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 xl:flex-nowrap">
            <h1 className="flex min-w-0 items-center gap-3 text-[26px] font-bold leading-tight tracking-tight text-ink sm:text-[34px]">
              <span className="text-teal-600 [&_svg]:h-9 [&_svg]:w-9 sm:[&_svg]:h-10 sm:[&_svg]:w-10">{VIEW_ICON[state.view]}</span>{VIEW_NAMES[state.view]}</h1>
            <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-3">
              <OrgBreadcrumb filters={valid} onChange={setFilters} />
              {lastDrill && <button type="button" data-testid="undo-drill" onClick={undoDrill} title={`Undo the last chart drill-down (${lastDrill.label})`}
                className="rounded-md border border-navy-300 bg-surface px-3 py-1 text-[13px] font-semibold text-navy-800 hover:bg-tint print:hidden">↶ Undo drill-down<span className="sr-only">: {lastDrill.label}</span></button>}
              <div className="flex gap-2 print:hidden">
                <button type="button" data-testid="export-xlsx" disabled={exporting} onClick={exportXlsx}
                  className="rounded-md border border-teal-600 bg-surface px-3 py-1 text-[13px] font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60">{exporting ? 'Preparing…' : 'Export Excel'}</button>
                <button type="button" data-testid="print" onClick={() => setPrintHelp(true)}
                  className="rounded-md border border-teal-600 bg-surface px-3 py-1 text-[13px] font-semibold text-teal-700 hover:bg-teal-50">Print / PDF</button>
              </div>
              {exportErr && <p role="alert" className="w-full text-right text-[12px] text-band-high">{exportErr}</p>}
            </div>
          </div>
          <section aria-label="Report scope" data-testid="print-scope" className="hidden break-inside-avoid overflow-hidden rounded-card border border-navy-800 print:block">
            <div className="flex items-baseline justify-between gap-4 bg-navy-900 px-4 py-2 text-white">
              <p className="text-[16px] font-bold">KPC Workforce Intelligence <span className="font-semibold text-teal-300">· Human-Led. AI-Enabled.</span></p>
              <p className="text-[11px] text-navy-200">{VIEW_NAMES[state.view]} report · Generated {new Date().toLocaleString('en-US')}</p>
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 bg-tint px-4 py-1.5 text-[10.5px] leading-snug text-ink-2">
              <b className="text-ink">Filters</b><span>{scope.filters.length ? scope.filters.join('; ') : 'None (whole enterprise)'}{scope.notApplicable.length ? <> · <i>Not applicable on this view, not applied:</i> {scope.notApplicable.join('; ')}</> : null}</span>
              <b className="text-ink">Period · dataset</b><span>{PERIOD} · {DATASET}{build ? ` · build ${build}` : ''}</span>
              <b className="text-ink">Disclosure</b><span>{DISCLOSURE}</span>
            </div>
          </section>
          <div className="print:hidden"><ActiveFilters filters={state.filters} applicable={VIEW_FIELDS[state.view]} invalid={split.invalid} onChange={setFilters} titles={titles} /></div>
          {state.view === 'overview' && <Overview t={t} ds4={sv.DS4} filters={split.applied} onFilters={onDrill} go={go} onSurveyState={onSurveyState} report={report} />}
          {state.view === 'turnover' && <Turnover {...vp} />}
          {state.view === 'experience' && <Experience {...vp} />}
          {state.view === 'workforce' && <Workforce {...vp} />}
        </main>
      </div>
      {printHelp && (
        <Dialog title="Print / Save as PDF" closeLabel="Cancel" onClose={() => setPrintHelp(false)}
          action={{ label: 'Open print dialog', onClick: () => { setPrintHelp(false); setTimeout(() => print(), 50); } }}>
          <p>The report prints this view with your current filters, in landscape.</p>
          <p>For the cleanest PDF, in your browser's print dialog choose <b>Save as PDF</b>, turn <b>Headers and footers</b> off (otherwise the browser adds the file path and date) and turn <b>Background graphics</b> on (keeps the navy and teal colors). These are browser settings the dashboard cannot change.</p>
        </Dialog>)}
      {notice && <Dialog title={INSUFFICIENT_TITLE} onClose={() => setNotice(false)}>{INSUFFICIENT_MESSAGE.split('\n').map((l) => <p key={l}>{l}</p>)}</Dialog>}
      {about && (
        <Dialog title="Methodology" onClose={() => setAbout(false)} closeLabel="Close">
          <p>All workforce records in this application are synthetic and do not represent actual employees. Workforce analytics are intentionally available without minimum population thresholds to demonstrate unrestricted analytical exploration. In a production environment containing actual employee information, appropriate authorization, access controls and disclosure safeguards would be required.</p>
          <p>Survey results are shown only for groups of five or more respondents, which mirrors common enterprise HR practice. In this demonstration the threshold is a display rule only, not protection: the synthetic records are intended to be published as a downloadable resource. In a production system the threshold would be enforced server-side, with access controls and audit logging.</p>
          <p><b>Turnover</b> = FY26 separations ÷ average headcount, where average headcount = (headcount on 1 Jul 2025 + headcount on 30 Jun 2026) ÷ 2. Voluntary, involuntary and regrettable rates use the same denominator. Separation filters narrow the leavers counted, never the headcount. Attributes that change over time use the last recorded value: at exit for leavers, and at 30 Jun 2026 for active employees (owner decision OD-04).</p>
          <p><b>Turnover classification</b>: {BAND_TEXT}, with designated problem areas by type of work, from KPC's turnover policy (specification Table 8, banding set Global_15pct_v1). The thresholds apply to departments; the overall enterprise rate is not classified. They are author-set and illustrative, not industry benchmarks.</p>
          <p><b>Survey scales</b>: {SCALE_1_5} {SCALE_0_10}</p>
          <p><b>Managers identified for review</b>: {MANAGER_SCREEN} {MANAGER_CAVEAT}</p>
          <p>Findings describe the synthetic data and are not causal conclusions. Full calculation rules, owner decisions and validation evidence are in the project specification (DASHBOARD_SPEC.md).</p>
        </Dialog>)}
    </div>);
}
