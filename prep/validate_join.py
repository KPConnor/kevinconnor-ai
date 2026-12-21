"""Independent join-integrity check for OD-09 survey rows (does not import build_hr.py).

Reads the frozen release CSVs (v9.3.2; v9.3.1 still works) and the published runtime assets, and verifies:
  J1 every survey row maps to the correct workforce record (attribute fingerprint vs. source record)
  J2 every hr_row index is a valid integer row of hr.json
  J3 no respondent dropped: published rows == frozen source rows, per survey
  J4 no respondent duplicated: hr_row unique within each survey
  J5 survey populations reconcile to the frozen files (DS4 active, DS5 active+left, DS6 voluntary leavers)
  J6 every published score equals the frozen source score (row by row, all measures)
  J7/J9 all assets come from one build (survey hr_build == hr.json build; hr.json build recomputed from content)
  J8 fingerprint uniqueness: how many survey rows are pinned to exactly one possible workforce row
Usage: python3 -I prep/validate_join.py <frozen_release_dir>   -> evidence/join_integrity.json; exit 1 on any failure
"""
import sys, json, hashlib, pathlib
import pandas as pd

ROOT = pathlib.Path(__file__).resolve().parents[1]; SRC = pathlib.Path(sys.argv[1]) / 'data'
import os; D = pathlib.Path(os.environ.get('KPC_DATA_DIR', ROOT / 'dashboard/public/data'))
hr = json.loads((D / 'hr.json').read_text())
def decode(c):
    if c['type'] == 'cat': return [None if k < 0 else c['dict'][k] for k in c['values']]
    return c['values']
H = pd.DataFrame({k: decode(v) for k, v in hr['columns'].items()})
res = {'checks': {}, 'detail': {}}; ok = True
def check(name, cond, detail=None):
    global ok
    res['checks'][name] = bool(cond); ok &= bool(cond)
    if detail is not None: res['detail'][name] = detail

rebuilt = hashlib.sha256(json.dumps(hr['columns'], separators=(',', ':'), sort_keys=True).encode()).hexdigest()[:16]
check('J7_hr_build_matches_content', rebuilt == hr['build'], {'build': hr['build'], 'recomputed': rebuilt})

a = pd.read_csv(SRC / 'DS1_Active_Employees.csv', low_memory=False).assign(Status='Active')
t = pd.read_csv(SRC / 'DS2_Terminations.csv', low_memory=False).assign(Status='Terminated')
FP = ['Dept_Name', 'Job_Code', 'Level_Band', 'Location', 'Gender', 'Ethnic_Group', 'Age', 'FTE_Base_Salary',
      'Years_of_Service', 'Hire_Source', 'Status']
people = pd.concat([a, t], ignore_index=True).set_index('Employee_ID')[FP]
norm = lambda df: df.astype(str).apply(lambda col: col.str.replace(r'\.0$', '', regex=True))
Hfp = norm(H[FP].copy()); Hkey = Hfp.agg('|'.join, axis=1); keycount = Hkey.value_counts()

FILES = {'ds4': 'DS4_Annual_Survey.csv', 'ds5': 'DS5_New_Hire_Survey.csv', 'ds6': 'DS6_Exit_Survey.csv'}
for k, fname in FILES.items():
    sv = json.loads((D / f'survey_rows_{k}.json').read_text()); src = pd.read_csv(SRC / fname)
    r = pd.Series(sv['columns']['hr_row']['values'])
    check(f'J9_{k}_same_build', sv['hr_build'] == hr['build'])
    check(f'J2_{k}_hr_row_valid', r.notna().all() and (r == r.round()).all() and r.between(0, hr['rows'] - 1).all())
    check(f'J3_{k}_no_rows_dropped', sv['rows'] == len(src) == len(r), {'published': sv['rows'], 'frozen': len(src)})
    check(f'J4_{k}_no_duplicates', r.is_unique and src.Employee_ID.is_unique)
    mism = {m: int((pd.Series(sv['columns'][m]['values']) != src[m].reset_index(drop=True)).sum()) for m in sv['measures']}
    check(f'J6_{k}_scores_match_source', sum(mism.values()) == 0, mism)
    exp = norm(people.loc[src.Employee_ID].reset_index(drop=True)); got = Hfp.iloc[r.astype(int)].reset_index(drop=True)
    bad = int((exp != got).any(axis=1).sum())
    check(f'J1_{k}_maps_to_correct_record', bad == 0, {'rows_with_fingerprint_mismatch': bad})
    uniq = int((keycount.loc[Hkey.iloc[r.astype(int)]].to_numpy() == 1).sum())
    res['detail'][f'J8_{k}_fingerprint_unique_rows'] = {'unique': uniq, 'of': len(r)}
    st = H.Status.iloc[r.astype(int)].value_counts().to_dict()
    tt = H.Termination_Type.iloc[r.astype(int)].value_counts().to_dict()
    pop = {'ds4': st == {'Active': len(src)}, 'ds5': st == {'Active': 4042, 'Terminated': 1010},
           'ds6': st == {'Terminated': len(src)} and tt == {'Vol': len(src)}}[k]
    check(f'J5_{k}_population', pop, {'status': st, 'termination_type': tt})
check('J0_no_identifier_columns', not any(c in hr['columns'] for c in ['Employee_ID', 'Manager_ID']))
res['all_passed'] = ok
(pathlib.Path(os.environ.get('KPC_JOIN_OUT', ROOT / 'evidence/join_integrity.json'))).write_text(json.dumps(res, indent=1))
print(json.dumps(res['checks'])); print(json.dumps({k: v for k, v in res['detail'].items() if k.startswith('J8') or k.startswith('J5')}))
sys.exit(0 if ok else 1)
