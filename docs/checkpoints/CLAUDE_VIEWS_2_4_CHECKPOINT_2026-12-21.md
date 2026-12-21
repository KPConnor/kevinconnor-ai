# KPC Dashboard: Consolidated Checkpoint for Views 2–4, Active Filters, PDF and Excel

**From:** Claude (developer) · **Date:** 2026-12-21 · **Repo:** KPConnor/kevinconnor-ai @ `155f4ab` (build `01c3bef`, then `6142b2e` and `155f4ab`)
**Status:** All authorized functional scope is built and developer-validated. **Independent validation is still outstanding:** ChatGPT's frozen expected values for the new metrics have not been received yet. Nothing here is owner-accepted.

## 1. What was built
| Item | Status | Notes |
|---|---|---|
| Turnover & Retention | Built | 6 KPIs (turnover, voluntary, involuntary, regrettable, FY26-hire exit, not eligible for rehire); department chart with Table 8 badges; separations by reason (click to filter); rate by attribute (9 attributes, OD-04 label); tenure mix as shares (D-T2); separations by month (counts only) |
| Employee Experience & Manager Effectiveness | Built | 6 KPIs (DS4 engagement, low intent, participation, DS5 first-year intent, DS6 likelihood to recommend, share of people managers flagged); DS4 nine measures + E-LOWEST (all 9, approved label, ties named); flagged vs other teams table with the D-M1 caption; DS5 still employed vs later left; DS6 measures (0–10 measure kept separate); DS6 by exit reason; flagged managers by BU |
| Workforce & Compensation | Built | 6 KPIs (headcount, median FTE base, median compa-ratio, below P50, mean last increase, rated 4 or 5); composition by 10 attributes; compa-ratio by level (1.00 line); increase and distribution by rating; pay position share + turnover; D-W1 note |
| Active filters strip | Built | Count, a chip for every filter (org included), remove one, Clear all, job titles beside job codes, sidebar highlighting, dashed "not applicable on this view" and red "invalid, not applied" chips |
| Per-view filters (V-4) | Built | Termination filters only on Turnover; elsewhere they stay in the URL as not-applicable chips. Status is never a user filter |
| Excel (.xlsx) | Built | write-excel-file **4.1.21, pinned exact**, lockfile kept, 0 audit findings. One workbook per view: About sheet + one sheet per table |
| Print / Save as PDF | Built | Print stylesheet: landscape, no app chrome, scope header, tables in place of bars, panels kept whole |

## 2. Validation
| Check | Result | Type |
|---|---|---|
| Vitest | **799/799** (91 independent cases unchanged, SHA c31ff92e…; 404 developer oracle cases for views 2–4) | Developer + existing independent |
| Playwright | **33/33**: 16 overview, 14 views/filters/export/print, 3 view-performance tests | Developer |
| Frozen-source integrity | Unchanged; oracle recomputes 429 flagged managers from the frozen CSVs | Developer |
| Runtime asset scan | **0 failures** (one false positive fixed: a code comment said "Manager_ID") | Developer |
| **Independent expected values for new metrics** | **Not yet run: waiting on ChatGPT's frozen cases** | Outstanding |

## 3. Reporting acceptance checklist
| Item | Result | Evidence |
|---|---|---|
| % format accuracy | **Pass [M].** Percentages are stored as fractions with format `0.0%`; 100 % cells across 5 workbooks, 0 outside 0–1. Mixed-unit KPI tables carry a per-cell format. Half counts (e.g. average headcount 909.5) use `#,##0.0` | `prep/check_exports.py`, export_check.json |
| Suppression integrity | **Pass [M].** Fewer than 5 respondents is written as text, never as a number; the suppressed test export has 72 text-state cells and no numeric survey values for those cells | experience_suppressed.xlsx |
| Native Microsoft Excel compatibility | **Not tested.** No Excel in the container. Files open in openpyxl and LibreOffice (converted cleanly). **Kevin needs to open one in real Excel** | 4 sample workbooks attached |
| PDF pagination | **Pass in Chrome [M].** 3–4 landscape Letter pages per view; no panel split across pages; pop-up excluded from print. **Limitation:** some white space where a tall panel moves to the next page. Only Chrome was tested | 4 sample PDFs |

## 4. Performance (container, Chrome headless, 4 cores; not Kevin's hardware)
| View | Median recalc | p95 | Max |
|---|---|---|---|
| Executive Overview | 24.9 ms | 65.6 ms | 67.9 ms |
| Turnover & Retention | 52.9 ms | 80.8 ms | 85.1 ms |
| Experience | 17.5 ms | 22.3 ms | 23.8 ms |
| Workforce | 32.3 ms | 80.8 ms | 82.0 ms |

- **Initial load and data size:** wall load 889 ms; data 1.56 MB gzipped (unchanged); JS 286 KB gzipped (including the Excel writer, about 20 KB); 0 external requests.
- **Regression found and fixed:** the stricter filter rules in the views 2–4 engine (f909795) slowed the overview to a 101 ms median and 389 ms max. Fix: per-field filter masks are cached as pure, bounded memoization. That brought the overview to 25 ms, faster than the last checkpoint (29.3 ms).
- **Verification:** all tests passed after the fix.

## 5. Routine decisions made (no escalation needed)
1. The new charts use HTML bars rather than ECharts. They print, read as tables, and need no new chart modules. The department chart stays ECharts, reused from the overview.
2. The flagged vs other teams comparison is shown as a table, so all five columns are visible.
3. The Excel writer is bundled rather than loaded on demand, so the single desktop file exports offline.
4. Two KPIs are built from approved generic IDs: "Leavers not eligible for rehire" uses `T-SEP-SHARE-Eligible_for_Rehire` = N, and "Rated 4 or 5" uses `W-SHARE-Last_Performance_Rating` = 4, 5. If a filter on that field is set, the card shows the selected values instead.
5. On phones, the month axis shows single letters and hides the value labels. Tables keep the full values.

## 6. Known limitations and open items
| # | Item | Release impact |
|---|---|---|
| 1 | Independent cases for new metrics not yet received or run | **Required for acceptance** |
| 2 | Real Microsoft Excel not tested | **Required:** Kevin to open one workbook |
| 3 | Kevin-hardware performance not measured | Was already open |
| 4 | Print tested in Chrome only; some white space at page breaks | Post-release polish |
| 5 | No screen-reader pass. Tables have captions and header scopes, and bars are labelled buttons | Post-release |
| 6 | DS4 "valid respondents" column shows a state, not a count, when results are suppressed | By design |

## 7. What Kevin can open
- **Full-width desktop copy:** `dashboard/standalone/KPC_Workforce_Intelligence_desktop.html`. It runs by double-click with no server, includes all four views, and exports to Excel offline.
- **Private preview (updated):** https://claude.ai/artifact/Xm8vEouQVnKp3psuPYYyc8. The side panel triggers the mobile layout, so use the desktop file to judge the design.
- **Screenshots, sample workbooks and PDFs:** `dashboard/review/views_2_4_cp_2026-12-21/`. Includes 1672×941, 1440, 1280 and 390 for each view, plus filtered, drilled, pop-up and suppressed states.

## 8. Next step
When ChatGPT's frozen expected values arrive, I run them unedited, report PASS/FAIL, and fix nothing before reporting. Once those pass, the remaining items are Kevin's real-Excel check and owner acceptance.

**Confidence:** High that the calculations match the frozen data. Developer validation is 404 cases against an independent pandas path, but it is not independent validation. Medium on cross-browser print and real-Excel behaviour until they are tested.
