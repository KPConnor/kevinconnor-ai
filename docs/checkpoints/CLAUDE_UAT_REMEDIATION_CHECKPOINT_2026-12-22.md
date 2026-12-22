# KPC Dashboard: Owner UAT Remediation Checkpoint

**From:** Claude (developer). **For:** Kevin and ChatGPT. **Date:** 2026-12-22
**Repository:** KPConnor/kevinconnor-ai, commit `2b785a3` (code), on top of the validated engine at `e190241`
**Dataset:** KPC v9.3.2 (frozen; 18/18 release files match `MANIFEST_SHA256_v9_3_2_RELEASE.txt`)
**Status:** Remediation pass complete. This report is developer validation only, not owner acceptance. Stopping here for Kevin's review.

## 1. Bottom line

- All four views went through one coordinated pass covering editorial wording, info boxes, Excel and print.
- No engine logic, metric definition, business rule, dataset or independent case changed. The only engine file touched is `findings.ts`, and only the manager finding's wording changed (shown in §6).
- 210/210 independent cases still pass, and so do all 918 unit tests and 40/40 browser tests.
- Print went from 6 fragmented pages to 2–3 report-style pages per view.
- The info box that ran off screen now stays inside the window at every size tested, including 150% and 200% zoom.
- **One item needs Kevin's decision (nonblocking).** The survey specification defines the 1–5 and 0–10 scales by number only, with no word labels such as "Strongly disagree". I didn't invent labels. The dashboard now says "1 is the least favourable response and 5 the most favourable", plus "the survey specification defines the scale by its numbers only." If Kevin wants word labels, that is a dataset-specification decision, not a dashboard fix.

## 2. Changes

### Editorial (all four views)
- All user-facing wording now comes from one shared module (`src/ui/copy.ts`), so the same term reads the same everywhere: on cards, info boxes, Excel, print and Methodology.
- Layering follows the authorization: the card title names the measure, the sub-line gives its meaning and base, the info box gives a short interpretation, and Methodology holds the detail and traceability codes.
- **Survey scales:** explained by number, with the direction stated (higher = more favourable). Likelihood to recommend is identified as 0–10.
- **Manager flag:**
  - "Five-part screen" is gone from ordinary text.
  - It now reads: flagged for review when their team combines high turnover with low stated intent to stay, subject to minimum team-size and survey-response rules.
  - It is always paired with: "a prompt for review, not an assessment of the manager's performance". The list of 429 is fixed and is never recomputed by filters.
- **Turnover types:** voluntary, involuntary and regrettable are each defined with their business meaning and formula. "Leavers not eligible for rehire" is defined too.
- **Wording fixes:**
  - "Actives" → "active employees".
  - "Turnover within each group" → "turnover within each performance rating" (and the same for each attribute).
  - Tenure mix is labelled as shares of separations vs. shares of active employees, not rates.
- **Internal references:**
  - OD-04, D-T1, D-T2 and Global_15pct_v1 were removed from ordinary text. They are kept only in Methodology for traceability.
  - For Table 8, the business meaning comes first ("KPC's turnover policy: High 15% or more, Medium 10% to under 15%, Low under 10%"). "Table 8 problem area" became "designated problem area", with its rule explained.
- **Labels that follow filters (scenarios tested):**
  - Workforce rating card: "Rated 3", "Rated 4 or 5", and so on.
  - Turnover rehire card: "Leavers eligible for rehire", "…not eligible…", or "…selected rehire eligibility".
- Synthetic-data disclosures and "descriptive, not causal" qualifiers are kept.

### Interface
- **Info boxes:** fixed once in the shared component. Each box now:
  - Renders above the page.
  - Stays inside the visible window with an 8 px margin.
  - Opens above when there is more room there, and shifts left near the right edge.
  - Scrolls long text instead of clipping it.
  - Repositions on resize and scroll.
  - Still closes with Escape (returning focus to its button) and with an outside click.

