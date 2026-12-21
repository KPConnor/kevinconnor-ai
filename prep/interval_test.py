"""Interval-bound (range-narrowing) disclosure test on the published survey files.  v3 (2026-12-20)

Attacker model (unchanged; nothing weakened since v1):
- knows every respondent's membership in every candidate cell (strong attacker);
- knows each published cell's n exactly and its mean rounded to 2 dp (cell sum within +/- 0.005*n);
- knows each answer lies on the measure's scale (1..5; DS6 Likelihood_to_Recommend_Company 0..10).
Full model, no decomposition: every published cell of the survey is a constraint in every LP.
Solver: HiGHS primal simplex, presolve off, warm-started; only the target's cost entries change between LPs.
LP relaxation (answers continuous within the scale):
- a FAIL from the relaxation is sound (the integer attacker can do at least as well);
- a PASS is provisional only (integer constraints can narrow further) - see prep/integer_validation.py.

Acceptance (approved 2026-12-20, ChatGPT checkpoint-2 response; owner authorization pending):
- individual: integer values inside the LP range: 0 -> MODEL_ERROR, 1 -> FAIL, 2 -> ELEVATED (integer check needed),
  3+ -> PROVISIONAL_PASS.
- withheld cell: LP width of the hidden mean >= 25% of the scale range (1.0 on 1-5, 2.5 on 0-10), else FAIL.
  Cells with n = 1 must also pass the individual rule.
- Decisions use unrounded solver values with tolerance TOL; rounded values are for presentation only.

Individual selection: 'all' | 'risk' (deterministic risk-based, see select_risk) | integer N (seeded random).
Results are appended to a JSONL file per (survey, measure, selection); completed targets are skipped on restart.

Usage: python3 -I prep/interval_test.py <frozen_dir> <DS4|DS5|DS6> <measure> <cells: all|none|N> <individuals: all|risk|none|N> <workers>
"""
import sys, json, pathlib, time, random, math
import numpy as np, pandas as pd
from multiprocessing import Pool
ROOT = pathlib.Path(__file__).resolve().parents[1]
SCALE = {'Likelihood_to_Recommend_Company': (0, 10)}
TOL = 1e-6                      # numerical tolerance on solver objective values (HiGHS default feasibility tol is 1e-7)
CELL_WIDTH_FRACTION = 0.25
RISK_N_MAX = 9                  # published cells with n <= 9 mark their members as high-risk
RISK_RANDOM = 2000              # random supplement from the remaining respondents
RISK_CAP = 8000                 # cap; if high-risk alone exceeds it, the cap is NOT applied (no silent truncation)

def scale_of(measure): return SCALE.get(measure, (1, 5))
def cell_threshold(measure): lo, hi = scale_of(measure); return CELL_WIDTH_FRACTION * (hi - lo)

def classify_individual(lo, hi):
    k = math.floor(hi + TOL) - math.ceil(lo - TOL) + 1
    return k, ('MODEL_ERROR' if k <= 0 else 'FAIL' if k == 1 else 'ELEVATED' if k == 2 else 'PROVISIONAL_PASS')

def classify_cell(lo, hi, n, measure):
    status = 'PASS_LP' if (hi - lo) >= cell_threshold(measure) - TOL else 'FAIL'
    if n == 1:
        _, s = classify_individual(lo, hi)
        if s in ('FAIL', 'MODEL_ERROR'): status = 'FAIL'
    return status

