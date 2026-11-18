import { test, expect } from '@playwright/test';

const figure = (page) => page.locator('.bpm-number .big-number__figure');

// права межа числа й ліва межа слайдера — те, що не має зрушувати
const layout = (page) =>
  page.evaluate(() => ({
    figureRight: document.querySelector('.bpm-number .big-number__figure').getBoundingClientRect().right,
    sliderLeft: document.querySelector('.tempo-slider').getBoundingClientRect().left,
  }));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
});

test('the number shows the slider value', async ({ page }) => {
  const slider = page.getByRole('slider');
  await expect(figure(page)).toHaveText('120');

  await slider.focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('130');

  await page.keyboard.press('Home');
  await expect(figure(page)).toHaveText('30');

  await page.keyboard.press('End');
  await expect(figure(page)).toHaveText('280');
});

test('neither the number nor the slider moves when the tempo changes', async ({ page }) => {
  const slider = page.getByRole('slider');
  const start = await layout(page);

  // 200 — найширше число в DM Sans, 111 — найвужче з тризначних, 30 — двозначне
  for (const value of ['30', '99', '111', '200', '280']) {
    await slider.fill(value);
    await expect(figure(page)).toHaveText(value);
    expect(await layout(page)).toEqual(start);
  }
});
