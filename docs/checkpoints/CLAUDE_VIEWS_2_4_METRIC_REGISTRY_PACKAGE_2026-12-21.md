# KPC Views 2–4: Proposed Metric Registry for Pre-Implementation Independent Validation
From: Claude | For: ChatGPT (independent expected values), Kevin (decisions) | 2026-12-21
Repo KPConnor/kevinconnor-ai @ `47f88ee`. Source: frozen KPC v9.3.1. Tags: [M] measured · [E] estimate · [A] assumption.

## 0. What this package asks for
1. **Kevin:** five decisions, in section 1. Each has a recommendation. Two of them, D-T1 and D-T2, are needed before ChatGPT computes turnover expected values.
2. **ChatGPT:**
   - Compute independent expected values, directly from the frozen CSVs, for the metrics marked **NEW** in section 3.
   - Add a few cases for the **NEW-USE** items, where an accepted calculation is applied to a new filter combination with a known edge.
   - Do **not** recompute the **ACCEPTED** metrics; they are already in the 91-case suite.
3. **Case format:** unchanged (section 5). No runner change is needed, except that the engine must register the new metric IDs.

I am deliberately **not** giving my own values for NEW metrics, to keep ChatGPT's calculation independent. The only exceptions are the two measured examples that make decisions D-T1 and D-T2 concrete.

## 1. Decisions needed (material, analytical)
**D-T1: Termination-attribute filters on rate metrics. Needed before the Turnover view is built.**
- **Problem [M]:** with the current engine, any filter narrows the numerator and the denominator together. Filtering Termination_Type = Vol therefore gives WF-TO = 4,099 ÷ 1,748.5 = **234.4%**. That happens because the denominator becomes only the voluntary leavers. Status = Active gives 0%.
- The Overview never hits this, because these filters show there as "not applicable". The Turnover view will hit it.
- **Recommendation:**
  - **(a)** On rate metrics, Termination_Type, Termination_Reason, Regrettable_Flag, Eligible_for_Rehire and Term_Month filter the **numerator only**. The denominator stays the average headcount of the population that the non-termination filters define. So WF-TO with Termination_Type = Vol is the voluntary turnover rate.
  - **(b)** On active-population metrics (headcount, compensation, MG-RPT, DS4), the same filters are **not applicable**.
  - **(c)** Drop **Status** as a user filter. It's redundant: each view already separates actives from leavers. It's also misleading on rates. The DS5 "later left" split becomes a fixed breakdown instead (E-DS5-SPLIT).
  - V-4 said Status *may* sit on the Turnover view. This recommendation drops it. Kevin confirms.

**D-T2: Turnover rate by tenure band. Needed before the Turnover view is built.**
- **Problem [M]:** under OD-04, tenure is the last recorded value. That puts actives hired before FY start into the 1+ bands, so the <1 band's beginning headcount is mostly leavers. The result is **<1 band: 1,898 separations ÷ 2,465.5 = 77.0%**, which is an artefact, not a meaningful rate.
  - Other bands: 1–<2 18.1%, 2–<5 9.3%, 5–<10 4.4%, 10+ 7.4%.
- **Recommendation:**
  - Show tenure as **separations and share of separations versus share of ending headcount**, not as a rate.
  - Add one cohort metric, **T-FYH-EXIT** (FY26 hires who left in FY26 ÷ FY26 hires), for early attrition.
  - Rates by rating, level, market position and the other attributes stay, with the OD-04 label.

**D-W1: Demographic pay comparisons.**
- **Recommendation:** no dedicated chart comparing pay by gender or ethnicity. Those filters still apply to every compensation metric, and a note says it is descriptive only and not a pay-equity analysis (OD-02).
- Reason: a side-by-side gender pay chart reads as a pay-equity finding, and the data isn't built to support one.

**D-E1: Favorable-response percentages (4–5 on 1–5) and an eNPS-style score for DS6 Likelihood_to_Recommend.**
- **Recommendation:** defer to after release. Means and the approved low-intent metrics are enough for portfolio readiness, and ChatGPT asked for no new favorable metrics without approved definitions.

**D-M1: Comparing flagged-manager teams with other teams.**
- **Recommendation:** allow it, with a fixed caption: "Differences are partly by construction: teams were flagged *because* turnover was above 20% and mean intent to stay was below 2.8."
- Show Manager_Relationship and the other DS4 measures, which are not screen inputs, as the more informative comparison.

## 2. Shared rules (apply to every new metric)
- **Populations:**
  - Active = DS1 (48,981).
  - Leavers = DS2 (6,092).
  - Beginning HC = hired before 2025-07-01 (DS1 + DS2).
  - Average HC = (beginning + ending) ÷ 2.
  - Survey populations stay separate: DS4 = actives, DS5 = FY hires including later leavers, DS6 = voluntary leavers. They are never combined, and no denominator is substituted.
