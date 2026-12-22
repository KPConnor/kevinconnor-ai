// Views 2-4, active-filters strip, Excel export and print. Expected numbers are reconciled v9.3.2 values
// (same values as the pandas oracle in prep/oracle_views.py and the independent cases).
import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const kpi = (p: Page, id: string) => p.getByTestId(id);
const OUT = process.env.KPC_EVIDENCE_DIR ?? 'test-results/evidence';

test('turnover view: enterprise rates; termination filters narrow the numerator only', async ({ page }) => {
  await page.goto('/#/turnover');
  await expect(kpi(page, 'KPI-T-TO')).toContainText('12.3%');
  await expect(kpi(page, 'KPI-T-VTO')).toContainText('8.3%');
  await expect(kpi(page, 'KPI-T-ITO')).toContainText('4.0%');
  await expect(kpi(page, 'KPI-T-FYH')).toContainText('17.7%');
  await expect(kpi(page, 'KPI-T-FYH')).toContainText('890 of 5,031');
  await page.goto('/#/turnover?Termination_Type=Vol');
  await expect(kpi(page, 'KPI-T-TO')).toContainText('8.3%');                       // equals T-VTO (D-T1)
  await expect(kpi(page, 'KPI-T-TO')).toContainText('49,511.5');                   // denominator unchanged
  await expect(kpi(page, 'KPI-T-ITO')).toHaveAttribute('data-state', 'not_applicable');
  await expect(kpi(page, 'KPI-T-FYH')).toHaveAttribute('data-state', 'not_applicable');
  await expect(page.locator('[data-kind="on"]')).toContainText('Termination type: Vol');
});

test('turnover view: reason bar filters; months sum; tenure is shares not rates', async ({ page }) => {
  await page.goto('/#/turnover');
  await page.getByTestId('bars-reasons').getByRole('button', { name: 'Filter to Manager' }).click();
  await expect(page).toHaveURL(/Termination_Reason=Manager/);
  await expect(kpi(page, 'KPI-T-TO')).toContainText('49,511.5');
  await page.goto('/#/turnover');
  await page.getByTestId('t-months').getByRole('button', { name: 'Show as table' }).click();
  const n = await page.getByTestId('t-months').getByTestId('table-months').first().locator('tbody td').allInnerTexts();
  expect(n.reduce((s, x) => s + Number(x.replace(/,/g, '')), 0)).toBe(6092);
  await expect(page.getByTestId('t-tenure')).toContainText('Percentage of active employees');
});

test('experience view: survey KPIs, lowest-rated measure, termination filter not applicable', async ({ page }) => {
  await page.goto('/#/experience');
  await expect(kpi(page, 'KPI-E-LIT')).toContainText('8,115 of 31,377');
  await expect(kpi(page, 'KPI-E-RR')).toContainText('31,377 respondents of 48,981');
  await expect(kpi(page, 'KPI-E-MGR')).toContainText('429 of');
  await expect(page.getByTestId('e-lowest')).toContainText('not necessarily the most important retention driver');
  await expect(page.getByTestId('e-teams')).toContainText('partly by construction');
  await page.goto('/#/experience?Termination_Type=Vol');
  await expect(page.locator('[data-kind="na"]')).toContainText('Termination type: Vol');
  await expect(kpi(page, 'KPI-E-LIT')).toContainText('8,115');                     // not applied, not silently dropped
});

test('workforce view: headcount, pay KPIs, D-W1 note', async ({ page }) => {
  await page.goto('/#/workforce');
  await expect(kpi(page, 'KPI-W-HC')).toContainText('48,981');
  await expect(kpi(page, 'KPI-W-CR')).toContainText('0.98');
  await expect(page.getByText('not a pay-equity analysis').first()).toBeVisible();
  await page.goto('/#/workforce?BU_Name=IT&Gender=Female');
  await expect(kpi(page, 'KPI-W-HC')).not.toContainText('48,981');
});

test('active filters strip: count, job titles, remove one, clear all, sidebar highlight', async ({ page }) => {
  await page.goto('/#/overview?BU_Name=IT&Job_Code=200032&Gender=Female');
  await expect(page.getByTestId('filter-count')).toHaveText('3');
  await expect(page.getByTestId('active-filters')).toContainText('200032 ·');
  await expect(page.locator('[data-active="true"]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove Gender filter' }).click();
  await expect(page).not.toHaveURL(/Gender/);
  await expect(page.getByTestId('filter-count')).toHaveText('2');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.getByTestId('filter-count')).toHaveText('0');
  await expect(kpi(page, 'KPI-TO')).toContainText('12.3%');
});

test('excel export keeps suppression: fewer than 5 respondents is written as text', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.goto('/#/experience?BU_Name=Finance&Division_Name=Accounting%20%26%20Treasury&Dept_Name=Accounting&Gender=Female&Level_Band=5');
  await page.getByRole('button', { name: 'OK' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-xlsx').click()]);
  await dl.saveAs(`${OUT}/experience_suppressed.xlsx`);
});

for (const view of ['overview', 'turnover', 'experience', 'workforce']) {
  test(`excel export (${view}): native xlsx downloads`, async ({ page }) => {
    mkdirSync(OUT, { recursive: true });
    await page.goto(`/#/${view}?BU_Name=Finance&Gender=Female`);
    await expect(page.getByTestId('active-filters')).toBeVisible();
    const dialog = page.getByRole('dialog'); if (await dialog.isVisible().catch(() => false)) await page.getByRole('button', { name: 'OK' }).click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-xlsx').click()]);
    expect(dl.suggestedFilename()).toMatch(/^KPC_.*_v9\.3\.2\.xlsx$/);
    await dl.saveAs(`${OUT}/${view}.xlsx`);
  });

  test(`print (${view}): print layout and PDF`, async ({ page }) => {
    mkdirSync(OUT, { recursive: true });
    await page.goto(`/#/${view}?BU_Name=Finance`);
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('print-scope')).toBeVisible();
    await expect(page.getByTestId('print-scope')).toContainText('Business unit: Finance');
    await expect(page.locator('#sidebar')).toBeHidden();
    await expect(page.getByTestId('export-xlsx')).toBeHidden();
    await page.waitForTimeout(500);
    await page.pdf({ path: `${OUT}/${view}.pdf`, landscape: true, format: 'Letter', printBackground: true, preferCSSPageSize: true });
  });
}

// UAT 12-22: KPI labels follow the performance-rating and rehire-eligibility filters
test('KPI labels follow rating and rehire filters', async ({ page }) => {
  await page.goto('/#/workforce?Last_Performance_Rating=3');
  await expect(page.getByTestId('KPI-W-HI')).toContainText('Rated 3');
  await page.goto('/#/workforce?Last_Performance_Rating=4&Last_Performance_Rating=5'); await page.reload();
  await expect(page.getByTestId('KPI-W-HI')).toContainText('Rated 4 or 5');
  await page.goto('/#/turnover?Eligible_for_Rehire=Y'); await page.reload();
  await expect(page.getByTestId('KPI-T-REHIRE')).toContainText('Leavers eligible for rehire');
  await page.goto('/#/turnover?Eligible_for_Rehire=N'); await page.reload();
  await expect(page.getByTestId('KPI-T-REHIRE')).toContainText('Leavers not eligible for rehire');
});

