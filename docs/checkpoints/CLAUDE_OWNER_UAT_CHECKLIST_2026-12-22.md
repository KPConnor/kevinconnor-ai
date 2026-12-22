# KPC Dashboard: Owner UAT Checklist
For: Kevin | 2026-12-22 | Build: commit `e190241`, frozen KPC v9.3.2

**File:** `KPC_Workforce_Intelligence_desktop.html`. Double-click it to open it in Chrome or Edge, full window. It needs no internet connection.
- **SHA-256:** `ac94fc2ff240c0ae93d5e5f37f1860a852527e95ec7d73e82bae299a91a16a3d`.
- I rebuilt it from e190241 today, and the result was byte-identical to this file. So it is the validated engine with the v9.3.2 data.

This UAT covers usability and presentation only. You don't need to recalculate anything. Mark each item Pass, Fail or Note. Only a **material** defect, meaning something wrong, broken or misleading, reopens work. Cosmetic preferences go on a post-release list.

## 1. Visual presentation (each of the four views)
- [ ] The header, navy sidebar and tabs look consistent across Executive Overview, Turnover & Retention, Employee Experience, and Workforce & Compensation.
- [ ] Nothing overlaps, clips or is cut off at your normal window size.
- [ ] Charts, badges and KPI cards are readable, and the colours are restrained.
- [ ] The synthetic-data banner, the v9.3.2 label and "Human-Led. AI-Enabled." appear.

## 2. Filters, cross-filtering and resets
- [ ] Choosing a BU narrows the division and department lists, and every number on the view changes at once. There is no Apply button.
- [ ] The Active Filters strip shows the count and a chip for each filter. ✕ removes one filter; Clear All removes them all.
- [ ] Clicking a breadcrumb or a department bar drills down. Clicking a breadcrumb goes back up.
- [ ] Filters stay set when you switch views. A filter that doesn't apply on a view shows as "not applicable"; it is not silently dropped.
- [ ] Reload the page: the filters come back, because they are saved in the address.
- [ ] Reset returns everything to the enterprise view.
- [ ] Select a small group (for example one department, one rating and one tenure band). The "Insufficient Survey Respondents" pop-up appears once. After you dismiss it, inline indicators stay.

## 3. KPI label consistency under filters
- [ ] KPI titles and sub-lines name the selected population, not "enterprise", whenever a filter is set.
- [ ] Wherever a finding is enterprise context rather than about your selection, it says so.
- [ ] Rates show their counts: hover or open the table to see separations and average headcount.
- [ ] The manager KPI says "Managers flagged for review", and its wording doesn't imply poor performance.

## 4. Excel export (native Microsoft Excel)
- [ ] Export Excel on each view, then open the files in real Excel. They should open with no repair prompt.
- [ ] The About sheet shows the filters, population, reporting period, v9.3.2 and the synthetic-data disclosure.
- [ ] Percentages appear as %, counts as whole numbers, and currency correctly.
- [ ] Suppressed survey cells show as text, not numbers.

## 5. PDF (Print / Save as PDF)
- [ ] Print each view to PDF. The filter scope, period, v9.3.2 and the disclosure appear on it.
- [ ] Page breaks don't split tables or cards badly, and no sidebar or button clutter prints.
- [ ] Charts come out as readable tables, with nothing missing compared with the screen.

## 6. Responsiveness on your computer
- [ ] The first load takes a few seconds or less.
- [ ] Filter changes feel instant, including deep multi-filter selections.
- [ ] A narrower window, or 90% and 110% zoom, still lays out cleanly.
- [ ] Optional: note your machine and browser, so the record can show performance on your hardware.

## Sign-off
- **Result:** Accept / Accept with post-release notes / Reject (list material defects).
- **Material defects:** …
- **Post-release notes:** …

After final acceptance, the next workstream is portfolio integration, the case study and publication readiness. Nothing is published before then.
