import { test, expect } from '@playwright/test';

const widestTick = (page) =>
  page.locator('.tempo-slider__tick').evaluateAll((ticks) => {
    const widths = ticks.map((t) => t.getBoundingClientRect().width);
    return widths.indexOf(Math.max(...widths));
  });

const thumbTop = async (page) => (await page.locator('.tempo-slider__thumb').boundingBox()).y;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('arrow keys change the tempo and move the thumb up', async ({ page }) => {
  const slider = page.getByRole('slider');
  const before = await thumbTop(page);

  await slider.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp');

  await expect(slider).toHaveValue('130');
  expect(await thumbTop(page)).toBeLessThan(before);
});

test('Home and End reach the bounds of the range', async ({ page }) => {
  const slider = page.getByRole('slider');
  await slider.focus();

  await page.keyboard.press('End');
  await expect(slider).toHaveValue('280');

  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('30');
});

test('the widest tick follows the tempo', async ({ page }) => {
  const slider = page.getByRole('slider');
  await slider.focus();

  await page.keyboard.press('Home');
  expect(await widestTick(page)).toBe(0);

  await page.keyboard.press('End');
  expect(await widestTick(page)).toBe(49);
});
