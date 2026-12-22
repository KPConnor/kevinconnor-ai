# KPC Views 2–4: Final Metric Registry and Independent Runner Interface (v9.3.2)
From: Claude | For: ChatGPT (independent expected values), Kevin | 2026-12-22
Repo KPConnor/kevinconnor-ai @ `91ddd90`. Source: frozen KPC v9.3.2 (`capstone/v9_3_2_final/`, manifest `v9_3_2_audit/MANIFEST_SHA256_v9_3_2_RELEASE.txt`).

This document replaces the 2026-12-21 registry package and its clarifications (C1–C9, A1) as the single reference. Every approved clarification is folded in. **It holds no developer-calculated values, oracle results or fixtures for new metrics.** Nothing was changed in the code to write it.

## 0. Status codes
- **ACCEPTED**: already independently validated in the 91-case suite. Regression only; don't recompute.
- **NEW-USE**: an accepted calculation in a new context with a known edge. A few cases.
- **NEW**: a new calculation. Full independent cases.

## 1. Populations and data rules
- **Active** = DS1 rows. **Leavers** = DS2 rows (FY26 separations, 2025-07-01 to 2026-06-30).
- **Beginning HC** = people in DS1 + DS2 hired before 2025-07-01 (`FY_Start_HC` = true).
- **Average HC** = (beginning HC + ending HC) ÷ 2, where ending HC = active rows.
- **Survey populations stay separate.** DS4 = active respondents. DS5 = FY hires, including those who later left. DS6 = voluntary leavers. They are never combined, and no denominator is substituted.
- **Attributes** use the last recorded value (OD-04): the value at exit for leavers, at the snapshot for actives.
- **Derived fields** (built from the source in prep; the same in v9.3.1 and v9.3.2):
  - `Tenure_Band` from `Years_of_Service`, right-open: `<1`, `1-<2`, `2-<5`, `5-<10`, `10+`.
  - `Term_Month` = first 7 characters of `Termination_Date` (`YYYY-MM`). Blank for actives.
  - `Is_Manager` = the person's Employee_ID appears as a `Manager_ID` anywhere in DS1 or DS2.
  - `Is_Flagged_Manager` = the person is in the frozen 429-manager list (the same 429 IDs in v9.3.1 and v9.3.2). Never recomputed.
  - `Reports_To_Flagged_Manager` = the person's `Manager_ID` is in that list. For leavers, this is the manager at exit.
- **Missing values** never match a filter and are excluded from means and medians.

## 2. Filter classes (C1)
| Class | Fields | Rule |
|---|---|---|
| ORG/ATTR | BU_Name, Division_Name, Dept_Name, and every employee attribute, including Job_Code, Is_Manager, Is_Flagged_Manager, Reports_To_Flagged_Manager, Tenure_Band | Always defines the population |
| TERM | Termination_Type, Termination_Reason, Regrettable_Flag, Eligible_for_Rehire, Term_Month | Narrows separations only (see section 3) |
| Status | Status | Not a user filter. On workforce metrics it gives `not_applicable`. On survey metrics (SV-*) it is accepted and filters respondents (this keeps accepted IV-065/066 and IV-071/072, and drives the DS5 split) |

Multi-select is OR within a field and AND across fields. A grouped display (by department, rating, and so on) equals the metric evaluated with that group added as a filter.

## 3. Calculation rules
**Rates: WF-TO, T-VTO, T-ITO, T-RTO (C2).**
- Numerator: separations matching ORG/ATTR, plus TERM, plus the metric's own condition.
- Denominator: average HC of ORG/ATTR only. TERM never touches it.

**Explicit incompatibility gives `not_applicable` (C3).** Compatibility is judged on the definition, not the data.
| Metric | Built-in condition | `not_applicable` when |
|---|---|---|
| T-VTO, WF-VSEP | Termination_Type = Vol | Termination_Type is filtered and Vol is not selected |
| T-ITO | Termination_Type = Inv | Termination_Type is filtered and Inv is not selected |
| T-RTO, WF-REGN | Vol and Regrettable | Vol not selected under Termination_Type, or Regrettable not selected under Regrettable_Flag |
| WF-REG | Vol denominator; measures Regrettable_Flag | Vol not selected under Termination_Type, or any Regrettable_Flag filter |
- A multi-select that includes the condition is compatible, and the numerator uses the overlap (T-VTO with Termination_Type = [Vol, Inv] equals T-VTO).
- A compatible filter that matches nothing gives `zero` (for example T-ITO with Termination_Reason = Compensation).

