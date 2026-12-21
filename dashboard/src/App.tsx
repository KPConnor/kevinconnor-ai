// KPC Workforce Intelligence: app shell (header, view tabs, filter sidebar, URL-hash state, once-per-load survey notice).
// Only the Executive Overview is built at this checkpoint; the other three tabs keep filters and say so.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseTable, type Table } from './engine/data';
import { applyFilters, FilterError, type Filters } from './engine/filters';
import { parseSurvey, OnceNotice, INSUFFICIENT_TITLE, INSUFFICIENT_MESSAGE, type RawSurvey, type SurveyTable } from './engine/survey';
import { parseHash, toHash, VIEWS, VIEW_NAMES, type AppState, type ViewId } from './state/url';
import { OVERVIEW_ATTRS, ORG_FIELDS, FilterSidebar, OrgBreadcrumb, FilterChips } from './ui/filters';
import { IconBuilding, IconInfo, IconMenu, IconChevronDown } from './ui/icons';
import { Dialog } from './ui/components';
import { Overview } from './views/Overview';

// __KPC_DATA: data inlined by prep/make_standalone.py for the single-file desktop copy (no fetch from file://).
declare global { interface Window { __perf: { loadMs?: number; filterMs: number[] }; __KPC_DATA?: Record<string, any> } }
window.__perf = { filterMs: [] };

/** Filters the Executive Overview uses. Others in the URL are shown as "not applicable", never silently applied or dropped. */
const OVERVIEW_FIELDS = new Set<string>([...ORG_FIELDS, ...OVERVIEW_ATTRS]);

