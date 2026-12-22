// Reusable dashboard components. Every figure they show is passed in from the engine; none are typed here.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { MetricResult } from '../engine/metrics';
import { STATE_LABEL, shown } from './format';
import { IconInfo, IconChevronRight } from './icons';

/** Explanation popover. Never navigates (the chevron does). Rendered in a portal with fixed positioning and clamped to
 *  the viewport: it opens below the button, flips above when there is more room there, shifts left/right to stay on
 *  screen, and scrolls internally when the text is longer than the space available. Repositions on scroll and resize.
 *  Escape or a click outside closes it. */
export function InfoTip({ label, children }: { label: string; children: ReactNode; align?: 'left' | 'right' }) {
  // UAT-018: opens on hover (mouse) and closes when the pointer leaves the icon and the box; the pointer can move into the
  // box to read or scroll it. Click or tap pins it open (a second click closes); Escape and an outside click close it.
  const [open, setOpen] = useState(false); const [pinned, setPinned] = useState(false); const id = useId();
  const btn = useRef<HTMLButtonElement>(null); const pop = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const hoverIn = (e: RPointerEvent<HTMLElement>) => { if (e.pointerType !== 'mouse') return; window.clearTimeout(timer.current); setOpen(true); };
  const hoverOut = (e: RPointerEvent<HTMLElement>) => { if (e.pointerType !== 'mouse' || pinned) return; window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(false), 180); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => { if (!open) setPinned(false); }, [open]);
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number; width: number } | null>(null);
  const place = useCallback(() => {
    const b = btn.current?.getBoundingClientRect(); if (!b) return;
    const M = 8, vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const width = Math.min(320, vw - 2 * M);
    const left = Math.max(M, Math.min(b.left, vw - width - M));
    const h = pop.current?.scrollHeight ?? 0;
    const below = vh - b.bottom - M - 6, above = b.top - M - 6;
    const up = h > below && above > below;
    const maxH = Math.max(80, up ? above : below);
    const top = up ? Math.max(M, b.top - 6 - Math.min(h, maxH)) : b.bottom + 6;
    setPos({ left, top, maxH, width });
  }, []);
  useLayoutEffect(() => { if (open) place(); else setPos(null); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } return; }
      const n = e.target as Node; if (!btn.current?.contains(n) && !pop.current?.contains(n)) setOpen(false);
    };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close);
      window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, place]);
  return (
    <span className="relative inline-flex">
      <button ref={btn} type="button" aria-label={`About ${label}`} aria-expanded={open} aria-controls={open ? id : undefined}
        onPointerEnter={hoverIn} onPointerLeave={hoverOut}
        onClick={() => { window.clearTimeout(timer.current); if (open && !pinned) setPinned(true); else { setOpen(!open); setPinned(!open); } }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-muted hover:text-ink print:hidden"><IconInfo /></button>
      {open && createPortal(
        <div ref={pop} id={id} role="note" data-testid="infotip" aria-label={label} onPointerEnter={hoverIn} onPointerLeave={hoverOut}
          style={{ position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? 0, width: pos?.width ?? 320, maxHeight: pos?.maxH }}
          className="z-[60] overflow-y-auto rounded-card border border-line bg-surface p-3 text-left text-xs font-normal leading-relaxed text-ink-2 shadow-lg print:hidden">
          {children}
        </div>, document.body)}
    </span>);
}

/** Drill-through to another view. Always names its destination. */
export function DrillLink({ to, label, onGo }: { to: string; label: string; onGo: () => void }) {
  return (
    <button type="button" onClick={onGo} aria-label={`Open ${label} in ${to}`}
      className="inline-flex items-center gap-1 text-[13px] font-semibold text-blue-600 hover:underline print:hidden">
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
        {drill && <div className="mt-auto pt-1 print:hidden"><DrillLink to={drill.to} label={title} onGo={drill.onGo} /></div>}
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
export function Dialog({ title, children, onClose, closeLabel = 'OK', action }: { title: string; children: ReactNode; onClose: () => void; closeLabel?: string; action?: { label: string; onClick: () => void } }) {
  const id = useId(); const btn = useRef<HTMLButtonElement>(null); const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // UAT-020: open at the top. Focusing the button at the bottom used to scroll long dialogs to the end.
    btn.current?.focus({ preventScroll: true }); if (box.current) box.current.scrollTop = 0;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 p-4 print:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} className="max-h-[85vh] w-full max-w-lg overflow-auto rounded-card bg-surface p-5 shadow-xl">
        <h2 id={id} className="mb-3 text-base font-semibold text-ink">{title}</h2>
        <div className="space-y-2 text-sm leading-relaxed text-ink-2">{children}</div>
        <div className="mt-4 flex justify-end gap-2">
          {action && <button type="button" onClick={action.onClick} className="rounded bg-teal-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-700">{action.label}</button>}
          <button ref={btn} type="button" onClick={onClose} className={action ? 'rounded border border-line px-4 py-1.5 text-sm font-medium text-ink hover:bg-tint' : 'rounded bg-navy-800 px-4 py-1.5 text-sm font-medium text-white hover:bg-navy-700'}>{closeLabel}</button>
        </div>
      </div>
    </div>);
}
