import { expect, test } from '@playwright/test';

test.skip(process.env.VITE_ONLINE === 'true', 'Offline daily is replaced by the server daily when online');

test('offline daily: same puzzle on every phone, no server calls, share the result', async ({ browser }) => {
  test.setTimeout(90_000);
  const givens = async () => {
    const page = await (await browser.newContext()).newPage();
    await page.goto('/');
    await page.getByRole('button', { name: 'Daily Normal' }).click();
    await expect(page.getByRole('heading', { name: /Daily · Normal/ })).toBeVisible();
    return { page, labels: await page.getByRole('gridcell').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))) };
  };
  const a = await givens();
  const b = await givens();
  expect(a.labels).toEqual(b.labels);

  const page = a.page;
  const apiCalls: string[] = [];
  page.on('request', (r) => r.url().includes('/api/') && apiCalls.push(r.url()));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }));

  for (let i = 0; i < 81; i++) {
    const hint = page.getByRole('button', { name: 'Hint', includeHidden: true });
    if (await hint.isDisabled()) break;
    await hint.click();
    await page.getByRole('status').getByRole('button').first().click();
  }
  const win = page.getByRole('dialog', { name: 'Solved!' });
  await win.getByRole('button', { name: 'Share result' }).click();
  await expect(win.getByRole('button', { name: 'Copied' })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^Sudoku daily · Normal · .+\n⏱️ \d+:\d\d · \d+ pts\n.*hints?/);

  await win.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: 'Daily Normal, done' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Groups' })).toHaveCount(0);
  expect(apiCalls).toEqual([]);
});
