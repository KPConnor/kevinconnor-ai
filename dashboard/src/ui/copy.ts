// User-facing wording in one place (UAT remediation, 2026-12-22). Business language first; technical traceability lives in
// the Methodology panel and DASHBOARD_SPEC.md. Text only: no figures and no calculation logic here.

/** The company's turnover classification (frozen Table 8 bands). */
export const BAND_TEXT = 'High: 15% or more · Medium: 10% to under 15% · Low: under 10%';
export const BAND_EXPLAIN = `Turnover classification under KPC's turnover policy (${BAND_TEXT}), applied to the unrounded rate. The thresholds are the company's own illustrative policy, not industry benchmarks (specification Table 8).`;
export const PROBLEM_AREA_EXPLAIN = 'A designated problem area is a department where turnover is high for its type of work: Customer Service, IT operations (Technical Support, Infrastructure, Cybersecurity) and Sales when High; other IT (applications and software) when Medium or High. Corporate and HR departments are never designated.';

export const LAST_RECORDED = 'Employee attributes are the last recorded value: at exit for leavers, and at 30 Jun 2026 for active employees.';

/** Survey scales, as defined in the survey specification: integers 1 to 5 (likelihood to recommend 0 to 10), higher =
 *  more favourable. The specification defines no verbal labels for the scale points, so none are shown. */
export const SCALE_1_5 = 'Each item is scored on a 1 to 5 scale, where 1 is the least favourable response and 5 the most favourable. The survey specification defines the scale by its numbers only, without word labels for each point.';
export const SCALE_0_10 = 'Likelihood to recommend KPC as a place to work is scored 0 to 10, where 0 is least likely and 10 most likely. It is never averaged with the 1 to 5 items.';
export const SURVEY_THRESHOLD = 'Survey results are shown only for groups of five or more respondents, as in enterprise HR practice.';

export const MANAGER_SCREEN = 'A manager is flagged for review when their team shows both high turnover and low stated intent to stay: team turnover above 20% and an average intent-to-stay score below 2.8 (1 to 5 scale). To be eligible, the manager must be active, have had at least 5 direct reports during FY26, and have at least 5 team members who answered the annual survey.';
export const MANAGER_CAVEAT = 'A flag is a prompt for review, not an assessment of the manager’s performance and not evidence of what caused the turnover. The 429 flagged managers are a fixed list: filters select from it but never re-run the test.';

/** Glossary: business definition first, then the calculation. Used in information buttons and the Excel About sheet. */
export const DEF: Record<string, string> = {
  beginningHc: 'Beginning headcount: people employed on 1 Jul 2025 (everyone hired before that date who was still employed then).',
  endingHc: 'Ending headcount: active employees on 30 Jun 2026.',
  averageHc: 'Average headcount: (beginning headcount + ending headcount) ÷ 2. The denominator for all turnover rates.',
  observed: 'People observed in FY26: everyone who was an active employee at any point in FY26 (active employees at year end plus everyone who left during the year).',
  separations: 'Separations: employees who left KPC during FY26, voluntarily or involuntarily.',
  turnover: 'Turnover rate: separations during FY26 ÷ average headcount × 100.',
  voluntary: 'Voluntary turnover: employees who chose to leave (for example for a new opportunity, compensation, their manager or retirement) ÷ average headcount × 100.',
  involuntary: 'Involuntary turnover: employees KPC separated (for performance, attendance, misconduct or job elimination) ÷ average headcount × 100.',
  regrettable: 'Regrettable turnover: voluntary leavers KPC would have wanted to keep (rated 4 or 5, or rated 3 in a high-demand job; retirements excluded) ÷ average headcount × 100.',
  regrettableShare: 'Regrettable voluntary exits: the share of voluntary leavers who were regrettable. Involuntary exits are excluded from both parts.',
  fyHire: 'First-year exit rate: employees hired during FY26 (on or after 1 Jul 2025) who left by 30 Jun 2026 ÷ all FY26 hires.',
  rehire: 'Not eligible for rehire: leavers rated 1 or 2, or separated involuntarily for attendance, misconduct or performance, as a share of all leavers.',
  sepShare: 'Share of separations: leavers in a group ÷ all leavers in the selection. It describes who left, not how likely each group is to leave.',
  composition: 'Workforce composition: active employees in a group ÷ all active employees in the selection.',
  lowIntent: 'Low stated intent to stay: annual-survey respondents who answered 1 or 2 (the two least favourable points) on intent to stay over the next 12 months, as a count and as a share of respondents who answered. Stated intent is a signal for follow-up, not a prediction of who will leave.',
  engagement: 'Employee engagement: the average annual-survey engagement score, on a 1 to 5 scale where 5 is most favourable.',
  participation: 'Annual-survey participation: annual-survey respondents ÷ active employees in the selection. It is a response rate, so no respondent minimum applies.',
  surveyMean: 'Survey averages: the mean of the answers given (blank answers are left out), shown to one decimal and calculated unrounded.',
  flagged: `Managers flagged for review: ${MANAGER_SCREEN} ${MANAGER_CAVEAT}`,
  reporting: 'Employees reporting to a flagged manager: active employees whose manager is on the flagged list, as a share of all active employees in the selection.',
  flaggedShare: 'Share of people managers flagged: flagged managers ÷ all active people managers in the selection, counted on the managers’ own attributes. The base includes managers too small to be eligible for the review.',
  compa: 'Compa-ratio: an employee’s FTE-equivalent salary ÷ the market midpoint (P50) for their job. 1.00 means paid at the market midpoint.',
  fte: 'FTE-equivalent salary: base salary restated as if the role were full time, so part-time and full-time pay can be compared.',
  p50: 'Market P50: the market midpoint for the job, location-adjusted. The market figures are illustrative, not survey data.',
  belowP50: 'Paid below market P50: active employees whose FTE-equivalent salary is below the market midpoint for their job. Neither this nor the compa-ratio shows underpayment on its own: people new to a role are often paid below the midpoint by design.',
  increase: 'Last annual increase: the average merit increase from the March 2026 cycle, in percent. Increases are differentiated by performance rating by design, so ratings 1 and 2 receive little or none.',
  band: `Turnover classification: ${BAND_EXPLAIN}`,
  problemArea: `Designated problem area: ${PROBLEM_AREA_EXPLAIN}`,
  attributes: LAST_RECORDED,
  scale15: SCALE_1_5,
  scale010: SCALE_0_10,
  threshold: `${SURVEY_THRESHOLD} In this synthetic demonstration the rule is a display convention, not protection of the records.`,
};

export const DS_NAME = { DS4: 'Annual engagement survey', DS5: 'New-hire survey', DS6: 'Exit survey' } as const;
export const DS_POP = {
  DS4: 'Respondents are active employees at 30 Jun 2026.',
  DS5: 'Respondents are employees hired in the year who answered 30 to 90 days after starting, including some who later left.',
  DS6: 'Respondents are employees who left voluntarily and answered at exit. Their attributes are as at exit.',
} as const;
