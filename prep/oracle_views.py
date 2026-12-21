"""Developer oracle for the Views 2-4 metrics (registry package + clarifications C1-C9, 2026-12-21).
pandas on the frozen CSVs; does not read hr.json or any TypeScript. Recomputes the flagged-manager classification from the
Global Rules (must reconcile to 429). Writes dashboard/tests/fixtures/expected_views.json in the independent-case schema.
Not independent validation (Claude-written): ChatGPT's frozen cases are the acceptance evidence.
Usage: python3 -I prep/oracle_views.py <frozen_release_dir>"""
import sys, json, pathlib, random
import numpy as np, pandas as pd
ROOT = pathlib.Path(__file__).resolve().parents[1]; SRC = pathlib.Path(sys.argv[1])
a = pd.read_csv(SRC / 'data/DS1_Active_Employees.csv', low_memory=False)
t = pd.read_csv(SRC / 'data/DS2_Terminations.csv', low_memory=False)
d4 = pd.read_csv(SRC / 'data/DS4_Annual_Survey.csv', low_memory=False)
p = pd.concat([a.assign(Status='Active'), t.assign(Status='Terminated')], ignore_index=True)
p['Tenure_Band'] = pd.cut(p.Years_of_Service, [-np.inf, 1, 2, 5, 10, np.inf], right=False, labels=['<1', '1-<2', '2-<5', '5-<10', '10+']).astype(str)
p['Term_Month'] = p.Termination_Date.str[:7]
p['start'] = p.Hire_Date < '2025-07-01'
# flagged managers, recomputed from the Global Rules
rep = p[p.Manager_ID.notna()]
g = rep.groupby('Manager_ID').agg(n=('Employee_ID', 'nunique'), s=('start', 'sum'), e=('Status', lambda x: (x == 'Active').sum()),
                                  sep=('Status', lambda x: (x == 'Terminated').sum()))
sv = d4.groupby('Manager_ID').agg(r=('Employee_ID', 'count'), its=('Intent_to_Stay_12mo', 'mean'))
g = g.join(sv, how='left')
g['to'] = 100 * g.sep / ((g.s + g.e) / 2)
active_ids = set(a.Employee_ID)
flag = set(g[(g.index.isin(active_ids)) & (g.n >= 5) & (g.r >= 5) & (g.to > 20) & (g.its < 2.8)].index)
assert len(flag) == 429, len(flag)
p['Is_Manager'] = p.Employee_ID.isin(set(p.Manager_ID.dropna()))
p['Is_Flagged_Manager'] = p.Employee_ID.isin(flag)
p['Reports_To_Flagged_Manager'] = p.Manager_ID.isin(flag)
for b in ['Is_Manager', 'Is_Flagged_Manager', 'Reports_To_Flagged_Manager']: p[b] = p[b].map({True: 'Yes', False: 'No'})
TERM = ['Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Eligible_for_Rehire', 'Term_Month']
REQ = {'T-VTO': {'Termination_Type': 'Vol'}, 'T-ITO': {'Termination_Type': 'Inv'}, 'T-RTO': {'Termination_Type': 'Vol', 'Regrettable_Flag': 'Regrettable'}}

def sel(q, f): 
    for k, v in f.items(): q = q[q[k].isin(v)]
    return q

def res(state, value=None): return {'expected_state': state, 'expected_value': value}

def calc(metric, f):
    if 'Status' in f and metric != 'SV-DS4-RR': return res('not_applicable')   # C1: Status stays accepted on survey metrics
    if metric == 'SV-DS4-RR' and 'Status' in f:
        q = sel(p, f); act = q[q.Status == 'Active']
        if len(q) == 0: return res('no_data')
        if len(act) == 0: return res('undefined')
        n = int(act.Employee_ID.isin(set(d4.Employee_ID)).sum()); return res('zero' if n == 0 else 'valid', 100 * n / len(act))
    grp = metric.split('-', 3)[-1] if metric.startswith(('T-SEP-SHARE-', 'W-SHARE-')) else None
    if metric.startswith('T-SEP-SHARE-'): grp = metric[len('T-SEP-SHARE-'):]
    if metric.startswith('W-SHARE-'): grp = metric[len('W-SHARE-'):]
    term = {k: v for k, v in f.items() if k in TERM and k != grp}
    pop = {k: v for k, v in f.items() if k not in TERM and k != grp}
    kind = 'rate' if metric in ('WF-TO', 'T-VTO', 'T-ITO', 'T-RTO') else 'cohort' if metric == 'T-FYH-EXIT' else \
           'sep' if metric.startswith('T-SEP-SHARE') else 'active'
    if term and kind in ('active', 'cohort'): return res('not_applicable')
    for k, need in REQ.get(metric, {}).items():
        if k in f and need not in f[k]: return res('not_applicable')
    if grp and grp not in f: return res('not_applicable')
    q = sel(p, pop)
    if len(q) == 0: return res('no_data')
    act = q[q.Status == 'Active']
    def ratio(num, den, pct=True):
        if den == 0: return res('undefined')
        v = (100 if pct else 1) * num / den
        return res('zero' if v == 0 else 'valid', float(v))
    if kind == 'rate':
        ahc = (q.start.sum() + len(act)) / 2
        s = sel(q[q.Status == 'Terminated'], term)
        for k, need in REQ.get(metric, {}).items(): s = s[s[k] == need]
        return ratio(len(s), ahc)
    if metric == 'T-FYH-EXIT':
        c = q[~q.start]; return ratio(int((c.Status == 'Terminated').sum()), len(c))
    if kind == 'sep':
        s = sel(q[q.Status == 'Terminated'], term); return ratio(len(sel(s, {grp: f[grp]})), len(s))
    if metric.startswith('W-SHARE-'): return ratio(len(sel(act, {grp: f[grp]})), len(act))
    if metric == 'MG-FLAG-SHARE':
        m = act[act.Is_Manager == 'Yes']; return ratio(int((m.Is_Flagged_Manager == 'Yes').sum()), len(m))
    if metric == 'CP-FTE-MED': return res('undefined') if len(act) == 0 else res('valid', float(act.FTE_Base_Salary.median()))
    if metric == 'CP-INCR-MEAN': return res('undefined') if len(act) == 0 else res('valid', float(100 * act['Last_Annual_Salary_Increase_%'].mean()))
    if metric == 'SV-DS4-RR':
        return ratio(int(act.Employee_ID.isin(set(d4.Employee_ID)).sum()), len(act))
    raise ValueError(metric)

