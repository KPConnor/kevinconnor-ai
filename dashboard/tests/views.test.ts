// Views 2-4 metrics vs Claude's pandas developer oracle (prep/oracle_views.py). Developer validation only;
// ChatGPT's frozen independent cases are the acceptance evidence.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTable } from '../src/engine/data';
import { evaluate, evaluateBy } from '../src/engine/metrics';
import { parseSurvey, evaluateSurvey } from '../src/engine/survey';

const load = (n: string) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url), 'utf8'));
const raw = load('hr'); const t = parseTable(raw); const ds4 = parseSurvey(load('survey_rows_ds4'), t, raw.build);
const fx = JSON.parse(readFileSync(new URL('./fixtures/expected_views.json', import.meta.url), 'utf8'));
const run = (m: string, f: any) => (m === 'SV-DS4-RR' ? evaluateSurvey(t, ds4, 'rr', null, f) : evaluate(t, m, f));

describe('views 2-4 metrics vs pandas oracle', () => {
  for (const c of fx.cases) it(`${c.id} ${c.metric} ${JSON.stringify(c.filters)}`, () => {
    const r = run(c.metric, c.filters);
    expect(r.state).toBe(c.expected_state);
    if (c.expected_value !== null) expect(Math.abs(r.value! - c.expected_value)).toBeLessThanOrEqual(Math.max(1e-9, Math.abs(c.expected_value) * 1e-12));
  });
});

describe('consistency rules', () => {
  it('D-T1: WF-TO filtered to voluntary equals T-VTO', () => {
    for (const f of [{}, { BU_Name: ['IT'] }, { Dept_Name: ['Escalations'], Gender: ['Female'] }])
      expect(evaluate(t, 'WF-TO', { ...f, Termination_Type: ['Vol'] }).value).toBeCloseTo(evaluate(t, 'T-VTO', f).value!, 12);
  });
  it('voluntary + involuntary rates sum to the turnover rate', () => {
    const f = { BU_Name: ['Sales'] };
    expect(evaluate(t, 'T-VTO', f).value! + evaluate(t, 'T-ITO', f).value!).toBeCloseTo(evaluate(t, 'WF-TO', f).value!, 10);
  });
  it('monthly separation counts sum to 6,092', () => {
    expect(evaluateBy(t, 'WF-SEP', {}, 'Term_Month').reduce((s, x) => s + x.result.value!, 0)).toBe(6092);
  });
  it('group shares sum to 100', () => {
    for (const [m, fld] of [['T-SEP-SHARE-Termination_Reason', 'Termination_Reason'], ['W-SHARE-Tenure_Band', 'Tenure_Band'], ['T-SEP-SHARE-Tenure_Band', 'Tenure_Band']])
      expect(evaluateBy(t, m, { BU_Name: ['IT'] }, fld).reduce((s, x) => s + (x.result.value ?? 0), 0)).toBeCloseTo(100, 9);
  });
  it('evaluateBy equals evaluate with the group as a filter', () => {
    for (const x of evaluateBy(t, 'T-VTO', { Gender: ['Female'] }, 'Last_Performance_Rating'))
      expect(x.result).toEqual(evaluate(t, 'T-VTO', { Gender: ['Female'], Last_Performance_Rating: [Number(x.group)] }));
  });
});
