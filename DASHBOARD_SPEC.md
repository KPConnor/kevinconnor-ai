# KPC Workforce Intelligence Dashboard: Specification

Single authoritative spec. Owner: Kevin (final authority). Status (2026-12-22): **independent analytical acceptance granted; analytical development frozen; UAT remediation round 1 delivered (2b785a3); round 2 (UAT-017 to 038) delivered (4edfd07); independent statistical verification (ChatGPT) and final owner acceptance pending.** See the acceptance record at the end of Part 1. Parts 4 and 5 drafted by Claude on 2026-12-18 and updated for OD-09 on 2026-12-21. Other parts are pending from ChatGPT or Kevin as marked.

Frozen source: **KPC v9.3.2** (`capstone/v9_3_2_final/`, hashes in `v9_3_2_audit/MANIFEST_SHA256_v9_3_2_RELEASE.txt`), from 2026-12-21. v9.3.2 differs from v9.3.1 only in the title text of three job codes (200003 Senior Call Center Representative, 200031 Senior Escalations Specialist, 200038 Senior Support Specialist); every other value, the 429 flagged managers and all analytical results are unchanged. v9.3.1 remains an immutable release. This spec references the frozen File_Specifications_v9_3_2.xlsx and does not restate it.

## Part 1: Business requirements
*Pending: ChatGPT drafts, Kevin approves.*

Owner decisions already fixed (2026-12-18):
- **OD-01** The dashboard is part of the initial portfolio launch.
- **OD-02** Four views: Executive Overview; Turnover & Retention; Employee Experience & Manager Effectiveness; Workforce & Compensation. The compensation view is descriptive only, with no pay-equity conclusions.
- **OD-03** Custom web app, embedded in the portfolio page. No outside navigation and no runtime external calls: everything is bundled.
- **OD-04** Turnover by time-varying attributes (tenure, rating, level, pay position, etc.) uses each person's last recorded value: at exit for leavers, at snapshot for actives. Labeled "attribute at exit or snapshot".
- **OD-05** Tenure bands: <1, 1–<2, 2–<5, 5–<10, 10+ years. The lower bound is included and the upper bound excluded.
- **OD-06** No minimum population threshold on DS1/DS2 workforce analytics. This overrides consolidated direction 5.4. The methodology text is in Part 5.
- **OD-07** *(Superseded in part by OD-09, 2026-12-21: the pop-up now reports insufficient respondents, not confidentiality protection.)* A selection is unavailable only when confidentiality requires it. A pop-up then explains why, using the approved text in Part 5. The pop-up is not repeated, and an inline indicator stays visible.
- **OD-08** *(Superseded by OD-09, 2026-12-21.)* Survey architecture: Option A, a static, disclosure-tested aggregate file.
- **OD-09** (Kevin, 2026-12-21; ChatGPT independent GO the same day) Revised analytical architecture for the synthetic portfolio demonstration:
  - One workforce data path and one analytical engine. Survey metrics are computed dynamically from three compact synthetic survey-score tables (DS4, DS5, DS6), each row linked to its workforce row by `hr_row`. No identifiers and no comments are included.
  - Any applicable combination of workforce filters applies to survey metrics, including multi-select.
  - The per-row synthetic manager classification markers are kept. The frozen 429 classification is never recomputed.
  - A 5-respondent **display** threshold applies, and survey means are displayed to one decimal. This is representative enterprise behavior, not protection: the synthetic records are intended to be downloadable.
  - The precomputed survey lattice is retired from the runtime and kept as case-study evidence (`evidence/survey_lattice_retired/`).
  - Exact, interval and integer reconstruction tests are retired from the release gate and kept as evidence.
  - Pop-up wording: Part 5.5.
  - This supersedes "no raw survey records in public assets" (consolidated direction §3.5; v9.3.1 release addendum §4 dashboard requirement) for this synthetic application. It is not a recommendation for production HR systems.
  - Confidentiality workstream: **closed for the public synthetic-data demonstration.**

