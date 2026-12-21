import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTable } from '../src/engine/data';
import { evaluate, METRICS } from '../src/engine/metrics';

const t = parseTable(JSON.parse(readFileSync(new URL('../public/data/hr.json', import.meta.url), 'utf8')));
const exp = JSON.parse(readFileSync(new URL('./fixtures/expected_dev.json', import.meta.url), 'utf8')).cases;
const TOL = 1e-9; // calculated metrics: same formula, float tolerance only

describe('reconciliation vs pandas developer oracle (frozen CSVs)', () => {
  for (const c of exp) {
    it(c.name, () => {
      // metrics this oracle covers (the 6 original ones; overview metrics are in overview.test.ts)
      for (const id of ['WF-HC', 'WF-SEP', 'WF-TO', 'WF-REG', 'MG-FLAG', 'MG-RPT']) {
        const r = evaluate(t, id, c.filters);
        if (c.expected === null || c.rows === 0) { expect(r.state).toBe('no_data'); continue; }
        const e = c.expected[id];
        if (e === null) { expect(['undefined', 'no_data']).toContain(r.state); continue; }
        if (METRICS[id].unit === 'count') expect(r.value).toBe(e);
        else expect(Math.abs((r.value ?? NaN) - e)).toBeLessThan(TOL);
      }
    });
  }
});

describe('approved baselines', () => {
  it('company turnover 12.3%, 429 flagged managers by BU 228/125/76', () => {
    expect(evaluate(t, 'WF-TO', {}).value!.toFixed(1)).toBe('12.3');
    expect(evaluate(t, 'MG-FLAG', {}).value).toBe(429);
    expect(evaluate(t, 'MG-FLAG', { BU_Name: ['Customer Service'] }).value).toBe(228);
    expect(evaluate(t, 'MG-FLAG', { BU_Name: ['IT'] }).value).toBe(125);
    expect(evaluate(t, 'MG-FLAG', { BU_Name: ['Sales'] }).value).toBe(76);
  });
  it('regrettable = 59% of voluntary exits', () => {
    expect(Math.round(evaluate(t, 'WF-REG', {}).value!)).toBe(59);
  });
});

describe('result states', () => {
  it('invalid filter field and value', () => {
    expect(evaluate(t, 'WF-HC', { Nope: ['x'] }).state).toBe('invalid');
    expect(evaluate(t, 'WF-HC', { Gender: ['Martian'] }).state).toBe('invalid');
    expect(evaluate(t, 'NOPE', {}).state).toBe('invalid');
  });
  it('zero vs undefined: terminated-only population has 0 active headcount and an undefined reporting share', () => {
    // a leavers-only population (job 200032 in Philadelphia: 3 people, all separated); Status itself is not a workforce filter (D-T1c)
    const leaversOnly = { Job_Code: [200032], Location: ['Philadelphia'] };
    expect(evaluate(t, 'WF-HC', leaversOnly).state).toBe('zero');
    expect(evaluate(t, 'MG-RPT', leaversOnly).state).toBe('undefined');
    expect(evaluate(t, 'WF-HC', { Status: ['Terminated'] }).state).toBe('not_applicable');
  });
});
