"""Build one self-contained HTML file of the dashboard (JS, CSS and data inlined) that opens by double-click in any
desktop browser, full width, with no server and no network. Usage: python3 -I prep/make_standalone.py dashboard/dist out.html"""
import json, re, sys, pathlib
dist, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
html = (dist / 'index.html').read_text()
def inline_js(m):
    js = (dist / m.group(1).lstrip('/')).read_text().replace('</script', '<\\/script')
    return f'<script type="module">{js}</script>'
def inline_css(m):
    return f'<style>{(dist / m.group(1).lstrip("/")).read_text()}</style>'
html = re.sub(r'<script type="module" crossorigin src="([^"]+)"></script>', inline_js, html)
html = re.sub(r'<link rel="stylesheet" crossorigin href="([^"]+)">', inline_css, html)
html = re.sub(r'<link rel="icon"[^>]*>\s*', '', html)
data = {n: json.loads((dist / 'data' / f'{n}.json').read_text()) for n in ['hr', 'survey_rows_ds4', 'survey_rows_ds5', 'survey_rows_ds6']}
blob = json.dumps(data, separators=(',', ':')).replace('</', '<\\/')
html = html.replace('<head>', f'<head>\n<script>window.__KPC_DATA={blob};</script>', 1)
assert not (dist / 'assets').glob('*.js').__next__() or len(list((dist / 'assets').glob('*.js'))) == 1, 'extra JS chunks cannot be inlined'
assert 'src="/assets' not in html and 'href="/assets' not in html and './assets' not in html, 'unresolved asset reference'
out.write_text(html)
print(out, round(out.stat().st_size / 1e6, 1), 'MB')
