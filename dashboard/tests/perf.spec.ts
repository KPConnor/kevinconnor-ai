// Performance: data load and recalculation time for a sequence of filter changes, including deep multi-attribute ones.
import { test, expect } from '@playwright/test';
test('load and filter latency', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => { const h = new URL(r.url()).hostname; if (h !== 'localhost' && h !== '127.0.0.1') external.push(r.url()); });
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('KPI-TO')).toContainText('12.3%');
  const wallLoad = Date.now() - t0;
  const seq = ['BU_Name=IT', 'BU_Name=IT&Last_Performance_Rating=4', 'BU_Name=IT&Last_Performance_Rating=4&Tenure_Band=2-%3C5',
    'BU_Name=IT&Last_Performance_Rating=4&Tenure_Band=2-%3C5&Gender=Female', 'Gender=Female&Gender=Male&Level_Band=3&Level_Band=4&Location=Chicago',
    'Market_Position=Salary%20%3C%20P25&Tenure_Band=%3C1', 'BU_Name=Customer%20Service', 'Ethnic_Group=Black&FT%2FPT=PT', ''];
  for (let r = 0; r < 3; r++) for (const q of seq) {
    await page.evaluate((h) => { location.hash = h; }, `#/overview${q ? '?' + q : ''}`);
    await expect(page.getByTestId('KPI-TO')).toBeVisible();
    if (await page.getByRole('dialog').count()) await page.getByRole('button', { name: 'OK' }).click();
  }
  await expect(page.getByTestId('KPI-TO')).toContainText('12.3%');
  const perf = await page.evaluate(() => window.__perf);
  const mem = await page.evaluate(() => (performance as any).memory?.usedJSHeapSize ?? null);
  const f = perf.filterMs.slice(1).sort((a, b) => a - b);
  console.log(JSON.stringify({ wallLoadMs: wallLoad, dataLoadMs: Math.round(perf.loadMs!), recalcs: f.length,
    medianMs: +f[Math.floor(f.length / 2)].toFixed(1), p95Ms: +f[Math.floor(f.length * 0.95)].toFixed(1), maxMs: +f[f.length - 1].toFixed(1),
    jsHeapMB: mem && +(mem / 1048576).toFixed(1), externalRequests: external }));
  expect(external).toEqual([]);
});
