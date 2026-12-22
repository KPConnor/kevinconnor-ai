// Survey metrics computed from synthetic survey score rows (OD-09, 2026-12-21).
// Each survey row carries hr_row (its workforce row) and integer scores. Workforce filters are applied once to the
// workforce table; a respondent is selected when its workforce row is selected. The retired precomputed lattice
// (survey_ds*.json + lookup) is kept in evidence/survey_lattice_retired/ and git history.
import { parseTable, type Table } from './data';
import { applyFilters, FilterError, type Filters } from './filters';
import type { MetricResult } from './metrics';

/** Representative enterprise display threshold. Presentation behavior only: the synthetic rows are public. */
export const MIN_RESPONDENTS = 5;
export const INSUFFICIENT_TITLE = 'Insufficient Survey Respondents';
export const INSUFFICIENT_MESSAGE =
  'Survey results are displayed only for groups of five or more respondents.\nWorkforce analytics remain available for your selected filters.';

export type SurveyId = 'DS4' | 'DS5' | 'DS6';
const TERMINATION_FIELDS = ['Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Eligible_for_Rehire', 'Term_Month'];

export interface SurveyDef {
  id: SurveyId; name: string; population: string;
  /** Filters with no analytical meaning for this survey's population -> not_applicable (never silently ignored). */
  inapplicable: string[];
  /** Measure used for the Low Intent to Stay metrics, if the survey has one. */
  intentMeasure?: string;
  scale: (measure: string) => [number, number];
}
export const SURVEYS: Record<SurveyId, SurveyDef> = {
  DS4: { id: 'DS4', name: 'Annual engagement survey (FY26)', population: 'Active employees who responded to the annual survey (DS4). All 31,377 are FY-end actives.',
    inapplicable: TERMINATION_FIELDS, intentMeasure: 'Intent_to_Stay_12mo', scale: () => [1, 5] },
  DS5: { id: 'DS5', name: 'New hire survey', population: 'New hires who responded (DS5): 4,042 still active, 1,010 later left. Termination filters select the later leavers.',
    inapplicable: [], intentMeasure: 'First_Year_Intent_to_Stay', scale: () => [1, 5] },
  DS6: { id: 'DS6', name: 'Exit survey', population: 'Voluntary leavers who responded (DS6). Attributes are as recorded at exit.',
    inapplicable: [], scale: (m) => (m === 'Likelihood_to_Recommend_Company' ? [0, 10] : [1, 5]) },
};

export interface SurveyTable { id: SurveyId; measures: string[]; table: Table; hrRow: Int32Array; }

/** Parses a survey_rows_*.json file. Refuses a file from a different hr.json build (row order would not match). */
export interface RawSurvey { survey: SurveyId; hr_build: string; measures: string[]; rows: number; columns: Record<string, any> }
export function parseSurvey(raw: RawSurvey, hr: Table, hrBuild: string): SurveyTable {
  if (raw.hr_build !== hrBuild) throw new Error(`Survey ${raw.survey} is from build ${raw.hr_build}, workforce table is ${hrBuild}`);
  const table = parseTable(raw);
  const r = table.columns['hr_row'].values as Float64Array;
  const hrRow = new Int32Array(r.length);
  for (let i = 0; i < r.length; i++) {
    if (!Number.isInteger(r[i]) || r[i] < 0 || r[i] >= hr.rows) throw new Error(`Survey ${raw.survey} row ${i}: bad hr_row ${r[i]}`);
    hrRow[i] = r[i];
  }
  return { id: raw.survey, measures: raw.measures, table, hrRow };
}

export type SurveyMetric = 'mean' | 'n' | 'lit_n' | 'lit_pct' | 'rr';

