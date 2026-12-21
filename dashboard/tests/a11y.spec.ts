// Basic accessibility checks (no axe-core: no new library). Names, landmarks, keyboard reach, dialog focus.
import { test, expect } from '@playwright/test';
test('every control has an accessible name; landmarks exist; keyboard reaches drill links', async ({ page }) => {
  await page.goto('/'); await expect(page.getByTestId('KPI-TO')).toBeVisible();
  const unnamed = await page.evaluate(() => [...document.querySelectorAll('button, a, select, input')]
    .filter((e) => !(e.getAttribute('aria-label') || e.textContent?.trim() || (e as HTMLInputElement).labels?.length)).map((e) => e.outerHTML.slice(0, 80)));
  expect(unnamed).toEqual([]);
  await expect(page.locator('main')).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Views' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Filters' })).toBeVisible();
  const seen = new Set<string>();
  for (let i = 0; i < 80; i++) { await page.keyboard.press('Tab'); seen.add(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')); }
  expect([...seen].some((s) => s.startsWith('Open Turnover rate'))).toBe(true);
  expect([...seen].some((s) => s.startsWith('About '))).toBe(true);
  expect([...seen]).toContain('Business unit');
});
test('dialog takes focus and Escape closes it', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Methodology' }).click();
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
});
