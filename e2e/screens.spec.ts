import { expect, test } from '@playwright/test';

test('settings change the theme and persist', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('hiding the timer and mistakes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: /Show timer/ }).click();
  await page.getByRole('radio', { name: 'Off' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: /Novice/ }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await expect(page.getByText(/Mistakes:/)).toHaveCount(0);
});

test('how to play lists the techniques', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('heading', { name: 'The rules' })).toBeVisible();
  await page.getByText('XY-Wing').click();
  await expect(page.getByText(/pivot cell/)).toBeVisible();
});

test('solving a game with hints records stats, then settings from pause returns paused', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.getByRole('button', { name: /Novice/ }).click();

  // Settings from the pause menu come back to the paused game.
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume' }).click();

  for (let i = 0; i < 81; i++) {
    // Hint is disabled once the puzzle is solved (the win dialog follows).
    const hint = page.getByRole('button', { name: 'Hint', includeHidden: true });
    if (await hint.isDisabled()) break;
    await hint.click();
    await page.getByRole('status').getByRole('button').first().click();
  }
  const win = page.getByRole('dialog', { name: 'Solved!' });
  await expect(win).toBeVisible();
  // Hints add 30 s each to the total time.
  await expect(win.getByLabel('Time')).toContainText(/hints? × 30 s/);
  await expect(win.getByLabel('Time')).toContainText('Total time');
  await expect(win.getByLabel('Score')).toContainText(/Speed \(par 6:00\)/);

  await win.getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Statistics' }).click();
  const novice = page.getByRole('region', { name: 'Novice statistics' });
  await expect(novice).toContainText('Started1');
  await expect(novice).toContainText('Won1');
  await expect(novice).toContainText('Win rate100%');
  await expect(novice).not.toContainText('Best time–');
});
