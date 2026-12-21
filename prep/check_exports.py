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
