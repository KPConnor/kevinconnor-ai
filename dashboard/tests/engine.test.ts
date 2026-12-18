import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTable } from '../src/engine/data';
import { evaluate, METRICS } from '../src/engine/metrics';
import { SurveyIndex, CONFIDENTIALITY_MESSAGE } from '../src/engine/survey';

const t = parseTable(JSON.parse(readFileSync(new URL('../public/data/hr.json', import.meta.url), 'utf8')));
const exp = JSON.parse(readFileSync(new URL('./fixtures/expected_dev.json', import.meta.url), 'utf8')).cases;
const TOL = 1e-9; // calculated metrics: same formula, float tolerance only

describe('reconciliation vs pandas developer oracle (frozen CSVs)', () => {
  for (const c of exp) {
    it(c.name, () => {
      for (const id of Object.keys(METRICS)) {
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
    expect(evaluate(t, 'WF-HC', { Status: ['Terminated'] }).state).toBe('zero');
    expect(evaluate(t, 'MG-RPT', { Status: ['Terminated'] }).state).toBe('undefined');
  });
});

describe('survey lookup (published cells only)', () => {
  const file = {
    measures: ['Intent_to_Stay_12mo'], min_n: 5, cells: [
      { org_level: 'Company', org: 'All', attr: null, value: null, n: 100, mean: { Intent_to_Stay_12mo: 3.1 } },
      { org_level: 'BU', org: 'IT', attr: 'Gender', value: 'Female', n: 5, mean: { Intent_to_Stay_12mo: 2.9 } },
    ] };
  const s = new SurveyIndex(file);
  it('published cell -> valid with n', () => {
    expect(s.lookup('Intent_to_Stay_12mo', { BU_Name: ['IT'], Gender: ['Female'] })).toMatchObject({ state: 'valid', value: 2.9, numerator: 5 });
  });
  it('unpublished cell, two attributes, or multi-select -> suppressed with the approved message', () => {
    for (const f of [{ BU_Name: ['IT'], Gender: ['Male'] }, { BU_Name: ['IT'], Gender: ['Female'], Level_Band: ['L3'] },
      { BU_Name: ['IT', 'Sales'] }, { Gender: ['Female', 'Male'] }]) {
      const r = s.lookup('Intent_to_Stay_12mo', f);
      expect(r.state).toBe('suppressed'); expect(r.message).toBe(CONFIDENTIALITY_MESSAGE); expect(r.value).toBeNull();
    }
  });
  it('workforce-only filter -> not applicable, never silently ignored', () => {
    expect(s.lookup('Intent_to_Stay_12mo', { Termination_Reason: ['Pay'] }).state).toBe('not_applicable');
  });
});