def load(frozen, survey, measure):
    ns = {'__file__': str(ROOT / 'prep/build_survey.py')}; argv = sys.argv; sys.argv = ['x', frozen]
    src = (ROOT / 'prep/build_survey.py').read_text(); exec(compile(src[:src.index('evidence = {}')], 'build_survey', 'exec'), ns)
    sys.argv = argv
    fname, measures = ns['SURVEYS'][survey]
    assert measure in measures, f'{measure} not a {survey} measure'
    s = pd.read_csv(ns['SRC'] / fname)[['Employee_ID'] + measures]
    d = s.merge(ns['people'], on='Employee_ID', how='left').reset_index(drop=True)
    cells = ns['candidate_cells'](d)
    pf = json.loads((ROOT / f'evidence/survey_lattice_retired/survey_{survey.lower()}.json').read_text())
    pk = {(c['org_level'], c['org'], c['attr'], c['value']): c for c in pf['cells']}
    key = lambda c: (c['org_level'], c['org'], c['attr'], c['value'])
    pub = [c for c in cells if key(c) in pk]; wh = [c for c in cells if key(c) not in pk]
    assert len(pub) == len(pf['cells'])
    # EXPERIMENT switches (evidence only; production files are never changed by them):
    #   KPC_EXP_LEVELS=Company,BU  publish only these org levels (others treated as withheld)
    #   KPC_EXP_DP=1               means rounded to 1 dp instead of 2
    import os
    lv = os.environ.get('KPC_EXP_LEVELS')
    if lv:
        keep = set(lv.split(',')); wh = wh + [c for c in pub if c['org_level'] not in keep]; pub = [c for c in pub if c['org_level'] in keep]
    #   KPC_EXP_NOATTR=Department,Division   at these levels publish org totals only (attribute cells treated as withheld)
    #   KPC_EXP_NOATTRORGS=<path>             one org name per line: publish only totals for these orgs (targeted option)
    na = os.environ.get('KPC_EXP_NOATTR')
    if na:
        lvls = set(na.split(',')); drop = [c for c in pub if c['org_level'] in lvls and c['attr'] is not None]
        wh = wh + drop; pub = [c for c in pub if not (c['org_level'] in lvls and c['attr'] is not None)]
    nao = os.environ.get('KPC_EXP_NOATTRORGS')
    if nao:
        orgs = set(pathlib.Path(nao).read_text().split('\n')) - {''}
        drop = [c for c in pub if c['org'] in orgs and c['attr'] is not None]
        wh = wh + drop; pub = [c for c in pub if not (c['org'] in orgs and c['attr'] is not None)]
    dp = int(os.environ.get('KPC_EXP_DP', '2'))
    if dp != 2:
        # Re-round from the unrounded source means (rounding the shipped 2-dp values again would double-round and
        # produce constraints the true data violates; found 2026-12-20 by the truth-feasibility control below).
        pk = dict(pk)
        for c in pub:
            k = key(c); pk[k] = {**pk[k], 'mean': {m: round(float(d.loc[c['idx'], m].mean()), dp) for m in measures}}
    # Control: the true answers must satisfy every published constraint, or the model is wrong.
    x = d[measure].to_numpy(float)
    for c in pub:
        n = len(c['idx']); tsum = float(x[c['idx']].sum()); msum = pk[key(c)]['mean'][measure] * n
        assert abs(tsum - msum) <= 0.5 * 10 ** -dp * n + 1e-9, f'model error: true data violates published cell {key(c)}'
    return d, pub, wh, pk, key

def select_risk(N, pub, wh):
    """Deterministic risk prioritisation. Score = smallest cell (withheld or published n<=9) containing the respondent;
    smaller = higher risk. Ties broken by number of such small cells (more = higher), then respondent index."""
    best = np.full(N, np.inf); cnt = np.zeros(N, int)
    for c in wh + [c for c in pub if len(c['idx']) <= RISK_N_MAX]:
        idx = np.asarray(c['idx']); best[idx] = np.minimum(best[idx], len(idx)); cnt[idx] += 1
    high = [i for i in range(N) if np.isfinite(best[i])]
    high.sort(key=lambda i: (best[i], -cnt[i], i))
    rest = [i for i in range(N) if not np.isfinite(best[i])]
    rnd = random.Random(20261220).sample(rest, min(RISK_RANDOM, len(rest)))
    if len(high) + len(rnd) > RISK_CAP and len(high) <= RISK_CAP:
        rnd = rnd[:RISK_CAP - len(high)]          # trim only the random supplement, never the high-risk set
    meta = {'high_risk': len(high), 'random_supplement': len(rnd), 'overlap': 0, 'final': len(high) + len(rnd),
            'cap': RISK_CAP, 'cap_exceeded_by_high_risk_alone': len(high) > RISK_CAP,
            'rule': f'members of any withheld cell or any published cell with n<={RISK_N_MAX}; plus {RISK_RANDOM} seeded random others'}
    return high + rnd, meta

