import { expect, test } from '@playwright/test';

test('start a game, play, undo, and continue after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sudoku' })).toBeVisible();
  await page.getByRole('button', { name: /^Novice/ }).click();

  const cells = page.getByRole('gridcell');
  await expect(cells).toHaveCount(81);

  // Find an empty cell and enter a digit.
  const empty = page.getByRole('gridcell', { name: /empty/ }).first();
  const label = (await empty.getAttribute('aria-label'))!;
  const position = label.split(', empty')[0];
  await empty.click();
  await page.getByRole('button', { name: /^5 ,/ }).click();
  const filled = page.getByRole('gridcell', { name: new RegExp(`^${position}, 5`) });
  await expect(filled).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('gridcell', { name: new RegExp(`^${position}, empty`) })).toBeVisible();

  // Notes mode.
  await page.getByRole('button', { name: 'Notes' }).click();
  await page.getByRole('button', { name: /^3 ,/ }).click();
  await expect(page.getByRole('gridcell', { name: new RegExp(`^${position}, empty`) })).toContainText('3');

  // Hint shows an explanation and can be applied.
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await page.getByRole('status').getByRole('button').first().click();

  // Autosave + Continue restores the exact board (values and notes).
  const labels = () => page.getByRole('gridcell').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  const before = await labels();
  await page.waitForTimeout(600);
  await page.reload();
  await page.getByRole('button', { name: /Continue/ }).click();
  await expect(cells).toHaveCount(81);
  expect(await labels()).toEqual(before);
  await page.screenshot({ path: test.info().outputPath('game.png') });
});

test('pause hides the board', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Hard/ }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await expect(page.getByRole('gridcell', { includeHidden: true }).first()).toHaveText('');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});
