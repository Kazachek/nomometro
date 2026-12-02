import { test, expect } from '@playwright/test';

// гарячі клавіші: пробіл — Play/Pause, стрілки — темп (з Shift — на 10). Лише коли фокус ні на чому
const playButton = (page) => page.locator('.play-button');
const figure = (page) => page.locator('.bpm-number .big-number__figure');
const announcer = (page) => page.locator('.tempo-announcer');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('space plays and pauses when nothing is focused', async ({ page }) => {
  await page.keyboard.press('Space');
  await expect(playButton(page)).toHaveAccessibleName('Pause');
  await page.keyboard.press('Space');
  await expect(playButton(page)).toHaveAccessibleName('Play');
});

test('holding space does not flip Play and Pause over and over', async ({ page }) => {
  await page.keyboard.down('Space');
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true })));
  }
  await page.keyboard.up('Space');
  await expect(playButton(page)).toHaveAccessibleName('Pause');
});

test('arrows change the tempo by 1 and say it for screen readers', async ({ page }) => {
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('121');
  await page.keyboard.press('ArrowRight');
  await expect(figure(page)).toHaveText('122');
  await expect(announcer(page)).toHaveText('122 beats per minute, Allegro');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(figure(page)).toHaveText('119');
});

test('arrows stop at the ends of the scale', async ({ page }) => {
  await page.locator('.tempo-slider input').evaluate((input) => {
    input.value = '280';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
  });
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('280');
});

test('after a click on an empty spot the keys work again', async ({ page }) => {
  await page.locator('[data-tempo-step="1"]').focus();
  await page.locator('.bpm-number .big-number__figure').click();
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('121');
});

test('Shift with an arrow changes the tempo by 10 and stops at the ends', async ({ page }) => {
  await page.keyboard.press('Shift+ArrowUp');
  await expect(figure(page)).toHaveText('130');
  await expect(announcer(page)).toHaveText('130 beats per minute, Allegro');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(figure(page)).toHaveText('110');
  for (let i = 0; i < 9; i++) await page.keyboard.press('Shift+ArrowDown');
  await expect(figure(page)).toHaveText('30');
});

test('with Alt, Ctrl or Cmd the arrows and space are left to the browser', async ({ page }) => {
  for (const key of ['Alt+ArrowUp', 'Control+ArrowUp', 'Meta+ArrowUp', 'Shift+Space']) await page.keyboard.press(key);
  await expect(figure(page)).toHaveText('120');
  await expect(playButton(page)).toHaveAccessibleName('Play');
});

// там, де фокус, клавіші роблять своє — гаряча клавіша не втручається
test('space on a focused button presses that button, not Play', async ({ page }) => {
  await page.locator('[data-tempo-step="1"]').focus();
  await page.keyboard.press('Space');
  await expect(figure(page)).toHaveText('121');
  await expect(playButton(page)).toHaveAccessibleName('Play');
});

test('arrows on the focused slider move it by 1, not 2', async ({ page }) => {
  await page.getByRole('slider', { name: 'Tempo' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('121');
});

test('space on the focused Accented switch toggles it, not Play', async ({ page }) => {
  const accent = page.locator('.accented-toggle__input');
  await accent.focus();
  await page.keyboard.press('Space');
  await expect(accent).not.toBeChecked();
  await expect(playButton(page)).toHaveAccessibleName('Play');
});

test('arrows on the focused time signature do not change the tempo', async ({ page }) => {
  await page.locator('.time-sig__options').focus();
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('120');
});

// інфо-панель відкрита, фокус ні на чому (клікнули в текст панелі): пробіл — Play/Pause, як завжди
const openPanel = async (page) => {
  await page.locator('.info-button button').click();
  await page.locator('.info-panel__text p').nth(1).click(); // фокус — не на кнопці
};

test('space plays and pauses with the info panel open', async ({ page }) => {
  await openPanel(page);
  await page.keyboard.press('Space');
  await expect(playButton(page)).toHaveAccessibleName('Pause');
  await expect(page.locator('.info-button button')).toHaveAttribute('aria-expanded', 'true');
});

test('arrows change the tempo with the info panel open when its text fits', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); // висока десктопна панель — текст вміщується
  await openPanel(page);
  expect(await page.locator('.info-panel').evaluate((p) => p.scrollHeight > p.clientHeight)).toBe(false);
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('121');
});

// маленький телефонний екран: текст панелі не вміщується й прокручується — стрілки гортають його, темп стоїть
test('arrows are left to the info panel when its text scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await openPanel(page);
  expect(await page.locator('.info-panel').evaluate((p) => p.scrollHeight > p.clientHeight)).toBe(true);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(figure(page)).toHaveText('120');
  await page.keyboard.press('Space');
  await expect(playButton(page)).toHaveAccessibleName('Pause');
});
