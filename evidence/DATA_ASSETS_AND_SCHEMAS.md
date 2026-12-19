# Browser-accessible assets and schemas (as of checkpoint 2)

Everything in `dashboard/dist` is served to the browser. There are 9 files, and no reference tables are shipped yet.

| File | Contents | Source |
|---|---|---|
| index.html, assets/index-*.js, assets/index-*.css | App code (React, ECharts, engine), plus the approved pop-up and methodology text | build |
| favicon.svg, icons.svg | Vite template icons. Placeholders, to be replaced. | template |
| data/hr.json | Trimmed DS1+DS2 person table: 55,073 rows, no IDs | prep/build_hr.py |
| data/survey_ds4.json, survey_ds5.json, survey_ds6.json | Published survey cells only | prep/build_survey.py |

**Not shipped:** DS3, DS4–DS6 rows, Tables 1–10 and any audit files.

If DS3 is ever shipped, it must be added to the disclosure model. It carries unrounded department means with exact respondent counts. Verified: it matches the DS4 department cells to 1e-15. That is tighter than the ±0.005 rounding the current model assumes.

Table 4 (respondent counts by department) is consistent with published n. Its "Headcount" and "Participation_Rate" columns would need review before shipping.

## hr.json
Format: `{source, rows, columns: {name: {type, dict?, values}}}`. Columns are typed as follows:
- `cat`: dictionary codes, with -1 meaning missing.
- `num`: numbers or null.
- `bool`: 0 or 1.

| Kind | Fields |
|---|---|
| Org | BU_Name, Division_Name, Dept_Name |
| Job and employment | Job_Code, Job_Title, Level_Band, FT/PT, FTE_Percentage, FLSA_Status, Location, Geo_Tier, Hire_Source, Market_Demand |
| Demographics | Gender, Ethnic_Group, Age |
| Tenure | Years_of_Service, Tenure_Band |
| Pay | FTE_Base_Salary, Actual_Base_Salary, P50_Salary, Compa_Ratio, Market_Position, Last_Annual_Salary_Increase_%, Bonus_Target_% |
| Performance | Last_Performance_Rating |
| Status | Status (Active or Terminated), FY_Start_HC |
| Termination (DS2 only) | Termination_Type (Vol/Inv), Termination_Reason, Regrettable_Flag, Eligible_for_Rehire, Term_Month (YYYY-MM) |
| Manager flags | Is_Manager, Is_Flagged_Manager, Reports_To_Flagged_Manager |

**Removed:** Employee_ID, Manager_ID, Hire_Date, Termination_Date (exact). Rows are shuffled with a fixed seed.

## survey_dsN.json
Format: `{source, min_n: 5, measures: [...], cells: [...]}`. Each cell has these fields:

| Field | Values |
|---|---|
| org_level | Company, BU, Division or Department |
| org | Org unit name, or "All" |
| attr | null, or one of the 12 attributes |
| value | The attribute value, or null |
| n | Exact respondent count |
| mean | One value per measure, rounded to 2 dp |

Withheld cells have no entry at all.

## Asset scan: what it checks and what it does not
`prep/check_assets.py` checks the following:
- the field names Employee_ID, Manager_ID and Narrative_Comment;
- any real DS1/DS2 ID, matching the pattern K + 6 digits;
- the first 60 characters of every DS4/DS6 comment longer than 25 characters;
- any survey cell with n < 5;
- unexpected keys in the survey files.

Result: 9 files, 0 failures (`evidence/asset_scan.json`).

**Limits.** It is a check for direct leaks only. It does not test indirect disclosure. Indirect disclosure is covered by the reconstruction test (`evidence/survey_disclosure_test.json`) and the interval test (`evidence/interval/`). It also does not detect IDs in other formats, paraphrased comments, or information that can be derived by combining hr.json with outside knowledge.
