import { type Page, expect, test } from '@playwright/test';

// Online features are off by default; run with VITE_ONLINE=true to test them
// (the build in playwright.config.ts picks the variable up too).
test.skip(process.env.VITE_ONLINE !== 'true', 'Online features are off (VITE_ONLINE)');

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

async function signIn(page: Page, email: string, name: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  // Dev mode fills in the code that would have been emailed.
  await expect(page.getByLabel(/Enter the 6-digit code/)).toHaveValue(/^\d{6}$/);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('textbox', { name: 'Display name' }).fill(name);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Choose your name')).toBeHidden();
}

test('sign in, create a group, invite a friend, play the daily puzzle and see the scoreboard', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const ann = await (await browser.newContext()).newPage();
  await ann.clock.install();
  await ann.goto('/');
  await ann.getByRole('button', { name: 'Sign in' }).click();
  await signIn(ann, `ann-${unique()}@example.com`, 'Ann');

  await ann.getByRole('textbox', { name: 'Group name' }).fill('Family');
  await ann.getByRole('button', { name: 'Create' }).click();
  await expect(ann.getByRole('heading', { name: 'Family' })).toBeVisible();
  const code = (await ann.locator('.font-mono').textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{8}$/);

  // A friend opens the invite link, signs in and lands in the group.
  const bob = await (await browser.newContext()).newPage();
  await bob.goto(`/join/${code}`);
  await expect(bob.getByText('Sign in to join the group you were invited to.')).toBeVisible();
  await signIn(bob, `bob-${unique()}@example.com`, 'Bob');
  await expect(bob.getByRole('heading', { name: 'Family' })).toBeVisible();

  // Ann plays today's Normal daily, solving with hints after "thinking" for 40 seconds.
  await ann.getByRole('button', { name: 'Back' }).click();
  await ann.getByRole('button', { name: 'Back' }).click();
  await ann.getByRole('button', { name: 'Daily Normal' }).click();
  await expect(ann.getByRole('heading', { name: /Daily · Normal/ })).toBeVisible();
  await ann.clock.fastForward(40_000);
  for (let i = 0; i < 81; i++) {
    // Hint is disabled once the puzzle is solved (the win dialog follows).
    const hint = ann.getByRole('button', { name: 'Hint', includeHidden: true });
    if (await hint.isDisabled()) break;
    await hint.click();
    await ann.getByRole('status').getByRole('button').first().click();
  }
  const win = ann.getByRole('dialog', { name: 'Solved!' });
  await expect(win).toContainText('Your result is on your groups’ scoreboards.');
  await expect(win.getByRole('definition').filter({ hasText: /^\d+ pts$/ })).toBeVisible();
  await win.getByRole('button', { name: 'Home' }).click();
  await expect(ann.getByRole('button', { name: 'Daily Normal, done' })).toBeDisabled();

  // Bob sees Ann ranked on today's board (hints add time) and in the weekly points.
  await bob.getByRole('button', { name: 'Refresh' }).click();
  await expect(bob.getByRole('region', { name: 'Scores' })).toContainText('Ann');
  await expect(bob.getByRole('region', { name: 'Scores' })).toContainText(/hints?/);
  await bob.getByRole('radio', { name: 'This week' }).click();
  await expect(bob.getByRole('region', { name: 'Scores' })).toContainText(/Ann.*pts/);
  await expect(bob.getByRole('region', { name: 'Scores' })).toContainText('Bob (you)');
});

test('account deletion signs out', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Groups' }).click();
  await signIn(page, `del-${unique()}@example.com`, 'Del');
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
