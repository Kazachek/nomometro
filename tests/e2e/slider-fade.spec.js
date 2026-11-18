import { test, expect } from '@playwright/test';

// наскільки риска відрізняється від тла на справжньому знімку (туман — це маска, у DOM його не видно)
const tickContrast = async (page, index) => {
  const png = await page.locator('.tempo-slider__tick').nth(index).screenshot();

  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);

    const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number);
    let max = 0;
    for (let i = 0; i < data.length; i += 4) {
      max = Math.max(max, Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b));
    }
    return max;
  }, png.toString('base64'));
};

// найширшу риску накриває сама лінія, тож міряємо ту, що через одну від неї
test('ticks next to the thumb stay visible even at both ends of the scale', async ({ page }) => {
  await page.goto('/');
  const slider = page.getByRole('slider');

  const contrastAt = async (value, index) => {
    await slider.fill(value);
    await slider.blur();
    return tickContrast(page, index);
  };

  const middle = await contrastAt('155', 22);
  expect(await contrastAt('280', 47)).toBeGreaterThan(middle * 0.8);
  expect(await contrastAt('30', 2)).toBeGreaterThan(middle * 0.8);
});
