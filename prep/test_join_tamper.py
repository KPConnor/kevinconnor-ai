"""Negative tests: the join validator must fail on a swapped mapping, a dropped row, and a build mismatch."""
import json, os, shutil, subprocess, sys, tempfile, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]; FROZEN = sys.argv[1]
def run(mut):
    d = pathlib.Path(tempfile.mkdtemp()); shutil.copytree(ROOT / 'dashboard/public/data', d, dirs_exist_ok=True)
    f = d / 'survey_rows_ds6.json'; j = json.loads(f.read_text()); mut(j); f.write_text(json.dumps(j))
    env = {**os.environ, 'KPC_DATA_DIR': str(d), 'KPC_JOIN_OUT': str(d / 'out.json')}
    r = subprocess.run([sys.executable, '-I', str(ROOT / 'prep/validate_join.py'), FROZEN], env=env, capture_output=True)
    shutil.rmtree(d); return r.returncode
def swap(j): v = j['columns']['hr_row']['values']; v[0], v[1] = v[1], v[0]
def drop(j):
    j['rows'] -= 1
    for c in j['columns'].values(): c['values'].pop()
def build(j): j['hr_build'] = '0' * 16
res = {name: run(m) for name, m in [('swapped_mapping', swap), ('dropped_row', drop), ('build_mismatch', build)]}
print(res); assert all(v == 1 for v in res.values()), 'validator failed to catch a tampered asset'
print('join tamper tests: 3 passed')
