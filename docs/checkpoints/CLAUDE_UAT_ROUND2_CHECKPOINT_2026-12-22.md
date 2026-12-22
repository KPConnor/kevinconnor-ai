# KPC Workforce Intelligence: UAT Round 2 Remediation Checkpoint

**From:** Claude (developer) · **For:** Kevin and ChatGPT · **Date:** 22 Dec 2026
**Scope:** Kevin's consolidated instruction covering UAT-017 to UAT-038
**Build:** commit `4edfd07` (code), with the records in the following commit · **Dataset:** KPC v9.3.2 (frozen, unchanged)

## 1. Bottom line

- Every item from UAT-017 to UAT-038 is fixed, implemented or dispositioned.
- No calculation, dataset, business rule or threshold changed.
- Two release gates remain:
  - ChatGPT's independent statistical verification (Workstream E; the package went to Kevin earlier today).
  - Kevin's final owner acceptance.
- **Release-readiness recommendation:** ready for focused owner acceptance testing now. Not ready to publish until both gates are closed.

**Confidence:**
- High that the functional fixes work: each has a focused automated test, and the full suites pass.
- Medium-high on the editorial sweep. It covers every view, the definitions, findings, Methodology and the exports. But wording is judged by reading, and a few phrasings may still catch Kevin's eye.

## 2. Frozen dataset and analytical integrity

| Check | Result |
|---|---|
| v9.3.2 release manifest (SHA-256) | 18 of 18 release files match |
| Independent analytical cases (ChatGPT, 91 + 119) | 210 of 210 pass, expected values untouched |
| Developer unit tests (Vitest, includes the 210) | 918 of 918 pass |
| Browser tests (Playwright) | 52 of 52 pass (40 existing + 12 new for this round) |
| Excel export checker (independent, openpyxl) | All 4 views plus a suppressed case: 0 bad percentage formats, suppressed cells written as text, 0 numbers in suppressed rows |
| Runtime asset scan | 0 failures |
| Engine diff | 3 engine files changed, display text only (finding title, policy labels, survey names). No logic lines changed. |

## 3. Functional defects: root causes and fixes

**A1: Corporate and Human Resources (UAT-017, UAT-038).** Not a filtering defect. The dashboard returns the correct populations, which I checked against the frozen DS1 file.
- **Corporate** is one active person: the CEO, in Office of the CEO, with no division. The dashboard shows headcount 1. Survey cards show "No matching respondents" because the CEO has no annual survey response. Kevin likely read that as "no results".
- **Human Resources:** 2,000 = 1,799 (HR Services) + 200 (Talent Management) + 1 business-unit executive with no division.
- Company-wide, 9 active employees have no division: the CEO and 8 business-unit heads. Nobody is excluded. They count in their business unit and in the enterprise, but in no division.
- **Fix (presentation only):** when a business unit is selected without a division, the sidebar now explains it, for example: "1 person is assigned to Human Resources directly, with no division (business-unit leadership). They are in the Human Resources total but in no division." For Corporate it says that Corporate has no divisions.

**A2: Insufficient Survey Respondents pop-up for Human Resources (UAT-036).** This was a real defect and blocked release; it is fixed.
- **Root cause:** the Employee Experience view raised the dashboard-wide pop-up if *any* cell on the page was suppressed, including single rows of the exit-survey-by-reason table. Several Human Resources exit-reason groups have fewer than 5 respondents, so the pop-up fired while every headline result was valid.
- **Fix:** on every view, the pop-up now appears only when no headline survey result can be shown. Suppressed rows and cells keep their inline "Fewer than 5 respondents" label. The 5-respondent rule itself is unchanged, and the Excel suppression checks still pass.
- I reviewed all four views. The Executive Overview used a similar rule over its two survey KPIs; it now uses the same shared rule. Turnover and Workforce show no survey results.

**A3: Drill-down reversibility (UAT-030).** An "Undo drill-down" button now appears beside the breadcrumb after any chart or table drill.
- Each undo restores the state before that drill, one step at a time.
- Filters that don't apply to the current view (for example, Termination type on the Overview) are kept.
- The button disappears when there is nothing to undo, or when the user changes filters by other means.

