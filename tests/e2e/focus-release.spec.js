import { test, expect } from '@playwright/test';

// фокус не застрягає на кнопках: клік мишкою чи пальцем знімає його з кнопки чи перемикача (з клавіатури — лишає),
// а Escape знімає з будь-чого, коли не відкриті інфо-панель чи список розміру такту. Тоді пробіл і стрілки знову
// керують метрономом. Слайдер і випадайка після кліку фокус тримають — стрілки мають рухати їх
const figure = (page) => page.locator('.bpm-number .big-number__figure');
const playButton = (page) => page.locator('.play-button');
const focusedTag = (page) => page.evaluate(() => document.activeElement.tagName);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('after clicking "+" space plays instead of pressing "+" again', async ({ page }) => {
  await page.locator('[data-tempo-step="1"]').click();
  await expect(figure(page)).toHaveText('121');
  await expect.poll(() => focusedTag(page)).toBe('BODY');
  await page.keyboard.press('Space');
  await expect(playButton(page)).toHaveAccessibleName('Pause');
  await expect(figure(page)).toHaveText('121');
});

test('after clicking a switch the arrows change the tempo', async ({ page }) => {
  await page.locator('.accented-toggle').click();
  await expect(page.locator('.accented-toggle__input')).not.toBeChecked();
  await expect.poll(() => focusedTag(page)).toBe('BODY');
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('121');
});

test('after clicking Play and Tap the focus is released too', async ({ page }) => {
  for (const selector of ['.play-button', '.tap-button']) {
    await page.locator(selector).click();
    await expect.poll(() => focusedTag(page)).toBe('BODY');
  }
});

test('from the keyboard the focus stays on the button', async ({ page }) => {
  const plus = page.locator('[data-tempo-step="1"]');
  await plus.focus();
  await page.keyboard.press('Enter');
  await expect(figure(page)).toHaveText('121');
  await expect(plus).toBeFocused();
});

test('the slider keeps the focus after a click, so the arrows move it', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari кліком повзунок не фокусує взагалі');
  const slider = page.getByRole('slider', { name: 'Tempo' });
  await slider.click();
  await expect(slider).toBeFocused();
});

test('Escape releases the focus, then space and the arrows work again', async ({ page }) => {
  const plus = page.locator('[data-tempo-step="1"]');
  await plus.focus();
  await page.keyboard.press('Escape');
  await expect(plus).not.toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('121');
  await page.keyboard.press('Space');
  await expect(playButton(page)).toHaveAccessibleName('Pause');
});

test('Escape closes the info panel first, the next one releases the focus', async ({ page }) => {
  const info = page.locator('.info-button button');
  await info.focus();
  await page.keyboard.press('Enter');
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(info).toHaveAttribute('aria-expanded', 'false');
  await expect(info).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(info).not.toBeFocused();
});

test('Escape in the open time signature list closes only the list', async ({ page, browserName }) => {
  const select = page.locator('.time-sig__options');
  const supported = await select.evaluate((el) => CSS.supports('appearance', 'base-select') && (() => {
    try { el.matches(':open'); return true; } catch { return false; }
  })());
  test.skip(!supported || browserName === 'firefox', 'список малює сам браузер (без base-select)');
  await select.click();
  await expect.poll(() => select.evaluate((el) => el.matches(':open'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => select.evaluate((el) => el.matches(':open'))).toBe(false);
  expect(await select.evaluate((el) => el.contains(document.activeElement))).toBe(true);
});
