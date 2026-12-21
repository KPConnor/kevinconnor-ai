// Reusable dashboard components. Every figure they show is passed in from the engine; none are typed here.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { MetricResult } from '../engine/metrics';
import { STATE_LABEL, shown } from './format';
import { IconInfo, IconChevronRight } from './icons';

/** Explanation popover. Never navigates (the chevron does). */
export function InfoTip({ label, children, align = 'left' }: { label: string; children: ReactNode; align?: 'left' | 'right' }) {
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
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-muted hover:text-ink"><IconInfo /></button>
      {open && (
        <span id={id} role="note" className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-6 z-30 w-72 rounded-card border border-line bg-surface p-3 text-left text-xs font-normal leading-relaxed text-ink-2 shadow-lg`}>
          {children}
        </span>)}
    </span>);
}

/** Drill-through to another view. Always names its destination. */
export function DrillLink({ to, label, onGo }: { to: string; label: string; onGo: () => void }) {
  return (
    <button type="button" onClick={onGo} aria-label={`Open ${label} in ${to}`}
      className="inline-flex items-center gap-1 text-[13px] font-semibold text-blue-600 hover:underline">
      {to}<IconChevronRight />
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
  info: ReactNode; drill?: { to: string; onGo: () => void }; note?: string; icon?: ReactNode;
}
/** KPI card: neutral by design (teal brand accent only; no severity colour unless an approved rule applies). */
export function KpiCard({ id, title, result, value, sub, info, drill, note, icon }: KpiProps) {
  return (
    <section data-testid={id} data-state={result.state} aria-label={title}
      className="flex gap-3 rounded-card border border-line border-l-4 border-l-teal-500 bg-surface py-2.5 pl-3 pr-4 shadow-card">
      {icon && <div className="mt-0.5 shrink-0 text-teal-600 [&_svg]:h-9 [&_svg]:w-9">{icon}</div>}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-1.5">
          <h3 className="text-[15px] font-bold leading-snug text-ink">{title}</h3>
          <InfoTip label={title}>{info}</InfoTip>
        </div>
        <div className="min-h-9">
          {shown(result) ? <p className="tnum text-[34px] font-bold leading-[1.15] tracking-tight text-ink">{value(result.value!)}</p> : <div className="pt-2"><StateNote r={result} /></div>}
        </div>
        {shown(result) && sub && <p className="tnum text-[13px] leading-snug text-ink-2">{sub}</p>}
        {note && <p className="mt-0.5 text-[12px] leading-snug text-muted italic">{note}</p>}
        {drill && <div className="mt-auto pt-1"><DrillLink to={drill.to} label={title} onGo={drill.onGo} /></div>}
      </div>
    </section>);
}

/** Card frame for charts and lists. */
export function Panel({ title, actions, children, id, icon, info }: { title: string; actions?: ReactNode; children: ReactNode; id?: string; icon?: ReactNode; info?: ReactNode }) {
  return (
    <section data-testid={id} aria-label={title} className="h-full rounded-card border border-line bg-surface px-4 py-3 shadow-card">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon && <span className="text-teal-600 [&_svg]:h-6 [&_svg]:w-6">{icon}</span>}
          <h2 className="text-lg font-bold text-ink">{title}</h2>
          {info && <InfoTip label={title}>{info}</InfoTip>}
        </div>{actions}
      </div>
      {children}
    </section>);
}

export function ScopeBadge({ scope, filtered }: { scope: 'selection' | 'enterprise'; filtered: boolean }) {
  if (!filtered) return <span className="rounded bg-tint px-1.5 py-0.5 text-[11px] font-semibold text-navy-800">Enterprise</span>;
  return scope === 'selection'
    ? <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-teal-700">Your selection</span>
    : <span className="rounded bg-tint px-1.5 py-0.5 text-[11px] font-semibold text-navy-800">Enterprise · not affected by filters</span>;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 p-4 print:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={id} className="max-h-[85vh] w-full max-w-lg overflow-auto rounded-card bg-surface p-5 shadow-xl">
        <h2 id={id} className="mb-3 text-base font-semibold text-ink">{title}</h2>
        <div className="space-y-2 text-sm leading-relaxed text-ink-2">{children}</div>
        <div className="mt-4 text-right">
          <button ref={btn} type="button" onClick={onClose} className="rounded bg-navy-800 px-4 py-1.5 text-sm font-medium text-white hover:bg-navy-700">{closeLabel}</button>
        </div>
      </div>
    </div>);
}
