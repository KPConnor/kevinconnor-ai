// KPC Workforce Intelligence: app shell (header, view tabs, filter sidebar, URL-hash state, once-per-load survey notice).
// Only the Executive Overview is built at this checkpoint; the other three tabs keep filters and say so.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseTable, type Table } from './engine/data';
import { applyFilters, FilterError, type Filters } from './engine/filters';
import { parseSurvey, OnceNotice, INSUFFICIENT_TITLE, INSUFFICIENT_MESSAGE, type RawSurvey, type SurveyTable } from './engine/survey';
import { parseHash, toHash, VIEWS, VIEW_NAMES, type AppState, type ViewId } from './state/url';
import { ATTR_GROUPS, ORG_FIELDS, FilterSidebar, OrgBreadcrumb, FilterChips } from './ui/filters';
import { Dialog } from './ui/components';
import { Overview } from './views/Overview';

declare global { interface Window { __perf: { loadMs?: number; filterMs: number[] } } }
window.__perf = { filterMs: [] };

/** Filters the Executive Overview uses. Others in the URL are shown as "not applicable", never silently applied or dropped. */
const OVERVIEW_FIELDS = new Set<string>([...ORG_FIELDS, ...ATTR_GROUPS.flatMap(([, f]) => f)]);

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
  const [notice, setNotice] = useState(false);
  const once = useRef(new OnceNotice());

  useEffect(() => {
    const t0 = performance.now();
    Promise.all(['hr', 'survey_rows_ds4'].map((n) => fetch(`data/${n}.json`).then((r) => { if (!r.ok) throw new Error(`${n}: HTTP ${r.status}`); return r.json(); })))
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

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy-900 text-white">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <button type="button" onClick={() => setSidebar((o) => !o)} aria-expanded={sidebar} aria-controls="sidebar"
            aria-label={sidebar ? 'Hide filters' : 'Show filters'} className="rounded border border-navy-700 px-2 py-1 text-xs text-navy-200 hover:text-white">
            {sidebar ? '‹ Filters' : 'Filters ›'}
          </button>
          <div className="mr-auto">
            <p className="text-base font-semibold leading-tight">KPC Workforce Intelligence</p>
            <p className="text-[11px] text-navy-300">Human-Led. AI-Enabled.</p>
          </div>
          <button type="button" onClick={() => setAbout(true)} className="text-xs text-navy-200 underline-offset-2 hover:text-white hover:underline">Methodology</button>
        </div>
        <nav aria-label="Views" className="flex gap-1 overflow-x-auto px-4">
          {VIEWS.map((v) => (
            <a key={v} href={toHash({ view: v, filters: state.filters })} aria-current={state.view === v ? 'page' : undefined}
              className={`whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-medium ${state.view === v ? 'border-teal-600 text-white' : 'border-transparent text-navy-300 hover:text-white'}`}>
              {VIEW_NAMES[v]}</a>))}
        </nav>
      </header>
      <div className="border-b border-line bg-surface px-4 py-1.5 text-[11px] text-muted">
        <strong className="font-semibold text-ink-2">Synthetic data.</strong> KPC v9.3.1 · FY26 (1 Jul 2025 to 30 Jun 2026) · No real employees are represented.
      </div>
      <div className="flex flex-1">
        {sidebar && (
          <aside id="sidebar" className="fixed inset-y-0 left-0 z-40 w-72 shrink-0 bg-navy-900 shadow-xl lg:static lg:z-auto lg:w-64 lg:shadow-none">
            <div className="flex justify-end px-2 pt-2 lg:hidden"><button type="button" onClick={() => setSidebar(false)} className="px-2 text-lg text-navy-200" aria-label="Close filters">×</button></div>
            <FilterSidebar t={t} filters={valid} applicable={OVERVIEW_FIELDS} onChange={setFilters} onReset={() => setFilters({})} />
          </aside>)}
        <main className="min-w-0 flex-1 space-y-3 p-4 lg:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-xl font-semibold text-ink">{VIEW_NAMES[state.view]}</h1>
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
          <p>Turnover = FY26 separations ÷ average headcount, where average headcount = (beginning + ending) ÷ 2. Attributes that change over time use the last recorded value. Department colours use the frozen Table 8 bands (author-set and illustrative, not industry benchmarks).</p>
          <p>Flagged managers are a fixed screening classification (429), never recomputed by filters: a reason to look, not a finding about the manager. Findings describe the synthetic data and are not causal conclusions.</p>
        </Dialog>)}
    </div>);
}
