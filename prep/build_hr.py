"""Build the browser workforce table from the frozen KPC v9.3.1 release.

Reads DS1, DS2 and DS4 (DS4 only to compute the fixed manager flag; no survey
value leaves this script). Writes:
  dashboard/public/data/hr.json   columnar, dictionary-encoded, no Employee_ID/Manager_ID
  evidence/prep_provenance.json   input hashes vs frozen manifest, row counts, checks
Usage: python3 -I prep/build_hr.py <frozen_release_dir> <manifest_path>
"""
import sys, json, hashlib, pathlib
import numpy as np, pandas as pd

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = pathlib.Path(sys.argv[1]); MANIFEST = pathlib.Path(sys.argv[2])
FY_START = '2025-07-01'
FLAG_MIN_RESP, FLAG_MIN_REPORTS, FLAG_TO, FLAG_ITS = 5, 5, 0.20, 2.8   # spec Global Rules: Flagged manager
TENURE_BREAKS = [-np.inf, 1, 2, 5, 10, np.inf]                           # Kevin 2026-12-18: <1, 1-<2, 2-<5, 5-<10, 10+
TENURE_LABELS = ['<1', '1-<2', '2-<5', '5-<10', '10+']

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
manifest = {}
for line in MANIFEST.read_text().splitlines():
    if line and not line.startswith('#'):
        h, path = line.split(None, 1); manifest[path.strip().lstrip('./')] = h
inputs = {}
for f in ['DS1_Active_Employees.csv', 'DS2_Terminations.csv', 'DS4_Annual_Survey.csv']:
    h = sha(SRC / 'data' / f); exp = manifest.get('data/' + f)
    assert h == exp, f'{f} hash {h} != manifest {exp}'
    inputs[f] = h

a = pd.read_csv(SRC / 'data/DS1_Active_Employees.csv', low_memory=False)
t = pd.read_csv(SRC / 'data/DS2_Terminations.csv', low_memory=False)
s = pd.read_csv(SRC / 'data/DS4_Annual_Survey.csv', usecols=['Employee_ID', 'Manager_ID', 'Intent_to_Stay_12mo'])

# ---- fixed enterprise manager flag (same rule as v9_3_1_audit/scripts/flag93_1.py) ----
tm = pd.concat([a[['Employee_ID', 'Manager_ID', 'Hire_Date']].assign(left=False),
                t[['Employee_ID', 'Manager_ID', 'Hire_Date']].assign(left=True)])
tm['start'] = tm.Hire_Date < FY_START
g = tm.groupby('Manager_ID').agg(all_reports=('Employee_ID', 'size'), terms=('left', 'sum'), start=('start', 'sum'))
g['end'] = g.all_reports - g.terms; g['to_avg'] = g.terms / ((g.start + g.end) / 2)
sv = s.groupby('Manager_ID').agg(resp=('Employee_ID', 'size'), its=('Intent_to_Stay_12mo', 'mean'))
G = g.join(sv); G['active'] = G.index.isin(a.Employee_ID)
flagged = set(G[(G.its < FLAG_ITS) & (G.resp >= FLAG_MIN_RESP) & (G.to_avg > FLAG_TO)
               & (G.all_reports >= FLAG_MIN_REPORTS) & G.active].index)
ref = set(pd.read_csv(SRC.parent / 'v9_3_1_audit/change_logs/flagged_managers_v931.csv').Manager_ID)
assert flagged == ref and len(flagged) == 429, (len(flagged), len(flagged ^ ref))
managers = set(a.Manager_ID.dropna()) | set(t.Manager_ID.dropna())

# ---- trimmed person table ----
keep = ['BU_Name', 'Division_Name', 'Dept_Name', 'Job_Code', 'Job_Title', 'Level_Band', 'FT/PT', 'FTE_Percentage',
        'FLSA_Status', 'Location', 'Geo_Tier', 'Gender', 'Ethnic_Group', 'Age', 'Hire_Date', 'Years_of_Service',
        'Hire_Source', 'FTE_Base_Salary', 'Actual_Base_Salary', 'P50_Salary', 'Compa_Ratio', 'Market_Position',
        'Last_Performance_Rating', 'Last_Annual_Salary_Increase_%', 'Bonus_Target_%', 'Market_Demand']
term = ['Termination_Type', 'Termination_Reason', 'Termination_Date', 'Regrettable_Flag', 'Eligible_for_Rehire']
p = pd.concat([a[['Employee_ID', 'Manager_ID'] + keep].assign(Status='Active'),
               t[['Employee_ID', 'Manager_ID'] + keep + term].assign(Status='Terminated')], ignore_index=True)
assert p.Employee_ID.is_unique
p['FY_Start_HC'] = p.Hire_Date < FY_START
p['Tenure_Band'] = pd.cut(p.Years_of_Service, TENURE_BREAKS, right=False, labels=TENURE_LABELS).astype(str)
p['Is_Manager'] = p.Employee_ID.isin(managers)
p['Is_Flagged_Manager'] = p.Employee_ID.isin(flagged)
p['Reports_To_Flagged_Manager'] = p.Manager_ID.isin(flagged)
p['Term_Month'] = p.Termination_Date.str[:7]
p = p.drop(columns=['Employee_ID', 'Manager_ID', 'Hire_Date', 'Termination_Date'])  # identifiers and exact dates out
p = p.sample(frac=1, random_state=20261218).reset_index(drop=True)                    # row order carries no ID order

cols = {}
for c in p.columns:
    v = p[c]
    if v.dtype == bool:
        cols[c] = {'type': 'bool', 'values': v.astype(int).tolist()}
    elif pd.api.types.is_numeric_dtype(v):
        cols[c] = {'type': 'num', 'values': [None if pd.isna(x) else round(float(x), 4) for x in v]}
    else:
        cat = pd.Categorical(v.where(v.notna(), None))
        cols[c] = {'type': 'cat', 'dict': [str(x) for x in cat.categories],
                   'values': [int(x) for x in cat.codes]}   # -1 = missing
out = ROOT / 'dashboard/public/data/hr.json'
out.write_text(json.dumps({'source': 'KPC v9.3.1 synthetic release', 'rows': len(p), 'columns': cols}, separators=(',', ':')))

prov = {'inputs_sha256_match_frozen_manifest': inputs, 'manifest': str(MANIFEST.name),
        'rows': {'DS1': len(a), 'DS2': len(t), 'hr_json': len(p)},
        'checks': {'flagged_managers': len(flagged), 'matches_flagged_managers_v931_csv': True,
                   'fy_start_headcount': int(p.FY_Start_HC.sum()), 'fy_end_headcount': len(a),
                   'company_turnover_pct': round(100 * len(t) / ((int(p.FY_Start_HC.sum()) + len(a)) / 2), 2)},
        'removed_fields': ['Employee_ID', 'Manager_ID', 'Hire_Date', 'Termination_Date (kept as month)',
                           'all DS4/DS5/DS6 values'],
        'output': {'path': 'dashboard/public/data/hr.json', 'sha256': sha(out), 'bytes': out.stat().st_size}}
(ROOT / 'evidence/prep_provenance.json').write_text(json.dumps(prov, indent=2))
print(json.dumps(prov['checks']), prov['output'])
