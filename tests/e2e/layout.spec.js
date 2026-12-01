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

// число з «bpm» (рішення Kyrylo): вужче за 440px — як було, праворуч, притиснуте до шкали; від 440px — по центру екрана,
// а де по центру ще не вміщується (до ~470px) — притиснуте до шкали, але «bpm» по центру під ним. Шкала — завжди під краєм
for (const [width, look] of [[320, 'right'], [393, 'right'], [439, 'right'], [440, 'pressed'], [500, 'centred'], [600, 'centred'], [736, 'centred']]) {
  test(`phone number at ${width}px: ${look}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const digits = await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.bpm-number .big-number__figure'));
      const r = range.getBoundingClientRect();
      return { left: r.left, right: r.right };
    });
    const unit = await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.big-number__unit'));
      const r = range.getBoundingClientRect();
      return { left: r.left, right: r.right };
    });
    const ticks = await box(page, '.tempo-slider__ticks');
    const centre = (r) => (r.left + r.right) / 2;
    if (look === 'right') {
      expect(ticks.left - digits.right).toBeCloseTo(24, 0); // цифри впритул до шкали з проміжком 1.5rem
      expect(digits.right - unit.right).toBeCloseTo(4, 0); // «bpm» праворуч, з відступом 0.25rem
    } else {
      expect(centre(unit)).toBeCloseTo(centre(digits), 0); // «bpm» по центру під числом
      if (look === 'centred') expect(centre(digits)).toBeCloseTo(width / 2, 0);
      else expect(ticks.left - (await box(page, '.bpm-number .big-number__figure')).right).toBeCloseTo(24, 0);
    }
    expect(width - ticks.right).toBeCloseTo(4, 0);
  });
}

test('the phone layout on an iPhone 15 Pro (393×852): the mockup, with the middle group 32pt lower', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  // точки екрана: макет Kyrylo, лише група від числа до кнопок нижча на ~32 (рядки 1.5fr : 1fr замість 1.25fr, його рішення)
  const near = (actual, expected) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(8);
  near((await box(page, '.big-number__unit')).bottom, 462 + 32);
  near((await box(page, '.marker__thumb')).top + 6, 501 + 32);
  near((await box(page, '.controls')).top, 572 + 32);
  near((await box(page, '.time-sig')).top, 796);
  const ticks = page.locator('.tempo-slider__tick');
  near((await ticks.last().evaluate((t) => t.getBoundingClientRect().top)), 222 + 32);
  near((await ticks.first().evaluate((t) => t.getBoundingClientRect().bottom)), 527 + 32);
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

// інфо-панель на телефоні: від низу екрана до хедера; між фото й текстом — скільки лишилось, решта відступів сталі
for (const [width, height] of [[393, 852], [430, 932], [320, 568]]) {
  test(`phone info panel at ${width}×${height}: up to the header, the photo-to-text gap floats`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByRole('button', { name: 'About Nomometro' }).click();
    const panel = await box(page, '.info-panel');
    const logo = await box(page, '.logo');
    expect(panel.top).toBe(logo.bottom + 16);
    expect(panel.bottom).toBe(height - 16);

    const photo = await box(page, '.info-panel img');
    const text = await box(page, '.info-panel__paragraph');
    const name = await box(page, '.info-panel address');
    const coffee = await box(page, '.info-panel__coffee');
    expect(text.top - photo.bottom).toBeGreaterThanOrEqual(24); // щонайменше 1.5rem, а далі — що лишилось
    expect(coffee.top - name.bottom).toBe(32); // сталі 2rem
    // що не вміщується — прокручується в самій панелі, а не вилазить за неї
    const scroll = await page.locator('.info-panel').evaluate((p) => getComputedStyle(p).overflowY);
    expect(scroll).toBe('auto');
  });
}

// маркери на телефоні: рядок не заходить під шкалу навіть на 12/8; поки їх мало — крок, як на десктопі
for (const width of [393, 320]) {
  test(`phone markers at ${width}px: 12/8 stays clear of the scale, 4/4 keeps its spacing`, async ({ page }) => {
    await page.setViewportSize({ width, height: 852 });
    await page.goto('/');
    const centres = () => page.locator('.sidebar .marker').evaluateAll((ms) => ms.map((m) => {
      const r = m.getBoundingClientRect();
      return r.left + r.width / 2;
    }));
    const four = await centres();
    expect(Math.round(four[1] - four[0])).toBe(26); // 1.5rem + 0.125rem

    await page.locator('.time-sig__options').selectOption('12/8');
    const twelve = await page.locator('.sidebar .marker').evaluateAll((ms) => ms.map((m) => m.getBoundingClientRect()));
    expect(twelve).toHaveLength(12);
    // крок — лише зі сітки: 1rem на iPhone, 0.75rem на найвужчому екрані, жодних 18.75
    expect(twelve[1].left - twelve[0].left).toBe(width >= 393 ? 16 : 12);
    const scale = await box(page, '.tempo-slider');
    expect(twelve.at(-1).right).toBeLessThanOrEqual(scale.left);
    expect(twelve[0].left).toBeGreaterThanOrEqual(width - scale.right); // симетрично: стільки ж від лівого краю
    expect(await fitsWidth(page)).toBe(true);
  });
}
