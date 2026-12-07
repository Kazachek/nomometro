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
    [page.getByRole('link', { name: /Buy me a coffee/ }), 'Buy me a coffee'],
    [page.getByRole('link', { name: /Send feedback/ }), 'Send feedback'],
    [page.getByRole('link', { name: /Kyrylo Kazachek/ }), 'Kyrylo Kazachek'],
    [page.getByRole('link', { name: /open source/ }), 'open source'],
  ];
  for (const [control, text] of checks) {
    await expect(control).toHaveCount(1);
    await expect(control).toHaveAccessibleName(new RegExp(text));
  }
});

// видимі слова в перемикачах («Accented», «Day», «Night») уже є в їхній назві для читалки, тож самі по собі вона їх не
// читає: інакше VoiceOver зупинявся б на них окремо після перемикача, а на Маці ще й заходив у підпис як у групу
test('the toggles are one stop each for a screen reader, without their visible words again', async ({ page }) => {
  for (const toggle of ['.theme-toggle', '.accented-toggle']) {
    const tree = await page.locator(toggle).ariaSnapshot();
    expect(tree).not.toMatch(/text:/);
  }
  await expect(page.getByRole('switch', { name: 'Night theme' })).toHaveCount(1);
  await expect(page.getByRole('checkbox', { name: 'Accented first beat' })).toHaveCount(1);
});

test('the page title and description read cleanly', async ({ page }) => {
  await expect(page).toHaveTitle('Nomometro — a simple metronome');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'A dead simple metronome: clean, unobtrusive and free of ads.');
});

// читалка називає відкриту панель так само, як кнопку, що її відкриває
test('the info panel is named like the button that opens it', async ({ page }) => {
  await page.getByRole('button', { name: 'About Nomometro' }).click();
  await expect(page.getByRole('complementary', { name: 'About Nomometro' })).toBeVisible();
});

// темп для читалки — повними словами: «BPM» VoiceOver читає по літерах
test('the tempo is spoken in full words', async ({ page }) => {
  await expect(page.getByRole('slider', { name: 'Tempo' })).toHaveAttribute('aria-valuetext', /^\d+ beats per minute, /);
});

// апостроф — типографський ’, а не прямий ' і не українська літера-апостроф ʼ (U+02BC)
test('the info panel uses typographic apostrophes', async ({ page }) => {
  const text = await page.locator('#info-panel').textContent();
  expect(text).not.toMatch(/['ʼ]/);
  expect(text).toContain('I’m');
  expect(text).toContain('It’s');
});

test('the info panel has no doubled words', async ({ page }) => {
  const text = await page.locator('#info-panel').textContent();
  expect(text).not.toMatch(/\b(\w+)\s+\1\b/i);
});
