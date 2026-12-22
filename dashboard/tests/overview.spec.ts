// Executive Overview functional tests (Playwright, system Chrome). Expected numbers are the reconciled v9.3.2 (same as v9.3.1) values.
import { test, expect, type Page } from '@playwright/test';

const kpi = (p: Page, id: string) => p.getByTestId(id);
const ready = async (p: Page, hash = '') => { await p.goto('/' + hash); await expect(kpi(p, 'KPI-TO')).toBeVisible(); };
const SUPPRESSED = '#/overview?BU_Name=Finance&Division_Name=Accounting%20%26%20Treasury&Dept_Name=Accounting&Gender=Female&Level_Band=5';

test('enterprise baseline, no external requests', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => { const h = new URL(r.url()).hostname; if (h !== 'localhost' && h !== '127.0.0.1') external.push(r.url()); });
  await ready(page);
  for (const [id, v] of [['WF-OBS', '55,073'], ['WF-BHC', '50,042'], ['WF-AHC', '49,511.5'], ['WF-HC', '48,981'], ['WF-SEP', '6,092']]) await expect(kpi(page, id)).toContainText(v);
  for (const [id, v] of [['KPI-LIT', '8,115'], ['KPI-TO', '12.3%'], ['KPI-REG', '59.1%'], ['KPI-MGR', '429'], ['KPI-ENG', '3.2'], ['KPI-PAY', '0.98']]) await expect(kpi(page, id)).toContainText(v);
  await expect(kpi(page, 'KPI-LIT')).toContainText('8,115 of 31,377 annual survey respondents');
  await expect(page.getByTestId('F-CONC')).toContainText('3,756 of 6,092');
  await expect(page.getByTestId('F-CONC')).toHaveAttribute('data-scope', 'enterprise');
  await expect(page.getByTestId('dept-chart')).toHaveAttribute('aria-label', /Escalations 25\.7%/);
  expect(external).toEqual([]);
});

test('instant filters, URL state, reload and back', async ({ page }) => {
  await ready(page);
  await page.getByLabel('Business unit').selectOption('IT');
  await expect(page).toHaveURL(/#\/overview\?BU_Name=IT$/);
  await expect(kpi(page, 'KPI-TO')).toContainText('13.0%');
  await expect(page.getByRole('navigation', { name: 'Organization' })).toContainText('IT');
  await expect(page.getByTestId('F-REG')).toHaveAttribute('data-scope', 'selection');
  await expect(page.getByTestId('F-CONC')).toHaveAttribute('data-scope', 'selection');    // D-3: 9 departments -> top 6 vs rest
  await expect(page.getByTestId('F-CONC')).toContainText('of 9 account for 95.5%');
  await page.reload(); await expect(kpi(page, 'KPI-TO')).toContainText('13.0%');
  await page.goBack(); await expect(kpi(page, 'KPI-TO')).toContainText('12.3%');
});

test('multi-select attribute filter and Reset', async ({ page }) => {
  await ready(page, '#/overview?BU_Name=IT');
  await page.getByRole('button', { name: /^Gender:/ }).click();
  await page.getByRole('group', { name: 'Gender' }).getByLabel('Female', { exact: true }).check();
  await page.getByRole('group', { name: 'Gender' }).getByLabel('Male', { exact: true }).check();
  await expect(page).toHaveURL(/Gender=Female&Gender=Male/);
  await expect(page.getByTestId('chip')).toHaveCount(2);   // org + gender: every filter shows as a chip
  await expect(page.getByTestId('filter-count')).toHaveText('2');
  await expect(kpi(page, 'KPI-MGR')).toContainText('own attributes');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(kpi(page, 'KPI-TO')).toContainText('12.3%');
  await expect(page.getByTestId('chip')).toHaveCount(0);
});

test('department drill-down (table view) and breadcrumb up', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Show as table' }).click();
  await page.getByRole('button', { name: 'Escalations' }).click();
  await expect(page).toHaveURL(/Dept_Name=Escalations/);
  await expect(page).toHaveURL(/BU_Name=Customer(\+|%20)Service/);
  await expect(kpi(page, 'KPI-TO')).toContainText('25.7%');
  const crumbs = page.getByRole('navigation', { name: 'Organization' });
  await expect(crumbs.locator('[aria-current="page"]')).toHaveText('Escalations');
  await crumbs.getByRole('button', { name: 'Customer Service' }).click();
  await expect(page).not.toHaveURL(/Dept_Name/);
  await crumbs.getByRole('button', { name: 'Enterprise' }).click();
  await expect(kpi(page, 'KPI-TO')).toContainText('12.3%');
});