- **Attributes:** last recorded value (OD-04), labelled "attribute at exit or snapshot".
- **Result states, priority order:**
  1. `invalid`: unknown field or value.
  2. `not_applicable`: a filter with no meaning for the metric. A filter that merely returns zero is never classed as not applicable.
  3. `no_data`: no rows in the population.
  4. `undefined`: denominator 0, or an empty statistic such as a median over 0 rows.
  5. `suppressed`: survey only, fewer than 5 valid respondents.
  6. `zero`: numerator 0 with a valid denominator.
  7. `valid`.
- **Survey:**
  - Means over valid (non-missing) responses.
  - The threshold applies to valid respondents for the measure shown.
  - Means are displayed to 1 dp; acceptance uses unrounded values.
- **Rounding for acceptance:** counts exact (tolerance 0). Rates and percentages ±0.05 points. Means and ratios ±0.005. Currency ±$1.
- **Filters:** multi-select is OR within a field and AND across fields. Org filters cascade. Grouped displays (by department, rating, and so on) equal the metric evaluated with that group added as a filter. A unit test already proves this, so grouped charts need no separate case type.

## 3. Registry
Status codes:
- **ACCEPTED**: already independently validated; regression only.
- **NEW-USE**: an accepted calculation in a new context with a known edge; a few cases.
- **NEW**: a new calculation; full independent cases.

### View 2: Turnover & Retention
| ID | Status | Metric | Population / numerator ÷ denominator | Applicable filters | Boundaries / states |
|---|---|---|---|---|---|
| WF-SEP, WF-VSEP, WF-REGN, WF-REG, WF-TO, WF-AHC, WF-BHC, WF-HC | ACCEPTED | as registered | as registered | org + attributes; termination filters per D-T1 | — |
| T-VTO | NEW | Voluntary turnover rate | Vol separations ÷ average HC × 100 | org + attributes | avg HC 0 gives undefined; 0 Vol gives zero |
| T-ITO | NEW | Involuntary turnover rate | Inv separations ÷ average HC × 100 | same | same |
| T-RTO | NEW | Regrettable turnover rate | Vol and Regrettable separations ÷ average HC × 100 | same | same |
| WF-TO + Termination_Reason / Regrettable_Flag / Eligible_for_Rehire / Term_Month | NEW (if D-T1a) | Turnover rate for one exit type | filtered separations ÷ average HC of the non-termination population | — | must equal T-VTO when the filter is Termination_Type = Vol |
| T-SEP-MONTH | NEW-USE | Separations by month (counts only) | WF-SEP with Term_Month = YYYY-MM | org + attributes + termination | **No monthly rate:** there are no monthly denominators |
| T-REASON-SHARE | NEW | Share of separations by reason | separations with reason r ÷ all separations in the selection | org + attributes + Termination_Type | undefined when there are 0 separations |
| T-REHIRE-N | NEW | Share of leavers not eligible for rehire | Eligible_for_Rehire = N ÷ separations | org + attributes + termination | same |
| T-FYH-EXIT | NEW (D-T2) | FY26-hire exit rate | FY26 hires (hired 2025-07-01 or later) who separated in FY26 ÷ all FY26 hires | org + attributes; termination filters not applicable | undefined when there are 0 FY26 hires |
| T-TENURE-MIX | NEW (D-T2) | Share of separations vs share of ending HC by tenure band | separations in band ÷ all separations; active in band ÷ all active | org + attributes | replaces a rate by tenure band |
| WF-TO by rating, level, market position, gender, ethnicity, location, hire source, FT/PT, FLSA | NEW-USE | Turnover by attribute (OD-04) | WF-TO with that attribute filter | — | label "attribute at exit or snapshot" |
| Table 8 band, D-3 finding | ACCEPTED | — | — | — | — |

### View 3: Employee Experience & Manager Effectiveness
| ID | Status | Metric | Population / definition | Applicable filters | Boundaries / states |
|---|---|---|---|---|---|
| SV-DS4/5/6-mean-*, SV-*-n-*, SV-DS4/5-lit_n, lit_pct | ACCEPTED | Survey means, valid-respondent counts, low intent | as registered; 9 DS4, 7 DS5 and 9 DS6 measures | DS4: termination filters not applicable; DS5 and DS6: all | fewer than 5 respondents gives suppressed |
| SV-DS6-mean-Likelihood_to_Recommend_Company | ACCEPTED | — | 0–10 scale; shown separately from the 1–5 measures | — | not averaged with 1–5 items |
| SV-DS4-RR | NEW | Annual-survey participation | DS4 respondents ÷ active headcount, in the selection | org + attributes; termination filters not applicable | active 0 gives undefined; can't exceed 100% |
| E-DS5-SPLIT | NEW-USE | New-hire scores: still employed vs later left | SV-DS5-mean-* with Status Active / Terminated (fixed breakdown, not a user filter, per D-T1c) | org + attributes | suppressed below 5 in either group |
| E-DS6-REASON | NEW-USE | Exit-survey means by exit reason | SV-DS6-mean-* with Termination_Reason = r | org + attributes + termination | suppressed below 5 |
| E-LOWEST | display only | Lowest DS4 dimension in the selection | argmin of the 9 DS4 means (Intent_to_Stay excluded? see note) | — | ties: name all. Not validated separately: derived from ACCEPTED means |
| MG-FLAG, MG-RPT | ACCEPTED | — | — | — | — |
| MG-FLAG-SHARE | NEW | Share of active people managers flagged | flagged managers ÷ active managers (Is_Manager = anyone named as a Manager_ID in DS1 or DS2) in the selection, on the managers' own attributes | org + attributes | 0 managers gives undefined. The denominator includes managers below the 5-report eligibility minimum: labelled |
| MG-TEAM-TO | NEW-USE | Turnover of teams with and without a flagged manager | WF-TO with Reports_To_Flagged_Manager = Yes / No (manager at exit for leavers) | org + attributes | D-M1 caption |
| MG-TEAM-DS4 | NEW-USE | DS4 measures and low intent, flagged vs other teams | SV-DS4-* with Reports_To_Flagged_Manager | org + attributes | D-M1 caption; suppressed below 5 |

