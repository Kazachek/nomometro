import { test, expect } from '@playwright/test';

const minus = (page) => page.getByRole('button', { name: 'Subtract tempo' });
const plus = (page) => page.getByRole('button', { name: 'Add tempo' });
const figure = (page) => page.locator('.bpm-number .big-number__figure');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the buttons change the tempo by 1 and redraw everything', async ({ page }) => {
  const slider = page.getByRole('slider');
  const thumbBefore = (await page.locator('.tempo-slider__thumb').boundingBox()).y;

  await plus(page).click();
  await expect(slider).toHaveValue('121');
  await expect(figure(page)).toHaveText('121');
  expect((await page.locator('.tempo-slider__thumb').boundingBox()).y).toBeLessThan(thumbBefore);

  await minus(page).click();
  await minus(page).click();
  await expect(slider).toHaveValue('119');
  await expect(figure(page)).toHaveText('119');
  await expect(page.locator('.tempo-slider__term')).toHaveText('Allegretto');
});

test('the tempo stays within 30–280', async ({ page }) => {
  const slider = page.getByRole('slider');

  await slider.fill('280');
  await plus(page).click();
  await expect(slider).toHaveValue('280');
  await expect(figure(page)).toHaveText('280');

  await slider.fill('30');
  await minus(page).click();
  await expect(slider).toHaveValue('30');
  await expect(figure(page)).toHaveText('30');
});

test('the buttons work from the keyboard', async ({ page }) => {
  await plus(page).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(figure(page)).toHaveText('122');

  await minus(page).focus();
  await page.keyboard.press('Enter');
  await expect(figure(page)).toHaveText('121');
});