### Excel (all four views)
- **About sheet:**
  - Now has "What this workbook is" (a current-view analytical report, not an employee-level extract), build ID, population, filters, period, dataset, timestamp and disclosure.
  - Explains each result label ("Fewer than 5 respondents", "Not applicable", "No matching records", "Not calculable").
  - Has a description for every sheet (none blank).
  - Gives business definitions with formulas for every term on that view. The Overview list covers all 13 items Kevin named.
- **Sheet names:** names over Excel's 31-character limit are now cut at a word boundary with "…", instead of mid-word ("Annual engagement survey all ni"). The Contents list maps each tab name to its full title.
- **Turnover by department** (Overview and Turnover views):
  - Rank.
  - High/Medium/Low classification.
  - Designated problem area.
  - "In dashboard top 6" flag.
  - Separations and average headcount.
  - A final benchmark row, labelled "Enterprise turnover" or "Selection turnover" to match the dashed reference line.
  - All of it uses the existing ranking, band and problem-area logic.
- **Indicator sheets:** each row leads with the figure the dashboard card emphasizes, then the supporting figure and base. On the Overview that means the low-intent **count** (8,115) comes first and the 25.9% second.
- Numbers stay numeric with Excel formats (percentages as true percentages, means to 1 dp, compa-ratio to 2 dp). Suppressed survey results stay text.
- **Protected View:** no change. It is Windows marking any downloaded file. The files open cleanly in openpyxl and pass the export checker, so there is no sign the workbook is malformed. The browser's download behaviour can't remove it, and the authorization says not to weaken security.

### PDF / print (all four views)
- **Report header** on every printout: a navy band with the title, "Human-Led. AI-Enabled.", the view name and the generation time. Below it, filters, period, dataset and build, plus the disclosure.
- **Layout and charts:**
  - KPIs print in 3 columns; panels keep their dashboard grid.
  - The department chart prints as the chart (the renderer was switched to SVG so it scales cleanly), with its badges and flags.
  - Key Findings print side by side with the chart.