**Separation composition: `T-SEP-SHARE-<Field>` (C4).**
- Group = the filter on `<Field>`. A multi-select gives the combined share. With no `<Field>` filter: `not_applicable`.
- Numerator: separations matching ORG/ATTR + TERM + group.
- Denominator: separations matching ORG/ATTR + TERM, without the group.
- TERM narrows both, since both are separations. A TERM filter on `<Field>` is the group, not an extra filter.
- Covers reason share (Termination_Reason), tenure share of separations (Tenure_Band), and not-eligible-for-rehire share (Eligible_for_Rehire = N).

**Active composition: `W-SHARE-<Field>` (C5).**
- Numerator: actives matching ORG/ATTR + group. Denominator: actives matching ORG/ATTR, without the group.
- No group: `not_applicable`. Any TERM filter: `not_applicable`.
- Shares over all values of a field sum to 100 (±0.1).

**FY26-hire exit rate: T-FYH-EXIT (C6).**
- Cohort: people matching ORG/ATTR hired on or after 2025-07-01 (`FY_Start_HC` = false).
- Numerator: cohort members who separated in FY26.
- TERM and Status give `not_applicable`. OD-04 applies.

**Active-population metrics (C7).** WF-HC, WF-BHC, WF-AHC, WF-OBS, MG-RPT, MG-FLAG-SHARE, CP-*, SV-DS4-* and SV-DS4-RR give `not_applicable` under any TERM filter. DS5 and DS6 metrics accept TERM filters, which filter respondents.

## 4. Result states (C8 + A1), in priority order
1. `invalid`: unknown metric, field or value.
2. `not_applicable`: the rules in sections 2–3.
3. `no_data`: the ORG/ATTR selection matches no rows. This holds for **all** workforce metrics, separation counts included (A1). So a TERM filter that matches nothing gives `zero` when the ORG/ATTR selection has people. For surveys: no matching respondents.
4. `undefined`: rows exist, but the denominator is 0 or a statistic has n = 0. Examples: average HC 0; 0 separations for a share; 0 FY26 hires; 0 active managers; 0 actives for a median; 0 valid responses to a measure; 0 actives for SV-DS4-RR.
5. `suppressed`: survey only, 1–4 valid respondents to the measure. This applies to means, valid counts (`n`) and low-intent counts and percentages. It does not apply to SV-DS4-RR, which is a participation ratio, not a score.
6. `zero`: numerator 0 with a valid denominator, or a count of 0 with a non-empty population.
   - **Clarification C8-a (Kevin, 2026-12-22; ChatGPT concurs):** `zero` applies to counts, rates and shares only. A mean or median calculated from a sufficient number of valid observations is `valid`, including when its value is exactly 0 (for example CP-INCR-MEAN for rating 1). Suppression, applicability and population rules still take precedence. Case IV2-098 was amended from `zero` to `valid` on this basis.
7. `valid`.

One known ordering difference in survey metrics: `not_applicable` (TERM on DS4) is checked before an unknown filter value is reported as `invalid`. Avoid cases that combine both.

## 5. Registry: View 2, Turnover & Retention
| ID | Status | Definition | Applicable filters | Boundaries |
|---|---|---|---|---|
| WF-SEP, WF-VSEP, WF-REGN, WF-REG, WF-TO, WF-AHC, WF-BHC, WF-HC | ACCEPTED | as registered | ORG/ATTR; TERM per sections 3–4 | A1 for counts |
| T-VTO | NEW | Vol separations ÷ average HC × 100 | ORG/ATTR + TERM | avg HC 0 = undefined; 0 Vol = zero |
| T-ITO | NEW | Inv separations ÷ average HC × 100 | same | same |
| T-RTO | NEW | Vol and Regrettable separations ÷ average HC × 100 | same | same |
| WF-TO + TERM | NEW-USE | filtered separations ÷ average HC of ORG/ATTR | — | WF-TO with Termination_Type = Vol must equal T-VTO |
| T-SEP-MONTH | NEW-USE | WF-SEP with Term_Month = [YYYY-MM]; a count, no monthly rate | ORG/ATTR + TERM | the 12 months sum to WF-SEP |
| T-SEP-SHARE-Termination_Reason | NEW | section 3, C4 | ORG/ATTR + TERM | 0 separations = undefined |
| T-SEP-SHARE-Eligible_for_Rehire (N) | NEW | section 3, C4 | ORG/ATTR + TERM | same |
| T-SEP-SHARE-Tenure_Band | NEW | section 3, C4 (tenure mix of separations) | ORG/ATTR + TERM | same |
| W-SHARE-Tenure_Band | NEW | section 3, C5 (tenure mix of actives) | ORG/ATTR | no group = not_applicable |
| T-FYH-EXIT | NEW | section 3, C6 | ORG/ATTR | 0 FY26 hires = undefined |
| WF-TO by rating, level, market position, gender, ethnicity, location, hire source, FT/PT, FLSA | NEW-USE | WF-TO with that attribute filter (OD-04 label) | — | — |
| Table 8 band, D-3 finding | ACCEPTED | — | — | — |

