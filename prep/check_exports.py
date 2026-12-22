"""Checks exported workbooks (acceptance: percentage formats, suppression integrity, structure).
Usage: python3 -I prep/check_exports.py <dir with *.xlsx>. Independent of the app code: reads the files with openpyxl."""
import sys, glob, os, json, warnings
warnings.filterwarnings('ignore')
import openpyxl
out = {}
for f in sorted(glob.glob(os.path.join(sys.argv[1], '*.xlsx'))):
    wb = openpyxl.load_workbook(f); r = {'sheets': wb.sheetnames, 'pct_cells': 0, 'pct_bad': [], 'text_states': 0, 'numeric_in_state_rows': 0}
    assert wb.sheetnames[0] == 'About', f
    about = {row[0].value: row[1].value for row in wb['About'].iter_rows() if len(row) > 1 and row[0].value}
    for k in ('Dataset', 'Reporting period', 'Filters applied', 'Disclosure'): assert about.get(k), (f, k)
    assert 'Synthetic data' in about['Disclosure']
    for k in ('Build', 'Population', 'What this workbook is'): assert about.get(k), (f, k)
    # UAT 12-22: every Contents entry has a description; no internal codes in descriptions
    rows = [[c.value for c in row] for row in wb['About'].iter_rows()]
    ci = next(i for i, x in enumerate(rows) if x[0] == 'Sheet' and x[1] == 'Contents')
    contents = []
    for x in rows[ci + 1:]:
        if not x[0]: break
        contents.append(x)
    assert [x[0] for x in contents] == wb.sheetnames[1:], (f, 'contents list')
    for x in contents:
        assert x[1] and str(x[1]).strip(), (f, 'blank contents description', x[0])
    texts = [str(c.value) for ws in wb.worksheets for row in ws.iter_rows() for c in row if isinstance(c.value, str)]
    assert not any(code in t for t in texts for code in ('OD-04', 'D-T1', 'D-T2', 'Global_15pct')), (f, 'internal code in workbook')
    r['contents'] = len(contents)
    dept = [ws for ws in wb.worksheets if ws.title.startswith('Turnover by department')]
    if dept:
        cells = [str(c.value) for row in dept[0].iter_rows() for c in row if c.value is not None]
        for col in ('Rank', 'Turnover classification', 'Designated problem area', 'benchmark'):
            assert any(col in v for v in cells), (f, 'dept column', col)
        r['dept_rows'] = sum(1 for row in dept[0].iter_rows() if isinstance(row[0].value, int))
    for ws in wb.worksheets[1:]:
        assert len(ws.title) <= 31
        assert any('Synthetic data' in str(c.value) for row in ws.iter_rows() for c in row if c.value), (f, ws.title, 'disclosure')
        for row in ws.iter_rows():
            for c in row:
                if isinstance(c.value, (int, float)) and c.number_format.endswith('%'):
                    r['pct_cells'] += 1
                    if not (-1.0 <= c.value <= 1.0): r['pct_bad'].append((ws.title, c.coordinate, c.value))
                if isinstance(c.value, str) and c.value in ('Fewer than 5 respondents', 'Not applicable', 'No matching records', 'Not calculable'):
                    r['text_states'] += 1
    out[os.path.basename(f)] = r
print(json.dumps(out, indent=1))
bad = [k for k, v in out.items() if v['pct_bad']]
sys.exit(1 if bad else 0)
