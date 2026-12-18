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

def recoverable(M, tol=1e-6):
    """Rows of M = published cells (0/1 over respondents).
    Returns (respondent-recoverable mask, projector function onto the row space of M).
    Uses the Gram matrix G = M M^T: row space projector P = M^T G^+ M (eigen-decomposition of G).
    Rank-revealing, unlike unpivoted QR."""
    G = M @ M.T
    w, U = np.linalg.eigh(G)
    k = w > 1e-9 * w.max()
    B = (M.T @ U[:, k]) / np.sqrt(w[k])          # orthonormal basis of the row space, N x rank
    proj = lambda v: B @ (B.T @ v)
    return (B ** 2).sum(1) > 1 - tol, proj, B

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
    M = np.zeros((len(primary), N), dtype=np.float64)
    for i, c in enumerate(primary): M[i, c['idx']] = 1
    pub = np.ones(len(primary), bool); rounds = 0
    while True:
        rec, proj, B = recoverable(M[pub])
        # withheld cells (primary-suppressed or extra) must not be recoverable either
        wh_rec = []
        for c in [c for c in cells if len(c['idx']) < MIN_N] + [primary[i] for i in np.where(~pub)[0]]:
            v = np.zeros(N); v[c['idx']] = 1; r = v - proj(v)
            if np.linalg.norm(r) < 1e-6 * np.linalg.norm(v): wh_rec.append(c)
        print(f'  {name} round {rounds}: published {int(pub.sum())}, recoverable respondents {int(rec.sum())}, recoverable withheld cells {len(wh_rec)}, {time.time()-t0:.0f}s', flush=True)
        if not rec.any() and not wh_rec: break
        rounds += 1
        targets = set(np.where(rec)[0].tolist())
        for c in wh_rec: targets.add(int(c['idx'][0]))
        live = np.where(pub)[0]
        for tgt in targets:                                       # withhold the smallest published cell covering each target
            cand = [i for i in live if pub[i] and M[i, tgt] == 1]
            if cand: pub[min(cand, key=lambda i: len(primary[i]['idx']))] = False
        assert rounds < 400, 'repair did not converge'
    out = []
    for i in np.where(pub)[0]:
        c = primary[i]; sub = d.loc[c['idx'], measures]
        out.append({'org_level': c['org_level'], 'org': c['org'], 'attr': c['attr'], 'value': c['value'],
                    'n': int(len(c['idx'])), 'mean': {m: round(float(sub[m].mean()), 2) for m in measures}})
    path = ROOT / f'dashboard/public/data/survey_{name.lower()}.json'
    path.write_text(json.dumps({'source': f'KPC v9.3.1 {name}, disclosure-controlled aggregates', 'min_n': MIN_N,
                                'measures': measures, 'cells': out}, separators=(',', ':')))
    evidence[name] = {'input_sha256': sha(SRC / fname), 'respondents': N, 'candidate_cells': len(cells),
                      'withheld_below_5': withheld_primary, 'withheld_complementary': int((~pub).sum()),
                      'published': int(pub.sum()), 'repair_rounds': rounds,
                      'final_check': {'respondents_exactly_recoverable': 0, 'withheld_cells_exactly_recoverable': 0},
                      'output_sha256': sha(path), 'output_bytes': path.stat().st_size, 'seconds': round(time.time() - t0, 1)}
    print(name, evidence[name], flush=True)
(ROOT / 'evidence/survey_disclosure_test.json').write_text(json.dumps({
    'model': 'exact linear reconstruction, attacker knows cell membership of every respondent, whole published file per survey',
    'not_covered': ['interval/bounds (LP) narrowing on 1-5 integer scores (next step)', 'rounding of published means',
                    'outside knowledge', 'anyone holding the raw synthetic CSVs', 'cross-survey linkage (DS4 vs DS5 vs DS6)'],
    'results': evidence}, indent=2))