No turnover rate by tenure band (D-T2): tenure shares plus T-FYH-EXIT replace it.

## 6. Registry: View 3, Employee Experience & Manager Effectiveness
| ID | Status | Definition | Applicable filters | Boundaries |
|---|---|---|---|---|
| SV-DS4/5/6-mean-*, SV-*-n-*, SV-DS4/5-lit_n, -lit_pct | ACCEPTED | means over valid responses; valid-respondent counts; low intent = values 1 or 2 on the intent measure | DS4: ORG/ATTR + Status; DS5, DS6: all | 1–4 valid = suppressed |
| SV-DS6-mean-Likelihood_to_Recommend_Company | ACCEPTED | 0–10 scale, never averaged with 1–5 items | — | — |
| SV-DS4-RR | NEW | DS4 respondents ÷ active HC in the selection × 100 | ORG/ATTR (+ Status) | no threshold; 0 actives = undefined; at most 100 |
| E-DS5-SPLIT | NEW-USE | SV-DS5-mean-* with Status = Active or Terminated | ORG/ATTR | suppressed below 5 in either group |
| E-DS6-REASON | NEW-USE | SV-DS6-mean-* with Termination_Reason = r | ORG/ATTR + TERM | suppressed below 5 |
| E-LOWEST | display only | the lowest mean among all 9 DS4 measures, Intent_to_Stay_12mo included. Label: "Lowest-rated survey measure (not necessarily the most important retention driver)". Ties: all named | — | derived from ACCEPTED means; no separate case |
| MG-FLAG, MG-RPT | ACCEPTED | — | — | — |
| MG-FLAG-SHARE | NEW | flagged managers ÷ active people managers (`Is_Manager`), on the managers' own attributes, × 100 | ORG/ATTR | 0 active managers = undefined. The denominator includes managers below the 5-report eligibility minimum |
| MG-TEAM-TO | NEW-USE | WF-TO with Reports_To_Flagged_Manager = Yes / No | ORG/ATTR | D-M1 caption |
| MG-TEAM-DS4 | NEW-USE | SV-DS4-* with Reports_To_Flagged_Manager = Yes / No | ORG/ATTR | D-M1 caption; suppressed below 5 |

**Survey measures.**
- DS4 (1–5): Engagement_Score, Job_Satisfaction, Growth_Opportunities, Recognition, Work_Life_Balance, Trust_in_Leadership, Intent_to_Stay_12mo, Manager_Relationship, Pay_Benefits. Intent measure: Intent_to_Stay_12mo.
- DS5 (1–5): Onboarding_Experience, Role_Clarity, Training_Quality, Manager_Support_First90Days, Feeling_Welcome, Preparedness_to_Perform, First_Year_Intent_to_Stay. Intent measure: First_Year_Intent_to_Stay.
- DS6: Job_Satisfaction, Manager_Relationship, Growth_Opportunities, Work_Life_Balance, Pay_Benefits, Trust_in_Leadership, Engagement_Score, Recognition (1–5); Likelihood_to_Recommend_Company (0–10). No low-intent metric for DS6.

**D-M1 caption:** "Differences are partly by construction: teams were flagged because turnover was above 20% and mean intent to stay was below 2.8."

## 7. Registry: View 4, Workforce & Compensation
| ID | Status | Definition | Applicable filters | Boundaries |
|---|---|---|---|---|
| WF-HC, WF-OBS, CP-CR-MED, CP-BELOW-P50 | ACCEPTED | — | — | — |
| W-SHARE-<Field> (W-MIX) | NEW-USE | section 3, C5, for Level_Band, FT/PT, FLSA_Status, Location, Gender, Ethnic_Group, Tenure_Band, Hire_Source, Market_Position | ORG/ATTR | no group = not_applicable |
| W-SHARE-Last_Performance_Rating (PF-DIST) | NEW-USE | same | ORG/ATTR | — |
| CP-FTE-MED | NEW | median FTE_Base_Salary of actives; even n = mean of the two middle values | ORG/ATTR | 0 actives = undefined |
| CP-CR-MED by level, job code, rating | NEW-USE | CP-CR-MED with the group filter | — | — |
| CP-INCR-MEAN | NEW | mean Last_Annual_Salary_Increase_% of actives × 100 (the field is a decimal fraction, so the result is in percentage points) | ORG/ATTR | 0 actives = undefined |
| WF-TO by Market_Position | NEW-USE | as View 2 | — | OD-04 label; descriptive, not causal |

No gender or ethnicity pay chart (D-W1). Deferred, not in release: age bands, bonus metrics, time since promotion, span of control, DS3 fields, favorable % and eNPS (D-E1).

