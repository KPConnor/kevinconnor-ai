"""Build disclosure-controlled survey aggregates (Option A) from the frozen KPC v9.3.1 release.

Published set: org level (Company, BU, Division, Department) x (no attribute | exactly one attribute).
Rules: scores need 5+ respondents (spec Global Rules: Survey reporting). No comment-derived output here.
Complementary suppression: strong-attacker exact linear reconstruction test over the WHOLE published file.
The attacker is assumed to know which published cells every respondent belongs to. Unknowns are the
respondents' answers. A respondent (or a withheld cell) is exactly recoverable when its indicator vector
lies in the row space of the published cell-membership matrix. Cells are withheld until nothing is.
Only published cells are written: withheld cells carry no value, no n and no entry at all.
Usage: python3 -I prep/build_survey.py <frozen_release_dir>
"""
import sys, json, hashlib, pathlib, itertools, time
import numpy as np, pandas as pd

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = pathlib.Path(sys.argv[1]) / 'data'
MIN_N = 5
TENURE_BREAKS = [-np.inf, 1, 2, 5, 10, np.inf]; TENURE_LABELS = ['<1', '1-<2', '2-<5', '5-<10', '10+']
ATTRS = ['Level_Band', 'Last_Performance_Rating', 'Tenure_Band', 'Market_Position', 'Gender', 'Ethnic_Group',
         'Location', 'FT/PT', 'FLSA_Status', 'Hire_Source', 'Geo_Tier', 'Market_Demand']
ORG = {'Company': None, 'BU': 'BU_Name', 'Division': 'Division_Name', 'Department': 'Dept_Name'}  # Dept_Name is 1:1 with Dept_ID (54 = 54, verified)
SURVEYS = {
  'DS4': ('DS4_Annual_Survey.csv', ['Engagement_Score', 'Job_Satisfaction', 'Growth_Opportunities', 'Recognition',
          'Work_Life_Balance', 'Trust_in_Leadership', 'Intent_to_Stay_12mo', 'Manager_Relationship', 'Pay_Benefits']),
  'DS5': ('DS5_New_Hire_Survey.csv', ['Onboarding_Experience', 'Role_Clarity', 'Training_Quality',
          'Manager_Support_First90Days', 'Feeling_Welcome', 'Preparedness_to_Perform', 'First_Year_Intent_to_Stay']),
  'DS6': ('DS6_Exit_Survey.csv', ['Job_Satisfaction', 'Manager_Relationship', 'Growth_Opportunities', 'Work_Life_Balance',
          'Pay_Benefits', 'Likelihood_to_Recommend_Company', 'Trust_in_Leadership', 'Engagement_Score', 'Recognition']),
}
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()

a = pd.read_csv(SRC / 'DS1_Active_Employees.csv', low_memory=False)
t = pd.read_csv(SRC / 'DS2_Terminations.csv', low_memory=False)
people = pd.concat([a.assign(Status='Active'), t.assign(Status='Terminated')], ignore_index=True)
people['Tenure_Band'] = pd.cut(people.Years_of_Service, TENURE_BREAKS, right=False, labels=TENURE_LABELS).astype(str)
people = people[['Employee_ID', 'BU_Name', 'Division_Name', 'Dept_ID', 'Dept_Name'] + ATTRS]
assert people.Employee_ID.is_unique

def candidate_cells(d):
    cells = []
    for lvl, col in ORG.items():
        for attr in [None] + ATTRS:
            keys = ([col] if col else []) + ([attr] if attr else [])
            groups = {(): d.index} if not keys else d.groupby(keys if len(keys) > 1 else keys[0]).groups
            for k, idx in groups.items():
                k = k if isinstance(k, tuple) else (k,)
                kk = list(k)
                org_val = str(kk.pop(0)) if col else 'All'
                cells.append({'org_level': lvl, 'org': org_val, 'attr': attr, 'value': str(kk[0]) if attr else None,
                              'idx': np.asarray(idx)})
    return cells

class Span:
    """Incremental orthonormal basis (Gram-Schmidt with re-orthogonalisation) of the published cells' row space,
    plus residuals of every withheld cell. Exact linear reconstruction test:
      respondent i recoverable  <=>  e_i in span     <=>  ||B[i]||^2 == 1
      withheld cell w recoverable <=> w in span       <=>  residual(w) == 0"""
    def __init__(self, N, cap):
        self.B = np.zeros((N, cap)); self.r = 0; self.rowsq = np.zeros(N)
        self.W = np.zeros((N, 0)); self.Wn = np.zeros(0)       # residuals of withheld cells, and their original norms
    def residual(self, v):
        B = self.B[:, :self.r]
        for _ in range(2): v = v - B @ (B.T @ v)
        return v
    def withhold(self, v):
        self.W = np.column_stack([self.W, self.residual(v)]); self.Wn = np.append(self.Wn, np.linalg.norm(v))
    def try_add(self, v, tol=1e-7):
        """Publish v if doing so makes no respondent and no withheld cell exactly recoverable. Returns True if published."""
        u = self.residual(v); nu = np.linalg.norm(u)
        if nu < tol * np.linalg.norm(v): return True             # already determined by published cells: adds nothing
        q = u / nu
        if (self.rowsq + q * q > 1 - 1e-6).any(): return False
        if self.W.shape[1]:
            Wnew = self.W - np.outer(q, q @ self.W)
            if (np.linalg.norm(Wnew, axis=0) < 1e-6 * self.Wn).any(): return False
            self.W = Wnew
        self.B[:, self.r] = q; self.r += 1; self.rowsq += q * q
        return True

