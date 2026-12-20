"""Integer-constrained validation of individual interval results (v1, 2026-12-20).

For an individual i the LP relaxation gives a range [lo, hi]; the integers inside it are the candidate answers.
The true answer is always attainable (the real data is a feasible integer solution). For every OTHER candidate
value v we solve an integer feasibility problem: all answers integer on the scale, every published cell's sum
within its rounding band, and x_i = v. Results per value: FEASIBLE / INFEASIBLE / UNRESOLVED (time limit).
Verdict: FAIL if every other candidate is INFEASIBLE (unique feasible answer); PASS_INTEGER with the number of
values proven attainable otherwise; UNRESOLVED if no other value was proven feasible and at least one timed out.
Scope: all ELEVATED (2-candidate) individuals plus a deterministic sample of PROVISIONAL_PASS individuals
(smallest LP range first). Withheld-cell means are not integer-validated (limitation).
Usage: python3 -I prep/integer_validation.py <frozen_dir> <survey> <measure> <interval_jsonl> <n_provisional_sample> <sec_limit> <workers>
"""
import sys, json, pathlib, time, math
import numpy as np
from multiprocessing import Pool
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import interval_test as it
ROOT = it.ROOT; G = {}

def init(frozen, survey, measure, sec):
    import highspy
    from scipy.sparse import csr_matrix
    d, pub, wh, pk, key = it.load(frozen, survey, measure); N = len(d); lo_s, hi_s = it.scale_of(measure)
    r_, c_ = [], []
    for r, c in enumerate(pub): r_ += [r] * len(c['idx']); c_ += list(c['idx'])
    A = csr_matrix((np.ones(len(r_)), (r_, c_)), shape=(len(pub), N)).tocsc()
    sums = np.array([pk[key(c)]['mean'][measure] * len(c['idx']) for c in pub]); sl = np.array([0.5 * 10 ** -int(__import__('os').environ.get('KPC_EXP_DP', '2')) * len(c['idx']) for c in pub])
    G.update(hs=highspy, A=A, N=N, rl=sums - sl, ru=sums + sl, lo=float(lo_s), hi=float(hi_s), sec=sec,
             truth=d[measure].to_numpy(float))

def feasible(i, v):
    hs = G['hs']; N = G['N']; h = hs.Highs(); h.setOptionValue('output_flag', False); h.setOptionValue('time_limit', G['sec'])
    lp = hs.HighsLp(); lp.num_col_ = N; lp.num_row_ = len(G['rl']); lp.col_cost_ = np.zeros(N)
    lo = np.full(N, G['lo']); hi = np.full(N, G['hi']); lo[i] = hi[i] = float(v)
    lp.col_lower_ = lo; lp.col_upper_ = hi; lp.row_lower_ = G['rl']; lp.row_upper_ = G['ru']
    lp.a_matrix_.format_ = hs.MatrixFormat.kColwise
    lp.a_matrix_.start_ = G['A'].indptr; lp.a_matrix_.index_ = G['A'].indices; lp.a_matrix_.value_ = G['A'].data
    lp.integrality_ = [hs.HighsVarType.kInteger] * N
    h.passModel(lp); h.run(); st = h.getModelStatus()
    if st == hs.HighsModelStatus.kOptimal: return 'FEASIBLE'
    if st == hs.HighsModelStatus.kInfeasible: return 'INFEASIBLE'
    return 'UNRESOLVED'

def work(r):
    i = r['respondent_index']; t = int(round(r['true_value'])); t0 = time.time()
    cands = list(range(math.ceil(r['lo'] - it.TOL), math.floor(r['hi'] + it.TOL) + 1))
    res = {v: feasible(i, v) for v in cands if v != t}
    attain = 1 + sum(1 for s in res.values() if s == 'FEASIBLE')
    if res and all(s == 'INFEASIBLE' for s in res.values()): verdict = 'FAIL'
    elif any(s == 'FEASIBLE' for s in res.values()): verdict = 'PASS_INTEGER'
    else: verdict = 'UNRESOLVED'
    return {'id': r['id'], 'lp_status': r['status'], 'lp_candidates': cands, 'checks': {str(k): v for k, v in res.items()},
            'values_proven_attainable': attain, 'any_unresolved': 'UNRESOLVED' in res.values(), 'verdict': verdict,
            'sec': round(time.time() - t0, 1)}

if __name__ == '__main__':
    frozen, survey, measure, jl, nprov, sec, workers = sys.argv[1:8]
    R = [json.loads(l) for l in pathlib.Path(jl).read_text().splitlines()]
    R = [r for r in R if r['kind'] == 'individual']
    elevated = [r for r in R if r['status'] == 'ELEVATED']
    prov = sorted([r for r in R if r['status'] == 'PROVISIONAL_PASS'], key=lambda r: (r['width'], r['id']))[:int(nprov)]
    jobs = elevated + prov; t0 = time.time()
    with Pool(int(workers), initializer=init, initargs=(frozen, survey, measure, float(sec))) as p:
        out = p.map(work, jobs, chunksize=1)
    vc = {}
    for grp, rows in (('elevated', out[:len(elevated)]), ('provisional_sample', out[len(elevated):])):
        vc[grp] = {'tested': len(rows), 'verdicts': {v: sum(1 for o in rows if o['verdict'] == v) for v in ('FAIL', 'PASS_INTEGER', 'UNRESOLVED')}}
    summ = {'survey': survey, 'measure': measure, 'source': jl, 'time_limit_sec_per_check': float(sec),
            'wall_seconds': round(time.time() - t0, 1), 'summary': vc}
    p = pathlib.Path(jl).with_suffix('.integer.json'); p.write_text(json.dumps({**summ, 'results': out}, indent=1))
    print(json.dumps(summ))