M = ['WF-TO', 'T-VTO', 'T-ITO', 'T-RTO', 'T-FYH-EXIT', 'MG-FLAG-SHARE', 'CP-FTE-MED', 'CP-INCR-MEAN', 'SV-DS4-RR']
cases = []
def add(metric, f): cases.append({'id': f'DV-{len(cases)+1:03d}', 'metric': metric, 'filters': f, **calc(metric, f)})
fsets = [{}, {'BU_Name': ['IT']}, {'Dept_Name': ['Escalations']}, {'BU_Name': ['Sales'], 'Gender': ['Female'], 'Last_Performance_Rating': [4, 5]},
         {'Job_Code': [200032], 'Location': ['Philadelphia']}, {'Dept_Name': ['Engineering'], 'Gender': ['Female'], 'Last_Performance_Rating': [5], 'Level_Band': [6]},
         {'Reports_To_Flagged_Manager': ['Yes']}, {'Is_Flagged_Manager': ['Yes']}, {'Market_Position': ['Salary < P25']}]
for f in fsets:
    for m in M: add(m, f)
# termination filters (D-T1 numerator-only; C3 incompatibility; C7 not applicable)
for f in [{'Termination_Type': ['Vol']}, {'Termination_Type': ['Inv']}, {'Termination_Type': ['Vol', 'Inv']}, {'Regrettable_Flag': ['Non-Regrettable']},
          {'Termination_Reason': ['Compensation']}, {'BU_Name': ['IT'], 'Termination_Reason': ['Manager']}, {'Term_Month': ['2026-01']},
          {'Eligible_for_Rehire': ['N']}, {'Status': ['Active']}]:
    for m in M: add(m, f)
# group shares
for fld in ['Termination_Reason', 'Tenure_Band', 'Eligible_for_Rehire', 'Termination_Type']:
    for base in [{}, {'BU_Name': ['Customer Service']}, {'Termination_Type': ['Vol']}]:
        vals = sorted(t[fld].dropna().unique().tolist() if fld in t else p[fld].unique().tolist(), key=str)
        for v in vals: add(f'T-SEP-SHARE-{fld}', {**base, fld: [v]})
    add(f'T-SEP-SHARE-{fld}', {})
for fld in ['Last_Performance_Rating', 'Tenure_Band', 'Level_Band', 'Market_Position', 'Gender', 'FT/PT']:
    for base in [{}, {'BU_Name': ['Finance']}]:
        for v in sorted(p.loc[p.Status == 'Active', fld].dropna().unique().tolist(), key=str):
            add(f'W-SHARE-{fld}', {**base, fld: [v if isinstance(v, str) else int(v)]})
    add(f'W-SHARE-{fld}', {'Termination_Type': ['Vol'], fld: [sorted(p[fld].dropna().unique().tolist(), key=str)[0] if fld in ('Gender', 'FT/PT', 'Market_Position', 'Tenure_Band') else 3]})
rng = random.Random(20261222)
fields = ['BU_Name', 'Division_Name', 'Level_Band', 'Gender', 'Ethnic_Group', 'Tenure_Band', 'Market_Position', 'Last_Performance_Rating', 'FT/PT', 'Location', 'Hire_Source']
for k in range(12):
    f = {}
    for fld in rng.sample(fields, rng.randint(1, 3)):
        vals = sorted(p[fld].dropna().unique().tolist(), key=str); f[fld] = [v if isinstance(v, str) else int(v) for v in rng.sample(vals, min(len(vals), rng.randint(1, 2)))]
    for m in M: add(m, f)
for c in cases:
    for k, v in c['filters'].items(): c['filters'][k] = [x if isinstance(x, str) else int(x) for x in v]
    c['tolerance'] = 0 if c['expected_value'] is None or float(c['expected_value']).is_integer() and c['metric'] not in M else 1e-9
out = ROOT / 'dashboard/tests/fixtures/expected_views.json'
out.write_text(json.dumps({'source': 'prep/oracle_views.py (Claude developer oracle; pandas on frozen CSVs)', 'cases': cases}, indent=1))
from collections import Counter
print(len(cases), Counter(c['expected_state'] for c in cases))
