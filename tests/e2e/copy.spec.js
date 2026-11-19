import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

// голосове керування шукає кнопку за тим, що написано на ній, тож назва для читалок має містити видимий текст
test('controls with visible text keep that text in their accessible name', async ({ page }) => {
  await page.getByRole('button', { name: 'About Nomometro' }).click(); // «Buy me a coffee» живе в інфо-панелі
  const checks = [
    [page.getByRole('checkbox', { name: /Accented/ }), 'Accented'],
    [page.getByRole('switch', { name: /Night/ }), 'Night'],
    [page.getByRole('button', { name: /Tap/ }), 'Tap'],
    [page.getByRole('button', { name: /Buy me a coffee/ }), 'Buy me a coffee'],
  ];
  for (const [control, text] of checks) {
    await expect(control).toHaveCount(1);
    await expect(control).toHaveAccessibleName(new RegExp(text));
  }
});

test('the page title and description read cleanly', async ({ page }) => {
  await expect(page).toHaveTitle('Nomometro — a simple metronome');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'A dead simple metronome: clean, unobtrusive and free of ads.');
});

test('the info panel has no doubled words', async ({ page }) => {
  const text = await page.locator('#info-panel').textContent();
  expect(text).not.toMatch(/\b(\w+)\s+\1\b/i);
});
