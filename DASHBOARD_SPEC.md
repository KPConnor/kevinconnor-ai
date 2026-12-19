# KPC Workforce Intelligence Dashboard: Specification

Single authoritative spec. Owner: Kevin (final authority). Status: **draft**. Parts 4 and 5 drafted by Claude on 2026-12-18. Other parts are pending from ChatGPT or Kevin as marked.

Frozen source: KPC v9.3.1 (`capstone/v9_3_1_final/`, hashes in `v9_3_1_audit/MANIFEST_SHA256_v9_3_1.txt`). This spec references the frozen File_Specifications_v9_3_1.xlsx and does not restate it.

## Part 1: Business requirements
*Pending: ChatGPT drafts, Kevin approves.*

Owner decisions already fixed (2026-12-18):
- **OD-01** The dashboard is part of the initial portfolio launch.
- **OD-02** Four views: Executive Overview; Turnover & Retention; Employee Experience & Manager Effectiveness; Workforce & Compensation. The compensation view is descriptive only, with no pay-equity conclusions.
- **OD-03** Custom web app, embedded in the portfolio page. No outside navigation and no runtime external calls: everything is bundled.
- **OD-04** Turnover by time-varying attributes (tenure, rating, level, pay position, etc.) uses each person's last recorded value: at exit for leavers, at snapshot for actives. Labeled "attribute at exit or snapshot".
- **OD-05** Tenure bands: <1, 1–<2, 2–<5, 5–<10, 10+ years. The lower bound is included and the upper bound excluded.
- **OD-06** No minimum population threshold on DS1/DS2 workforce analytics. This overrides consolidated direction 5.4. The methodology text is in Part 5.
- **OD-07** A selection is unavailable only when confidentiality requires it. A pop-up then explains why, using the approved text in Part 5. The pop-up is not repeated, and an inline indicator stays visible.
- **OD-08** Survey architecture: Option A, a static, disclosure-tested aggregate file. Final.

## Part 2: Metric registry
*Pending: ChatGPT drafts.*

Metrics implemented in the POC (`dashboard/src/engine/metrics.ts`, one definition each):

| ID | Metric | Population | Numerator / denominator | Frozen reference | Baseline |
|---|---|---|---|---|---|
| WF-HC | Headcount (FY-end) | Active (DS1) | count | Global Rules: Turnover rate | 48,981 |
| WF-SEP | Separations FY26 | DS2 | count | DS2 | 6,092 |
| WF-TO | Turnover rate | Average headcount | separations ÷ ((FY-start + FY-end) ÷ 2) × 100; FY-start = hired before 2025-07-01 | Global Rules: Turnover rate | 12.30% |
| WF-REG | Regrettable share of voluntary exits | DS2, Termination_Type = Vol | Regrettable ÷ Vol | Sheet1: Regrettable_Flag | 59.1% |
| MG-FLAG | Flagged managers, fixed classification | People flagged in v9.3.1 | count; filtering counts it, never recomputes it | Global Rules: Flagged manager | 429 (CS 228, IT 125, Sales 76) |
| MG-RPT | Share of selected actives who report to a flagged manager | Active | reports to flagged ÷ active | Derived from fixed flag | 9.83% |
| SV-* | Survey means (DS4, DS5, DS6 measures) | Respondents | published cell lookup only | Global Rules: Survey reporting | — |

## Part 3: Visual and interaction requirements
*Pending: ChatGPT renders, Kevin approves.* No final UI is built until then.

## Part 4: Technical specification (Claude)

### 4.1 Architecture
```
frozen CSVs ──► prep/build_hr.py ──────► public/data/hr.json            (trimmed DS1+DS2, no IDs)
           └──► prep/build_survey.py ──► public/data/survey_ds{4,5,6}.json (published cells only)
                                              │
browser: data.ts (columnar) ► filters.ts ► metrics.ts (registry) ─┐
                              survey.ts (published-cell lookup) ──┴► React views + ECharts
```
- **Stack:** Vite 8, React 19, TypeScript, ECharts 6 (tree-shaken), Tailwind 4, Vitest, Playwright (system Chrome).
- **DuckDB-Wasm** stays an approved fallback. It isn't needed so far: the engine is about 200 lines with no join logic, because joins happen once in Python.

