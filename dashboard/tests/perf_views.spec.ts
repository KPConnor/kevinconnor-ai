// Performance of views 2-4: recalculation time for the same filter sequence as the overview harness.
import { test, expect } from '@playwright/test';
const KPI: Record<string, string> = { turnover: 'KPI-T-TO', experience: 'KPI-E-ENG', workforce: 'KPI-W-HC' };
for (const view of Object.keys(KPI)) test(`recalc latency: ${view}`, async ({ page }) => {
  await page.goto(`/#/${view}`); await expect(page.getByTestId(KPI[view])).toBeVisible();
  const seq = ['BU_Name=IT', 'BU_Name=IT&Last_Performance_Rating=4', 'BU_Name=IT&Last_Performance_Rating=4&Tenure_Band=2-%3C5',
    'BU_Name=IT&Last_Performance_Rating=4&Tenure_Band=2-%3C5&Gender=Female', 'Gender=Female&Gender=Male&Level_Band=3&Level_Band=4&Location=Chicago',
    'Market_Position=Salary%20%3C%20P25&Tenure_Band=%3C1', 'BU_Name=Customer%20Service', 'Ethnic_Group=Black&FT%2FPT=PT', ''];
  for (let r = 0; r < 3; r++) for (const q of seq) {
    await page.evaluate((h) => { location.hash = h; }, `#/${view}${q ? '?' + q : ''}`);
    await expect(page.getByTestId(KPI[view])).toBeVisible();
    if (await page.getByRole('dialog').count()) await page.getByRole('button', { name: 'OK' }).click();
  }
  const perf = await page.evaluate(() => window.__perf);
  const f = perf.filterMs.slice(1).sort((a, b) => a - b);
  console.log(JSON.stringify({ view, recalcs: f.length, medianMs: +f[Math.floor(f.length / 2)].toFixed(1), p95Ms: +f[Math.floor(f.length * 0.95)].toFixed(1), maxMs: +f[f.length - 1].toFixed(1) }));
});
