"""Interval-bound (range-narrowing) disclosure test on the published survey files.  v2 (2026-12-19)

Attacker model (unchanged from checkpoint 1; nothing weakened):
- knows every respondent's membership in every candidate cell (strong attacker);
- knows every published cell's n exactly and its mean rounded to 2 dp (cell sum within +/- 0.005*n);
- knows each answer lies on the measure's scale (1..5; DS6 Likelihood_to_Recommend_Company 0..10).
Full model, no decomposition: every published cell of the survey is a constraint in every LP.
Solver: HiGHS primal simplex, presolve off, warm-started; only the target's cost entries change between LPs.
LP relaxation (answers continuous within the scale). Consequences, used in reporting:
- "fail" findings are sound: if even the relaxation pins a value, the integer attacker does too;
- "pass" findings are not proofs: integer constraints can only narrow bounds further.
Targets: withheld cells (mean of the cell) and individual respondents (their single answer).
Individuals: report the number of integer values inside the LP range; 1 = disclosed.
Usage: python3 -I prep/interval_test.py <frozen_dir> <DS4|DS5|DS6> <measure> <cells: all|N> <individuals: all|N> <workers>
"""
import sys, json, pathlib, time, random, math, os
import numpy as np, pandas as pd
from multiprocessing import Pool
ROOT = pathlib.Path(__file__).resolve().parents[1]
SCALE = {'Likelihood_to_Recommend_Company': (0, 10)}

def load(frozen, survey, measure):
    ns = {'__file__': str(ROOT / 'prep/build_survey.py')}; argv = sys.argv; sys.argv = ['x', frozen]
    src = (ROOT / 'prep/build_survey.py').read_text(); exec(compile(src[:src.index('evidence = {}')], 'build_survey', 'exec'), ns)
    sys.argv = argv
    fname, measures = ns['SURVEYS'][survey]
    s = pd.read_csv(ns['SRC'] / fname)[['Employee_ID'] + measures]
    d = s.merge(ns['people'], on='Employee_ID', how='left').reset_index(drop=True)
    cells = ns['candidate_cells'](d)
    pf = json.loads((ROOT / f'dashboard/public/data/survey_{survey.lower()}.json').read_text())
    pk = {(c['org_level'], c['org'], c['attr'], c['value']): c for c in pf['cells']}
    key = lambda c: (c['org_level'], c['org'], c['attr'], c['value'])
    pub = [c for c in cells if key(c) in pk]; wh = [c for c in cells if key(c) not in pk]
    assert len(pub) == len(pf['cells'])
    return d, pub, wh, pk, key

G = {}
def init(frozen, survey, measure):
    import highspy
    from scipy.sparse import csr_matrix
    d, pub, wh, pk, key = load(frozen, survey, measure); N = len(d); lo_s, hi_s = SCALE.get(measure, (1, 5))
    r_, c_ = [], []
    for r, c in enumerate(pub): r_ += [r] * len(c['idx']); c_ += list(c['idx'])
    A = csr_matrix((np.ones(len(r_)), (r_, c_)), shape=(len(pub), N)).tocsc()
    sums = np.array([pk[key(c)]['mean'][measure] * len(c['idx']) for c in pub]); sl = np.array([0.005 * len(c['idx']) for c in pub])
    h = highspy.Highs(); h.setOptionValue('output_flag', False); h.setOptionValue('presolve', 'off')
    h.setOptionValue('solver', 'simplex'); h.setOptionValue('simplex_strategy', 4)
    lp = highspy.HighsLp(); lp.num_col_ = N; lp.num_row_ = len(pub); lp.col_cost_ = np.zeros(N)
    lp.col_lower_ = np.full(N, float(lo_s)); lp.col_upper_ = np.full(N, float(hi_s))
    lp.row_lower_ = sums - sl; lp.row_upper_ = sums + sl; lp.a_matrix_.format_ = highspy.MatrixFormat.kColwise
    lp.a_matrix_.start_ = A.indptr; lp.a_matrix_.index_ = A.indices; lp.a_matrix_.value_ = A.data
    h.passModel(lp)
    G.update(h=h, hs=highspy, prev=np.array([], dtype=np.int32), truth=d[measure].to_numpy(float))

