// Focused tests for the UAT round-2 fixes (UAT-017 to UAT-038). Expected counts come from the frozen v9.3.2 DS1/DS4
// files (checked directly with pandas during the root-cause work), not from the dashboard engine.
import { test, expect, type Page } from '@playwright/test';

const kpi = (p: Page, id: string) => p.getByTestId(id);
const open = async (p: Page, hash: string, first: string) => { await p.goto('/' + hash); await expect(kpi(p, first)).toBeVisible(); };

test('UAT-017: Corporate is one person with no division, and says so', async ({ page }) => {
  await open(page, '#/overview?BU_Name=Corporate', 'KPI-TO');
  await expect(kpi(page, 'WF-HC')).toContainText('1');
  await expect(page.getByTestId('org-note')).toContainText('Corporate has no divisions');
  await expect(page.getByRole('dialog')).toHaveCount(0);   // headline survey KPIs show "No matching respondents", not a pop-up
});

test('UAT-038: Human Resources 2,000 = 1,799 + 200 + 1 with no division', async ({ page }) => {
  await open(page, '#/workforce?BU_Name=Human%20Resources', 'KPI-W-HC');
  await expect(kpi(page, 'KPI-W-HC')).toContainText('2,000');
  await expect(page.getByTestId('org-note')).toContainText('1 person is assigned to Human Resources directly, with no division');
  await open(page, '#/workforce?BU_Name=Human%20Resources&Division_Name=HR%20Services', 'KPI-W-HC');
  await expect(kpi(page, 'KPI-W-HC')).toContainText('1,799');
  await expect(page.getByTestId('org-note')).toHaveCount(0);
  await open(page, '#/workforce?BU_Name=Human%20Resources&Division_Name=Talent%20Management', 'KPI-W-HC');
  await expect(kpi(page, 'KPI-W-HC')).toContainText('200');
});

test('UAT-036: Human Resources on Employee Experience shows results with no pop-up; small groups suppress locally', async ({ page }) => {
  await open(page, '#/experience?BU_Name=Human%20Resources', 'KPI-E-ENG');
  await page.waitForTimeout(300);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(kpi(page, 'KPI-E-ENG')).not.toContainText('Suppressed');
  await expect(page.locator('[data-state="suppressed"]').first()).toBeVisible();   // some exit-reason groups have fewer than 5
});

test('UAT-036: the pop-up still appears when no headline survey result can be shown', async ({ page }) => {
  await page.goto('/#/overview?BU_Name=Finance&Division_Name=Accounting%20%26%20Treasury&Dept_Name=Accounting&Gender=Female&Level_Band=5');
  await expect(page.getByRole('dialog')).toContainText('Insufficient Survey Respondents');
});

test('UAT-030: Undo drill-down restores the previous view and keeps unrelated filters', async ({ page }) => {
  // Termination_Type does not apply to the Overview, so a drill there must keep it.
  await open(page, '#/overview?Termination_Type=Vol', 'KPI-TO');
  await expect(page.getByTestId('undo-drill')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show as table' }).click();
  await page.getByRole('button', { name: 'Escalations' }).click();
  await expect(page).toHaveURL(/Dept_Name=Escalations/);
  await expect(page).toHaveURL(/Termination_Type=Vol/);
  await page.getByTestId('undo-drill').click();
  await expect(page).not.toHaveURL(/Dept_Name/);
  await expect(page).toHaveURL(/Termination_Type=Vol/);
  await expect(kpi(page, 'KPI-TO')).toContainText('12.3%');
  await expect(page.getByTestId('undo-drill')).toHaveCount(0);
});

test('UAT-030: successive drill-downs undo one step at a time', async ({ page }) => {
  await open(page, '#/turnover', 'KPI-T-TO');
  await page.getByTestId('t-reasons').getByRole('button', { name: /^Filter to / }).first().click();
  await expect(page).toHaveURL(/Termination_Reason=/);
  await page.getByTestId('t-dept').getByRole('button', { name: 'Show as table' }).click();
  await page.getByTestId('t-dept').getByRole('button', { name: 'Escalations' }).click();
  await expect(page).toHaveURL(/Dept_Name=Escalations/);
  await page.getByTestId('undo-drill').click();
  await expect(page).not.toHaveURL(/Dept_Name/);
  await expect(page).toHaveURL(/Termination_Reason=/);
  await page.getByTestId('undo-drill').click();
  await expect(page).not.toHaveURL(/Termination_Reason/);
  await expect(page.getByTestId('undo-drill')).toHaveCount(0);
});

test('UAT-018: info box opens on hover, can be entered, closes on leave; click still pins it', async ({ page }) => {
  await open(page, '#/overview', 'KPI-TO');
  const btn = kpi(page, 'KPI-PAY').getByRole('button', { name: /^About / });
  await btn.hover();
  await expect(page.getByTestId('infotip')).toBeVisible();
  await page.getByTestId('infotip').hover();          // moving into the box keeps it open
  await page.waitForTimeout(300);
  await expect(page.getByTestId('infotip')).toBeVisible();
  await page.mouse.move(5, 5); await page.waitForTimeout(300);
  await expect(page.getByTestId('infotip')).toHaveCount(0);
  await btn.click();                                   // hover + click pins it
  await page.mouse.move(5, 5); await page.waitForTimeout(300);
  await expect(page.getByTestId('infotip')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('infotip')).toHaveCount(0);
});

test('UAT-020: Methodology opens at the top, also when reopened', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await open(page, '#/overview', 'KPI-TO');
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Methodology' }).click();
    const top = await page.getByRole('dialog').evaluate((d) => d.scrollTop);
    expect(top).toBe(0);
    await page.getByRole('dialog').evaluate((d) => { d.scrollTop = d.scrollHeight; });
    await page.keyboard.press('Escape');
  }
});

