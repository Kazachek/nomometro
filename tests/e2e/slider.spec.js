import { test, expect } from '@playwright/test';

const widestTick = (page) =>
  page.locator('.tempo-slider__tick').evaluateAll((ticks) => {
    const widths = ticks.map((t) => t.getBoundingClientRect().width);
    return widths.indexOf(Math.max(...widths));
  });

const thumbTop = async (page) => (await page.locator('.tempo-slider__thumb').boundingBox()).y;

const thumbCentre = async (page) => {
  const box = await page.locator('.tempo-slider__thumb').boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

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

test('the thumb can be grabbed around its line even at both ends', async ({ page }) => {
  const slider = page.getByRole('slider');

  for (const value of ['30', '280']) {
    await slider.fill(value);
    const { x, y } = await thumbCentre(page);

    for (const offset of [-20, 0, 20]) {
      const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.type, [x, y + offset]);
      expect(hit, `${offset}px from the line at ${value}`).toBe('range');
    }
  }
});

test('the accent line lies on the widest tick', async ({ page }) => {
  const slider = page.getByRole('slider');

  const gap = async () => {
    const { y } = await thumbCentre(page);
    const tick = await page.locator('.tempo-slider__tick').nth(await widestTick(page)).boundingBox();
    return Math.abs(y - (tick.y + tick.height / 2));
  };

  // на краях лінія точно на крайній риску
  for (const value of ['30', '280']) {
    await slider.fill(value);
    expect(await gap(), `at ${value}`).toBeLessThanOrEqual(1);
  }

  // між краями — не далі за пів кроку між рисками (≈4px)
  for (const value of ['80', '155', '230']) {
    await slider.fill(value);
    expect(await gap(), `at ${value}`).toBeLessThanOrEqual(4.5);
  }
});

test('the accent line has a halo in the page colour, day and night', async ({ page }) => {
  for (const theme of ['day', 'night']) {
    await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, theme);
    const [shadow, background] = await page.evaluate(() => [
      getComputedStyle(document.querySelector('.tempo-slider__thumb')).boxShadow,
      getComputedStyle(document.body).backgroundColor,
    ]);
    expect(shadow, theme).toBe(`${background} 0px 0px 0px 4px`);
  }
});

test('the accent line follows the pointer while dragging', async ({ page }) => {
  const slider = page.getByRole('slider');
  await slider.fill('280');
  const { x, y } = await thumbCentre(page);

  await page.mouse.move(x, y - 10);
  await page.mouse.down();
  await page.mouse.move(x, y + 90, { steps: 5 });

  expect(Math.abs((await thumbCentre(page)).y - (y + 90))).toBeLessThanOrEqual(2);
  await page.mouse.up();
});
