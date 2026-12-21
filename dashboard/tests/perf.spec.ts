// Playwright: load + filter latency, multi-attribute survey filtering and the once-only pop-up, using system Chrome.
import { test, expect, type Page } from '@playwright/test';
const dialogs = async (p: Page) => p.getByRole('dialog').count();
test('load, multi-attribute filters, survey threshold, once-only notice', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') external.push(r.url()); });
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('WF-TO')).toContainText('12.3%');
  const wallLoad = Date.now() - t0;
  await expect(page.getByTestId('survey-panel')).toContainText('8,115');                 // DS4 low intent to stay, enterprise
  await page.getByLabel('BU_Name').selectOption('IT');
  await page.getByLabel('Last_Performance_Rating').selectOption('4');
  await page.getByLabel('Tenure_Band').selectOption('2-<5');
  await expect(page.getByTestId('survey-panel')).toContainText('n=');                    // multi-attribute survey result shown
  // narrow until some survey result falls under 5 respondents; the pop-up must open exactly once
  let opened = 0;
  for (const [k, v] of [['Gender', 'Female'], ['Level_Band', { index: 2 }], ['Market_Position', { index: 1 }], ['Ethnic_Group', { index: 1 }]] as const) {
    await page.getByLabel(k).selectOption(v as any);
    if (await dialogs(page)) { opened++; await expect(page.getByRole('dialog')).toContainText('Insufficient Survey Respondents'); await page.getByRole('button', { name: 'OK' }).click();
      await expect(page.locator('[data-state="suppressed"]').first()).toBeVisible(); }   // inline indicator after dismissal
  }
  expect(opened).toBe(1);
  for (const g of ['Male', 'Female', 'Male', 'Female']) { await page.getByLabel('Gender').selectOption(g); expect(await dialogs(page)).toBe(0); }
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('WF-TO')).toContainText('12.3%');
  const perf = await page.evaluate(() => window.__perf);
  const mem = await page.evaluate(() => (performance as any).memory?.usedJSHeapSize ?? null);
  const f = perf.filterMs.slice(1).sort((a, b) => a - b);
  console.log(JSON.stringify({ wallLoadMs: wallLoad, dataLoadMs: Math.round(perf.loadMs!), filterRecalcs: f.length,
    medianMs: +f[Math.floor(f.length / 2)].toFixed(1), maxMs: +f[f.length - 1].toFixed(1), jsHeapMB: mem && +(mem / 1048576).toFixed(1), externalRequests: external }));
  expect(external).toEqual([]);
});