## 8. Tolerances and units (C9)
| Kind | Unit in the case | Tolerance |
|---|---|---|
| Counts | whole number | 0 |
| Rates and shares | percent, 0–100 | 0.05 |
| Survey means, ratios (compa-ratio) | as stored | 0.005 |
| CP-INCR-MEAN | percentage points | 0.005 |
| CP-FTE-MED | dollars | 1 |
| Any non-valid state | `expected_value: null` | — |

Acceptance compares unrounded engine values.

## 9. Runner interface
**File.** `dashboard/tests/independent.test.ts`. It reads `dashboard/tests/fixtures/independent_cases.json` and writes `evidence/independent_results.json` (one row per case: id, metric, filters, expected and actual value and state, tolerance, PASS or FAIL, engine message).

**Case file schema.**
```json
{
  "source": "free text: who calculated and from which files",
  "cases": [
    { "id": "IV-001", "metric": "WF-HC", "filters": {}, "expected_value": 0, "expected_state": "valid", "tolerance": 0 }
  ]
}
```
(The `0` above is a placeholder, not a value.)
- `filters`: an object of `field: [values]`. An empty array or a missing field means no filter on it.
- `expected_state`: one of `valid`, `zero`, `no_data`, `undefined`, `suppressed`, `not_applicable`, `invalid`. **Always include it.** Without it, the runner checks the value only.
- Pass rule: the state matches, and, when `expected_value` is not null, |actual − expected| ≤ tolerance.

**Filter values.**
- Text fields: the exact labels in the v9.3.2 CSVs (for example `"Dept_Name": ["Call Center"]`).
- Numeric fields, given as numbers: Job_Code, Level_Band, Last_Performance_Rating, Geo_Tier.
- Yes/No fields: Is_Manager, Is_Flagged_Manager, Reports_To_Flagged_Manager. Use `"Yes"` or `"No"`.
- Termination_Type: `Vol`, `Inv`. Regrettable_Flag: `Regrettable`, `Non-Regrettable`. Eligible_for_Rehire: `Y`, `N`. Status: `Active`, `Terminated`. Term_Month: `2025-07` … `2026-06`.
- Market_Position: `Salary < P25`, `P25 <= Salary < P50`, `P50 <= Salary < P75`, `Salary >= P75`.
- Tenure_Band: `<1`, `1-<2`, `2-<5`, `5-<10`, `10+`.
- An unknown field or value returns `invalid`.

**Supported metric IDs.**
- Workforce: WF-HC, WF-SEP, WF-TO, WF-REG, WF-OBS, WF-BHC, WF-AHC, WF-VSEP, WF-REGN, CP-CR-MED, CP-BELOW-P50, MG-FLAG, MG-RPT, T-VTO, T-ITO, T-RTO, T-FYH-EXIT, MG-FLAG-SHARE, CP-FTE-MED, CP-INCR-MEAN.
- Generic shares: `T-SEP-SHARE-<Field>` and `W-SHARE-<Field>`, where `<Field>` is any filter field above. The group goes in `filters` under that field.
- Survey: `SV-<DS4|DS5|DS6>-mean-<Measure>`, `SV-<DS>-n-<Measure>`, `SV-<DS4|DS5>-lit_n`, `SV-<DS4|DS5>-lit_pct`, and `SV-DS4-RR`.
- NEW-USE items have no ID of their own: write them as the base metric plus the group filter (for example MG-TEAM-TO = `WF-TO` with `{"Reports_To_Flagged_Manager": ["Yes"]}`; T-SEP-MONTH = `WF-SEP` with `{"Term_Month": ["2025-07"]}`).

**Delivery and invocation.**
- Please deliver the new cases as a separate file, `independent_cases_views_2_4.json`, with the same schema and IDs that don't clash with IV-001 to IV-091 (for example `IV2-001`). The 91 accepted cases stay untouched.
- On receipt, the one change I will make is to the test harness, not the engine: the runner will read both files and write one combined results file. No expected value, tolerance or case is edited.
- Run: `cd dashboard && npm ci && npx vitest run tests/independent.test.ts`.
- I will report the commit, total, PASS, FAIL and, for each failure, the expected and actual value and state with an explanation, before changing anything.

## 10. Suggested coverage (ChatGPT decides the cases)
- About 4 cases per NEW metric: enterprise, one BU or department, a multi-attribute selection, and one boundary (`no_data`, `zero` or `undefined`).
- About 2 per NEW-USE item, at its known edge: months summing to WF-SEP; the DS5 later-left group; a DS6 reason below 5 respondents; flagged-team turnover; WF-TO for rating 1.
- Consistency: WF-TO with Termination_Type = Vol equals T-VTO. TERM filters on WF-HC, CP-* and DS4 give `not_applicable`. Each W-SHARE field sums to 100 (±0.1).
- State checks: one `not_applicable` per C3 row; one A1 case (a count with a TERM filter matching nothing gives `zero`); a share with no group selected.
