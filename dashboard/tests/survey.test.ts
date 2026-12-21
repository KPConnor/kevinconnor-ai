import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTable } from '../src/engine/data';
import { applyFilters } from '../src/engine/filters';
import { evaluate } from '../src/engine/metrics';
import { parseSurvey, evaluateSurvey, OnceNotice, INSUFFICIENT_MESSAGE, INSUFFICIENT_TITLE, formatSurveyMean, type SurveyId, type SurveyTable } from '../src/engine/survey';

const load = (n: string) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url), 'utf8'));
const rawHr = load('hr'); const hr = parseTable(rawHr);
const SV: Record<SurveyId, SurveyTable> = {
  DS4: parseSurvey(load('survey_rows_ds4'), hr, rawHr.build),
  DS5: parseSurvey(load('survey_rows_ds5'), hr, rawHr.build),
  DS6: parseSurvey(load('survey_rows_ds6'), hr, rawHr.build),
};
const exp = JSON.parse(readFileSync(new URL('./fixtures/expected_survey.json', import.meta.url), 'utf8')).cases;
const TOL = 1e-9;

describe('survey metrics vs pandas oracle (frozen CSVs joined by Employee_ID)', () => {
  for (const c of exp) {
    it(c.name, () => {
      const sv = SV[c.survey as SurveyId]; const e = c.expected;
      for (const m of sv.measures.filter((x) => e.state !== 'computed' || x in e.measures)) {
        const r = evaluateSurvey(hr, sv, 'mean', m, c.filters); const rn = evaluateSurvey(hr, sv, 'n', m, c.filters);
        if (e.state !== 'computed') { expect(r.state).toBe(e.state); expect(rn.state).toBe(e.state); continue; }
        const x = e.measures[m];
        expect(r.state).toBe(x.state); expect(rn.state).toBe(x.state);
        if (x.state === 'valid') { expect(rn.value).toBe(x.n); expect(r.denominator).toBe(x.n); expect(Math.abs(r.value! - x.mean)).toBeLessThan(TOL); }
        else { expect(r.value).toBeNull(); expect(r.message).toBe(INSUFFICIENT_MESSAGE); }
      }
      if (e.state === 'computed' && e.measures.LIT) {
        const x = e.measures.LIT; const ln = evaluateSurvey(hr, sv, 'lit_n', null, c.filters); const lp = evaluateSurvey(hr, sv, 'lit_pct', null, c.filters);
        expect(ln.state).toBe(x.state); expect(lp.state).toBe(x.state);
        if (x.state !== 'suppressed') { expect(ln.value).toBe(x.low); expect(lp.denominator).toBe(x.n); expect(Math.abs(lp.value! - x.pct)).toBeLessThan(TOL); }
      }
    });
  }
});

describe('reconciliation targets', () => {
  it('DS4 low intent to stay = 8,115 of 31,377 (enterprise)', () => {
    const r = evaluateSurvey(hr, SV.DS4, 'lit_n', null, {});
    expect(r).toMatchObject({ state: 'valid', value: 8115, denominator: 31377 });
  });
  it('respondent populations: DS4 31,377 / DS5 5,052 / DS6 1,601', () => {
    expect(evaluateSurvey(hr, SV.DS4, 'n', 'Engagement_Score', {}).value).toBe(31377);
    expect(evaluateSurvey(hr, SV.DS5, 'n', 'Role_Clarity', {}).value).toBe(5052);
    expect(evaluateSurvey(hr, SV.DS6, 'n', 'Recognition', {}).value).toBe(1601);
  });
  it('429 flagged managers unchanged: CS 228, IT 125, Sales 76', () => {
    expect(evaluate(hr, 'MG-FLAG', {}).value).toBe(429);
    for (const [bu, n] of [['Customer Service', 228], ['IT', 125], ['Sales', 76]] as const) expect(evaluate(hr, 'MG-FLAG', { BU_Name: [bu] }).value).toBe(n);
  });
});

