// Executive Overview metrics and frozen Table 8 banding vs the pandas developer oracle (prep/oracle_overview.py).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTable } from '../src/engine/data';
import { evaluate, evaluateBy, METRICS } from '../src/engine/metrics';
import { bandOf, functionOf, problemArea } from '../src/engine/policy';

const t = parseTable(JSON.parse(readFileSync(new URL('../public/data/hr.json', import.meta.url), 'utf8')));
const fx = JSON.parse(readFileSync(new URL('./fixtures/expected_overview.json', import.meta.url), 'utf8'));

describe('overview metrics vs pandas oracle', () => {
  for (const c of fx.cases) it(c.name, () => {
    for (const [id, e] of Object.entries(c.expected) as [string, number | null][]) {
      const r = evaluate(t, id, c.filters);
      if (c.expected['WF-OBS'] === 0) { expect(r.state).toBe('no_data'); continue; }   // empty selection
      if (e === null) { expect(['undefined', 'no_data']).toContain(r.state); continue; }
      if (METRICS[id].unit === 'count' && Number.isInteger(e)) expect(r.value).toBe(e);
      else expect(Math.abs((r.value ?? NaN) - e)).toBeLessThan(1e-9);
    }
  });
});

describe('department turnover and frozen Table 8 flags (DS3)', () => {
  const by = new Map(evaluateBy(t, 'WF-TO', {}, 'Dept_Name').map((x) => [x.group, x.result]));
  it('covers all 54 departments', () => expect(by.size).toBe(54));
  for (const d of fx.departments) it(d.dept, () => {
    const r = by.get(d.dept)!;
    expect(Math.abs(r.value! - d.rate)).toBeLessThan(1e-9);
    expect(bandOf(r.value!)).toBe(d.band);
    expect(problemArea(functionOf(d.bu, d.dept), bandOf(r.value!))).toBe(d.problem);
  });
  it('evaluateBy equals evaluate per group', () => {
    for (const { group, result } of evaluateBy(t, 'WF-TO', { Gender: ['Female'] }, 'Dept_Name'))
      expect(result.value).toBe(evaluate(t, 'WF-TO', { Gender: ['Female'], Dept_Name: [group] }).value);
  });
  it('band boundaries use unrounded values', () => {
    expect(bandOf(9.9999)).toBe('Low'); expect(bandOf(10)).toBe('Medium'); expect(bandOf(14.9999)).toBe('Medium'); expect(bandOf(15)).toBe('High');
  });
  it('median compa-ratio is not calculable with no actives', () => {
    expect(evaluate(t, 'CP-CR-MED', { Job_Code: [200032], Location: ['Philadelphia'] }).state).toBe('undefined');
  });
});