## 4. Communication and interpretation (Workstream B)

- **B1:** Low stated intent to stay shows **25.9%** as the headline, with "8,115 of 31,377 annual survey respondents" beneath. The Excel Key indicators sheet follows the same order.
- **B2:** Scores are labeled as scores: "Employee engagement score", "New hire first-year intent to stay score", "Leavers' likelihood to recommend score". The support line reads "Average score on a 1 to 5 scale".
- **B3:** The approved scale (1 Very unfavorable … 5 Very favorable) appears in Methodology, the survey info boxes and the Excel definitions.
  - It is labeled as KPC's interpretive convention, not the original question wording.
  - The "no word labels" statements are gone.
  - The 0 to 10 recommendation scale is unchanged.
- **B4 (criticality):** I found no existing, defensible threshold for any executive KPI except the department-level turnover bands (Table 8). So none was added. Instead, each KPI gets interpretive context:
  - **Turnover:** the info box says the High/Medium/Low bands classify departments, so the enterprise rate is not classified.
  - **Engagement:** 3 is neutral, and no approved target applies.
  - **Market pay:** 1.00 is the market midpoint, and the percentage below P50 is not by itself evidence of underpayment.
  - **Low intent, regrettable exits and managers identified for review:** each is shown as a count or percentage with its denominator, and no severity color.
  - **Owner decision, optional:** if Kevin wants severity colors on these, he would have to set the thresholds. I'm not proposing any, because I have no defensible source for them.
- **B5:** "Managers identified for review" replaces "flagged" across all four views, findings, info boxes, filter labels, Methodology and exports. Internal field names are unchanged. It is always paired with "a prompt for review, not an assessment of the manager's performance".

## 5. Editorial sweep (Workstream C)

One pass over all user-facing text, centralized in the shared wording file where possible:
- American English (color, favorable).
- "annual survey" and "new hire" without hyphens; "compa-ratio" and "first-year exit rate" kept.
- Info boxes start with a capital.
- The duplicated words and the lists of reasons people leave are removed.
- "Share" becomes "Percentage of separations" or "Percentage of active employees" where clearer.
- "The second figure" is replaced by explicit names.
- **Preferred wordings, used as given:**
  - Voluntary turnover rate, verbatim.
  - Regrettable turnover rate vs regrettable percentage of voluntary exits, now defined separately.
  - Rehire eligibility, verbatim.
- **Plain-language replacements for internal references:**
  - OD-04 → "last recorded value: at exit for leavers, at 30 Jun 2026 for active employees".
  - Table 8 policy labels → business wording.
  - "Five-part screen" → high team turnover and low intent to stay, with eligibility.
- **Kept on purpose:**
  - Methodology keeps the technical references (Table 8, Global_15pct_v1, OD-04) for traceability, as instructed.
  - Table 8's own term "potential concern" for IT applications. I briefly changed it, then put it back, because it is the source wording.

## 6. Presentation and interaction (Workstream D)

- **D1 hover:**
  - The info box opens on hover and closes when the pointer leaves the icon and the box.
  - The pointer can move into the box to read or scroll it.
  - Click or tap still pins it open; Escape and keyboard focus still work.
  - Viewport clamping is unchanged.
  - Done once in the shared component.
