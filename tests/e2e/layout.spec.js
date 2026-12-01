import { test, expect } from '@playwright/test';

// розкладка: до 46em (736px) — мобільна за макетом Kyrylo, ширше — десктопна. На жодній ширині сторінка
// не прокручується вбік і нічого не налазить одне на одне
const box = (page, selector) => page.locator(selector).first().evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
});
const fitsWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

// відступи інфо-панелі за макетом Kyrylo (у пікселях): поля, проміжки між блоками, риска між текстом і кнопками
const panelGaps = async (page) => {
  await page.waitForFunction(() => document.getAnimations().length === 0); // панель доїхала, вміст проступив
  return page.evaluate(() => {
  const r = (s) => document.querySelector(s).getBoundingClientRect();
  const panel = r('.info-panel'), heading = r('.info-panel h2'), photo = r('.info-panel img'), text = r('.info-panel__text');
  const links = r('.info-panel__links'), version = r('.info-panel__version');
  const [first, second] = [...document.querySelectorAll('.info-panel__action')].map((a) => a.getBoundingClientRect());
  const line = getComputedStyle(document.querySelector('.info-panel__links'), '::before');
  return {
    side: Math.round(heading.left - panel.left), top: Math.round(heading.top - panel.top), bottom: Math.round(panel.bottom - version.bottom),
    headingToPhoto: Math.round(photo.top - heading.bottom), photoToText: Math.round(text.top - photo.bottom),
    textToLine: Math.round(links.top - text.bottom), lineWidth: line.width, lineHeight: line.height,
    lineToButtons: Math.round(first.top - links.top - parseFloat(line.height)), buttonsGap: Math.round(second.top - first.bottom),
    buttonsToVersion: Math.round(version.top - second.bottom),
  };
  });
};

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

// інфо-панель на телефоні: від низу екрана до хедера; між фото й текстом і між кнопками й версією — порівну, що лишилось
// (щонайменше 1.5rem), решта відступів сталі, як на макеті
for (const [width, height] of [[393, 852], [430, 932], [320, 568]]) {
  test(`phone info panel at ${width}×${height}: up to the header, two floating gaps`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByRole('button', { name: 'About Nomometro' }).click();
    await page.waitForFunction(() => document.getAnimations().length === 0); // шторка доїхала знизу на місце
    const panel = await box(page, '.info-panel');
    const logo = await box(page, '.logo');
    expect(panel.top).toBe(logo.bottom + 16);
    expect(panel.bottom).toBe(height - 16);

    const gaps = await panelGaps(page);
    expect(gaps.photoToText).toBeGreaterThanOrEqual(24); // щонайменше 1.5rem, а далі — що лишилось
    expect(gaps.buttonsToVersion).toBeGreaterThanOrEqual(24);
    if (height >= 852) expect(Math.abs(gaps.photoToText - gaps.buttonsToVersion)).toBeLessThanOrEqual(1); // порівну
    expect(gaps).toMatchObject({ side: 24, top: 20, headingToPhoto: 24, textToLine: 40, lineToButtons: 32, buttonsGap: 12 });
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

// інфо-панель на десктопі — відступи з макета Kyrylo: поля 24 з боків і 20 зверху та знизу; заголовок → фото 24,
// фото → текст 128, текст → риска 40, риска (80 завширшки) → кнопки 32, між кнопками 12 (щоб зони дотику не налізали); версія — внизу
test('desktop info panel follows the mockup spacing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'About Nomometro' }).click();
  const gaps = await panelGaps(page);
  expect(gaps).toMatchObject({ side: 24, top: 20, bottom: 20, headingToPhoto: 24, photoToText: 128, textToLine: 40,
    lineWidth: '80px', lineHeight: '1px', lineToButtons: 32, buttonsGap: 12 });
  expect(gaps.buttonsToVersion).toBeGreaterThanOrEqual(24); // решта місця — над версією
});

// на низькому десктопному вікні проміжок між фото й текстом стискається (до 1.5rem), а не виштовхує кнопки за панель
test('desktop info panel squeezes the photo gap in a short window', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/');
  await page.getByRole('button', { name: 'About Nomometro' }).click();
  const gaps = await panelGaps(page);
  expect(gaps.photoToText).toBeLessThan(128);
  expect(gaps.photoToText).toBeGreaterThanOrEqual(24);
});