function useHashState(): [AppState, (s: AppState) => void] {
  const [s, setS] = useState(() => parseHash(location.hash));
  useEffect(() => { const h = () => setS(parseHash(location.hash)); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  // update state synchronously (controlled inputs must not flicker), then the URL; hashchange re-parses the same state
  const set = useCallback((n: AppState) => { setS(n); const h = toHash(n); if (h !== location.hash) location.hash = h; }, []);
  return [s, set];
}

export default function App() {
  const [t, setT] = useState<Table | null>(null);
  const [ds4, setDs4] = useState<SurveyTable | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useHashState();
  const [sidebar, setSidebar] = useState(() => matchMedia('(min-width: 1024px)').matches);
  const [about, setAbout] = useState(false);
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState(false);
  const once = useRef(new OnceNotice());

  useEffect(() => {
    const t0 = performance.now();
    Promise.all(['hr', 'survey_rows_ds4'].map((n) => window.__KPC_DATA?.[n] ? Promise.resolve(window.__KPC_DATA[n]) : fetch(`data/${n}.json`).then((r) => { if (!r.ok) throw new Error(`${n}: HTTP ${r.status}`); return r.json(); })))
      .then(([hr, s4]) => { const ht = parseTable(hr); setDs4(parseSurvey(s4 as RawSurvey, ht, hr.build)); setT(ht); window.__perf.loadMs = performance.now() - t0; })
      .catch((e) => setErr(String(e)));
  }, []);

  // Split URL filters: applied (valid and used by this view), not applicable here, invalid (unknown field/value).
  const split = useMemo(() => {
    const applied: Filters = {}; const invalid = new Set<string>();
    if (!t) return { applied, invalid };
    for (const [k, v] of Object.entries(state.filters)) {
      if (!v?.length) continue;
      try { applyFilters(t, { [k]: v }); } catch (e) { if (e instanceof FilterError) { invalid.add(k); continue; } throw e; }
      if (OVERVIEW_FIELDS.has(k)) applied[k] = v;
    }
    return { applied, invalid };
  }, [t, state.filters]);

  const valid = useMemo(() => Object.fromEntries(Object.entries(state.filters).filter(([k]) => !split.invalid.has(k))), [state.filters, split]);
  const setFilters = useCallback((f: Filters) => setState({ ...state, filters: f }), [state, setState]);
  const go = useCallback((v: ViewId) => setState({ ...state, view: v }), [state, setState]);
  const onSurveyState = useCallback((s: boolean) => { if (once.current.shouldShow(s)) setNotice(true); }, []);

  if (err) return <p role="alert" className="p-6 text-sm">Couldn't load the data: {err}</p>;
  if (!t || !ds4) return <p className="p-6 text-sm text-muted" aria-live="polite">Loading synthetic workforce data…</p>;

  const tabs = (mobile: boolean) => VIEWS.map((v) => (
    <a key={v} href={toHash({ view: v, filters: state.filters })} aria-current={state.view === v ? 'page' : undefined} onClick={() => setMenu(false)}
      className={mobile
        ? `block rounded-md px-3 py-2 text-[15px] font-medium ${state.view === v ? 'bg-teal-600 text-white' : 'text-navy-200 hover:bg-navy-800 hover:text-white'}`
        : `whitespace-nowrap rounded-md px-4 py-2 text-[15px] font-semibold ${state.view === v ? 'bg-teal-600 text-white shadow-sm' : 'text-navy-200 hover:bg-navy-800 hover:text-white'}`}>
      {VIEW_NAMES[v]}</a>));

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy-900 text-white">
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
          <aside id="sidebar" className={`${sidebar ? '' : 'hidden lg:block'} fixed inset-y-0 left-0 z-40 w-80 shrink-0 p-0 lg:static lg:z-auto lg:w-72 lg:p-3 lg:pr-0`}>
            <div className="relative flex h-full flex-col overflow-hidden bg-navy-900 shadow-xl lg:sticky lg:top-3 lg:h-[calc(100vh-1.5rem)] lg:max-h-[56rem] lg:rounded-xl">
              <div className="absolute right-2 top-4 z-20 lg:hidden"><button type="button" onClick={() => setSidebar(false)} className="px-2 text-2xl leading-none text-navy-200" aria-label="Close filters">×</button></div>
              <FilterSidebar t={t} filters={valid} applicable={OVERVIEW_FIELDS} onChange={setFilters} onReset={() => setFilters({})} />
            </div>
          </aside>)}
        <main className="min-w-0 flex-1 space-y-2.5 p-3 lg:px-4 lg:py-3">
          <p className="rounded-lg border border-tint-line bg-tint px-4 py-1.5 text-[13px] text-ink-2">
            <strong className="font-semibold text-ink">Synthetic data.</strong> KPC v9.3.1 · FY26 (1 Jul 2025 to 30 Jun 2026) · No real employees are represented.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h1 className="flex items-center gap-3 text-[26px] font-bold leading-tight tracking-tight text-ink sm:text-[34px]">
              <span className="text-teal-600 [&_svg]:h-9 [&_svg]:w-9 sm:[&_svg]:h-10 sm:[&_svg]:w-10"><IconBuilding /></span>{VIEW_NAMES[state.view]}</h1>
            <OrgBreadcrumb filters={valid} onChange={setFilters} />
          </div>
          <FilterChips filters={state.filters} applicable={state.view === 'overview' ? OVERVIEW_FIELDS : new Set()} invalid={split.invalid} onChange={setFilters} />
          {state.view === 'overview'
            ? <Overview t={t} ds4={ds4} filters={split.applied} onFilters={setFilters} go={go} onSurveyState={onSurveyState} />
            : <section data-testid="view-pending" className="rounded-card border border-dashed border-line bg-surface p-8 text-sm text-ink-2">
                <p className="font-medium text-ink">{VIEW_NAMES[state.view]} isn't built yet.</p>
                <p className="mt-1">This checkpoint covers the Executive Overview. Your filters are kept in the address bar and carry over when this view is built.</p>
                <button type="button" onClick={() => go('overview')} className="mt-3 text-blue-600 hover:underline">Back to the Executive Overview</button>
              </section>}
        </main>
      </div>
      {notice && <Dialog title={INSUFFICIENT_TITLE} onClose={() => setNotice(false)}>{INSUFFICIENT_MESSAGE.split('\n').map((l) => <p key={l}>{l}</p>)}</Dialog>}
      {about && (
        <Dialog title="Methodology" onClose={() => setAbout(false)} closeLabel="Close">
          <p>All workforce records in this application are synthetic and do not represent actual employees. Workforce analytics are intentionally available without minimum population thresholds to demonstrate unrestricted analytical exploration. In a production environment containing actual employee information, appropriate authorization, access controls and disclosure safeguards would be required.</p>
          <p>Survey results are shown only for groups of five or more respondents, which mirrors common enterprise HR practice. In this demonstration the threshold is a display rule only, not protection: the synthetic records are intended to be published as a downloadable resource. In a production system the threshold would be enforced server-side, with access controls and audit logging.</p>
          <p>Turnover = FY26 separations ÷ average headcount, where average headcount = (beginning + ending) ÷ 2. Attributes that change over time use the last recorded value. Department badges use the frozen Table 8 bands (author-set and illustrative, not industry benchmarks).</p>
          <p>Flagged managers are a fixed screening classification (429), never recomputed by filters: a reason to look, not a finding about the manager. Findings describe the synthetic data and are not causal conclusions.</p>
        </Dialog>)}
    </div>);
}