Note on E-LOWEST: DS4 has its own Lowest_Dimension field at respondent level; this metric is the selection-level argmin of means, which is different. I propose ranking all 9 measures. Kevin or ChatGPT can say whether Intent_to_Stay belongs in the ranking (my lean is to include it).

### View 4: Workforce & Compensation
| ID | Status | Metric | Population / definition | Applicable filters | Boundaries / states |
|---|---|---|---|---|---|
| WF-HC, WF-OBS, CP-CR-MED, CP-BELOW-P50 | ACCEPTED | — | — | — | — |
| W-MIX-* | NEW-USE | Composition: share of actives by level, FT/PT, FLSA, location, gender, ethnicity, tenure band, hire source, rating, market position | WF-HC with group ÷ WF-HC without group (UI ratio of two ACCEPTED counts) | org + attributes; termination filters not applicable | — |
| CP-FTE-MED | NEW | Median FTE base salary | median FTE_Base_Salary, actives | org + attributes | 0 actives gives undefined; even n = mean of the two middle values |
| CP-CR-MED by level / job code / rating | NEW-USE | Compa-ratio by group | CP-CR-MED with the group filter | — | — |
| CP-INCR-MEAN | NEW | Mean last annual salary increase | mean of Last_Annual_Salary_Increase_%, actives | org + attributes | **Field is stored as a decimal fraction (0.024 = 2.4%) [M]**; display as %. Rating-1 and rating-2 means are about 0 by design (differentiated merit) |
| PF-DIST | NEW-USE | Performance distribution | WF-HC by Last_Performance_Rating ÷ WF-HC | — | — |
| WF-TO by Market_Position | NEW-USE | Turnover by pay position | as View 2 | — | OD-04 label; descriptive, not causal |

Not proposed for release (deferred):
- Age bands.
- Bonus metrics: Bonus_Plan isn't shipped and is blank for 11,502 actives [M].
- Time since promotion: Last_Promotion_Date is blank for 32,937 actives [M].
- Span of control.
- DS3 department summary fields: not shipped; its means are reproducible from DS4 if needed.
- Favorable %, eNPS (D-E1).

## 4. Suggested independent coverage (ChatGPT decides the exact cases)
- About 4 cases per NEW metric: enterprise, one BU or department, a multi-attribute selection, and one boundary (empty, zero or undefined).
- NEW-USE items: about 2 each, chosen at the known edge:
  - month counts summing to 6,092;
  - the DS5 later-left group;
  - a DS6 reason with fewer than 5 respondents;
  - flagged-team turnover;
  - WF-TO by rating 1.
- **D-T1 consistency:** WF-TO with Termination_Type = Vol must equal T-VTO. Termination filters on WF-HC, CP-* and DS4 must give `not_applicable`.
- **D-T2:** T-FYH-EXIT at enterprise and in one high-turnover department. T-TENURE-MIX shares sum to 100% (±0.1).
- Estimated total: about 50–70 cases [E].

## 5. Runner and engine
- **Case schema unchanged:** `{id, metric, filters, expected_value, expected_state, tolerance}`. Grouped values are written as filters.
- **New metric IDs to register:**
  - In `engine/metrics.ts`: T-VTO, T-ITO, T-RTO, T-REASON-SHARE, T-REHIRE-N, T-FYH-EXIT, MG-FLAG-SHARE, CP-FTE-MED, CP-INCR-MEAN, SV-DS4-RR.
  - T-TENURE-MIX is validated as two cases per band: `T-TENURE-SEP-SHARE` and `T-TENURE-HC-SHARE`, each with Tenure_Band in the filters.
- **D-T1** becomes an engine rule: a termination-filter class, numerator-only for rate metrics and not applicable for active-population metrics. The 91 existing cases are unaffected; I checked that none uses a termination filter on a rate [M].
- **Data:** no new fields. Everything above uses columns already in `hr.json` and the survey score tables. The frozen datasets are untouched.

## 6. What I can do while ChatGPT works
- Build the view shells and components: tabs, layouts, grouped bar and stacked-share charts, the month bar chart, the survey measure table with suppression states, and the manager panel.
- Wire them to ACCEPTED metrics only.
- NEW metric code waits until the cases are frozen, so expected values can't be shaped by my implementation.
- I won't start any of this until the Executive Overview is accepted (current boundary).
