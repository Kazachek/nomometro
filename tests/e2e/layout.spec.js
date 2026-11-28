import { test, expect } from '@playwright/test';

// розкладка: до 46em (736px) — мобільна за макетом Kyrylo, ширше — десктопна. На жодній ширині сторінка
// не прокручується вбік і нічого не налазить одне на одне
const box = (page, selector) => page.locator(selector).first().evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
});
const fitsWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const [width, height] of [[320, 568], [375, 667], [393, 852], [430, 932], [600, 900], [736, 1000]]) {
  test(`phone layout at ${width}×${height}: one column, scale at the right edge, markers in a row`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    expect(await fitsWidth(page)).toBe(true);

    // найширше число (200) теж вміщується: не заходить у ліве поле сторінки
    await page.evaluate(() => {
      const input = document.querySelector('.tempo-slider input');
      input.value = 200;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect((await box(page, '.big-number__figure')).left).toBeGreaterThanOrEqual(23);
    expect(await fitsWidth(page)).toBe(true);

    // шкала — під самим правим краєм екрана, назви темпу немає
    const slider = await box(page, '.tempo-slider');
    expect(width - slider.right).toBeCloseTo(4, 0);
    await expect(page.locator('.tempo-slider__name')).toBeHidden();

    // маркери — рядком під числом
    const tops = await page.locator('.sidebar .marker').evaluateAll((ms) => ms.map((m) => Math.round(m.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    const number = await box(page, '.big-number__value');
    expect(tops[0]).toBeGreaterThan(number.bottom);

    // далі кнопки, а під ними — розмір такту, Accented і «i» внизу
    const controls = await box(page, '.controls');
    const timeSig = await box(page, '.time-sig');
    const info = await box(page, '.info-button');
    expect(controls.top).toBeGreaterThan(tops[0]);
    expect(timeSig.top).toBeGreaterThan(controls.bottom);
    expect(Math.round(info.top)).toBe(Math.round(timeSig.top));
    expect(Math.round(info.bottom)).toBe(height - 24); // поле сторінки 1.5rem
  });
}

test('the phone layout matches the mockup on an iPhone 15 Pro (393×852)', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  // числа — з макета Kyrylo (точки екрана), з допуском у кілька точок
  const near = (actual, expected) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(8);
  near((await box(page, '.big-number__unit')).bottom, 462);
  near((await box(page, '.marker__thumb')).top + 6, 501);
  near((await box(page, '.controls')).top, 572);
  near((await box(page, '.time-sig')).top, 796);
  const ticks = page.locator('.tempo-slider__tick');
  near((await ticks.last().evaluate((t) => t.getBoundingClientRect().top)), 222);
  near((await ticks.first().evaluate((t) => t.getBoundingClientRect().bottom)), 527);
});

for (const width of [737, 1024, 1280]) {
  test(`desktop layout at ${width}px: markers in the sidebar, the tempo name next to the scale`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    expect(await fitsWidth(page)).toBe(true);
    await expect(page.locator('.tempo-slider__name')).toBeVisible();
    const lefts = await page.locator('.sidebar .marker').evaluateAll((ms) => ms.map((m) => Math.round(m.getBoundingClientRect().left)));
    expect(new Set(lefts).size).toBe(1); // стовпчиком
  });
}
