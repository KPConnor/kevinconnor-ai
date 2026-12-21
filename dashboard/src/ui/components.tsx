// Reusable dashboard components. Every figure they show is passed in from the engine; none are typed here.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { MetricResult } from '../engine/metrics';
import { STATE_LABEL, shown } from './format';

/** Explanation popover. Never navigates (the chevron does). */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false); const id = useId(); const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex">
      <button type="button" aria-label={`About ${label}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
        className="h-5 w-5 rounded-full border border-line text-[11px] font-semibold text-muted hover:text-ink hover:border-ink-2 leading-none">i</button>
      {open && (
        <span id={id} role="note" className="absolute right-0 top-6 z-30 w-72 rounded-card border border-line bg-surface p-3 text-left text-xs font-normal leading-relaxed text-ink-2 shadow-lg">
          {children}
        </span>)}
    </span>);
}

/** Drill-through to another view. Always names its destination. */
export function DrillLink({ to, label, onGo }: { to: string; label: string; onGo: () => void }) {
  return (
    <button type="button" onClick={onGo} aria-label={`Open ${label} in ${to}`}
      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
      {to}<span aria-hidden="true">›</span>
    </button>);
}

/** Non-valid result states, rendered the same way everywhere. */
export function StateNote({ r }: { r: MetricResult }) {
  return (
    <span data-testid="state" data-state={r.state} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2">
      <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full border border-muted" />
      {(r.state === 'no_data' || r.state === 'undefined') && r.message && r.message.length <= 40 ? r.message.replace(/\.$/, '') : STATE_LABEL[r.state]}
    </span>);
}

export interface KpiProps {
  id: string; title: string; result: MetricResult; value: (v: number) => string; sub?: ReactNode;
  info: ReactNode; drill?: { to: string; onGo: () => void }; note?: string;
}
/** KPI card: neutral by design (no severity colour unless an approved rule applies). */
export function KpiCard({ id, title, result, value, sub, info, drill, note }: KpiProps) {
  return (
    <section data-testid={id} data-state={result.state} aria-label={title}
      className="flex min-h-[9.5rem] flex-col rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[13px] font-semibold leading-snug text-ink-2">{title}</h3>
        <InfoTip label={title}>{info}</InfoTip>
      </div>
      <div className="mt-2 min-h-9">
        {shown(result) ? <p className="tnum text-3xl font-semibold tracking-tight text-ink">{value(result.value!)}</p> : <StateNote r={result} />}
      </div>
      {shown(result) && sub && <p className="tnum mt-1 text-xs leading-snug text-muted">{sub}</p>}
      {note && <p className="mt-1 text-[11px] leading-snug text-muted italic">{note}</p>}
      {drill && <div className="mt-auto pt-3"><DrillLink to={drill.to} label={title} onGo={drill.onGo} /></div>}
    </section>);
}

/** Card frame for charts and lists. */
export function Panel({ title, actions, children, id }: { title: string; actions?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section data-testid={id} aria-label={title} className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>{actions}
      </div>
      {children}
    </section>);
}

export function ScopeBadge({ scope, filtered }: { scope: 'selection' | 'enterprise'; filtered: boolean }) {
  if (!filtered) return <span className="rounded bg-navy-200/50 px-1.5 py-0.5 text-[11px] font-medium text-navy-800">Enterprise</span>;
  return scope === 'selection'
    ? <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-600">Your selection</span>
    : <span className="rounded bg-navy-200/50 px-1.5 py-0.5 text-[11px] font-medium text-navy-800">Enterprise · not affected by filters</span>;
}

/** Modal dialog: focus moves to the close button, Escape closes. */
export function Dialog({ title, children, onClose, closeLabel = 'OK' }: { title: string; children: ReactNode; onClose: () => void; closeLabel?: string }) {
  const id = useId(); const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    btn.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={id} className="max-h-[85vh] w-full max-w-lg overflow-auto rounded-card bg-surface p-5 shadow-xl">
        <h2 id={id} className="mb-3 text-base font-semibold text-ink">{title}</h2>
        <div className="space-y-2 text-sm leading-relaxed text-ink-2">{children}</div>
        <div className="mt-4 text-right">
          <button ref={btn} type="button" onClick={onClose} className="rounded bg-navy-800 px-4 py-1.5 text-sm font-medium text-white hover:bg-navy-700">{closeLabel}</button>
        </div>
      </div>
    </div>);
}
