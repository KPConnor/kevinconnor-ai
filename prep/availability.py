"""Survey availability breakdown from the published files (no regeneration).
Usage: python3 -I prep/availability.py <frozen_release_dir>  -> evidence/survey_availability.json + markdown on stdout"""
import sys, json, pathlib
import pandas as pd
ROOT = pathlib.Path(__file__).resolve().parents[1]
ns = {'__file__': str(ROOT / 'prep/build_survey.py')}
src = (ROOT / 'prep/build_survey.py').read_text(); exec(compile(src[:src.index('evidence = {}')], 'build_survey', 'exec'), ns)
out = {}; md = []
for name, (fname, measures) in ns['SURVEYS'].items():
    s = pd.read_csv(ns['SRC'] / fname)[['Employee_ID'] + measures]
    d = s.merge(ns['people'], on='Employee_ID', how='left').reset_index(drop=True)
    pubk = {(c['org_level'], c['org'], c['attr'], c['value']) for c in
            json.loads((ROOT / f'evidence/survey_lattice_retired/survey_{name.lower()}.json').read_text())['cells']}
    rows = []
    for c in ns['candidate_cells'](d):
        n = len(c['idx']); k = (c['org_level'], c['org'], c['attr'], c['value'])
        rows.append({'level': c['org_level'], 'attr': c['attr'] or '(none)',
                     'status': 'published' if k in pubk else ('withheld_threshold' if n < 5 else 'withheld_reconstruction')})
    df = pd.DataFrame(rows); df['kind'] = (df.attr == '(none)').map({True: 'org only', False: 'org + 1 attribute'})
    def tab(g):
        t = df.groupby(g).status.value_counts().unstack(fill_value=0)
        for col in ['published', 'withheld_threshold', 'withheld_reconstruction']:
            if col not in t: t[col] = 0
        t['candidates'] = t[['published', 'withheld_threshold', 'withheld_reconstruction']].sum(1)
        t['published_pct'] = (100 * t.published / t.candidates).round(1)
        return t[['candidates', 'published', 'withheld_threshold', 'withheld_reconstruction', 'published_pct']]
    lv = tab(['level', 'kind']).reindex(pd.MultiIndex.from_product([['Company', 'BU', 'Division', 'Department'], ['org only', 'org + 1 attribute']]))
    at = tab(['attr']).sort_values('published_pct')
    out[name] = {'by_level': lv.reset_index().to_dict('records'), 'by_attribute': at.reset_index().to_dict('records')}
    md.append(f'\n### {name}\n\n| Org level | Selection | Candidates | Published | Withheld (<5) | Withheld (reconstruction) | Published % |\n|---|---|---:|---:|---:|---:|---:|')
    for (l, k), r in lv.iterrows():
        md.append(f'| {"Enterprise" if l=="Company" else l} | {k} | {r.candidates} | {r.published} | {r.withheld_threshold} | {r.withheld_reconstruction} | {r.published_pct}% |')
    md.append(f'\n{name} by attribute (all org levels), lowest publication first:\n\n| Attribute | Candidates | Published % | Withheld (<5) | Withheld (reconstruction) |\n|---|---:|---:|---:|---:|')
    for a, r in at.iterrows():
        md.append(f'| {a} | {r.candidates} | {r.published_pct}% | {r.withheld_threshold} | {r.withheld_reconstruction} |')
(ROOT / 'evidence/survey_availability.json').write_text(json.dumps(out, indent=1, default=int))
print('\n'.join(md))
