import { test, expect } from '@playwright/test';

const slider = (page) => page.getByRole('slider', { name: 'Tempo' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the slider has a name and speaks the tempo with its term', async ({ page }) => {
  await expect(slider(page)).toHaveAccessibleName('Tempo');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '120 beats per minute, Allegro');
});

test('the spoken value follows the keyboard', async ({ page }) => {
  await slider(page).focus();
  await page.keyboard.press('Home');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '30 beats per minute, Largo');

  await page.keyboard.press('End');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '280 beats per minute, Prestissimo');
});

test('the spoken value follows the minus and plus buttons', async ({ page }) => {
  await slider(page).fill('111');
  await page.getByRole('button', { name: 'Increase tempo' }).click();
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '112 beats per minute, Allegretto');
});

// що саме вимовить читалка, автотест не перевірить — це VoiceOver у фазі 7; тут лише назва в дереві доступності
test('the accessibility tree names the slider', async ({ page }) => {
  expect(await page.getByRole('slider').ariaSnapshot()).toContain('slider "Tempo"');
});

const announcer = (page) => page.locator('.tempo-announcer');

test('after minus and plus the new tempo goes to a polite live region', async ({ page }) => {
  await expect(announcer(page)).toHaveAttribute('aria-live', 'polite');
  await expect(announcer(page)).toHaveText('');

  await page.getByRole('button', { name: 'Increase tempo' }).click();
  await expect(announcer(page)).toHaveText('121 beats per minute, Allegro');

  await page.getByRole('button', { name: 'Decrease tempo' }).click();
  await page.getByRole('button', { name: 'Decrease tempo' }).click();
  await expect(announcer(page)).toHaveText('119 beats per minute, Allegretto');
});

test('the slider itself does not announce twice through the live region', async ({ page }) => {
  await slider(page).focus();
  await page.keyboard.press('ArrowUp');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '121 beats per minute, Allegro');
  await expect(announcer(page)).toHaveText('');
});

test('the live region is hidden from sight but stays in the page', async ({ page }) => {
  const box = await announcer(page).boundingBox();
  expect(box.width).toBeLessThanOrEqual(1);
  expect(box.height).toBeLessThanOrEqual(1);
  await expect(announcer(page)).toBeAttached();
});
