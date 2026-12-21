// Concentration finding rules (D-3, approved 2026-12-21). Real-data expectations computed with pandas from the frozen CSVs;
// edge cases on small hand-built tables.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTable } from '../src/engine/data';
import { concentration } from '../src/engine/findings';

const t = parseTable(JSON.parse(readFileSync(new URL('../public/data/hr.json', import.meta.url), 'utf8')));

/** Tiny table: depts given as [name, startAndActive, startAndLeft, notStartLeft]. */
function mini(depts: [string, number, number, number][]) {
  const dict = depts.map((d) => d[0]); const st: number[] = [], fs: number[] = [], dp: number[] = [];
  depts.forEach(([, a, l, n], k) => {
    for (let i = 0; i < a; i++) { st.push(0); fs.push(1); dp.push(k); }
    for (let i = 0; i < l; i++) { st.push(1); fs.push(1); dp.push(k); }
    for (let i = 0; i < n; i++) { st.push(1); fs.push(0); dp.push(k); }
  });
  return parseTable({ rows: st.length, columns: {
    Status: { type: 'cat', dict: ['Active', 'Terminated'], values: st }, FY_Start_HC: { type: 'bool', values: fs },
    Dept_Name: { type: 'cat', dict, values: dp } } });
}

describe('concentration on the frozen data', () => {
  it('enterprise: 54 departments -> top 6 vs rest', () => {
    const c = concentration(t, {}); expect(c.kind).toBe('top6');
    expect(c.text).toContain('of 54 account for 61.7% of FY26 separations (3,756 of 6,092)');
    expect(c.text).toContain('19.0%, against 7.9% for the other 48');
  });
  it('BU IT: 9 departments -> top 6 vs rest', () => {
    const c = concentration(t, { BU_Name: ['IT'] }); expect(c.kind).toBe('top6');
    expect(c.text).toContain('of 9 account for 95.5% of FY26 separations (1,461 of 1,530) from 90.4% of average headcount (10,670.5 of 11,810)');
  });
  it('Contact Operations: 4 departments -> highest one', () => {
    const c = concentration(t, { Division_Name: ['Contact Operations'] }); expect(c.kind).toBe('top1');
    expect(c.text).toContain('Of 4 departments in this selection, Escalations has the highest turnover rate (25.7%)');
    expect(c.text).toContain('17.2% of the selection\'s FY26 separations (324 of 1,884) and 13.5% of its average headcount (1,262 of 9,375)');
  });
  it('one department -> rate vs enterprise', () => {
    const c = concentration(t, { Dept_Name: ['Escalations'] }); expect(c.kind).toBe('single');
    expect(c.text).toContain('Escalations is the only department in this selection. Its turnover rate is 25.7% (324 separations from 1,262 average headcount), against 12.3% for the enterprise.');
  });
  it('no matching people -> no finding', () => {
    const c = concentration(t, { Dept_Name: ['Engineering'], Gender: ['Female'], Last_Performance_Rating: [5], Level_Band: [6] });
    expect(c.kind).toBe('none'); expect(c.text).toContain('no selection-specific concentration finding');
  });
});

describe('concentration edge cases (hand-built tables)', () => {
  it('tie at the top among 2-6 departments names all tied departments', () => {
    const c = concentration(mini([['A', 8, 2, 0], ['B', 8, 2, 0], ['C', 9, 1, 0]]), {});
    expect(c.kind).toBe('top1'); expect(c.text).toContain('A and B (tied) share the highest turnover rate');
    expect(c.text).toContain('Together they account for 80.0%');
  });
  it('tie at the 6th/7th cut-off is stated', () => {
    const d: [string, number, number, number][] = [['A', 5, 5, 0], ['B', 6, 4, 0], ['C', 7, 3, 0], ['D', 7, 3, 0], ['E', 8, 2, 0], ['F', 9, 1, 0], ['G', 9, 1, 0], ['H', 10, 0, 0]];
    const c = concentration(mini(d), {}); expect(c.kind).toBe('top6');
    expect(c.text).toContain('F and G tie at 10.5%; the tie at the cut-off is broken alphabetically');
  });
  it('no separations -> says so, no concentration claim', () => {
    const c = concentration(mini([['A', 5, 0, 0], ['B', 4, 0, 0]]), {});
    expect(c.kind).toBe('no_separations'); expect(c.text).toContain('None of the 2 departments');
  });
  it('zero-denominator departments are excluded and counted', () => {
    // Z: one person hired during FY26 who left: beginning 0, ending 0 -> average headcount 0
    const c = concentration(mini([['A', 8, 2, 0], ['B', 9, 1, 0], ['Z', 0, 0, 1]]), {});
    expect(c.text).toContain('Of 2 departments'); expect(c.text).toContain('1 department with no average headcount is excluded');
  });
});
