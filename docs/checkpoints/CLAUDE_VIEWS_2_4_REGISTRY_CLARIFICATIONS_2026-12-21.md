# KPC Views 2–4: Registry Clarifications (supplements the 2026-12-21 package)
From: Claude | For: ChatGPT and Kevin | 2026-12-21

**Decisions recorded (Kevin, 2026-12-21):** D-T1, D-T2, D-W1, D-E1 and D-M1 are approved as recommended.

E-LOWEST ranks all nine DS4 measures, including Intent_to_Stay_12mo. Its label is "Lowest-rated survey measure (not necessarily the most important retention driver)". Ties are all named.

## C1. Filter classes
- **ORG/ATTR:** BU, division, department, and every employee attribute. That includes Job_Code, Is_Flagged_Manager and Reports_To_Flagged_Manager. These always define the population.
- **TERM:** Termination_Type, Termination_Reason, Regrettable_Flag, Eligible_for_Rehire and Term_Month.
- **Status:** not a user filter (D-T1c). The engine and runner keep accepting it on **survey metrics (SV-*)**, with today's behavior. That keeps accepted cases IV-065 to IV-066 (DS4 with Status = Terminated gives `no_data`) and IV-071 to IV-072 (DS5 with Status = Active) unchanged, and it drives the DS5 still-employed vs later-left split. On every workforce metric, Status returns `not_applicable`.

## C2. Workforce rates: WF-TO, T-VTO, T-ITO, T-RTO
- **Numerator:** separations matching ORG/ATTR, plus the TERM filters, plus the metric's own condition (Vol; Inv; or Vol and Regrettable).
- **Denominator:** average headcount of ORG/ATTR only. TERM filters never touch it.

## C3. Explicit incompatibility gives `not_applicable`
A metric's built-in condition conflicts with a TERM filter when the filter's selected values exclude that condition. Compatibility is judged on the metric definition, not on the data.

| Metric | Built-in condition | `not_applicable` when |
|---|---|---|
| T-VTO, WF-VSEP | Termination_Type = Vol | Termination_Type is selected and Vol is not among the values |
| T-ITO | Termination_Type = Inv | Termination_Type is selected and Inv is not among the values |
| T-RTO, WF-REGN | Vol and Regrettable | Vol isn't selected under Termination_Type, or Regrettable isn't selected under Regrettable_Flag |
| WF-REG | denominator Vol; measures Regrettable_Flag | Vol isn't selected under Termination_Type, **or any Regrettable_Flag filter is set** (it is the measured field) |

- A multi-select that includes the condition is compatible, and the numerator uses the overlap. For example, T-VTO with Termination_Type = [Vol, Inv] equals T-VTO.
- A compatible filter that matches nothing is `zero`, not `not_applicable`. For example, T-ITO with Termination_Reason = Compensation is `zero`: all Inv rows use the 4 involuntary reasons [M].

## C4. Separation composition shares
These keep their separation-based denominators.

- **New generic ID: `T-SEP-SHARE-<Field>`.** It replaces T-REASON-SHARE (Field = Termination_Reason), T-TENURE-SEP-SHARE (Field = Tenure_Band) and T-REHIRE-N (Field = Eligible_for_Rehire, value N).
  - **Group:** set by the filter on `<Field>`. Multi-select gives the combined share. With no `<Field>` filter the result is `not_applicable` ("no group selected").
  - **Numerator:** separations matching ORG/ATTR, TERM and the group.
  - **Denominator:** separations matching ORG/ATTR and TERM, without the group filter.
  - **TERM filters:** they narrow both numerator and denominator. That is correct here, because both are separations. A TERM filter on the grouping field itself is the group, not an extra filter.
- **WF-REG:** unchanged (Vol denominator), with the C3 rules applied.
- **T-SEP-MONTH:** the runner uses WF-SEP with Term_Month = [YYYY-MM]. It is a count. There is no rate and no month denominator.

## C5. Active workforce composition
- **New generic ID: `W-SHARE-<Field>`.** It covers W-MIX, PF-DIST (Last_Performance_Rating) and T-TENURE-HC-SHARE (Tenure_Band).
- **Numerator:** actives matching ORG/ATTR and the group.
- **Denominator:** actives matching ORG/ATTR without the group filter.
- With no group filter, the result is `not_applicable`. TERM filters give `not_applicable`.
- **Sum check:** the group shares over all values of a field sum to 100% (±0.1).

## C6. T-FYH-EXIT
- **Cohort:** people matching ORG/ATTR who were hired on or after 2025-07-01 (FY_Start_HC = false).
- **Numerator:** the cohort members who separated in FY26.
- TERM filters and Status give `not_applicable`.
- Attributes use the last recorded value (OD-04).

## C7. Active-population metrics
WF-HC, WF-BHC, WF-AHC, WF-OBS, MG-RPT, MG-FLAG-SHARE, CP-*, SV-DS4-* and SV-DS4-RR:
- TERM filters give `not_applicable`. That matches accepted case IV-073 for DS4.
- On the workforce metrics in this list, Status also gives `not_applicable` (C1).
- DS5 and DS6 metrics accept TERM filters; they filter respondents, as today (accepted IV-067 to IV-070).

## C8. Result-state convention
This is the existing engine convention, unchanged.

1. `invalid`: unknown field or value.
2. `not_applicable`: the C1, C3, C4, C5, C6 or C7 rules above.
3. `no_data`: the **population-defining** selection matches no rows.
   - For rates, composition shares and the cohort metric, that means ORG/ATTR only. So a TERM filter that matches nothing gives `zero`, never `no_data`.
   - For separation counts, it means ORG/ATTR (+ TERM).
   - For surveys, it means no matching respondents.
4. `undefined`: rows exist but the denominator is 0, or a statistic has n = 0. Examples:
   - average headcount 0;
   - 0 separations, for a share;
   - 0 FY26 hires;
   - 0 active managers;
   - 0 actives, for a median.
5. `suppressed`: survey only, 1 to 4 valid respondents.
6. `zero`: numerator 0 with a valid denominator, or a count of 0 with a non-empty population.
7. `valid`.

## C9. Runner representation
- **Schema unchanged:** `{id, metric, filters, expected_value, expected_state, tolerance}`. A grouped value is written as its group filter.
- **New IDs:** T-VTO, T-ITO, T-RTO, T-FYH-EXIT, `T-SEP-SHARE-<Field>`, `W-SHARE-<Field>`, MG-FLAG-SHARE, CP-FTE-MED, CP-INCR-MEAN, SV-DS4-RR.
- **Values:**
  - Percentages are expressed as 0–100.
  - CP-INCR-MEAN is in percentage points: the stored fraction × 100.
- **Tolerances:**
  - counts 0;
  - rates and shares 0.05;
  - means and ratios 0.005;
  - CP-FTE-MED 1 (dollars);
  - a case expecting a non-valid state carries `expected_value: null`.