- **D2:** Methodology (and every dialog) opens at the top, also on reopen. **Root cause:** the dialog put keyboard focus on its OK button at the bottom, and the browser scrolled to it.
- **D3 band colors:** contrast is High 6.6:1, Medium 9.6:1, Low 10.8:1 (WCAG AA needs 4.5:1). Applied to chart badges, the legend, the accessible table and the Excel department sheet. Thresholds are unchanged.
  - High: red background (#B42318), white text.
  - Medium: golden yellow (#F2C230), navy text.
  - Low: light slate blue (#C9D5EA), navy text.
- **D4:**
  - **Root cause:** department names in tables are buttons, and browsers center button text when it wraps.
  - All text labels are now left-aligned and top-aligned; numbers are right-aligned.
- **D5:** one shared header layout. A test confirms that the breadcrumb and the Export and Print buttons sit at identical positions on all four views at 1440 px.
- **Found during review and fixed:** the longer "Manager identified for review" filter labels squeezed the sidebar's "All" value to "A..". Fixed.

## 7. Accepted limitations and no-change items (Workstream F)

- **F1:** the even monthly separation pattern is noted in the Monthly separations info box as a synthetic-data limitation. The data is not regenerated.
- **F2, F3, F4:** market pay metric, "Your selection" and "compa-ratio" are unchanged.
- **Excel Protected View** is unchanged; it is normal for downloaded files.

## 8. Statistical verification (Workstream E)

- Delivered to Kevin earlier today, for ChatGPT: the inventory plus a self-contained zip with frozen data, specifications, generation logic, original validation and a reproduction script.
- Only DS3 stores z-scores. All stored z-scores, gaps, bands and flags reproduce exactly.
- The dashboard uses none of the precomputed statistical fields.
- Conventions for ChatGPT to judge are listed in the package, for example two different reference means, and sample versus population standard deviation (which would move one department from Watch to Critical).
- **E3 (Methodology disclosure) waits for ChatGPT's verdict**, so it describes what was verified.

## 9. Performance (container, one worker; Kevin's hardware not measured)

| View | Median recalculation | Max | Earlier checkpoint median |
|---|---|---|---|
| Executive Overview | 27.0 ms | 72.9 ms | 24.9 ms |
| Turnover & Retention | 61.8 ms | 94.6 ms | 52.9 ms |
| Employee Experience | 20.2 ms | 34.1 ms | 17.5 ms |
| Workforce & Compensation | 37.3 ms | 95.1 ms | 32.3 ms |

- Wall load is 926 ms, with 0 external requests.
- Medians are 2 to 9 ms higher than the earlier checkpoint, and every maximum is under 100 ms. That is within run-to-run noise in this container and well below what a person notices. No optimization was done, per instruction.

## 10. Disposition of UAT-017 to UAT-038

| UAT | Topic | Disposition |
|---|---|---|
| 017 | Corporate returns no results | Not a defect (one person, no survey response); explanatory note added |
| 018 | Info box hover behavior | Implemented (shared component) |
| 019 | Editorial | Fixed in sweep |
| 020 | Dialog opens scrolled down | Defect fixed (focus scroll) |
| 021 | Survey scale labels | Implemented as approved convention |
| 022 | Editorial | Fixed in sweep |
| 023 | Medium vs High color | Implemented, contrast checked |
| 024 | Table text alignment | Defect fixed (button text centering) |
| 025 | Z-scores | Inventory and package delivered; independent verification pending |
| 026–029 | Editorial | Fixed in sweep |
| 030 | Drill-down needs Back button | Undo drill-down implemented |
| 031 | Low intent % first | Implemented, dashboard and Excel |
| 032 | KPI criticality | Context added; no defensible thresholds found, none invented |
| 033 | Editorial | Fixed in sweep |
| 034 | Scores labeled as scores | Implemented |
| 035 | Manager terminology | Implemented everywhere user-facing |
| 036 | HR suppression pop-up | Defect fixed (headline-only rule) |
| 037 | Experience header layout | Fixed and tested on all views |
| 038 | HR 2,000 vs 1,799 + 200 | Not a defect (1 executive with no division); note added |

## 11. Deliverables (project files)

- **Standalone dashboard:** `dashboard/standalone/KPC_Workforce_Intelligence_desktop.html`. The previous build is archived beside it.
- **Screenshots:** `dashboard/review/uat_round2_2026-12-22/screenshots/`. They cover 1672 px views, Corporate, Human Resources, the no-pop-up Experience view, Undo drill-down, the hover box, band colors, Methodology, and 1280 px headers.
- **Samples:** Excel and PDF for each view, plus a suppressed export, in `dashboard/review/uat_round2_2026-12-22/samples/`. These are Finance-filtered test exports.
- **Records:** `DASHBOARD_SPEC.md` acceptance record updated, including the scale convention and the manager terminology.

## 12. Open items for Kevin

1. Focused acceptance test of this build.
2. Optional: whether any executive KPI should get an owner-set severity threshold (B4). Default: no.
3. Pass the statistical package to ChatGPT, if not already done. Release stays gated on its verdict.