test('department drill-down by clicking a bar', async ({ page }) => {
  await ready(page);
  await page.getByTestId('dept-chart').scrollIntoViewIfNeeded();
  const box = (await page.getByTestId('dept-chart').boundingBox())!;
  // the first bar (Escalations, 25.7%) is the top one; walk down the plot's left third until a bar takes the click
  for (let y = box.y + 28; y < box.y + 90 && !/Dept_Name/.test(page.url()); y += 4) { await page.mouse.move(box.x + box.width * 0.35, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(50); }
  await expect(page).toHaveURL(/Dept_Name=Escalations/);
});

test('drill-through keeps filters; info tip never navigates', async ({ page }) => {
  await ready(page, '#/overview?BU_Name=Sales');
  await kpi(page, 'KPI-TO').getByRole('button', { name: 'About Turnover rate (FY26)' }).click();
  await expect(page.getByTestId('infotip')).toContainText('average headcount');
  await expect(page).toHaveURL(/#\/overview\?BU_Name=Sales$/);
  await page.keyboard.press('Escape'); await expect(page.getByTestId('infotip')).toHaveCount(0);
  await kpi(page, 'KPI-TO').getByRole('button', { name: /Open Turnover rate/ }).click();
  await expect(page).toHaveURL(/#\/turnover\?BU_Name=Sales$/);
  await expect(kpi(page, 'KPI-T-TO')).toBeVisible();
  await page.getByRole('link', { name: 'Executive Overview' }).click();
  await expect(kpi(page, 'KPI-TO')).toBeVisible();
  await expect(page).toHaveURL(/BU_Name=Sales/);
});

test('survey display threshold: pop-up once per page load, inline state after', async ({ page }) => {
  await ready(page, SUPPRESSED);
  await expect(page.getByRole('dialog')).toContainText('Insufficient Survey Respondents');
  await expect(page.getByRole('dialog')).toContainText('Workforce analytics remain available for your selected filters.');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(kpi(page, 'KPI-LIT')).toHaveAttribute('data-state', 'suppressed');
  await expect(kpi(page, 'KPI-ENG')).toContainText('Fewer than 5 respondents');
  await expect(kpi(page, 'KPI-TO')).toHaveAttribute('data-state', /valid|zero/);           // workforce stays available
  await page.getByRole('button', { name: /^Gender:/ }).click();
  const g = page.getByRole('group', { name: 'Gender' });
  await g.getByLabel('Female', { exact: true }).uncheck(); await g.getByLabel('Male', { exact: true }).check();               // 6 respondents: shown
  await expect(kpi(page, 'KPI-ENG')).toHaveAttribute('data-state', 'valid');
  await g.getByLabel('Male', { exact: true }).uncheck(); await g.getByLabel('Female', { exact: true }).check();               // suppressed again: no second pop-up
  await expect(kpi(page, 'KPI-ENG')).toHaveAttribute('data-state', 'suppressed');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('not-applicable and invalid URL filters are shown, not applied', async ({ page }) => {
  await ready(page, '#/overview?Termination_Type=Vol&BU_Name=Nope');
  await expect(page.locator('[data-kind="na"]')).toContainText('not applicable on this view');
  await expect(page.getByTestId('chip').filter({ hasText: 'invalid, not applied' })).toContainText('Business unit: Nope');
  await expect(kpi(page, 'KPI-TO')).toContainText('12.3%');
});

test('empty selection', async ({ page }) => {
  await ready(page, '#/overview?Dept_Name=Engineering&Gender=Female&Last_Performance_Rating=5&Level_Band=6');
  await expect(page.getByTestId('empty-selection')).toBeVisible();
  for (const id of ['KPI-TO', 'KPI-REG', 'KPI-MGR', 'KPI-PAY', 'KPI-LIT']) await expect(kpi(page, id)).toHaveAttribute('data-state', 'no_data');
  await expect(page.getByTestId('F-CONC')).toContainText('no selection-specific concentration finding');
});

test('methodology dialog', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Methodology' }).click();
  await expect(page.getByRole('dialog')).toContainText('All workforce records in this application are synthetic');
  await expect(page.getByRole('dialog')).toContainText('display rule only, not protection');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('restyle: manager heading, band badges, searchable job code, flagged-manager filter', async ({ page }) => {
  await ready(page);
  await expect(kpi(page, 'KPI-MGR')).toContainText('Managers identified for review');
  await expect(kpi(page, 'KPI-MGR')).toContainText('High team turnover and low intent to stay');
  await expect(kpi(page, 'KPI-MGR')).not.toContainText('5-part');
  await kpi(page, 'KPI-MGR').getByRole('button', { name: /^About Managers identified/ }).click();
  await expect(page.getByTestId('infotip')).toContainText('not an assessment of the manager');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(page.getByRole('row', { name: /Escalations/ })).toContainText('High');
  await expect(page.getByRole('row', { name: /Escalations/ })).toContainText('problem area');
  await page.getByRole('button', { name: /^Job code:/ }).click();
  await page.getByRole('searchbox').fill('zzzz-no-such-title');
  await expect(page.getByRole('group', { name: 'Job code' })).toContainText('No matches');
  await page.getByRole('button', { name: /^Manager identified for review:/ }).click();
  await page.getByRole('group', { name: 'Manager identified for review' }).getByLabel('Yes', { exact: true }).check();
  await expect(page).toHaveURL(/Is_Flagged_Manager=Yes/);
  await expect(kpi(page, 'KPI-MGR')).toContainText('429');
  await expect(page.getByTestId('WF-HC')).toContainText('429');
});

test('status and termination filters: kept across views, not applicable on the overview', async ({ page }) => {
  await page.goto('/#/turnover?Status=Terminated&BU_Name=IT'); await expect(kpi(page, 'KPI-T-TO')).toBeVisible();
  await expect(page.locator('[data-kind="na"]')).toContainText('Status: Terminated');
  await page.getByRole('link', { name: 'Executive Overview' }).click();
  await expect(page).toHaveURL(/Status=Terminated/);
  await expect(page.locator('[data-kind="na"]')).toContainText('Status: Terminated');
  await expect(kpi(page, 'KPI-TO')).toContainText('13.0%');
  await expect(page.getByRole('button', { name: /^Status:/ })).toHaveCount(0);
});

test('mobile: compact view menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await expect(page.getByRole('navigation', { name: 'Views' })).toBeHidden();
  await page.getByRole('button', { name: /View: Executive Overview/ }).click();
  await page.getByRole('navigation', { name: 'Views menu' }).getByRole('link', { name: 'Turnover & Retention' }).click();
  await expect(kpi(page, 'KPI-T-TO')).toBeVisible();
});

// UAT 12-22: info boxes stay inside the window at every width and zoom, near both edges
// browser zoom = a smaller CSS viewport: 1280x800 at 150% is 853x533, at 200% is 640x400
for (const [w, h, zoom] of [[1672, 941, 1], [1280, 800, 1], [1280, 800, 1.5], [1280, 800, 2], [390, 844, 1]] as const) {
  test(`info box stays in the viewport (${w}x${h}, zoom ${zoom})`, async ({ page }) => {
    const vw = Math.floor(w / zoom), vh = Math.floor(h / zoom);
    await page.setViewportSize({ width: vw, height: vh });
    await ready(page);
    for (const id of ['KPI-PAY', 'KPI-LIT', 'KPI-MGR']) {
      const btn = kpi(page, id).getByRole('button', { name: /^About / });
      await btn.scrollIntoViewIfNeeded(); await btn.click();
      const tip = page.getByTestId('infotip'); await expect(tip).toBeVisible();
      const b = (await tip.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(vw + 0.5); expect(b.y + b.height).toBeLessThanOrEqual(vh + 0.5);
      // long content scrolls inside the box rather than being clipped
      expect(await tip.evaluate((e) => e.scrollHeight <= e.clientHeight + 1 || getComputedStyle(e).overflowY === 'auto')).toBe(true);
      await page.keyboard.press('Escape'); await expect(tip).toHaveCount(0);
      await expect(btn).toBeFocused();
    }
  });
}

test('print button opens guidance before the print dialog', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => { (window as unknown as { __printed: number }).__printed = 0; window.print = () => { (window as unknown as { __printed: number }).__printed++; }; });
  await page.getByTestId('print').click();
  await expect(page.getByRole('dialog')).toContainText('Headers and footers');
  await page.getByRole('button', { name: 'Open print dialog' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
});
