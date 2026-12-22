// Frozen Table 8 (Global_15pct_v1, v9.3-2026-12-17) turnover bands and problem-area policy.
// Thresholds are the author's illustrative policy, not industry benchmarks (Table 8 notes). Applied to unrounded rates.
export type Band = 'Low' | 'Medium' | 'High';
export type FunctionKey = 'cs' | 'it_ops' | 'it_applications' | 'sales' | 'corporate_core';

export const BAND_RULE = 'Low < 10%, Medium 10 to < 15%, High ≥ 15% (frozen Table 8, Global_15pct_v1)';
export const bandOf = (rate: number): Band => (rate >= 15 ? 'High' : rate >= 10 ? 'Medium' : 'Low');

const IT_OPS = new Set(['Technical Support', 'Infrastructure', 'Cybersecurity']);
/** Department -> Table 8 function category, per the frozen spec (v9.3.1, unchanged in v9.3.2) (DS3 Problem_Area_Flag definition). */
export function functionOf(bu: string, dept: string): FunctionKey {
  if (IT_OPS.has(dept)) return 'it_ops';
  if (bu === 'Customer Service') return 'cs';
  if (bu === 'IT') return 'it_applications';
  if (bu === 'Sales') return 'sales';
  return 'corporate_core';
}
export const POLICY_TEXT: Record<FunctionKey, string> = {
  cs: 'Customer Service: designated problem area when High',
  it_ops: 'IT operations (Technical Support, Infrastructure, Cybersecurity): designated problem area when High',
  it_applications: 'IT applications and software: potential concern (flagged as a problem area) when Medium or High',
  sales: 'Sales: designated problem area when High',
  corporate_core: 'Corporate functions and HR: never designated a problem area',
};
export function problemArea(fn: FunctionKey, band: Band): boolean {
  if (fn === 'corporate_core') return false;
  if (fn === 'it_applications') return band !== 'Low';
  return band === 'High';
}
/** One-sentence summary of the frozen Table 8 problem-area policy (display text only). */
export const POLICY_SUMMARY = 'Customer Service, IT operations (Technical Support, Infrastructure, Cybersecurity) and Sales when High; other IT (applications) when Medium or High; corporate functions never.';