test('UAT-031/034/035/021: approved wording on the Overview and Methodology', async ({ page }) => {
  await open(page, '#/overview', 'KPI-TO');
  const lit = (await kpi(page, 'KPI-LIT').innerText()).replace(/\s+/g, ' ');
  expect(lit.indexOf('25.9%')).toBeLessThan(lit.indexOf('8,115'));
  await expect(kpi(page, 'KPI-LIT')).toContainText('8,115 of 31,377 annual survey respondents');
  await expect(kpi(page, 'KPI-ENG')).toContainText('Employee engagement score');
  await expect(kpi(page, 'KPI-MGR')).toContainText('Managers identified for review');
  await page.getByRole('button', { name: 'Methodology' }).click();
  const d = page.getByRole('dialog');
  await expect(d).toContainText('1 Very unfavorable');
  await expect(d).toContainText('5 Very favorable');
  await expect(d).not.toContainText('no word labels');
  await expect(d).not.toContainText(/flagged/i);
});

test('UAT-023: band badges use the approved colors', async ({ page }) => {
  await open(page, '#/overview', 'KPI-TO');
  await page.getByRole('button', { name: 'Show as table' }).click();
  const colors = await page.evaluate(() => {
    const out: Record<string, [string, string]> = {};
    for (const s of Array.from(document.querySelectorAll('span'))) {
      const t = s.textContent; if ((t === 'High' || t === 'Medium' || t === 'Low') && !out[t]) { const c = getComputedStyle(s); out[t] = [c.backgroundColor, c.color]; }
    }
    return out;
  });
  expect(colors.High).toEqual(['rgb(180, 35, 24)', 'rgb(255, 255, 255)']);
  expect(colors.Medium).toEqual(['rgb(242, 194, 48)', 'rgb(16, 33, 63)']);
  expect(colors.Low).toEqual(['rgb(201, 213, 234)', 'rgb(16, 33, 63)']);
});

test('UAT-024: wrapped text labels in tables stay left-aligned', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, '#/overview', 'KPI-TO');
  await page.getByRole('button', { name: 'Show as table' }).click();
  const align = await page.getByRole('button', { name: 'Escalations' }).evaluate((b) => getComputedStyle(b).textAlign);
  expect(align).toBe('left');
});

test('UAT-037: breadcrumb and export controls sit in the same place on every view', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const pos: Record<string, number[]> = {};
  for (const [v, first] of [['overview', 'KPI-TO'], ['turnover', 'KPI-T-TO'], ['experience', 'KPI-E-ENG'], ['workforce', 'KPI-W-HC']]) {
    await open(page, `#/${v}`, first);
    const x = (await page.getByRole('button', { name: 'Export Excel' }).boundingBox())!;
    const c = (await page.getByRole('navigation', { name: 'Organization' }).boundingBox())!;
    pos[v] = [Math.round(x.x), Math.round(x.y), Math.round(c.y)];
  }
  for (const v of ['turnover', 'experience', 'workforce']) expect(pos[v], v).toEqual(pos.overview);
});
