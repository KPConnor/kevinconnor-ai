# kevinconnor-ai

Portfolio site for kevinconnor.ai and the KPC Workforce Intelligence dashboard.

- `dashboard/` Vite + React + TypeScript + ECharts + Tailwind app (bundled; no runtime CDN or external calls)
- `prep/` Python scripts that build browser data from the frozen KPC v9.3.1 release (never modified)
- `evidence/` provenance and test evidence

Rebuild data: `python3 -I prep/build_hr.py <capstone/v9_3_1_final> <capstone/v9_3_1_audit/MANIFEST_SHA256_v9_3_1.txt>`

Owner decisions recorded 2026-12-18 (Kevin): turnover by time-varying attributes uses the last recorded value (labeled);
tenure bands <1, 1-<2, 2-<5, 5-<10, 10+; no small-group floor on workforce data (methodology panel states viewers are
presumed authorized), overriding consolidated direction 5.4; survey 5/10 rules and complementary suppression unchanged.
