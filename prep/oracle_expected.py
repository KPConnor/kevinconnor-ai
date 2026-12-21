"""Developer test oracle (pandas, straight from the frozen CSVs; does not read hr.json).
Writes dashboard/tests/fixtures/expected_dev.json: baseline + department table + 25 seeded random filter cases.
Not an independent validation: ChatGPT's expected values are the independent check.
Usage: python3 -I prep/oracle_expected.py <frozen_release_dir>
"""
import sys, json, pathlib, random
import numpy as np, pandas as pd
ROOT = pathlib.Path(__file__).resolve().parents[1]; SRC = pathlib.Path(sys.argv[1])
a = pd.read_csv(SRC / 'data/DS1_Active_Employees.csv', low_memory=False)
t = pd.read_csv(SRC / 'data/DS2_Terminations.csv', low_memory=False)
flag = set(pd.read_csv((SRC.parent / 'v9_3_2_audit/results/flagged_managers_v932.csv' if SRC.name == 'v9_3_2_final' else SRC.parent / 'v9_3_1_audit/change_logs/flagged_managers_v931.csv')).Manager_ID)
p = pd.concat([a.assign(Status='Active'), t.assign(Status='Terminated')], ignore_index=True)
p['Tenure_Band'] = pd.cut(p.Years_of_Service, [-np.inf, 1, 2, 5, 10, np.inf], right=False,
                          labels=['<1', '1-<2', '2-<5', '5-<10', '10+']).astype(str)
p['Is_Flagged_Manager'] = np.where(p.Employee_ID.isin(flag), 'Yes', 'No')
p['Reports_To_Flagged_Manager'] = np.where(p.Manager_ID.isin(flag), 'Yes', 'No')

def metrics(q):
    act = q[q.Status == 'Active']; trm = q[q.Status == 'Terminated']
    start = int((q.Hire_Date < '2025-07-01').sum()); den = (start + len(act)) / 2
    vol = trm[trm.Termination_Type == 'Vol']
    return {'WF-HC': len(act), 'WF-SEP': len(trm),
            'WF-TO': None if den == 0 else 100 * len(trm) / den,
            'WF-REG': None if len(vol) == 0 else 100 * (vol.Regrettable_Flag == 'Regrettable').mean(),
            'MG-FLAG': int((q.Is_Flagged_Manager == 'Yes').sum()),
            'MG-RPT': None if len(act) == 0 else 100 * (act.Reports_To_Flagged_Manager == 'Yes').mean()}

cases = [{'name': 'enterprise baseline', 'filters': {}, 'expected': metrics(p)}]
for bu in sorted(p.BU_Name.unique()):
    cases.append({'name': f'BU {bu}', 'filters': {'BU_Name': [bu]}, 'expected': metrics(p[p.BU_Name == bu])})
for d in sorted(p.Dept_Name.unique()):
    cases.append({'name': f'Dept {d}', 'filters': {'Dept_Name': [d]}, 'expected': metrics(p[p.Dept_Name == d])})
fields = ['BU_Name', 'Division_Name', 'Dept_Name', 'Level_Band', 'Gender', 'Ethnic_Group', 'Tenure_Band', 'Market_Position',
          'Last_Performance_Rating', 'FT/PT', 'FLSA_Status', 'Hire_Source', 'Location', 'Reports_To_Flagged_Manager']
rng = random.Random(20261218)
for k in range(25):
    f = {}
    for fld in rng.sample(fields, rng.randint(1, 4)):
        vals = sorted(p[fld].dropna().unique().tolist(), key=str)
        f[fld] = rng.sample(vals, min(len(vals), rng.randint(1, 2)))
    q = p
    for fld, vals in f.items(): q = q[q[fld].isin(vals)]
    cases.append({'name': f'random {k}', 'filters': {k2: [v if isinstance(v, str) else (int(v) if float(v).is_integer() else v) for v in vs] for k2, vs in f.items()},
                  'rows': len(q), 'expected': metrics(q)})
cases.append({'name': 'empty population', 'filters': {'Dept_Name': ['Cybersecurity'], 'Level_Band': ['L8']}, 'expected': None})
out = ROOT / 'dashboard/tests/fixtures/expected_dev.json'
out.write_text(json.dumps({'source': 'prep/oracle_expected.py (pandas on frozen CSVs)', 'cases': cases}, indent=1, default=float))
print('cases', len(cases), 'baseline', cases[0]['expected'])