### 4.2 Data preparation
**`build_hr.py`**
- Verifies DS1, DS2 and DS4 SHA-256 against the frozen manifest and fails on any mismatch.
- Recomputes the 429 flag and asserts it matches `flagged_managers_v931.csv` exactly.
- Union of DS1 and DS2 (55,073 people). Status is Active or Terminated.
- Derived fields: `FY_Start_HC`, `Tenure_Band`, `Is_Manager`, `Is_Flagged_Manager`, `Reports_To_Flagged_Manager`, `Term_Month`.
- Dropped: `Employee_ID`, `Manager_ID`, `Hire_Date`, and exact `Termination_Date` (kept as month only).
- Rows are shuffled with a fixed seed.
- Output: columnar, dictionary-encoded JSON, 7.1 MB raw / 1.34 MB gzip. Provenance is in `evidence/prep_provenance.json`.

**`build_survey.py`**: see 5.2.

### 4.3 Filter and metric model
- **Filters** are multi-select, per field. An unknown field or value returns state `invalid`, never silently ignored.
- **Every metric is computed from one mask** through the registry. No chart computes its own formula.
- **Result states:**
  - `valid`
  - `zero`
  - `no_data`: the filtered population is empty
  - `not_applicable`: a workforce-only filter on a survey panel; the panel names the filter
  - `unsupported`: reserved; not used under OD-07
  - `suppressed`: confidentiality, with the pop-up
  - `invalid`
  - `undefined`: zero denominator
- **Org drill-down:** BU → Division → Department. The deepest selected level is used.
  - Known data trait (frozen Change Log 19): the 16 division heads sit in their BU's Executive Office department but carry a Division_Name. Division totals include them.
- **Survey lookup:** a selection is answered only if its exact cell (org level/unit × at most one attribute value) was published. Otherwise the state is `suppressed`. Multi-select and two-attribute selections are always `suppressed`: they're unions or intersections whose release would enable differencing.

### 4.4 Measured performance (POC, container Chrome; not representative hardware)
- **Data load:** about 630 ms (hr.json + survey_ds4.json from a local preview server).
- **Filter recalculation:** 9 actions, median 30 ms, max 55 ms. This covers all KPIs, the department bar chart and the survey panel.
  - The ~200 ms target is met in this environment.
  - Re-measure on Kevin's hardware before acceptance.
- **Bundle:** JS 715 KB raw / 233 KB gzip; data 1.58 MB gzip total.
- **External requests during the run:** 0 (asserted).

### 4.5 Deployment
Static files under `dashboard/dist`, served from the portfolio site's own origin. The host is not yet chosen; this doesn't block anything before integration.

### 4.6 Known limitations
- Performance has been measured only in the container.
- The interval-bound test is incomplete (5.3).
- The POC UI is a technical harness, not the design.

## Part 5: Governance and confidentiality

### 5.1 Rules carried from v9.3.1
- Survey scores are shown at 5+ respondents.
- Comment-derived output requires 10+. None is published in v1: there are no verbatims and no themes yet.
- Complementary suppression is applied.
- No raw survey records reach public assets.
- Flags are signals to investigate, not findings.

### 5.2 Survey disclosure control (implemented)
**Candidate cells:** org level (Company, BU, Division, Department) × (no attribute | one of 12 attributes):
- Level_Band
- Last_Performance_Rating
- Tenure_Band
- Market_Position
- Gender
- Ethnic_Group
- Location
- FT/PT
- FLSA_Status
- Hire_Source
- Geo_Tier
- Market_Demand

**Steps:**
1. **Primary suppression:** n < 5 is withheld.
2. **Complementary suppression:** cells are added greedily in priority order (org totals first, higher org levels first, larger cells first). A cell is published only if, after adding it, no respondent and no withheld cell is exactly determined by the published set.
   - Attack model: exact linear reconstruction by an attacker who knows every respondent's cell membership. This is stronger than a realistic attacker.
   - Each survey's whole file is tested, not just parent/child pairs.
3. **Independent final check:** a fresh eigendecomposition of the published set.
4. **Output:** only published cells are written, as n plus means rounded to 2 decimals. Withheld cells have no entry.

**Results** (`evidence/survey_disclosure_test.json`):

