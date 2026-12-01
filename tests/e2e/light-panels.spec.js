import { test, expect } from '@playwright/test';

// у Nomometro панелі світлі в обох темах (рішення Kyrylo): інфо-панель і список розмірів такту
const WHITE = 'rgb(255, 255, 255)';
const DARK = 'rgb(38, 38, 38)';
const DARK_400 = 'rgba(38, 38, 38, 0.4)';
const DARK_200 = 'rgba(38, 38, 38, 0.2)';
const DARK_100 = 'rgba(38, 38, 38, 0.1)';
const LIGHT = 'rgb(242, 238, 230)';

const setTheme = (page, theme) => page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, theme);
const style = (page, selector, pseudo) => page.evaluate(([selector, pseudo]) => {
  const s = getComputedStyle(document.querySelector(selector), pseudo);
  return { background: s.backgroundColor, color: s.color };
}, [selector, pseudo]);

// кольори й іконки перетікають (фідбек кнопок) — читаємо, коли всі переходи на сторінці скінчились
const settled = (page) => page.waitForFunction(() => document.getAnimations().length === 0);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

for (const theme of ['day', 'night']) {
  test(`the info panel is white with dark text, ${theme}`, async ({ page }) => {
    await setTheme(page, theme);
    await page.getByRole('button', { name: 'About Nomometro' }).click();
    await page.mouse.move(0, 0); // без ховеру: під мишкою хрестик на крок світліший
    await settled(page);

    expect(await style(page, '#info-panel')).toEqual({ background: WHITE, color: DARK });
    // кнопка «i» лежить поверх панелі — темна, як удень
    expect(await style(page, '[aria-label="About Nomometro"]')).toEqual({ background: DARK, color: LIGHT });
    expect((await style(page, '.info-panel__version')).color).toBe(DARK_200); // версія — тихо, як і вдень
  });

  test(`the time signature list is white with dark items, ${theme}`, async ({ page }) => {
    test.skip(!(await page.evaluate(() => CSS.supports('appearance', 'base-select'))), 'без base-select список малює сам браузер (Firefox)');
    await setTheme(page, theme);

    expect((await style(page, '.time-sig__options', '::picker(select)')).background).toBe(WHITE);
    expect(await style(page, '.time-sig__options option:checked')).toEqual({ background: DARK_100, color: DARK });
  });
}

test('the pill itself still follows the theme', async ({ page }) => {
  await setTheme(page, 'night');
  // колір пігулки переходить плавно, тож чекаємо кінця переходу
  // з base-select пігулку малює <button> у select, без нього (Firefox) — сам select
  const pill = await page.evaluate(() => (CSS.supports('appearance', 'base-select') ? '.time-sig__options button' : '.time-sig__options'));
  await expect.poll(async () => (await style(page, pill)).background).toBe(LIGHT);
});
