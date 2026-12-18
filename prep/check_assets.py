"""Public-asset check: run against the built site (dashboard/dist). Fails if any survey record, identifier,
comment text, or sub-threshold survey cell is present.
Usage: python3 -I prep/check_assets.py <frozen_release_dir> <dist_dir>"""
import sys, json, re, pathlib
import pandas as pd
SRC = pathlib.Path(sys.argv[1]) / 'data'; DIST = pathlib.Path(sys.argv[2])
blob = {p: p.read_text(errors='ignore') for p in DIST.rglob('*') if p.is_file()}
ids = set(pd.read_csv(SRC / 'DS1_Active_Employees.csv', usecols=['Employee_ID']).Employee_ID) | \
      set(pd.read_csv(SRC / 'DS2_Terminations.csv', usecols=['Employee_ID']).Employee_ID)
comments = set(pd.read_csv(SRC / 'DS4_Annual_Survey.csv').Narrative_Comment.dropna()) | \
           set(pd.read_csv(SRC / 'DS6_Exit_Survey.csv').Narrative_Comments.dropna())
fails = []
idre = re.compile(r'\bK\d{6}\b')
for p, txt in blob.items():
    for tok in ['Employee_ID', 'Manager_ID', 'Narrative_Comment']:
        if tok in txt: fails.append(f'{p}: contains field name {tok}')
    hits = [m for m in idre.findall(txt) if m in ids]
    if hits: fails.append(f'{p}: {len(hits)} employee/manager IDs e.g. {hits[0]}')
    for c in comments:
        if len(c) > 25 and c[:60] in txt: fails.append(f'{p}: survey comment text'); break
for p in DIST.rglob('survey_*.json'):
    d = json.loads(p.read_text())
    small = [c for c in d['cells'] if c['n'] < 5]
    if small: fails.append(f'{p}: {len(small)} cells under 5')
    if set(d) - {'source', 'min_n', 'measures', 'cells'}: fails.append(f'{p}: unexpected keys')
print(json.dumps({'files_checked': len(blob), 'bytes': sum(len(t) for t in blob.values()), 'failures': fails}, indent=1))
sys.exit(1 if fails else 0)
