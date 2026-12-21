// Lightweight HTML bar lists and tables for views 2-4. Every value comes from a ReportTable that the view built with the
// engine, so the screen, the print copy and the Excel export show the same numbers.
import { useState, type ReactNode } from 'react';
import { cellValue, cellText, displayText, fmtOf, type ReportTable } from '../report/report';

const SERIES = ['bg-teal-600', 'bg-navy-300'];
const SERIES_KEY = ['bg-teal-600', 'bg-navy-300'];

/** Horizontal bars for one or two numeric columns. Rows whose result isn't shown display their state instead. */
export function Bars({ table, label, bars, refValue, refLabel, onPick, maxValue }: {
  table: ReportTable; label: string; bars: string[]; refValue?: number | null; refLabel?: string;
  onPick?: (row: Record<string, unknown>) => void; maxValue?: number;
}) {
  const cols = bars.map((k) => table.columns.find((c) => c.key === k)!);
  const vals = table.rows.flatMap((r) => bars.map((k) => cellValue(r[k] ?? null) ?? 0));
  const max = maxValue ?? Math.max(1e-9, ...vals, refValue ?? 0);
  const refPct = refValue != null ? (100 * refValue) / max : null;
  return (
    <div data-testid={`bars-${table.id}`}>
      {bars.length > 1 && (
        <p className="mb-1 flex flex-wrap gap-3 text-[12px] text-ink-2">
          {cols.map((c, i) => <span key={c.key} className="inline-flex items-center gap-1.5"><span className={`inline-block h-2.5 w-2.5 rounded-sm ${SERIES_KEY[i]}`} />{c.label}</span>)}
        </p>)}
      <ul className="space-y-1">
        {table.rows.map((r, ri) => {
          const name = String(r[label] ?? '');
          const content = (
            <div className="grid grid-cols-[minmax(7rem,38%)_1fr] items-center gap-2">
              <span className="truncate text-[13px] text-ink" title={name}>{name}</span>
              <div className="space-y-0.5">
                {bars.map((k, bi) => {
                  const c = r[k] ?? null; const v = cellValue(c);
                  return (
                    <div key={k} className="relative flex items-center gap-2">
                      {v === null
                        ? <span data-testid="state" data-state={typeof c === 'object' && c && 'state' in c ? c.state : 'text'} className="text-[12px] italic text-ink-2">{cellText(c) || '—'}</span>
                        : <>
                            <span className="relative block h-3.5 flex-1">
                              <span className={`absolute inset-y-0 left-0 rounded-sm ${SERIES[bi]}`} style={{ width: `${Math.min(100, Math.max(0.5, (100 * v) / max))}%` }} />
                              {refPct !== null && bi === 0 && <span aria-hidden="true" className="absolute -inset-y-0.5 w-0 border-l-2 border-dashed border-navy-700" style={{ left: `${refPct}%` }} />}
                            </span>
                            <span className="tnum w-16 shrink-0 text-right text-[12px] font-semibold text-ink">{displayText(cols[bi].fmt, c)}</span>
                          </>}
                    </div>);
                })}
              </div>
            </div>);
          return (
            <li key={ri}>
              {onPick ? <button type="button" onClick={() => onPick(r)} className="w-full rounded px-1 text-left hover:bg-tint" aria-label={`Filter to ${name}`}>{content}</button> : <div className="px-1">{content}</div>}
            </li>);
        })}
      </ul>
      {refPct !== null && refLabel && <p className="mt-1 text-right text-[11px] text-ink-2"><span className="mr-1 inline-block w-3 border-t-2 border-dashed border-navy-700 align-middle" />{refLabel}: {displayText(cols[0].fmt, refValue!)}</p>}
    </div>);
}

/** Vertical columns (e.g. separations by month: counts only, no monthly rate). */
export function Columns({ table, label, value }: { table: ReportTable; label: string; value: string }) {
  const col = table.columns.find((c) => c.key === value)!;
  const max = Math.max(1, ...table.rows.map((r) => cellValue(r[value] ?? null) ?? 0));
  return (
    <div data-testid={`cols-${table.id}`} className="flex h-40 items-end gap-1">
      {table.rows.map((r, i) => {
        const v = cellValue(r[value] ?? null) ?? 0;
        return (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5">
            <span className="tnum hidden text-[10px] font-semibold text-ink sm:block">{displayText(col.fmt, r[value] ?? null)}</span>
            <span className="w-full rounded-t-sm bg-teal-600" style={{ height: `${(80 * v) / max}%` }} />
            <span className="truncate text-[10px] text-ink-2" title={String(r[label])}><span className="sm:hidden">{String(r[label]).slice(0, 1)}</span><span className="hidden sm:inline">{String(r[label])}</span></span>
          </div>);
      })}
    </div>);
}

/** Accessible table for a ReportTable (also the print copy). */
export function DataTable({ table, className = '' }: { table: ReportTable; className?: string }) {
  return (
    <div className={`overflow-x-auto ${className}`}>
      <table data-testid={`table-${table.id}`} className="w-full border-collapse text-[12px]">
        <caption className="sr-only">{table.title}</caption>
        <thead><tr className="border-b border-line text-left text-ink-2">{table.columns.map((c) => <th key={c.key} scope="col" className={`py-1 pr-3 font-semibold ${c.fmt === 'text' ? '' : 'text-right'}`}>{c.label}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i} className="border-b border-line/60">
              {table.columns.map((c, j) => {
                const cell = r[c.key] ?? null;
                const text = displayText(c.fmt, cell);
                return j === 0 ? <th key={c.key} scope="row" className="py-1 pr-3 text-left font-medium text-ink">{text}</th>
                  : <td key={c.key} className={`tnum py-1 pr-3 ${c.fmt === 'text' ? '' : 'text-right'} ${cellValue(cell) === null && fmtOf(c.fmt, cell) !== 'text' ? 'italic text-ink-2' : 'text-ink'}`}>{text}</td>;
              })}
            </tr>))}
        </tbody>
      </table>
      {table.note && <p className="mt-1 text-[11px] text-ink-2">{table.note}</p>}
    </div>);
}

/** Chart with a "Show as table" toggle. Print always shows the table. */
export function ChartOrTable({ table, children }: { table: ReportTable; children: ReactNode }) {
  const [tbl, setTbl] = useState(false);
  return (
    <div>
      <div className="print:hidden">{tbl ? <DataTable table={table} /> : children}</div>
      <DataTable table={table} className="hidden print:block" />
      <div className="mt-1.5 flex justify-end print:hidden">
        <button type="button" onClick={() => setTbl((s) => !s)} className="text-[12px] font-semibold text-blue-600 hover:underline" aria-pressed={tbl}>{tbl ? 'Show as chart' : 'Show as table'}</button>
      </div>
    </div>);
}
