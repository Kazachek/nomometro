import { test, expect } from '@playwright/test';

const term = (page) => page.locator('.tempo-slider__term');
const meaning = (page) => page.locator('.tempo-slider__meaning');

const centreY = async (locator) => {
  const box = await locator.boundingBox();
  return box.y + box.height / 2;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the tempo name follows the slider', async ({ page }) => {
  const slider = page.getByRole('slider');
  await expect(term(page)).toHaveText('Allegro');

  await slider.focus();
  await page.keyboard.press('Home');
  await expect(term(page)).toHaveText('Largo');

  await page.keyboard.press('End');
  await expect(term(page)).toHaveText('Prestissimo');

  await slider.fill('160');
  await expect(term(page)).toHaveText('Vivace');
});

test('the tempo name sits at the height of the line', async ({ page }) => {
  const slider = page.getByRole('slider');

  for (const value of ['30', '160', '280']) {
    await slider.fill(value);
    const gap = Math.abs((await centreY(term(page))) - (await centreY(page.locator('.tempo-slider__thumb'))));
    expect(gap, `at ${value}`).toBeLessThanOrEqual(1);
  }
});

test('hovering the name shows what it means', async ({ page }) => {
  await page.getByRole('slider').fill('160');
  await expect(meaning(page)).toBeHidden();

  await term(page).hover();
  await expect(meaning(page)).toBeVisible();
  await expect(meaning(page)).toHaveText('Very fast and vibrant');

  await page.mouse.move(0, 0);
  await expect(meaning(page)).toBeHidden();
});

test('the name does not cover the slider', async ({ page }) => {
  const range = await page.getByRole('slider').boundingBox();
  const name = await term(page).boundingBox();
  expect(name.x).toBeGreaterThanOrEqual(range.x + range.width);
});
