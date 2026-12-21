"""Developer oracle for the Executive Overview metrics added 2026-12-21 (pandas on frozen CSVs; does not read hr.json).
Writes dashboard/tests/fixtures/expected_overview.json:
  - population and pay-position metrics for the enterprise, each BU and 15 seeded random filter sets
  - department turnover with the frozen DS3 Turnover_Band / Problem_Area_Flag (Table 8) for every surveyed department
Not independent validation (Claude-written). Usage: python3 -I prep/oracle_overview.py <frozen_release_dir>
"""
import sys, json, pathlib, random
import numpy as np, pandas as pd
ROOT = pathlib.Path(__file__).resolve().parents[1]; SRC = pathlib.Path(sys.argv[1])
a = pd.read_csv(SRC / 'data/DS1_Active_Employees.csv', low_memory=False)
t = pd.read_csv(SRC / 'data/DS2_Terminations.csv', low_memory=False)
ds3 = pd.read_csv(SRC / 'data/DS3_Engagement_Summary.csv', usecols=['BU_Name', 'Dept_Name', 'Turnover_Rate', 'Turnover_Band', 'Problem_Area_Flag'])
p = pd.concat([a.assign(Status='Active'), t.assign(Status='Terminated')], ignore_index=True)
p['Tenure_Band'] = pd.cut(p.Years_of_Service, [-np.inf, 1, 2, 5, 10, np.inf], right=False,
                          labels=['<1', '1-<2', '2-<5', '5-<10', '10+']).astype(str)

def metrics(q):
    act = q[q.Status == 'Active']; trm = q[q.Status == 'Terminated']; vol = trm[trm.Termination_Type == 'Vol']
    start = int((q.Hire_Date < '2025-07-01').sum())
    below = act.Market_Position.isin(['Salary < P25', 'P25 <= Salary < P50'])
    return {'WF-OBS': len(q), 'WF-BHC': start, 'WF-AHC': (start + len(act)) / 2, 'WF-VSEP': len(vol),
            'WF-REGN': int((vol.Regrettable_Flag == 'Regrettable').sum()),
            'CP-CR-MED': None if len(act) == 0 else float(act.Compa_Ratio.median()),
            'CP-BELOW-P50': None if len(act) == 0 else 100 * float(below.mean())}

cases = [{'name': 'enterprise', 'filters': {}, 'expected': metrics(p)}]
for bu in sorted(p.BU_Name.unique()):
    cases.append({'name': f'BU {bu}', 'filters': {'BU_Name': [bu]}, 'expected': metrics(p[p.BU_Name == bu])})
fields = ['BU_Name', 'Division_Name', 'Level_Band', 'Gender', 'Ethnic_Group', 'Tenure_Band', 'Market_Position',
          'Last_Performance_Rating', 'FT/PT', 'Location']
rng = random.Random(20261221)
for k in range(15):
    f = {}
    for fld in rng.sample(fields, rng.randint(1, 3)):
        vals = sorted(p[fld].dropna().unique().tolist(), key=str); f[fld] = rng.sample(vals, min(len(vals), rng.randint(1, 2)))
    q = p
    for fld, vals in f.items(): q = q[q[fld].isin(vals)]
    cases.append({'name': f'random {k}', 'filters': {k2: [v if isinstance(v, str) else (int(v) if float(v).is_integer() else v) for v in vs] for k2, vs in f.items()},
                  'expected': metrics(q)})
depts = []
for r in ds3.itertuples():
    q = p[p.Dept_Name == r.Dept_Name]; act = (q.Status == 'Active').sum(); start = (q.Hire_Date < '2025-07-01').sum()
    rate = 100 * (q.Status == 'Terminated').sum() / ((start + act) / 2)
    assert abs(round(rate, 2) - r.Turnover_Rate) < 1e-9, (r.Dept_Name, rate, r.Turnover_Rate)
    depts.append({'bu': r.BU_Name, 'dept': r.Dept_Name, 'rate': rate, 'band': r.Turnover_Band, 'problem': bool(r.Problem_Area_Flag)})
out = ROOT / 'dashboard/tests/fixtures/expected_overview.json'
out.write_text(json.dumps({'source': 'prep/oracle_overview.py (pandas on frozen CSVs + frozen DS3 Table 8 flags)', 'cases': cases,
                           'departments': depts}, indent=1, default=float))
print('cases', len(cases), 'departments', len(depts), 'enterprise', cases[0]['expected'])
