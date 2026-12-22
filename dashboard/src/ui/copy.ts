// User-facing wording in one place (UAT remediation, 2026-12-22). Business language first; technical traceability lives in
// the Methodology panel and DASHBOARD_SPEC.md. Text only: no figures and no calculation logic here.

/** The company's turnover classification (frozen Table 8 bands). */
export const BAND_TEXT = 'High: 15% or more · Medium: 10% to under 15% · Low: under 10%';
export const BAND_EXPLAIN = `Turnover classification under KPC's turnover policy (${BAND_TEXT}), applied to the unrounded rate. The thresholds are the company's own illustrative policy, not industry benchmarks (specification Table 8).`;
export const PROBLEM_AREA_EXPLAIN = 'A designated problem area is a department where turnover is high for its type of work: Customer Service, IT operations (Technical Support, Infrastructure, Cybersecurity) and Sales when High; other IT (applications and software) when Medium or High. Corporate and HR departments are never designated.';

export const LAST_RECORDED = 'Employee attributes are the last recorded value: at exit for leavers, and at 30 Jun 2026 for active employees.';

/** Survey scales: integers 1 to 5 (likelihood to recommend 0 to 10). UAT-021 (owner, 2026-12-22): the interpretive labels
 *  below are the owner-approved convention for reading this synthetic survey, not the original question response anchors. */
export const SCALE_LABELS = '1 Very unfavorable · 2 Unfavorable · 3 Neutral · 4 Favorable · 5 Very favorable';
export const SCALE_1_5 = `Scores use a 1 to 5 scale: ${SCALE_LABELS}. These labels are KPC's interpretive convention for this synthetic survey, not the wording of the original response options.`;
export const SCALE_SHORT = 'Average score on a 1 to 5 scale (1 very unfavorable, 3 neutral, 5 very favorable).';
export const SCALE_0_10 = 'Likelihood to recommend KPC as a place to work uses its own 0 to 10 scale (0 least likely, 10 most likely) and is never averaged with the 1 to 5 scores.';
export const SURVEY_THRESHOLD = 'Survey results are shown only for groups of five or more respondents, as is common enterprise HR practice.';

export const MANAGER_SCREEN = 'A manager is identified for review when their team has both high turnover and low stated intent to stay: team turnover above 20% and an average intent to stay score below 2.8 on the 1 to 5 scale. Eligibility: the manager is active, had at least 5 direct reports during FY26, and has at least 5 team members who answered the annual survey.';
export const MANAGER_CAVEAT = 'Identification is a prompt for review. It is not an assessment of the manager’s performance and does not show what caused the turnover. The 429 managers form a fixed list: filters select from it but never rerun the criteria.';

/** Glossary: business definition first, then the calculation. Used in information buttons and the Excel About sheet. */
export const DEF: Record<string, string> = {
  beginningHc: 'Beginning headcount: people employed on 1 Jul 2025.',
  endingHc: 'Ending headcount: active employees on 30 Jun 2026.',
  averageHc: 'Average headcount: (beginning headcount + ending headcount) ÷ 2. The denominator for every turnover rate.',
  observed: 'People observed in FY26: everyone employed at any point in FY26 (active employees at year end plus everyone who left during the year).',
  separations: 'Separations: employees who left KPC during FY26, voluntarily or involuntarily.',
  turnover: 'Turnover rate: separations during FY26 ÷ average headcount × 100.',
  voluntary: 'Voluntary turnover rate: employees who voluntarily left ÷ average headcount × 100. Not applicable when the termination type filter excludes voluntary exits.',
  involuntary: 'Involuntary turnover rate: employees whose employment KPC ended ÷ average headcount × 100. Not applicable when the termination type filter excludes involuntary exits.',
  regrettable: 'Regrettable turnover rate: regrettable voluntary exits ÷ average headcount × 100. An exit is regrettable when the employee left voluntarily (not retirement) and was rated 4 or 5, or rated 3 in a high-demand job.',
  regrettableShare: 'Regrettable percentage of voluntary exits: regrettable voluntary exits ÷ all voluntary exits × 100. Involuntary exits are excluded.',
  fyHire: 'First-year exit rate: employees hired during FY26 (on or after 1 Jul 2025) who left by 30 Jun 2026 ÷ all FY26 hires × 100.',
  rehire: 'Rehire eligibility: employees are not eligible for rehire if rated 1 or 2, or involuntarily terminated for attendance, misconduct or performance. By default, the metric shows the percentage of departing employees not eligible for rehire. When a rehire eligibility filter is applied, it shows the percentage with the selected eligibility status.',
  sepShare: 'Percentage of separations: leavers in a group ÷ all leavers in the selection. It describes who left, not how likely each group is to leave.',
  composition: 'Workforce composition: active employees in a group ÷ all active employees in the selection.',
  lowIntent: 'Low stated intent to stay: annual survey respondents who scored intent to stay over the next 12 months as 1 or 2 (very unfavorable or unfavorable), as a percentage of respondents who answered. Stated intent indicates where to follow up; it does not predict who will leave.',
  engagement: 'Employee engagement score: the average annual survey engagement score on the 1 to 5 scale.',
  participation: 'Annual survey participation: annual survey respondents ÷ active employees in the selection. It is a response rate, so the five-respondent minimum does not apply.',
  surveyMean: 'Survey scores: the average of the answers given (blank answers are left out), shown to one decimal place and calculated unrounded.',
  flagged: `Managers identified for review: ${MANAGER_SCREEN} ${MANAGER_CAVEAT}`,
  reporting: 'Employees reporting to a manager identified for review: active employees whose manager is on the list, as a percentage of all active employees in the selection.',
  flaggedShare: 'Percentage of people managers identified for review: managers identified ÷ all active people managers in the selection, based on the managers’ own attributes. The denominator includes managers whose teams are too small to be eligible.',
  compa: 'Compa-ratio: an employee’s FTE-equivalent salary ÷ the market midpoint (P50) for their job. 1.00 means paid at the market midpoint.',
  fte: 'FTE-equivalent salary: base salary restated as if the role were full time, so part-time and full-time pay can be compared.',
  p50: 'Market P50: the location-adjusted market midpoint for the job. The market figures are illustrative, not survey data.',
  belowP50: 'Paid below market P50: active employees whose FTE-equivalent salary is below the market midpoint for their job. This does not, by itself, indicate underpayment: employees new to a role are often paid below the midpoint by design.',
  increase: 'Last annual increase: the average merit increase from the March 2026 cycle, in percent. Increases are differentiated by performance rating by design, so ratings 1 and 2 receive little or none.',
  band: `Turnover classification: ${BAND_EXPLAIN}`,
  problemArea: `Designated problem area: ${PROBLEM_AREA_EXPLAIN}`,
  attributes: LAST_RECORDED,
  scale15: SCALE_1_5,
  scale010: SCALE_0_10,
  threshold: `${SURVEY_THRESHOLD} In this synthetic demonstration the rule is a display convention, not protection of the records.`,
};

export const DS_NAME = { DS4: 'Annual engagement survey', DS5: 'New hire survey', DS6: 'Exit survey' } as const;
export const DS_POP = {
  DS4: 'Respondents are active employees at 30 Jun 2026.',
  DS5: 'Respondents are employees hired in the year who answered 30 to 90 days after starting, including some who later left.',
  DS6: 'Respondents are employees who left voluntarily and answered at exit. Their attributes are as at exit.',
} as const;
