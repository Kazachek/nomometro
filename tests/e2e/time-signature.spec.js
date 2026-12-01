import { test, expect } from '@playwright/test';

// затверджений Kyrylo список: прості на чверть і складні на восьму, без x/16 (це «Потім», разом із групуванням)
const APPROVED = ['2/4', '3/4', '4/4', '5/4', '7/4', '5/8', '6/8', '7/8', '9/8', '12/8'];

const select = (page) => page.getByRole('combobox', { name: 'Time signature' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the select offers exactly the approved time signatures', async ({ page }) => {
  const values = await select(page).locator('option').evaluateAll((options) => options.map((o) => o.value));
  expect(values).toEqual(APPROVED);
});

test('4/4 is selected by default', async ({ page }) => {
  await expect(select(page)).toHaveValue('4/4');
});

const markers = (page) => page.locator('.sidebar .marker');

test('the sidebar shows one marker per beat, the first one accented', async ({ page }) => {
  await expect(markers(page)).toHaveCount(4);

  for (const [signature, beats] of [['6/8', 6], ['12/8', 12], ['2/4', 2], ['7/4', 7]]) {
    await select(page).selectOption(signature);
    await expect(markers(page)).toHaveCount(beats);
    await expect(page.locator('.sidebar .marker__thumb--accented')).toHaveCount(1);
    await expect(markers(page).first().locator('.marker__thumb')).toHaveClass(/marker__thumb--accented/);
  }
});

test('more markers do not move the tempo block', async ({ page }) => {
  const position = () => page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    return { slider: [box('.tempo-slider').x, box('.tempo-slider').y], figure: [box('.big-number__figure').x, box('.big-number__figure').y] };
  });
  const before = await position();

  await select(page).selectOption('12/8');
  await expect(markers(page)).toHaveCount(12);
  expect(await position()).toEqual(before);
});

test('twelve markers fit into the sidebar in a short window', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 500 });
  await select(page).selectOption('12/8');
  const [sidebar, last] = await page.evaluate(() => [
    document.querySelector('.sidebar').getBoundingClientRect().bottom,
    [...document.querySelectorAll('.sidebar .marker')].at(-1).getBoundingClientRect().bottom,
  ]);
  expect(last).toBeLessThanOrEqual(sidebar);
});

test('changing the signature does not move what sits next to the select', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  const layout = () => page.evaluate(() => ({
    select: Math.round(document.querySelector('.time-sig__options').getBoundingClientRect().width),
    accented: Math.round(document.querySelector('.accented-toggle').getBoundingClientRect().x),
  }));
  const start = await layout();

  for (const signature of APPROVED) {
    await select(page).selectOption(signature);
    expect(await layout(), signature).toEqual(start);
  }
});

test('list items have a 2px gap between them', async ({ page }) => {
  test.skip(!(await page.evaluate(() => CSS.supports('appearance', 'base-select'))), 'без base-select список малює сам браузер (Firefox)');
  await select(page).click();
  // пункти виринають сходинками — міряємо, коли список уже відкрився і всі стали на місце
  await page.waitForFunction(() => document.querySelector('.time-sig__options').matches(':open') && document.getAnimations().length === 0);
  const gaps = await select(page).locator('option').evaluateAll((options) =>
    options.slice(1).map((o, i) => o.getBoundingClientRect().top - options[i].getBoundingClientRect().bottom));
  // з точністю до сотої пікселя: поки список доїжджає пружиною, WebKit рахує позиції з дробом (2.00006)
  expect(gaps).toHaveLength(9);
  for (const gap of gaps) expect(gap).toBeCloseTo(2, 2);
});

test('hovering the pill lightens it one step: dark 700 by day, light 600 at night', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоні ховеру немає — і стилі ховеру вимкнені (@media (hover: hover))');
  for (const [scheme, rest, hover] of [
    ['light', 'rgb(38, 38, 38)', 'rgba(38, 38, 38, 0.8)'],
    ['dark', 'rgb(242, 238, 230)', 'rgba(242, 238, 230, 0.8)'],
  ]) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    // з base-select пігулку малює <button> у select, без нього (Firefox) — сам select
    const colour = () => page.locator('.time-sig__options').evaluate((s) =>
      getComputedStyle(CSS.supports('appearance', 'base-select') ? s.querySelector('button') : s).backgroundColor);

    await page.mouse.move(0, 0);
    await expect.poll(colour, { message: `${scheme}, at rest` }).toBe(rest);
    const box = await select(page).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(colour, { message: `${scheme}, hovered` }).toBe(hover);
  }
});

// Safari малює під списком свою тінь; у дизайн-системі глибина — лише кольором, тож тіні немає в жодному браузері
test('the time signature list has no shadow', async ({ page }) => {
  test.skip(!(await page.evaluate(() => CSS.supports('appearance', 'base-select'))), 'без base-select список малює сам браузер (Firefox)');
  const shadow = await page.locator('.time-sig__options').evaluate((select) => getComputedStyle(select, '::picker(select)').boxShadow);
  expect(shadow).toBe('none');
});
