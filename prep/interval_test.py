"""Interval-bound (range-narrowing) disclosure test on the published survey files.
For a chosen measure, the attacker knows every respondent's cell memberships, every published cell's n and
rounded mean (sum known to +/- 0.005*n), and that each answer is an integer 1..5 (relaxed to the interval [1,5]).
For each target (a withheld cell, or an individual respondent) we solve two linear programs for the smallest and
largest value the target's mean can take. Narrow intervals mean the published file leaks the target.
LP relaxation: integer constraints are dropped, so true bounds can only be narrower (reported as a limitation).
Usage: python3 -I prep/interval_test.py <frozen_release_dir> <survey DS4|DS5|DS6> <measure> <max_targets> <sample_individuals>
"""
import sys, json, pathlib, time, random
import numpy as np, pandas as pd
from scipy.optimize import linprog
from scipy.sparse import csr_matrix
sys.argv, args = sys.argv[:2], sys.argv[2:]
ROOT = pathlib.Path(__file__).resolve().parents[1]
ns = {'__file__': str(ROOT / 'prep/build_survey.py')}
src = (ROOT / 'prep/build_survey.py').read_text(); exec(compile(src[:src.index('evidence = {}')], 'build_survey', 'exec'), ns)
survey, measure, max_targets, n_ind = args[0], args[1], int(args[2]), int(args[3])
fname, measures = ns['SURVEYS'][survey]
s = pd.read_csv(ns['SRC'] / fname)[['Employee_ID'] + measures]
d = s.merge(ns['people'], on='Employee_ID', how='left').reset_index(drop=True); N = len(d)
cells = ns['candidate_cells'](d)
pubf = json.loads((ROOT / f'dashboard/public/data/survey_{survey.lower()}.json').read_text())
pubkeys = {(c['org_level'], c['org'], c['attr'], c['value']) for c in pubf['cells']}
key = lambda c: (c['org_level'], c['org'], c['attr'], c['value'])
pub = [c for c in cells if key(c) in pubkeys]; wh = [c for c in cells if key(c) not in pubkeys]
assert len(pub) == len(pubf['cells'])
rows, cols = [], []
for r, c in enumerate(pub): rows += [r] * len(c['idx']); cols += list(c['idx'])
A = csr_matrix((np.ones(len(rows)), (rows, cols)), shape=(len(pub), N))
meanpub = {key(c): c['mean'][measure] for c in pubf['cells']}
sums = np.array([meanpub[key(c)] * len(c['idx']) for c in pub]); slack = np.array([0.005 * len(c['idx']) for c in pub])
import highspy
h = highspy.Highs(); h.setOptionValue('output_flag', False)
inf = highspy.kHighsInf
lp = highspy.HighsLp(); lp.num_col_ = N; lp.num_row_ = len(pub)
lp.col_cost_ = np.zeros(N); lp.col_lower_ = np.ones(N); lp.col_upper_ = np.full(N, 5.0)
lp.row_lower_ = sums - slack; lp.row_upper_ = sums + slack
Acsc = A.tocsc(); lp.a_matrix_.format_ = highspy.MatrixFormat.kColwise
lp.a_matrix_.start_ = Acsc.indptr; lp.a_matrix_.index_ = Acsc.indices; lp.a_matrix_.value_ = Acsc.data
h.passModel(lp)
truth = d[measure].to_numpy(float)
def bounds(idx):
    out = []
    for sense in (highspy.ObjSense.kMinimize, highspy.ObjSense.kMaximize):
        cost = np.zeros(N); cost[idx] = 1 / len(idx)
        h.changeColsCost(N, np.arange(N, dtype=np.int32), cost); h.changeObjectiveSense(sense)
        h.run(); assert h.getModelStatus() == highspy.HighsModelStatus.kOptimal, h.getModelStatus()
        out.append(h.getInfo().objective_function_value)
    return out
rng = random.Random(20261218); t0 = time.time()
targets = [('withheld_cell', c) for c in sorted(wh, key=lambda c: len(c['idx']))][:max_targets]
targets += [('individual', {'idx': np.array([i]), 'org_level': 'person', 'org': '', 'attr': None, 'value': None})
            for i in rng.sample(range(N), n_ind)]
res = []
print("setup", round(time.time()-t0,1), "targets", len(targets), flush=True)
for kind, c in targets:
    t1=time.time(); lo, hi = bounds(c["idx"]); print(kind, len(c["idx"]), round(time.time()-t1,2), flush=True); tv = truth[c['idx']].mean()
    assert lo - 1e-6 <= tv <= hi + 1e-6, 'true value outside bounds: model error'
    res.append({'kind': kind, 'n': int(len(c['idx'])), 'lo': round(lo, 3), 'hi': round(hi, 3), 'width': round(hi - lo, 3),
                'cell': None if kind == 'individual' else [c['org_level'], c['org'], c['attr'], c['value']]})
summ = {}
for kind in ('withheld_cell', 'individual'):
    w = np.array([r['width'] for r in res if r['kind'] == kind])
    if len(w): summ[kind] = {'tested': int(len(w)), 'min_width': float(w.min()), 'median_width': float(np.median(w)),
                             'width_lt_1.0': int((w < 1.0).sum()), 'width_lt_0.5': int((w < 0.5).sum())}
out = {'survey': survey, 'measure': measure, 'respondents': N, 'published_cells': len(pub), 'withheld_cells': len(wh),
       'model': 'LP relaxation, answers in [1,5], published sums +/- rounding', 'summary': summ,
       'seconds': round(time.time() - t0, 1), 'results': res}
p = ROOT / f'evidence/interval_test_{survey.lower()}_{measure}.json'; p.write_text(json.dumps(out, indent=1))
print(json.dumps({k: out[k] for k in ['survey', 'measure', 'published_cells', 'withheld_cells', 'summary', 'seconds']}))