LEVEL_ORDER = {'Company': 0, 'BU': 1, 'Division': 2, 'Department': 3}

evidence = {}
for name, (fname, measures) in SURVEYS.items():
    t0 = time.time()
    s = pd.read_csv(SRC / fname)[['Employee_ID'] + measures]
    d = s.merge(people, on='Employee_ID', how='left', validate='one_to_one')
    assert d.BU_Name.notna().all(), f'{name}: respondents missing from DS1/DS2'
    d = d.reset_index(drop=True); N = len(d)
    cells = candidate_cells(d)
    primary = [c for c in cells if len(c['idx']) >= MIN_N]
    withheld_primary = len(cells) - len(primary)
    # Greedy build-up in priority order: org totals before attribute cells, higher org levels first, larger cells first.
    order = sorted(range(len(primary)), key=lambda i: (LEVEL_ORDER[primary[i]['org_level']], primary[i]['attr'] is not None,
                                                         -len(primary[i]['idx'])))
    sp = Span(N, min(N, len(primary)))
    for c in cells:
        if len(c['idx']) < MIN_N:
            v = np.zeros(N); v[c['idx']] = 1; sp.withhold(v)
    pub = np.zeros(len(primary), bool)
    for k, i in enumerate(order):
        v = np.zeros(N); v[primary[i]['idx']] = 1
        if sp.try_add(v): pub[i] = True
        else: sp.withhold(v)
        if k % 500 == 0: print(f'  {name}: {k}/{len(order)} considered, {int(pub.sum())} published, {time.time()-t0:.0f}s', flush=True)
    rounds = 0
    # independent final check with a fresh eigen-decomposition (not the incremental basis)
    Mp = np.zeros((int(pub.sum()), N)); 
    for r_, i in enumerate(np.where(pub)[0]): Mp[r_, primary[i]['idx']] = 1
    G = Mp @ Mp.T; w, U = np.linalg.eigh(G); kk = w > 1e-9 * w.max(); Bf = (Mp.T @ U[:, kk]) / np.sqrt(w[kk])
    n_resp = int(((Bf ** 2).sum(1) > 1 - 1e-6).sum())
    n_wh = 0
    for c in [c for c in cells if len(c['idx']) < MIN_N] + [primary[i] for i in np.where(~pub)[0]]:
        v = np.zeros(N); v[c['idx']] = 1; res = v - Bf @ (Bf.T @ v)
        if np.linalg.norm(res) < 1e-6 * np.linalg.norm(v): n_wh += 1
    assert n_resp == 0 and n_wh == 0, (n_resp, n_wh)
    out = []
    for i in np.where(pub)[0]:
        c = primary[i]; sub = d.loc[c['idx'], measures]
        out.append({'org_level': c['org_level'], 'org': c['org'], 'attr': c['attr'], 'value': c['value'],
                    'n': int(len(c['idx'])), 'mean': {m: round(float(sub[m].mean()), 2) for m in measures}})
    path = ROOT / f'evidence/survey_lattice_retired/survey_{name.lower()}.json'
    path.write_text(json.dumps({'source': f'KPC v9.3.1 {name}, disclosure-controlled aggregates', 'min_n': MIN_N,
                                'measures': measures, 'cells': out}, separators=(',', ':')))
    evidence[name] = {'input_sha256': sha(SRC / fname), 'respondents': N, 'candidate_cells': len(cells),
                      'withheld_below_5': withheld_primary, 'withheld_complementary': int((~pub).sum()),
                      'published': int(pub.sum()), 
                      'final_check_fresh_eigendecomposition': {'respondents_exactly_recoverable': n_resp, 'withheld_cells_exactly_recoverable': n_wh},
                      'output_sha256': sha(path), 'output_bytes': path.stat().st_size, 'seconds': round(time.time() - t0, 1)}
    print(name, evidence[name], flush=True)
(ROOT / 'evidence/survey_disclosure_test.json').write_text(json.dumps({
    'model': 'exact linear reconstruction, attacker knows cell membership of every respondent, whole published file per survey',
    'not_covered': ['interval/bounds (LP) narrowing on 1-5 integer scores (next step)', 'rounding of published means',
                    'outside knowledge', 'anyone holding the raw synthetic CSVs', 'cross-survey linkage (DS4 vs DS5 vs DS6)'],
    'results': evidence}, indent=2))
