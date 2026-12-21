"""Developer oracle for survey metrics (pandas, straight from frozen CSVs; never reads the runtime assets or TS code).
Joins each frozen survey file to DS1/DS2 by Employee_ID, derives Tenure_Band and flag fields independently, and
computes expected n, mean, low-intent count/% under seeded filter cases. Writes dashboard/tests/fixtures/expected_survey.json.
Not independent validation (same author); ChatGPT's expected values are the independent check.
Usage: python3 -I prep/oracle_survey.py <frozen_release_dir>
"""
import sys, json, pathlib, random, itertools
import numpy as np, pandas as pd
ROOT = pathlib.Path(__file__).resolve().parents[1]; SRC = pathlib.Path(sys.argv[1]); MIN_N = 5
a = pd.read_csv(SRC / 'data/DS1_Active_Employees.csv', low_memory=False).assign(Status='Active')
t = pd.read_csv(SRC / 'data/DS2_Terminations.csv', low_memory=False).assign(Status='Terminated')
flag = set(pd.read_csv((SRC.parent / 'v9_3_2_audit/results/flagged_managers_v932.csv' if SRC.name == 'v9_3_2_final' else SRC.parent / 'v9_3_1_audit/change_logs/flagged_managers_v931.csv')).Manager_ID)
p = pd.concat([a, t], ignore_index=True)
p['Tenure_Band'] = pd.cut(p.Years_of_Service, [-np.inf, 1, 2, 5, 10, np.inf], right=False,
                          labels=['<1', '1-<2', '2-<5', '5-<10', '10+']).astype(str)
p['Is_Flagged_Manager'] = np.where(p.Employee_ID.isin(flag), 'Yes', 'No')
p['Reports_To_Flagged_Manager'] = np.where(p.Manager_ID.isin(flag), 'Yes', 'No')
S = {'DS4': ('DS4_Annual_Survey.csv', ['Engagement_Score', 'Intent_to_Stay_12mo', 'Manager_Relationship', 'Pay_Benefits'], 'Intent_to_Stay_12mo'),
     'DS5': ('DS5_New_Hire_Survey.csv', ['Onboarding_Experience', 'First_Year_Intent_to_Stay'], 'First_Year_Intent_to_Stay'),
     'DS6': ('DS6_Exit_Survey.csv', ['Manager_Relationship', 'Likelihood_to_Recommend_Company', 'Pay_Benefits'], None)}
INAPPLICABLE = {'DS4': ['Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Eligible_for_Rehire'], 'DS5': [], 'DS6': []}
data = {}
for k, (f, ms, _) in S.items():
    s = pd.read_csv(SRC / 'data' / f, usecols=['Employee_ID'] + ms)
    data[k] = s.merge(p.drop(columns=[c for c in ms if c in p.columns]), on='Employee_ID', how='left', validate='one_to_one')

def expect(k, filters):
    if any(v for f, v in filters.items() if f in INAPPLICABLE[k]): return {'state': 'not_applicable'}
    q = data[k]
    for f, vals in filters.items(): q = q[q[f].isin(vals)]
    out = {'matched': len(q)}
    if len(q) == 0: return {**out, 'state': 'no_data'}
    _, ms, lit = S[k]; res = {}
    for m in ms:
        n = int(q[m].notna().sum())
        res[m] = {'state': 'suppressed'} if n < MIN_N else {'state': 'valid', 'n': n, 'mean': float(q[m].mean())}
    if lit:
        n = int(q[lit].notna().sum()); low = int((q[lit] <= 2).sum())
        res['LIT'] = {'state': 'suppressed'} if n < MIN_N else {'state': 'zero' if low == 0 else 'valid', 'n': n, 'low': low, 'pct': 100 * low / n}
    return {**out, 'state': 'computed', 'measures': res}

cases = []
def add(name, k, f): cases.append({'name': name, 'survey': k, 'filters': f, 'expected': expect(k, f)})
for k in S:
    add(f'{k} enterprise', k, {})
    for bu in sorted(data[k].BU_Name.dropna().unique()): add(f'{k} BU {bu}', k, {'BU_Name': [bu]})
fields = ['BU_Name', 'Division_Name', 'Dept_Name', 'Level_Band', 'Gender', 'Ethnic_Group', 'Tenure_Band', 'Market_Position',
          'Last_Performance_Rating', 'FT/PT', 'Location', 'Hire_Source', 'Job_Code', 'Is_Flagged_Manager', 'Reports_To_Flagged_Manager']
rng = random.Random(20261221)
for k in S:
    for i in range(20):
        f = {}
        for fld in rng.sample(fields, rng.randint(1, 3)):
            vals = sorted(data[k][fld].dropna().unique().tolist(), key=str)
            f[fld] = rng.sample(vals, min(len(vals), rng.randint(1, 2)))
        add(f'{k} random {i}', k, {f2: [v if isinstance(v, str) else int(v) for v in vs] for f2, vs in f.items()})
# boundary cases: find filters with exactly 1, 4 and 5 respondents
for k in S:
    d = data[k]; g = d.groupby(['Dept_Name', 'Job_Code']).size()
    for target in (1, 4, 5):
        hit = g[g == target]
        if len(hit): dept, jc = hit.index[0]; add(f'{k} boundary n={target}', k, {'Dept_Name': [dept], 'Job_Code': [jc]})
# zero matching respondents, inapplicable filters, flag analysis, multi-select
add('DS4 terminated -> no respondents', 'DS4', {'Status': ['Terminated']})
add('DS6 active -> no respondents', 'DS6', {'Status': ['Active']})
add('DS6 involuntary -> no respondents (applicable, zero)', 'DS6', {'Termination_Type': ['Inv']})
add('DS4 termination reason -> not applicable', 'DS4', {'Termination_Reason': ['Compensation']})
add('DS5 later leavers', 'DS5', {'Status': ['Terminated']})
add('DS4 flagged managers own responses (MG-FLAG sense)', 'DS4', {'Is_Flagged_Manager': ['Yes']})
add('DS4 employees reporting to flagged managers (MG-RPT sense)', 'DS4', {'Reports_To_Flagged_Manager': ['Yes']})
add('DS4 IT rating 4-5 (multi-select)', 'DS4', {'BU_Name': ['IT'], 'Last_Performance_Rating': [4, 5]})
add('DS4 IT rating 4-5 tenure 2-<5', 'DS4', {'BU_Name': ['IT'], 'Last_Performance_Rating': [4, 5], 'Tenure_Band': ['2-<5']})
add('DS6 IT rating 4-5', 'DS6', {'BU_Name': ['IT'], 'Last_Performance_Rating': [4, 5]})
out = ROOT / 'dashboard/tests/fixtures/expected_survey.json'
out.write_text(json.dumps({'source': 'prep/oracle_survey.py (pandas on frozen CSVs)', 'min_n': MIN_N, 'cases': cases}, indent=1, default=lambda o: o.item() if hasattr(o, 'item') else str(o)))
st = {}
for c in cases: st[c['expected']['state']] = st.get(c['expected']['state'], 0) + 1
print('cases', len(cases), st, 'DS4 enterprise LIT', cases[0]['expected']['measures']['LIT'])