G = {}
def init(frozen, survey, measure):
    import highspy
    from scipy.sparse import csr_matrix
    d, pub, wh, pk, key = load(frozen, survey, measure); N = len(d); lo_s, hi_s = scale_of(measure)
    r_, c_ = [], []
    for r, c in enumerate(pub): r_ += [r] * len(c['idx']); c_ += list(c['idx'])
    A = csr_matrix((np.ones(len(r_)), (r_, c_)), shape=(len(pub), N)).tocsc()
    sums = np.array([pk[key(c)]['mean'][measure] * len(c['idx']) for c in pub]); sl = np.array([0.5 * 10 ** -int(__import__('os').environ.get('KPC_EXP_DP', '2')) * len(c['idx']) for c in pub])
    h = highspy.Highs(); h.setOptionValue('output_flag', False); h.setOptionValue('presolve', 'off')
    h.setOptionValue('solver', 'simplex'); h.setOptionValue('simplex_strategy', 4)
    lp = highspy.HighsLp(); lp.num_col_ = N; lp.num_row_ = len(pub); lp.col_cost_ = np.zeros(N)
    lp.col_lower_ = np.full(N, float(lo_s)); lp.col_upper_ = np.full(N, float(hi_s))
    lp.row_lower_ = sums - sl; lp.row_upper_ = sums + sl; lp.a_matrix_.format_ = highspy.MatrixFormat.kColwise
    lp.a_matrix_.start_ = A.indptr; lp.a_matrix_.index_ = A.indices; lp.a_matrix_.value_ = A.data
    h.passModel(lp)
    G.update(h=h, hs=highspy, prev=np.array([], dtype=np.int32), truth=d[measure].to_numpy(float), measure=measure)

def bounds(idx):
    h, hs = G['h'], G['hs']; idx = np.asarray(idx, dtype=np.int32); prev = G['prev']
    if len(prev): h.changeColsCost(len(prev), prev, np.zeros(len(prev)))
    h.changeColsCost(len(idx), idx, np.full(len(idx), 1 / len(idx))); G['prev'] = idx
    out = []
    for sense in (hs.ObjSense.kMinimize, hs.ObjSense.kMaximize):
        h.changeObjectiveSense(sense); h.run()
        st = h.getModelStatus()
        if st != hs.HighsModelStatus.kOptimal:
            # Fallback: cold restart with presolve and dual simplex, then restore fast settings. Same model, same constraints.
            h.clearSolver(); h.setOptionValue('presolve', 'on'); h.setOptionValue('simplex_strategy', 1); h.run()
            st = h.getModelStatus(); h.setOptionValue('presolve', 'off'); h.setOptionValue('simplex_strategy', 4)
            if st != hs.HighsModelStatus.kOptimal: return None, str(st)
            G['fallbacks'] = G.get('fallbacks', 0) + 1
        out.append(h.getInfo().objective_function_value)
    return out, None

def work(job):
    tid, kind, idx, label = job; t0 = time.time(); b, err = bounds(idx)
    if err: return {'id': tid, 'kind': kind, 'n': len(idx), 'status': 'SOLVER_ERROR', 'error': err, 'cell': label}
    lo, hi = b; tv = float(G['truth'][idx].mean()); m = G['measure']
    r = {'id': tid, 'kind': kind, 'n': len(idx), 'lo': lo, 'hi': hi, 'width': hi - lo, 'true_inside': bool(lo - TOL <= tv <= hi + TOL),
         'margin_below': tv - lo, 'margin_above': hi - tv, 'cell': label, 'sec': round(time.time() - t0, 3)}
    if kind == 'individual':
        r['integer_values_in_range'], r['status'] = classify_individual(lo, hi)
        r['respondent_index'] = int(idx[0]); r['true_value'] = tv
    else:
        r['status'] = classify_cell(lo, hi, len(idx), m)
    if not r['true_inside']: r['status'] = 'MODEL_ERROR'
    return r