- **Executive Overview decisions (Kevin + ChatGPT, 2026-12-21):**
  - D-1: private interactive preview approved (no public deployment).
  - D-2: Market pay position = median FTE compa-ratio + % of actives below market P50. Neither alone establishes underpayment.
  - D-3: concentration finding by number of departments N with average headcount > 0 in the selection. N >= 7: top 6 vs the rest (a tie at the cut-off is stated and broken alphabetically). N 2-6: the highest-turnover department (all tied departments named), its share of separations vs its share of average headcount. N = 1: its rate vs the enterprise rate. N = 0: no selection-specific finding. No separations: stated; no concentration claim. Zero-denominator departments are excluded and counted. Implemented in `engine/findings.ts`, tested in `tests/findings.test.ts`.
  - D-4: methodology says the synthetic datasets are *intended to be published* as a downloadable resource.

- **Views 2–4 decisions (Kevin, 2026-12-21):** D-T1 (termination filters narrow the numerator only on rates, are not applicable on active-population metrics; Status is not a user filter); D-T2 (no tenure-band rate: tenure shares plus FY26-hire exit rate); D-W1 (no gender or ethnicity pay chart); D-E1 (favorable % and eNPS deferred); D-M1 (flagged-team comparison captioned "partly by construction"); E-LOWEST ranks all 9 DS4 measures. Registry, clarifications C1–C9, A1 and C8-a: `docs/checkpoints/CLAUDE_VIEWS_2_4_REGISTRY_AND_RUNNER_v9_3_2_2026-12-22.md`.
- **Reporting scope (Kevin, 2026-12-21, frozen):** Print / Save as PDF via a print stylesheet, and native .xlsx (write-excel-file 4.1.21, pinned). CSV dropped; no consolidated four-view report.
- **v9.3.2 (Kevin, 2026-12-21; ChatGPT independent acceptance 2026-12-22):** title text on three job codes only. Frozen; no further dataset revisions without a material defect.
- **C8-a (Kevin, 2026-12-22; ChatGPT concurs):** a mean or median from sufficient valid observations is `valid` even when it equals 0; `zero` applies to counts, rates and shares. Case IV2-098 amended on this basis (state only).

**Acceptance record**
| Item | Status | Date | Evidence |
|---|---|---|---|
| v9.3.2 dataset | Independently accepted (ChatGPT), owner frozen | 2026-12-22 | `capstone/v9_3_2_audit/` |
| Analytical architecture (OD-09) | Accepted | 2026-12-21 | `docs/checkpoints/` architecture checkpoint |
| Executive Overview (technical + visual) | Accepted (Kevin) | 2026-12-21 | Exec Overview checkpoints |
| Independent analytical validation, 210 cases (91 + 119) | **Accepted and closed** (ChatGPT review, Kevin GO): 210/210 PASS | 2026-12-22 | `evidence/independent_results.json`; initial 209/210 run and original case file in `evidence/independent_views_2_4_initial/`; final in `evidence/independent_views_2_4_final/` |
| Analytical development | **Frozen** (no new features, dataset revisions or test cycles unless owner UAT finds a material defect) | 2026-12-22 | Kevin |
| Owner UAT remediation pass (presentation, wording, info boxes, Excel, print; no analytical change) | Delivered for Kevin's review: 210/210, Vitest 918, Playwright 40 | 2026-12-22 | `docs/checkpoints/CLAUDE_UAT_REMEDIATION_CHECKPOINT_2026-12-22.md`, code `2b785a3`; feedback deck preserved in project files `dashboard/review/uat_2026-12-22/` |
| UAT round 2 remediation, UAT-017 to UAT-038 (functional fixes A1 to A3, wording B and C, interaction D; no calculation, dataset or threshold change) | Delivered for Kevin's review: 210/210, Vitest 918, Playwright 52 (12 new) | 2026-12-22 | `docs/checkpoints/CLAUDE_UAT_ROUND2_CHECKPOINT_2026-12-22.md`, code `4edfd07`; statistical inventory and verification package in project files `dashboard/review/statistics_2026-12-22/` (ChatGPT verification pending, release gate) |
| Owner-approved survey scale convention (UAT-021) | 1 Very unfavorable, 2 Unfavorable, 3 Neutral, 4 Favorable, 5 Very favorable. Interpretive convention for the synthetic survey, not the original response anchors; 0 to 10 recommendation scale unchanged | 2026-12-22 | Kevin, consolidated UAT instruction |
| Manager terminology (UAT-035) | User-facing "Managers identified for review"; internal field names unchanged | 2026-12-22 | Kevin, consolidated UAT instruction |
| Final owner acceptance (UAT) | **Pending** | — | `docs/checkpoints/CLAUDE_OWNER_UAT_CHECKLIST_2026-12-22.md` |
| Publication / portfolio integration | Not started; not authorized | — | — |

