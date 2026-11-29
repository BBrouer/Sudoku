import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });

    test('home, settings, stats and help have no accessibility violations', async ({ page }) => {
      await page.goto('/');
      await audit(page);
      for (const name of ['Settings', 'Statistics', 'How to play']) {
        await page.getByRole('button', { name }).click();
        await audit(page);
        await page.getByRole('button', { name: 'Back' }).click();
      }
    });

    test('game screen has no accessibility violations', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: /^Normal/ }).click();
      await page.getByRole('gridcell', { name: /empty/ }).first().click();
      await page.getByRole('button', { name: 'Hint' }).click();
      await audit(page);
    });
  });
}