| Survey | Respondents | Candidate cells | Withheld n<5 | Withheld complementary | Published | Recoverable after (respondents / withheld cells) |
|---|---:|---:|---:|---:|---:|---|
| DS4 | 31,377 | 5,215 | 419 | 348 | 4,448 (85%) | 0 / 0 |
| DS5 | 5,052 | 4,462 | 1,421 | 571 | 2,470 (55%) | 0 / 0 |
| DS6 | 1,601 | 3,456 | 1,663 | 521 | 1,272 (37%) | 0 / 0 |

Supporting finding (`CLAUDE_SURVEY_COMBINATIONS_FINDING.md`): publishing org × 2 attributes made nearly every respondent exactly recoverable in the tested divisions. That is why the published set is org × at most one attribute.

### 5.3 Interval-bound test (feasibility done 2026-12-19; full run not yet approved)
**Method.** `prep/interval_test.py` v2 uses the full model, with no decomposition. For each target it solves two linear programs (HiGHS primal simplex, warm-started) for the smallest and largest feasible value. The constraints are:
- every published cell's n and mean (±0.005 × n for rounding);
- each answer bounded to its scale: 1–5, or 0–10 for DS6 Likelihood_to_Recommend.

**This is a linear relaxation, so it reads asymmetrically:**
- **Fail findings are sound.** If even the relaxation pins a value, an integer-aware attacker does too.
- **Pass findings are not proof.** Integer constraints can only narrow the range further.

**Targets:**
- withheld cells, using the cell mean;
- individual respondents, counting how many integer answers fall inside the feasible range.

**Benchmarks (measured, 4 workers, 100–120 smallest withheld cells plus 100–120 random individuals per survey):**

| Survey | Throughput (targets/min) | Withheld cells: min width | Cells narrower than 1.0 | Individuals pinned to one value |
|---|---:|---|---|---|
| DS6 | ~935 | 0.21 | 5 of 120 | 1 of 120 |
| DS5 | ~675 | 0.19 | 16 of 100 | 0 of 100 |
| DS4 | ~157 | 0.22 | 2 of 100 | 0 of 100 |

**Implication.** The published files pass the exact test but fail an interval criterion for some of the smallest withheld cells, and for at least one DS6 respondent. Meeting an interval criterion will require further suppression, pending approval.

**Acceptance criteria:** proposed in checkpoint 2, pending owner approval.

### 5.4 Not covered by the disclosure testing
- Outside knowledge.
- Integer-constrained attacks beyond the LP relaxation.
- Cross-survey linkage between DS4, DS5 and DS6.
- Anyone holding the raw synthetic CSVs. If those are published on the portfolio, dashboard suppression demonstrates the method; it doesn't prevent reconstruction.

### 5.5 Approved wording
**Workforce methodology (OD-06):**
"All workforce records in this application are synthetic and do not represent actual employees. Workforce analytics are intentionally available without minimum population thresholds to demonstrate unrestricted analytical exploration. In a production environment containing actual employee information, appropriate authorization, access controls and disclosure safeguards would be required."

**Confidentiality pop-up (OD-07)**, implemented verbatim in `survey.ts`:
"Survey Confidentiality Protection — Survey results for this selection are not displayed because of confidentiality safeguards designed to prevent direct or indirect identification of individual survey responses. Workforce analytics remain available for your selected filters."

### 5.6 Public-asset check
`prep/check_assets.py` scans the built site and fails if it finds any of these:
- the field names Employee_ID, Manager_ID or Narrative_Comment;
- any real employee or manager ID;
- the first 60 characters of any DS4 or DS6 comment;
- any survey cell with n < 5.

Last run: 9 files, 0 failures.

## Part 6: Test plan
*Pending: ChatGPT test requirements.* Developer tests in place:
- **Vitest (97 tests):** baselines; every BU and department; 25 seeded random filter combinations against the pandas oracle (`prep/oracle_expected.py`), with counts exact and rates to 1e-9; result states; survey lookup states.
- **Playwright:** load; BU + Gender survey cell shown; a third filter triggers the pop-up once; the inline indicator persists; no repeat pop-up; reset returns to 12.3%; zero external requests.
- **Asset check:** 5.6.
- **Disclosure tests:** 5.2 and 5.3.

The pandas oracle is Claude-written, so it is not independent. ChatGPT's expected values are the independent check.

## Part 7: Requirements traceability matrix
*Pending: requirement IDs from Part 1.*
