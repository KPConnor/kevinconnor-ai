// Columnar workforce table loaded from public/data/hr.json (built by prep/build_hr.py).
export type Column =
  | { type: 'cat'; dict: string[]; values: Int32Array }   // -1 = missing
  | { type: 'num'; values: Float64Array }                  // NaN = missing
  | { type: 'bool'; values: Uint8Array };

export interface Table { rows: number; columns: Record<string, Column>; }

interface RawCol { type: 'cat' | 'num' | 'bool'; dict?: string[]; values: (number | null)[] }

export function parseTable(raw: { rows: number; columns: Record<string, RawCol> }): Table {
  const columns: Record<string, Column> = {};
  for (const [name, c] of Object.entries(raw.columns)) {
    if (c.type === 'cat') columns[name] = { type: 'cat', dict: c.dict!, values: Int32Array.from(c.values as number[]) };
    else if (c.type === 'num') columns[name] = { type: 'num', values: Float64Array.from(c.values, (v) => (v === null ? NaN : v)) };
    else columns[name] = { type: 'bool', values: Uint8Array.from(c.values as number[]) };
  }
  return { rows: raw.rows, columns };
}

/** Value of a row as a string label (categorical/bool) or number. */
export function cell(t: Table, col: string, i: number): string | number | null {
  const c = t.columns[col];
  if (!c) throw new Error(`Unknown field ${col}`);
  if (c.type === 'cat') return c.values[i] < 0 ? null : c.dict[c.values[i]];
  if (c.type === 'bool') return c.values[i] ? 'Yes' : 'No';
  return Number.isNaN(c.values[i]) ? null : c.values[i];
}