def summarize(res, measure):
    summ = {}
    for kind in ('withheld_cell', 'individual'):
        R = [r for r in res if r['kind'] == kind]
        if not R: continue
        ok = [r for r in R if 'width' in r]; w = np.array([r['width'] for r in ok])
        side = np.array([min(r['margin_below'], r['margin_above']) for r in ok])
        st = pd.Series([r['status'] for r in R]).value_counts().to_dict()
        summ[kind] = {'tested': len(R), 'status_counts': st, 'min_width': float(w.min()), 'median_width': float(np.median(w)),
                      'cell_threshold': cell_threshold(measure), 'min_one_sided_margin': float(side.min()),
                      'one_sided_margin_lt_half_threshold': int((side < cell_threshold(measure) / 2 - TOL).sum())}
    return summ

if __name__ == '__main__':
    frozen, survey, measure, ncell, nind, workers = sys.argv[1:7]; workers = int(workers)
    d, pub, wh, pk, key = load(frozen, survey, measure); N = len(d)
    whs = sorted(wh, key=lambda c: (len(c['idx']), str(key(c))))
    cells = [] if ncell == 'none' else whs if ncell == 'all' else whs[:int(ncell)]
    jobs = [(f'cell:{"|".join(map(str, key(c)))}', 'withheld_cell', [int(i) for i in c['idx']], list(key(c))) for c in cells]
    sel_meta = None
    if nind == 'all': ind = list(range(N))
    elif nind == 'risk': ind, sel_meta = select_risk(N, pub, wh)
    elif nind.startswith('risk:'):
        ind, sel_meta = select_risk(N, pub, wh); k = int(nind.split(':')[1]); ind = ind[:k]
        sel_meta = {**sel_meta, 'truncated_to_top_risk': k, 'final': len(ind)}
    elif nind == 'none': ind = []
    else: ind = random.Random(20261219).sample(range(N), int(nind))
    jobs += [(f'ind:{i}', 'individual', [i], None) for i in ind]
    import os
    tag = f'{survey.lower()}_{measure}_{ncell}_{nind.replace(":", "")}' + ''.join(f'_{k[8:].lower()}{pathlib.Path(v).stem.replace(",", "-")}' for k, v in sorted(os.environ.items()) if k.startswith('KPC_EXP_'))
    outdir = ROOT / 'evidence/interval'; outdir.mkdir(parents=True, exist_ok=True)
    jl = outdir / f'{tag}.jsonl'
    done = {}
    if jl.exists():
        for line in jl.read_text().splitlines():
            try: r = json.loads(line)
            except json.JSONDecodeError: continue          # partial last line after an interrupted slice
            if r.get('status') == 'SOLVER_ERROR': continue   # retried on the next run with the fallback solver
            done[r['id']] = r
    todo = [j for j in jobs if j[0] not in done]
    print(f'{tag}: {len(jobs)} targets, {len(done)} already done, {len(todo)} to run', flush=True)
    t0 = time.time()
    if todo:
        with Pool(workers, initializer=init, initargs=(frozen, survey, measure)) as p, jl.open('a') as f:
            for r in p.imap_unordered(work, todo, chunksize=max(1, min(50, len(todo) // (workers * 8)))):
                f.write(json.dumps(r) + '\n'); f.flush(); done[r['id']] = r
    wall = time.time() - t0
    res = [done[j[0]] for j in jobs]
    out = {'survey': survey, 'measure': measure, 'scale': scale_of(measure), 'respondents': N, 'published_cells': len(pub),
           'withheld_cells': len(wh), 'cells_selected': ncell, 'individuals_selected': nind, 'selection': sel_meta,
           'workers': workers, 'wall_seconds_this_run': round(wall, 1), 'targets': len(jobs),
           'throughput_targets_per_min_this_run': round(60 * len(todo) / wall, 1) if todo and wall > 0 else None,
           'tolerance': TOL, 'summary': summarize(res, measure)}
    (outdir / f'{tag}.summary.json').write_text(json.dumps(out, indent=1))
    print(json.dumps(out))
