// Runs ChatGPT's independent expected-value cases (tests/fixtures/independent_cases.json) against the engine.
// Expected values are used exactly as supplied; this file never edits them. Writes evidence/independent_results.json.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseTable } from '../src/engine/data';
import { evaluate, METRICS } from '../src/engine/metrics';
import { parseSurvey, evaluateSurvey, type SurveyId, type SurveyMetric } from '../src/engine/survey';

const FIX = new URL('./fixtures/independent_cases.json', import.meta.url);
const FIX2 = new URL('./fixtures/independent_cases_views_2_4.json', import.meta.url); // ChatGPT, views 2-4 (v9.3.2)
const load = (n: string) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url), 'utf8'));

function run(hr: any, sv: Record<string, any>, metric: string, filters: any) {
  if (METRICS[metric] || /^(T-SEP-SHARE|W-SHARE)-/.test(metric)) return evaluate(hr, metric, filters);
  if (metric === 'SV-DS4-RR') return evaluateSurvey(hr, sv.DS4, 'rr', null, filters);
  const m = /^SV-(DS4|DS5|DS6)-(mean|n|lit_n|lit_pct)(?:-(.+))?$/.exec(metric);
  if (!m) return { metric, state: 'invalid', value: null, message: `Unknown metric id ${metric}` };
  return evaluateSurvey(hr, sv[m[1]], m[2] as SurveyMetric, m[3] ?? null, filters);
}

describe.skipIf(!existsSync(FIX))('independent expected values (ChatGPT)', () => {
  const raw = load('hr'); const hr = parseTable(raw);
  const sv = Object.fromEntries((['DS4', 'DS5', 'DS6'] as SurveyId[]).map((s) => [s, parseSurvey(load(`survey_rows_${s.toLowerCase()}`), hr, raw.build)]));
  const cases = [FIX, FIX2].filter((f) => existsSync(f)).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')).cases);
  const out: any[] = [];
  for (const c of cases) {
    it(`${c.id}: ${c.metric}`, () => {
      const r = run(hr, sv, c.metric, c.filters ?? {});
      const tol = c.tolerance ?? 0;
      const pass = c.expected_state ? r.state === c.expected_state && (c.expected_value == null || (r.value != null && Math.abs(r.value - c.expected_value) <= tol))
        : r.value != null && Math.abs(r.value - c.expected_value) <= tol;
      out.push({ id: c.id, metric: c.metric, filters: c.filters, expected_value: c.expected_value ?? null, expected_state: c.expected_state ?? null,
        actual_value: r.value, actual_state: r.state, tolerance: tol, result: pass ? 'PASS' : 'FAIL', message: r.message ?? null });
      writeFileSync(new URL('../../evidence/independent_results.json', import.meta.url), JSON.stringify(out, null, 1));
      expect(pass).toBe(true);
    });
  }
});