describe('result states and applicability', () => {
  it('termination filters are not applicable to the annual survey, and say why', () => {
    const r = evaluateSurvey(hr, SV.DS4, 'mean', 'Engagement_Score', { Termination_Type: ['Vol'] });
    expect(r.state).toBe('not_applicable'); expect(r.message).toMatch(/Termination_Type/);
  });
  it('termination filters apply to new-hire and exit surveys (zero matches is no_data, not not_applicable)', () => {
    expect(evaluateSurvey(hr, SV.DS5, 'n', 'Role_Clarity', { Status: ['Terminated'] })).toMatchObject({ state: 'valid', value: 1010 });
    expect(evaluateSurvey(hr, SV.DS6, 'mean', 'Recognition', { Termination_Type: ['Inv'] }).state).toBe('no_data');
  });
  it('invalid filter values and unknown measures are invalid', () => {
    expect(evaluateSurvey(hr, SV.DS4, 'mean', 'Engagement_Score', { Gender: ['Martian'] }).state).toBe('invalid');
    expect(evaluateSurvey(hr, SV.DS4, 'mean', 'Nope', {}).state).toBe('invalid');
    expect(evaluateSurvey(hr, SV.DS6, 'lit_n', null, {}).state).toBe('invalid');   // DS6 has no intent-to-stay measure
  });
  it('suppression never leaks n or value', () => {
    const c = exp.find((x: any) => x.name === 'DS4 boundary n=4');
    for (const k of ['mean', 'n', 'lit_n', 'lit_pct'] as const) {
      const r = evaluateSurvey(hr, SV.DS4, k, 'Engagement_Score', c.filters);
      expect(r).toMatchObject({ state: 'suppressed', value: null }); expect(r.numerator).toBeUndefined(); expect(r.denominator).toBeUndefined();
    }
  });
  it('missing responses are excluded from the valid-response base; all-missing is not calculable', () => {
    const raw = { survey: 'DS6' as const, hr_build: 'x', measures: ['Recognition'], rows: 7,
      columns: { hr_row: { type: 'num', values: [0, 1, 2, 3, 4, 5, 6] }, Recognition: { type: 'num', values: [5, 4, null, 3, null, 2, 1] } } };
    const s = parseSurvey(raw, hr, 'x');
    expect(evaluateSurvey(hr, s, 'mean', 'Recognition', {})).toMatchObject({ state: 'valid', value: 3, denominator: 5 });
    const allMissing = parseSurvey({ ...raw, columns: { ...raw.columns, Recognition: { type: 'num', values: Array(7).fill(null) } } }, hr, 'x');
    expect(evaluateSurvey(hr, allMissing, 'mean', 'Recognition', {}).state).toBe('undefined');
    const four = parseSurvey({ ...raw, columns: { ...raw.columns, Recognition: { type: 'num', values: [5, 4, null, 3, null, 2, null] } } }, hr, 'x');
    expect(evaluateSurvey(hr, four, 'mean', 'Recognition', {}).state).toBe('suppressed');   // 4 valid of 7 matched
  });
  it('a survey file from another build is refused', () => {
    expect(() => parseSurvey({ ...load('survey_rows_ds6'), hr_build: 'other' }, hr, rawHr.build)).toThrow(/build/);
  });
});

describe('manager analytics: own attributes vs team attributes', () => {
  it('MG-FLAG filters the manager rows; MG-RPT filters the team rows (different populations)', () => {
    const f = { Level_Band: [5] };
    const flagged = evaluate(hr, 'MG-FLAG', f).value!;     // flagged managers who are themselves L5
    const share = evaluate(hr, 'MG-RPT', f);               // L5 employees whose manager is flagged
    expect(flagged).toBeLessThanOrEqual(429); expect(share.denominator).toBe(evaluate(hr, 'WF-HC', f).value);
  });
  it('flag is fixed: filtering never changes who is flagged', () => {
    const all = applyFilters(hr, { Is_Flagged_Manager: ['Yes'] }); let n = 0; for (const v of all) n += v; expect(n).toBe(429);
  });
});

describe('cross-metric consistency', () => {
  it('for the same filters, DS4 respondents never exceed active headcount', () => {
    for (const c of exp.filter((x: any) => x.survey === 'DS4' && x.expected.state === 'computed')) {
      const n = evaluateSurvey(hr, SV.DS4, 'n', 'Engagement_Score', c.filters); const hc = evaluate(hr, 'WF-HC', c.filters);
      if (n.state === 'valid') expect(n.value!).toBeLessThanOrEqual(hc.value!);
    }
  });
  it('shared workforce mask gives identical results to per-metric filtering', () => {
    const f = { BU_Name: ['IT'], Last_Performance_Rating: [4, 5] }; const m = applyFilters(hr, f);
    expect(evaluateSurvey(hr, SV.DS4, 'mean', 'Intent_to_Stay_12mo', f, m)).toEqual(evaluateSurvey(hr, SV.DS4, 'mean', 'Intent_to_Stay_12mo', f));
  });
});

describe('display behavior', () => {
  it('approved wording', () => {
    expect(INSUFFICIENT_TITLE).toBe('Insufficient Survey Respondents');
    expect(INSUFFICIENT_MESSAGE).toBe('Survey results are displayed only for groups of five or more respondents.\nWorkforce analytics remain available for your selected filters.');
  });
  it('means display to one decimal', () => { expect(formatSurveyMean(2.249)).toBe('2.2'); expect(formatSurveyMean(3.05)).toBe('3.0'); });
  it('pop-up shows once per page load, then never again', () => {
    const o = new OnceNotice();
    expect(o.shouldShow(false)).toBe(false); expect(o.shouldShow(true)).toBe(true);
    expect(o.shouldShow(true)).toBe(false); expect(o.shouldShow(false)).toBe(false); expect(o.shouldShow(true)).toBe(false);
  });
});
