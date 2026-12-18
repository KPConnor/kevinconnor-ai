// Disclosure-controlled survey lookup over pre-published aggregates (prep/build_survey.py).
// The browser never holds survey rows. A selection is answered only if its exact cell was published.
import type { Filters } from './filters';
import type { MetricResult } from './metrics';

export interface SurveyCell { org_level: string; org: string; attr: string | null; value: string | null; n: number; mean: Record<string, number>; }
export interface SurveyFile { measures: string[]; min_n: number; cells: SurveyCell[]; }

export const CONFIDENTIALITY_TITLE = 'Survey Confidentiality Protection';
export const CONFIDENTIALITY_MESSAGE =
  'Survey results for this selection are not displayed because of confidentiality safeguards designed to prevent direct or indirect identification of individual survey responses.\nWorkforce analytics remain available for your selected filters.';

const ORG_FIELDS: [string, string][] = [['Dept_Name', 'Department'], ['Division_Name', 'Division'], ['BU_Name', 'BU']];
/** Survey attributes published (one at a time). Map from workforce filter field to survey attr name. */
export const SURVEY_ATTRS = ['Level_Band', 'Last_Performance_Rating', 'Tenure_Band', 'Market_Position', 'Gender', 'Ethnic_Group',
  'Location', 'FT/PT', 'FLSA_Status', 'Hire_Source', 'Geo_Tier', 'Market_Demand'];
/** Workforce-only filters that have no meaning for a survey population (shown as not applicable, never silently dropped). */
export const SURVEY_INAPPLICABLE = ['Status', 'Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Job_Code',
  'Is_Manager', 'Is_Flagged_Manager', 'Reports_To_Flagged_Manager', 'Dept_ID'];

export class SurveyIndex {
  private byKey = new Map<string, SurveyCell>();
  constructor(public file: SurveyFile, private deptIdByName: (name: string) => string | null = (n) => n) {
    for (const c of file.cells) this.byKey.set(key(c.org_level, c.org, c.attr, c.value), c);
  }
  /** Resolve the current filter state into exactly one published cell, or a non-valid state. */
  lookup(measure: string, f: Filters, inapplicable: string[] = SURVEY_INAPPLICABLE): MetricResult {
    const id = `SV-${measure}`;
    const active = Object.entries(f).filter(([, v]) => v && v.length > 0);
    const bad = active.filter(([k]) => inapplicable.includes(k)).map(([k]) => k);
    if (bad.length) return { metric: id, state: 'not_applicable', value: null,
      message: `Survey results don't use: ${bad.join(', ')}. Clear those filters to see survey results.` };
    let level = 'Company', org = 'All';
    for (const [field, lvl] of ORG_FIELDS) {
      const sel = f[field];
      if (sel && sel.length) {
        if (sel.length > 1) return blocked(id);
        level = lvl; org = lvl === 'Department' ? (this.deptIdByName(String(sel[0])) ?? '?') : String(sel[0]);
        break;   // the deepest selected org level wins; parent selections are implied by the hierarchy
      }
    }
    const attrs = active.filter(([k]) => SURVEY_ATTRS.includes(k));
    if (attrs.length > 1 || (attrs.length === 1 && attrs[0][1].length > 1)) return blocked(id);
    const attr = attrs.length ? attrs[0][0] : null, value = attrs.length ? String(attrs[0][1][0]) : null;
    const c = this.byKey.get(key(level, org, attr, value));
    if (!c) return blocked(id);
    const v = c.mean[measure];
    if (v === undefined) return { metric: id, state: 'invalid', value: null, message: `Unknown survey measure ${measure}` };
    return { metric: id, state: 'valid', value: v, numerator: c.n };
  }
}
const key = (l: string, o: string, a: string | null, v: string | null) => `${l}|${o}|${a ?? ''}|${v ?? ''}`;
const blocked = (id: string): MetricResult => ({ metric: id, state: 'suppressed', value: null, message: CONFIDENTIALITY_MESSAGE });