def bounds(idx):
    h, hs = G['h'], G['hs']; idx = np.asarray(idx, dtype=np.int32); prev = G['prev']
    if len(prev): h.changeColsCost(len(prev), prev, np.zeros(len(prev)))
    h.changeColsCost(len(idx), idx, np.full(len(idx), 1 / len(idx))); G['prev'] = idx
    out = []
    for sense in (hs.ObjSense.kMinimize, hs.ObjSense.kMaximize):
        h.changeObjectiveSense(sense); h.run()
        assert h.getModelStatus() == hs.HighsModelStatus.kOptimal, h.getModelStatus()
        out.append(h.getInfo().objective_function_value)
    return out

def work(job):
    kind, idx, label = job; t0 = time.time(); lo, hi = bounds(idx); tv = float(G['truth'][idx].mean())
    assert lo - 1e-6 <= tv <= hi + 1e-6, 'true value outside bounds: model error'
    r = {'kind': kind, 'n': len(idx), 'lo': round(lo, 4), 'hi': round(hi, 4), 'width': round(hi - lo, 4),
         'below': round(tv - lo, 4), 'above': round(hi - tv, 4), 'cell': label, 'sec': round(time.time() - t0, 3)}
    if kind == 'individual': r['integer_values_in_range'] = math.floor(hi + 1e-9) - math.ceil(lo - 1e-9) + 1
    return r

if __name__ == '__main__':
    frozen, survey, measure, ncell, nind, workers = sys.argv[1:7]; workers = int(workers)
    d, pub, wh, pk, key = load(frozen, survey, measure); N = len(d)
    whs = sorted(wh, key=lambda c: len(c['idx']))
    cells = whs if ncell == 'all' else whs[:int(ncell)]
    jobs = [('withheld_cell', [int(i) for i in c['idx']], list(key(c))) for c in cells]
    ind = list(range(N)) if nind == 'all' else random.Random(20261219).sample(range(N), int(nind))
    jobs += [('individual', [i], None) for i in ind]
    t0 = time.time()
    with Pool(workers, initializer=init, initargs=(frozen, survey, measure)) as p:
        res = p.map(work, jobs, chunksize=max(1, len(jobs) // (workers * 8)))
    wall = time.time() - t0
    summ = {}
    for kind in ('withheld_cell', 'individual'):
        R = [r for r in res if r['kind'] == kind]
        if not R: continue
        w = np.array([r['width'] for r in R]); side = np.array([min(r['below'], r['above']) for r in R])
        summ[kind] = {'tested': len(R), 'of': len(wh) if kind == 'withheld_cell' else N,
                      'min_width': float(w.min()), 'median_width': float(np.median(w)), 'width_lt_1.0': int((w < 1).sum()),
                      'min_one_sided_margin': float(side.min()), 'one_sided_margin_lt_0.5': int((side < 0.5).sum()),
                      'median_sec_per_target': float(np.median([r['sec'] for r in R]))}
        if kind == 'individual':
            k = np.array([r['integer_values_in_range'] for r in R])
            summ[kind]['integer_values_1_disclosed'] = int((k <= 1).sum()); summ[kind]['integer_values_2'] = int((k == 2).sum())
    out = {'survey': survey, 'measure': measure, 'respondents': N, 'published_cells': len(pub), 'withheld_cells': len(wh),
           'scale': SCALE.get(measure, (1, 5)), 'workers': workers, 'wall_seconds': round(wall, 1),
           'throughput_targets_per_min': round(60 * len(jobs) / wall, 1), 'summary': summ, 'results': res}
    p = ROOT / f'evidence/interval/{survey.lower()}_{measure}_{ncell}_{nind}.json'; p.parent.mkdir(exist_ok=True, parents=True)
    p.write_text(json.dumps(out, indent=1))
    print(json.dumps({k: out[k] for k in ['survey', 'measure', 'workers', 'wall_seconds', 'throughput_targets_per_min', 'summary']}))
