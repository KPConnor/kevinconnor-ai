// Reporting (frozen scope, Kevin 12-21): native .xlsx per view + Print / Save as PDF (print stylesheet).
// No separate reporting engine: views pass the tables they already computed with the analytical engine.
// Suppressed and other non-valid results are written as text, never as numbers.
import type { MetricResult } from '../engine/metrics';
import { STATE_LABEL } from '../ui/format';
import writeXlsxFile from 'write-excel-file/browser';

export type Fmt = 'count' | 'pct' | 'ratio' | 'mean' | 'currency' | 'pp' | 'text';
export interface Column { key: string; label: string; fmt: Fmt; width?: number }
/** A cell: a plain value, an engine result (state decides whether a number is written), or either with its own format
 *  (for mixed-unit tables such as KPI summaries). */
export type Plain = string | number | null | MetricResult;
export interface Formatted { fmt: Fmt; value: Plain }
export type Cell = Plain | Formatted;
export const withFmt = (fmt: Fmt, value: Plain): Formatted => ({ fmt, value });
const isFormatted = (c: Cell): c is Formatted => typeof c === 'object' && c !== null && 'fmt' in c && !('state' in c);
const unwrap = (c: Cell): Plain => (isFormatted(c) ? c.value : c);
/** The format that applies to a cell: its own, else its column's. */
export const fmtOf = (colFmt: Fmt, c: Cell): Fmt => (isFormatted(c) ? c.fmt : colFmt);
/** `description` says what the sheet contains (About sheet contents list); `note` is interpretive context shown under the title. */
export interface ReportTable { id: string; title: string; description?: string; note?: string; columns: Column[]; rows: Record<string, Cell>[] }
export interface Scope { view: string; filters: string[]; notApplicable: string[]; generated: string; build?: string; population?: string }

export const PERIOD = 'FY26: 1 Jul 2025 to 30 Jun 2026 (snapshot 30 Jun 2026)';
export const DATASET = 'KPC v9.3.2 (frozen synthetic release)';
export const STATE_NOTE = 'Cells that are not numbers explain why: "Fewer than 5 respondents" (survey result not displayed for groups under five), "Not applicable" (a filter or breakdown has no meaning for that measure), "No matching records" (nobody matches the selection) and "Not calculable" (no valid denominator).';
export const DISCLOSURE = 'Synthetic data. All records are synthetic and do not represent actual employees. Survey results are displayed only for groups of five or more respondents.';

const isResult = (c: Cell): c is MetricResult => typeof c === 'object' && c !== null && 'state' in c;
export { isResult };

/** The number to write, or null when the cell must be text. */
export function cellValue(c: Cell): number | null {
  c = unwrap(c);
  if (isResult(c)) return c.state === 'valid' || c.state === 'zero' ? c.value : null;
  return typeof c === 'number' && Number.isFinite(c) ? c : null;
}
/** Text for a non-numeric cell (state label for engine results). */
export function cellText(c: Cell): string {
  c = unwrap(c);
  if (isResult(c)) return c.state === 'valid' || c.state === 'zero' ? '' : STATE_LABEL[c.state];
  return c === null ? '' : String(c);
}

/** Excel number formats. Percentages are stored as fractions (12.3% -> 0.123) so Excel shows and sums them correctly. */
const XL_FORMAT: Record<Fmt, string | undefined> = { count: '#,##0' /* '#,##0.0' for half counts such as average headcount */, pct: '0.0%', ratio: '0.00', mean: '0.0', currency: '$#,##0', pp: '0.0%', text: undefined };
const toExcel = (fmt: Fmt, v: number) => (fmt === 'pct' || fmt === 'pp' ? v / 100 : v);

/** Display text used by print tables (same rules as the app). */
export function displayText(fmt: Fmt, c: Cell): string {
  fmt = fmtOf(fmt, c); const v = cellValue(c);
  if (v === null) return cellText(c);
  switch (fmt) {
    case 'count': return Number.isInteger(v) ? v.toLocaleString('en-US') : v.toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    case 'pct': return `${v.toFixed(1)}%`;
    case 'ratio': return v.toFixed(2);
    case 'mean': return v.toFixed(1);
    case 'pp': return `${v.toFixed(1)}%`;
    case 'currency': return `$${Math.round(v).toLocaleString('en-US')}`;
    default: return String(v);
  }
}

/** Excel sheet names: max 31 chars, no []:*?/\ and unique. */
export function sheetName(title: string, used: Set<string>): string {
  const clean = title.replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim() || 'Sheet';
  // cut long titles at a word boundary and mark the cut, rather than mid-word
  const base = clean.length <= 31 ? clean : clean.slice(0, 30).replace(/\s+\S*$/, '').replace(/[\s,]+$/, '') + '…';
  let n = base, i = 2;
  while (used.has(n.toLowerCase())) { const s = ` (${i++})`; n = base.slice(0, 31 - s.length) + s; }
  used.add(n.toLowerCase()); return n;
}