- **Page furniture:** a footer on every page reads "KPC Workforce Intelligence · Synthetic data · KPC v9.3.2" with "Page X of Y". Buttons, drill links and table toggles are hidden.
- **Print / PDF button:** it now opens a short guidance box first: choose Save as PDF, turn off "Headers and footers" (this removes the browser's file path and date), and turn on "Background graphics". Then it opens the print dialog. Browsers don't let a page switch those settings itself.
- **Page counts** (Letter landscape, measured): Overview 2, Turnover 3, Experience 2, Workforce 2.
- **Known layout gap:** Turnover page 1 holds only the header and the KPIs, because the next row of charts doesn't fit underneath. It's readable, but the page has white space. I left it, per the "no perfection" rule.

## 3. Validation (developer)

| Check | Result |
|---|---|
| Frozen v9.3.2 release files vs manifest | 18/18 OK |
| Engine, data and fixtures unchanged since `e190241` | Only `findings.ts` wording (diff in §6); `public/data`, the prep data scripts and test fixtures are unchanged |
| Independent cases (91 + 119) | **210/210 PASS** (inside the 918) |
| Unit and regression (Vitest) | 918/918 |
| Browser tests (Playwright) | 40/40. 7 are new: info box in the viewport at 1672×941, 1280×800, 1280×800 at 150% and 200% zoom, and 390×844 (three info boxes each, incl. market pay); KPI labels for rating and rehire filters; print guidance |
| Export checker (`prep/check_exports.py`, independent of app code) | Pass on all 5 sample workbooks: percentages in range, no blank Contents, no internal codes anywhere in the workbooks, department sheet columns present |
| Filtered export vs screen (Finance + Female, 4 views) | 24/24 headline and supporting values match the on-screen cards |
| Suppression | Suppressed sample workbook has 73 "Fewer than 5 respondents"-type text cells and no numbers in their place |
| Runtime asset scan | 0 failures (no identifiers, comments or secrets) |
| Standalone file | Opens from disk with 0 network requests, enterprise turnover 12.3% |
| Filters, navigation, reset | Existing browser tests pass unchanged |

Not tested here: real Microsoft Excel on Windows, and Kevin's hardware. Those stay on Kevin's UAT checklist.

## 4. Feedback dispositions

Source: Kevin's written remediation instructions (authoritative) and the original feedback deck, which is preserved unchanged as `uat_2026-12-22/KPC_Exec_Overview_Feedback_ORIGINAL.pptx` (sha256 `8e217a48…9c42a0`) with its screenshots in `feedback_images/`.

| # | Observation (deck slide) | Classification | Disposition |
|---|---|---|---|
| 1 | Info text should be as concise as possible (s1) | Improvement | Implemented: shortened throughout, detail moved to Methodology |
| 2 | Reader has no frame of reference for 1–5 (s1) | Confirmed gap | Resolved within the spec: direction and endpoints explained by number. Word anchors need Kevin's decision (§1) |
| 3 | Market pay info box off screen (s1) | **Confirmed defect** | Fixed in the shared component; tested at 5 sizes |
| 4 | "Who's gonna know what the 5-part screen is?" (s1) | Confirmed defect (wording) | Fixed: business-language rule everywhere |
| 5 | Can Protected View be avoided? (s2) | Resolved concern | No change: standard Windows downloaded-file behaviour; workbook verified well-formed |
| 6 | Landscape OK, but print should be much truer to screen (s2) | Confirmed defect | Implemented: report-style print, 2–3 pages |
| 7 | About tab should define all terms for the view (s3) | Confirmed gap | Implemented on all four views |
| 8 | Contents entry for the turnover indicator is blank (s3) | **Confirmed defect** | Fixed: every sheet described; checker enforces it |
| 9 | "Table 8 reference" not understood (s3) | Confirmed defect (wording) | Fixed: business meaning first, code only in Methodology |
| 10 | "Within each performance rating", not "group" (s3) | Confirmed defect (wording) | Fixed for every attribute breakdown |
| 11 | OD-04 and tenure-mix parentheticals unexplained (s3) | Confirmed defect (wording) | Fixed: plain "last recorded value" explanation; tenure mix labelled as shares |
| 12 | Voluntary, involuntary and regrettable not defined (s3) | Confirmed gap | Implemented: each defined in the UI, Excel and Methodology |
| 13 | Excel doesn't align with the Overview; department chart and Key Findings seem missing (s4) | Partly resolved concern | Data and Key Findings were already present (ChatGPT confirmed). Implemented: department sheet now carries rank, classification, problem area, top-6 flag and benchmark; headline measures match the cards |
| 14 | KPI label consistency (rating, rehire filters) | Confirmed defect (from the written instructions) | Fixed and tested |
| — | Turnover print page 1 white space | Deferred (cosmetic) | Not required for release |
| — | Word labels for survey scales | Deferred, owner decision | See §1 |

## 5. Deliverables

All under `/mnt/project-files/dashboard/`:
- `standalone/KPC_Workforce_Intelligence_desktop.html`: updated desktop file (sha256 `bbe3501a…21fe08bb`), built from `2b785a3`. The previous validated build is kept as `archive_…_e190241.html`.
- `review/uat_2026-12-22/samples/excel/`: one workbook per view filtered to Finance + Female, plus a suppressed survey example.
- `review/uat_2026-12-22/samples/pdf_enterprise/` and `pdf_filtered_finance/`: four PDFs each.
- `review/uat_2026-12-22/`: original feedback deck, its images, and a screenshot of the market-pay info box at the right edge.

## 6. The only engine-file change (wording)

```
- "N managers' teams meet the five-part retention-risk screen… A reason to look, not a finding about the managers."
+ "N managers are flagged for review because their teams combine high turnover with low stated intent to stay…
+  A prompt for review, not an assessment of the managers' performance."
- title 'Manager screening'   + title 'Managers flagged for review'
```

The finding's numbers, scope and logic are unchanged.

## 7. Open items

1. Kevin's UAT: real Excel, print from his browser, speed on his PC.
2. Decide whether to define word labels for the survey scales (dataset specification; recommend leaving numbers-only for v1).
3. Final owner acceptance remains separate. No publication.

Confidence: high that analytics are unchanged (test and diff evidence above); medium-high on print, since the PDFs were made in headless Chrome and Kevin's browser's margins and settings may shift page breaks slightly.