Independent analytical acceptance is not final owner acceptance.

## Part 2: Metric registry
*Pending: ChatGPT drafts.*

Metrics implemented in the POC (`dashboard/src/engine/metrics.ts`, one definition each):

| ID | Metric | Population | Numerator / denominator | Frozen reference | Baseline |
|---|---|---|---|---|---|
| WF-HC | Headcount (FY-end) | Active (DS1) | count | Global Rules: Turnover rate | 48,981 |
| WF-SEP | Separations FY26 | DS2 | count | DS2 | 6,092 |
| WF-TO | Turnover rate | Average headcount | separations ÷ ((FY-start + FY-end) ÷ 2) × 100; FY-start = hired before 2025-07-01 | Global Rules: Turnover rate | 12.30% |
| WF-REG | Regrettable share of voluntary exits | DS2, Termination_Type = Vol | Regrettable ÷ Vol | Sheet1: Regrettable_Flag | 59.1% |
| MG-FLAG | Flagged managers, fixed classification | People flagged in the frozen release (same 429 IDs in v9.3.1 and v9.3.2) | count; filtering counts it, never recomputes it | Global Rules: Flagged manager | 429 (CS 228, IT 125, Sales 76) |
| MG-RPT | Share of selected actives who report to a flagged manager | Active | reports to flagged ÷ active | Derived from fixed flag | 9.83% |
| SV-* | Survey means (DS4, DS5, DS6 measures) | Respondents | computed from survey score rows (OD-09); 5+ display threshold | Global Rules: Survey reporting | — |
| WF-OBS | People observed in FY26 | DS1 + DS2 | count of rows | — | 55,073 |
| WF-BHC | Beginning headcount | Hired before 2025-07-01 | count | Global Rules: Turnover rate | 50,042 |
| WF-AHC | Average headcount | — | (beginning + ending) ÷ 2 | Global Rules: Turnover rate | 49,511.5 |
| WF-VSEP | Voluntary separations | DS2 Vol | count | DS2 | 4,099 |
| WF-REGN | Regrettable voluntary separations | DS2 Vol | count Regrettable | DS2 | 2,423 |
| CP-CR-MED | Median compa-ratio (Market pay position card) | Active | median of Compa_Ratio = FTE_Base_Salary ÷ P50 | DS1 Compa_Ratio | 0.98 (approved D-2) |
| CP-BELOW-P50 | Share of actives paid below market P50 | Active | Market_Position below P50 ÷ actives | DS1 Market_Position | 53.5% (approved D-2) |
| SV-DS4-lit_n / lit_pct | Low stated intent to stay | DS4 valid respondents | answered 1–2 on Intent_to_Stay_12mo (÷ valid respondents) | ChatGPT architecture GO §7 | 8,115 / 25.9% |
| SV-DS4-mean-Engagement_Score | Employee engagement (card) | DS4 valid respondents | mean, shown to 1 dp | Survey reporting | 3.16 → "3.2" |
| Table 8 band | Department turnover band | per department | Low < 10, Medium 10–<15, High ≥ 15 on unrounded rate; problem-area flag per function policy | frozen Table 8; reproduces DS3 Turnover_Band and Problem_Area_Flag for all 45 DS3 departments | — |

## Part 3: Visual and interaction requirements
*Pending: ChatGPT renders, Kevin approves.* No final UI is built until then.

## Part 4: Technical specification (Claude)