const XL_BAND: Record<string, { backgroundColor: string; color: string }> = {
  High: { backgroundColor: '#B42318', color: '#FFFFFF' }, Medium: { backgroundColor: '#F2C230', color: '#10213F' }, Low: { backgroundColor: '#C9D5EA', color: '#10213F' } };
type XCell = { value?: string | number; type?: unknown; format?: string; fontWeight?: 'bold'; wrap?: boolean; backgroundColor?: string; color?: string } | null;

/** Workbook = About sheet (scope, period, dataset, disclosure, definitions) + one sheet per table. */
export function workbookSheets(scope: Scope, tables: ReportTable[], definitions: [string, string][]) {
  const used = new Set<string>();
  const aboutName = sheetName('About', used);
  const names = tables.map((t) => sheetName(t.title, used));
  const hdr = (s: string): XCell => ({ value: s, type: String, fontWeight: 'bold', backgroundColor: '#E8F4F3', wrap: true });
  const txt = (s: string, bold = false): XCell => ({ value: s, type: String, wrap: true, ...(bold ? { fontWeight: 'bold' as const } : {}) });
  const about: XCell[][] = [
    [txt('KPC Workforce Intelligence', true)], [txt(scope.view, true)], [null],
    [txt('What this workbook is', true), txt('A report of the dashboard view as displayed, for the filters below. Every figure comes from the same analytical engine as the dashboard. It is an analytical summary, not an employee-level data extract.')],
    [txt('Dataset', true), txt(DATASET)], ...(scope.build ? [[txt('Build', true), txt(scope.build)]] : []), [txt('Reporting period', true), txt(PERIOD)],
    ...(scope.population ? [[txt('Population', true), txt(scope.population)]] : []),
    [txt('Filters applied', true), txt(scope.filters.length ? scope.filters.join('; ') : 'None (whole enterprise)')],
    ...(scope.notApplicable.length ? [[txt('Not applicable on this view (not applied)', true), txt(scope.notApplicable.join('; '))]] : []),
    [txt('Generated', true), txt(scope.generated)], [txt('Disclosure', true), txt(DISCLOSURE)], [txt('Result labels', true), txt(STATE_NOTE)], [null],
    [hdr('Sheet'), hdr('Contents')],
    ...tables.map((t, i) => { const d = t.description ?? t.note ?? t.title; return [txt(names[i]), txt(names[i] === t.title ? d : `${t.title}. ${d}`)]; }), [null],
    ...(definitions.length ? [[hdr('Term'), hdr('Definition')], ...definitions.map(([a, b]) => [txt(a), txt(b)])] : []),
  ];
  const sheets = [{ sheet: aboutName, data: about, columns: [{ width: 34 }, { width: 110 }] }];
  for (const [ti, t] of tables.entries()) {
    const data: XCell[][] = [[txt(t.title, true)], ...(t.note ? [[txt(t.note)]] : []), [null], t.columns.map((c) => hdr(c.label))];
    for (const r of t.rows) data.push(t.columns.map((c) => {
      const cell = r[c.key] ?? null; const f = fmtOf(c.fmt, cell); const v = f === 'text' ? null : cellValue(cell);
      if (v === null) { const s = cellText(cell); if (!s) return null;
        const band = c.key === 'band' ? XL_BAND[s] : undefined;   // UAT-023: same colors as the dashboard badges
        return band ? { value: s, type: String, fontWeight: 'bold' as const, ...band } : { value: s, type: String }; }
      return { value: toExcel(f, v), type: Number, format: f === 'count' && !Number.isInteger(v) ? '#,##0.0' : XL_FORMAT[f] };
    }));
    data.push([null], [txt(DISCLOSURE)]);
    sheets.push({ sheet: names[ti], data, columns: t.columns.map((c) => ({ width: c.width ?? (c.fmt === 'text' ? 34 : 16) })) });
  }
  return sheets;
}

export const fileName = (view: string) => `KPC_${view.replace(/[^A-Za-z0-9]+/g, '_').replace(/_+$/, '')}_v9.3.2.xlsx`;

/** Builds and downloads the workbook in the browser (no network). Bundled statically (about 20 KB gzipped) so the
 *  single-file desktop copy works without a second script file. */
export async function downloadWorkbook(scope: Scope, tables: ReportTable[], definitions: [string, string][]) {
  const blob: Blob = await (writeXlsxFile as any)(workbookSheets(scope, tables, definitions)).toBlob();
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName(scope.view);
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
