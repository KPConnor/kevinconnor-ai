// Playwright: load + filter latency and confidentiality pop-up behaviour, using system Chrome.
import { test, expect } from '@playwright/test';
test('load, filter, drill-down, survey protection', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') external.push(r.url()); });
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('WF-TO')).toContainText('12.3%');
  const wallLoad = Date.now() - t0;
  await page.getByLabel('BU_Name').selectOption('IT');
  await page.getByLabel('Gender').selectOption('Female');
  await expect(page.getByTestId('survey-panel')).toContainText('n=');
  await page.getByLabel('Level_Band').selectOption({ index: 3 });
  await expect(page.getByRole('dialog')).toContainText('Survey Confidentiality Protection');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('survey-protected').first()).toBeVisible();          // inline indicator stays
  await page.getByLabel('Tenure_Band').selectOption({ index: 2 });                   // still blocked: no repeat pop-up
  await expect(page.getByRole('dialog')).toHaveCount(0);
  for (const g of ['Male', 'Female', 'Male', 'Female']) await page.getByLabel('Gender').selectOption(g);
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('WF-TO')).toContainText('12.3%');
  const perf = await page.evaluate(() => window.__perf);
  const f = perf.filterMs.slice(1).sort((a, b) => a - b);
  console.log(JSON.stringify({ wallLoadMs: wallLoad, dataLoadMs: Math.round(perf.loadMs!), filterRecalcs: f.length,
    medianMs: +f[Math.floor(f.length / 2)].toFixed(1), maxMs: +f[f.length - 1].toFixed(1), externalRequests: external }));
  expect(external).toEqual([]);
});