### 4.1 Architecture
```
frozen CSVs ──► prep/build_hr.py ──► public/data/hr.json                  (trimmed DS1+DS2, no IDs, build id)
                                └──► public/data/survey_rows_ds{4,5,6}.json (hr_row + integer scores, same build id)
           prep/validate_join.py (independent join-integrity check)  ·  prep/check_assets.py (built-site scan)

browser: data.ts (columnar) ► filters.ts (one workforce mask) ─┬► metrics.ts (workforce + manager registry)
                                                               └► survey.ts (respondent selected when its hr_row is) ► React views + ECharts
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

- **Survey rows (OD-09):** the same script also writes `survey_rows_ds{4,5,6}.json`, from the same build:
  - DS4/DS5/DS6 hashes are verified. Every respondent must map to exactly one workforce row, or the build fails. Respondent IDs must be unique.
  - Only `hr_row` and the integer score measures are written.
  - Both files carry `hr_build`, which is the hr.json content hash. The browser refuses a survey file from another build.
- **`validate_join.py`** checks independently of the build: no import of `build_hr.py`, joins by Employee_ID from the frozen CSVs. Results go to `evidence/join_integrity.json`:
  - J1: every row maps to the correct record, by an 11-field attribute fingerprint, which is unique for every respondent.
  - J2: hr_row is valid.
  - J3: no rows dropped.
  - J4: no duplicates.
  - J5: populations reconcile (DS4 31,377 active; DS5 4,042 active + 1,010 left; DS6 1,601 voluntary leavers).
  - J6: every score equals the source.
  - J7/J9: build ids match.
  - `prep/test_join_tamper.py` confirms the validator fails on a swapped mapping, a dropped row and a build mismatch.
- **`build_survey.py`** (retired lattice; script and outputs kept as evidence): see 5.2.

### 4.3 Filter and metric model
- **Filters** are multi-select, per field. An unknown field or value returns state `invalid`, never silently ignored.
- **Every metric is computed from one mask** through the registry. No chart computes its own formula.
- **Result states:**
  - `valid`
  - `zero`
  - `no_data`: the filtered population is empty
  - `not_applicable`: a filter with no analytical meaning for the metric's population; the message names the filter. For example, termination filters on DS4, whose respondents are all actives.
  - `unsupported`: reserved; not used under OD-07
  - `suppressed`: survey result with 1–4 valid respondents. Neither n nor the value is shown. The insufficient-respondents pop-up appears once per page load, then inline indicators.
  - `invalid`
  - `undefined`: not calculable (zero denominator; or no valid responses)
  - Survey-specific: zero matching respondents is `no_data` ("No matching respondents"), never `not_applicable`.
- **Org drill-down:** BU → Division → Department. The deepest selected level is used.
  - Known data trait (frozen Change Log 19): the 16 division heads sit in their BU's Executive Office department but carry a Division_Name. Division totals include them.
- **Survey metrics (OD-09):** `evaluateSurvey(hr, survey, metric, measure, filters)`.
  - Respondents are selected through the shared workforce mask. Attributes are the respondent's workforce attributes (OD-04: last recorded, so at exit for leavers).
  - Metrics: mean, valid n, Low Intent to Stay count (answers 1–2) and %. Low Intent to Stay is defined for DS4 `Intent_to_Stay_12mo` and DS5 `First_Year_Intent_to_Stay`, pending ChatGPT's registry approval. It is not a flight-risk prediction.
  - Valid-response denominators. The threshold is applied to the valid-response base of the displayed measure.
  - Populations are declared per survey in `SURVEYS` and are never combined.
  - Manager analysis: `MG-FLAG` filters the managers' own rows; `MG-RPT` filters employee rows through `Reports_To_Flagged_Manager`. On survey metrics, `Is_Flagged_Manager` selects the managers' own responses and `Reports_To_Flagged_Manager` selects team members' responses.

### 4.4 Measured performance (container Chrome via Playwright, 3 runs each, same session 2026-12-21; not Kevin's hardware)
| | Previous (lattice, @307d8cc) | Revised (OD-09) |
|---|---|---|
| Data load | 722–822 ms | 752–842 ms |
| Filter recalculation, median | 37–44 ms (9 actions) | 35–44 ms (12 actions, incl. 3–7 attribute filters) |
| Filter recalculation, max | 63–88 ms | 68–87 ms |
| JS heap after run | not measured | 25–45 MB (Chrome `performance.memory`, GC-dependent) |
| Data gz / raw | 1.58 MB / 9.7 MB | 1.56 MB / 8.0 MB (hr 1.34 MB; survey rows 0.22 MB gz) |
| JS bundle gz | 233 KB | 233 KB |
| External requests | 0 | 0 |

There is no material regression. Each recalculation covers all KPIs, the department chart and 6 survey metrics. The scenarios differ: the revised run uses deeper filters. Re-measure on Kevin's hardware before acceptance.

### 4.5 Deployment
Static files under `dashboard/dist`, served from the portfolio site's own origin. The host is not yet chosen; this doesn't block anything before integration.

### 4.6 Known limitations
- Performance has been measured only in the container.
- The POC UI is a technical harness, not the design.

## Part 5: Governance and confidentiality

**Status (OD-09, 2026-12-21): closed for the public synthetic-data demonstration.** Sections 5.1–5.4 are the historical record of the confidentiality workstream, kept as case-study evidence. They are not release criteria. The original 25%-width criterion failed under every tested publication option (checkpoint 3, 2026-12-20). A narrower criterion was approved by ChatGPT on 2026-12-21 and then superseded by OD-09 the same day; it was never reported as passed. Integer validation was sample-only, with 15 cases unresolved. None of this is production privacy certification.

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

**Insufficient-respondents pop-up (OD-09)**, implemented verbatim in `survey.ts`:
"Insufficient Survey Respondents — Survey results are displayed only for groups of five or more respondents. Workforce analytics remain available for your selected filters."
Shown once per page load (in memory) the first time any survey result on the page is suppressed. After dismissal only inline "Fewer than 5 respondents" indicators show. A reload resets it. Tested in Vitest (`OnceNotice`) and Playwright.
*(Retired, OD-07 wording: "Survey Confidentiality Protection — … designed to prevent direct or indirect identification …". Withdrawn because it would be untrue once the synthetic rows are downloadable.)*

**Methodology/Help note (draft, reconcile at UI build):** "All data in this application is synthetic. Survey results are shown only for groups of five or more respondents, which mirrors common enterprise HR practice. In this demonstration the threshold is a display rule only: the underlying synthetic records are available for download. In a production system the threshold would be enforced server-side, with access controls and audit logging."

### 5.6 Public-asset check (updated for OD-09)
`prep/check_assets.py` scans the built site. Synthetic survey score rows and manager markers are permitted. It fails on:
- the field names Employee_ID, Manager_ID or Narrative_Comment;
- any real source ID;
- the first 60 characters of any DS4/DS6 comment;
- any survey asset other than `survey_rows_ds{4,5,6}.json`, including the retired lattice;
- any non-score survey column;
- out-of-range scores;
- secret or credential patterns;
- private config files.

Last run 2026-12-21: 9 files, 0 failures (`evidence/asset_scan.json`). A seeded leak (one real ID plus the retired lattice file) was caught.

Limits: the scan finds known patterns only. "Non-synthetic content" can't be detected automatically. That check rests on the frozen release record and the release-package review.

## Part 6: Test plan
**Current totals (2026-12-22, commit e190241):** Vitest 918 (708 developer tests plus the 210 independent cases), all PASS; Playwright 33; export checker, join integrity 23/23, tamper 3/3, asset scan 0 failures. The detail below is from the 2026-12-21 architecture checkpoint.

Developer tests in place (architecture checkpoint):
- **Vitest (216 tests):**
  - Workforce: 94 tests against `prep/oracle_expected.py`.
  - Survey: 122 tests against `prep/oracle_survey.py`, which has 106 cases computed by pandas from the frozen CSVs joined by Employee_ID:
    - enterprise and every BU per survey;
    - 60 seeded random 1–3 attribute and multi-select cases;
    - n = 1/4/5 boundaries per survey;
    - zero-match cases;
    - inapplicable filters;
    - flagged-manager own vs team responses.
  - Reconciliations: 8,115 low intent to stay of 31,377; populations 31,377/5,052/1,601; 429 = 228/125/76.
  - Missing-response handling (synthetic fixture), build mismatch refused, suppression never leaks n, cross-metric consistency, wording, once-only notice.
- **Playwright:** load; enterprise low intent to stay 8,115; IT + rating 4 + tenure 2–<5 survey results shown; deeper filters trigger the pop-up exactly once; the inline indicator after dismissal; no repeat pop-up; reset returns to 12.3%; zero external requests; timings and heap.
- **Join integrity:** `validate_join.py` (23 checks) and `test_join_tamper.py` (3 negative tests).
- **Asset check:** 5.6.
- **Disclosure tests (5.2, 5.3):** retired from the release gate by OD-09 and kept as evidence.

The pandas oracle is Claude-written, so it is not independent. ChatGPT's expected values are the independent check.

## Part 7: Requirements traceability matrix
*Pending: requirement IDs from Part 1.*