/** Survey metric over the selected population. hrMask may be passed to reuse one workforce filter pass. */
export function evaluateSurvey(hr: Table, sv: SurveyTable, metric: SurveyMetric, measure: string | null,
  filters: Filters, hrMask?: Uint8Array): MetricResult {
  const def = SURVEYS[sv.id];
  if (metric === 'rr') return participation(hr, sv, filters, hrMask);
  const m = metric === 'lit_n' || metric === 'lit_pct' ? def.intentMeasure ?? null : measure;
  const id = `SV-${sv.id}-${metric}${m ? '-' + m : ''}`;
  if (!m || !sv.measures.includes(m)) return { metric: id, state: 'invalid', value: null, message: `No ${metric} measure ${measure ?? ''} in ${sv.id}` };
  const bad = Object.entries(filters).filter(([k, v]) => v && v.length && def.inapplicable.includes(k)).map(([k]) => k);
  if (bad.length) return { metric: id, state: 'not_applicable', value: null,
    message: `${def.name} results don't use: ${bad.join(', ')}. ${def.population}` };
  let mask = hrMask;
  if (!mask) {
    try { mask = applyFilters(hr, filters); }
    catch (e) { if (e instanceof FilterError) return { metric: id, state: 'invalid', value: null, message: e.message }; throw e; }
  }
  const vals = sv.table.columns[m].values as Float64Array;
  let matched = 0, n = 0, sum = 0, low = 0;
  for (let i = 0; i < sv.hrRow.length; i++) {
    if (!mask[sv.hrRow[i]]) continue;
    matched++;
    const v = vals[i]; if (Number.isNaN(v)) continue;     // missing response: excluded from the valid-response base
    n++; sum += v; if (v <= 2) low++;
  }
  if (matched === 0) return { metric: id, state: 'no_data', value: null, message: 'No matching respondents.' };
  if (n === 0) return { metric: id, state: 'undefined', value: null, message: 'Not calculable: no valid responses to this measure.' };
  if (n < MIN_RESPONDENTS) return { metric: id, state: 'suppressed', value: null, message: INSUFFICIENT_MESSAGE };
  if (metric === 'mean') return { metric: id, state: 'valid', value: sum / n, numerator: sum, denominator: n };
  if (metric === 'n') return { metric: id, state: 'valid', value: n };
  if (metric === 'lit_n') return { metric: id, state: low === 0 ? 'zero' : 'valid', value: low, denominator: n };
  return { metric: id, state: low === 0 ? 'zero' : 'valid', value: (100 * low) / n, numerator: low, denominator: n };
}

/** Survey means are displayed to one decimal place (OD-09). Calculations use unrounded values. */
export const formatSurveyMean = (v: number) => v.toFixed(1);

/** Once-only notice. Scope: one page load (in memory). The pop-up shows the first time any survey result on the page
 *  is suppressed; after dismissal only inline indicators show. A full reload resets it. */
export class OnceNotice {
  private shown = false;
  /** Returns true if the pop-up should open now. */
  shouldShow(anySuppressed: boolean): boolean { if (!anySuppressed || this.shown) return false; this.shown = true; return true; }
}

/** SV-DS4-RR: annual-survey participation = DS4 respondents / active headcount in the selection (x 100).
 *  Not a score, so no respondent threshold. Termination filters -> not_applicable (DS4 is actives only). */
function participation(hr: Table, sv: SurveyTable, filters: Filters, hrMask?: Uint8Array): MetricResult {
  const id = `SV-${sv.id}-RR`; const def = SURVEYS[sv.id];
  if (sv.id !== 'DS4') return { metric: id, state: 'invalid', value: null, message: 'Participation is defined for the annual survey (DS4) only.' };
  const bad = Object.entries(filters).filter(([k, v]) => v && v.length && def.inapplicable.includes(k)).map(([k]) => k);
  if (bad.length) return { metric: id, state: 'not_applicable', value: null, message: `${def.name} results don't use: ${bad.join(', ')}. ${def.population}` };
  let mask = hrMask;
  if (!mask) {
    try { mask = applyFilters(hr, filters); }
    catch (e) { if (e instanceof FilterError) return { metric: id, state: 'invalid', value: null, message: e.message }; throw e; }
  }
  const st = hr.columns.Status; if (st.type !== 'cat') throw new Error('schema'); const A = st.dict.indexOf('Active');
  let any = false, act = 0, resp = 0;
  for (let i = 0; i < hr.rows; i++) if (mask[i]) { any = true; if (st.values[i] === A) act++; }
  for (let i = 0; i < sv.hrRow.length; i++) if (mask[sv.hrRow[i]]) resp++;
  if (!any) return { metric: id, state: 'no_data', value: null, message: 'No employees match the selected filters.' };
  if (act === 0) return { metric: id, state: 'undefined', value: null, numerator: resp, denominator: 0, message: 'Not calculable: no active employees in the selection.' };
  return { metric: id, state: resp === 0 ? 'zero' : 'valid', value: (100 * resp) / act, numerator: resp, denominator: act };
}
