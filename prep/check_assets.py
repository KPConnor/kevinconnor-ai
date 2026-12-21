"""Public-asset check (OD-09, 2026-12-21): run against the built site (dashboard/dist).
Synthetic survey score rows and manager classification markers are permitted. Fails on: source identifiers,
survey comment text, any survey column other than hr_row + approved score measures, out-of-range scores,
secret/credential patterns, private configuration files.
Usage: python3 -I prep/check_assets.py <frozen_release_dir> <dist_dir>"""
import sys, json, re, pathlib
import pandas as pd
SRC = pathlib.Path(sys.argv[1]) / 'data'; DIST = pathlib.Path(sys.argv[2])
blob = {p: p.read_text(errors='ignore') for p in DIST.rglob('*') if p.is_file()}
ids = set(pd.read_csv(SRC / 'DS1_Active_Employees.csv', usecols=['Employee_ID']).Employee_ID) | \
      set(pd.read_csv(SRC / 'DS2_Terminations.csv', usecols=['Employee_ID']).Employee_ID)
comments = set(pd.read_csv(SRC / 'DS4_Annual_Survey.csv').Narrative_Comment.dropna()) | \
           set(pd.read_csv(SRC / 'DS6_Exit_Survey.csv').Narrative_Comments.dropna())
fails = []
idre = re.compile(r'\bK\d{6}\b')
for p, txt in blob.items():
    for tok in ['Employee_ID', 'Manager_ID', 'Narrative_Comment']:
        if tok in txt: fails.append(f'{p}: contains field name {tok}')
    hits = [m for m in idre.findall(txt) if m in ids]
    if hits: fails.append(f'{p}: {len(hits)} employee/manager IDs e.g. {hits[0]}')
    for c in comments:
        if len(c) > 25 and c[:60] in txt: fails.append(f'{p}: survey comment text'); break
ALLOWED = {'survey_rows_ds4.json': ('DS4_Annual_Survey.csv', 1, 5), 'survey_rows_ds5.json': ('DS5_New_Hire_Survey.csv', 1, 5),
           'survey_rows_ds6.json': ('DS6_Exit_Survey.csv', 0, 10)}
SCORE_COLS = {'Engagement_Score', 'Job_Satisfaction', 'Growth_Opportunities', 'Recognition', 'Work_Life_Balance', 'Trust_in_Leadership',
              'Intent_to_Stay_12mo', 'Manager_Relationship', 'Pay_Benefits', 'Onboarding_Experience', 'Role_Clarity', 'Training_Quality',
              'Manager_Support_First90Days', 'Feeling_Welcome', 'Preparedness_to_Perform', 'First_Year_Intent_to_Stay',
              'Likelihood_to_Recommend_Company'}
for p in DIST.rglob('survey*.json'):
    if p.name not in ALLOWED: fails.append(f'{p}: unexpected survey asset (retired lattice or unknown)'); continue
    d = json.loads(p.read_text()); _, lo, hi = ALLOWED[p.name]
    if set(d) - {'source', 'hr_build', 'survey', 'measures', 'rows', 'columns'}: fails.append(f'{p}: unexpected keys')
    extra = set(d['columns']) - SCORE_COLS - {'hr_row'}
    if extra: fails.append(f'{p}: non-score columns {sorted(extra)}')
    for m in set(d['columns']) & SCORE_COLS:
        v = [x for x in d['columns'][m]['values'] if x is not None]
        if v and (min(v) < lo or max(v) > (10 if m == 'Likelihood_to_Recommend_Company' else 5)): fails.append(f'{p}: {m} out of range')
SECRET = re.compile(r'(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|xox[baprs]-|AIza[0-9A-Za-z_-]{35})')
for p, txt in blob.items():
    if SECRET.search(txt): fails.append(f'{p}: secret/credential pattern')
    if p.name.startswith('.env') or p.suffix in ('.pem', '.key') or p.name in ('.npmrc', 'credentials.json'): fails.append(f'{p}: private config file')
print(json.dumps({'files_checked': len(blob), 'bytes': sum(len(t) for t in blob.values()), 'failures': fails}, indent=1))
sys.exit(1 if fails else 0)
