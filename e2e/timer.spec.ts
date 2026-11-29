import { expect, test } from '@playwright/test';

test('the timer keeps real time while playing', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: /^Novice/ }).click();
  await page.getByRole('gridcell', { name: /empty/ }).first().click();

  // Make a move every second (each re-renders the game) while 30 seconds pass.
  for (let s = 0; s < 30; s++) {
    await page.keyboard.press('5');
    await page.clock.runFor(1000);
  }
  await expect(page.getByRole('timer')).toHaveAccessibleName(/^Time 0:(29|30|31)$/);
});
