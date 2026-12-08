import { test, expect } from '@playwright/test';

// літери для решти дій: T — Tap tempo, A — акцент, S / Shift+S — розмір такту по колу, N — нічна тема, I — інфо-панель.
// За фізичною клавішею, тож і на українській розкладці; на кнопках теж, але не на випадайці. Плюс системні підказки з клавішами
const figure = (page) => page.locator('.bpm-number .big-number__figure');
const announcer = (page) => page.locator('.tempo-announcer');
const accent = (page) => page.locator('.accented-toggle__input');
const signature = (page) => page.locator('.time-sig__options');
const infoButton = (page) => page.locator('.info-button button');
const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme);

// клавіша так, як її дає інша розкладка: фізичне місце те саме, літера інша
const pressAs = (page, code, key) => page.evaluate(([code, key]) => {
  document.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true }));
}, [code, key]);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
});

test('T taps the tempo, like the Tap button', async ({ page }) => {
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('KeyT');
    await page.waitForTimeout(400); // 400 мс між ударами — 150 BPM
  }
  const bpm = Number(await figure(page).textContent());
  expect(bpm).toBeGreaterThan(125);
  expect(bpm).toBeLessThan(175);
  await expect(announcer(page)).toHaveText(`${bpm} beats per minute, Allegro`);
  await expect(page.locator('.tap-button')).toHaveClass(/is-tapped/);
});

test('holding T is one tap, not many', async ({ page }) => {
  await page.keyboard.press('KeyT');
  await page.evaluate(() => {
    for (let i = 0; i < 5; i++) document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', key: 't', repeat: true, bubbles: true }));
  });
  await expect(figure(page)).toHaveText('120'); // один удар темпу не дає
});

test('A turns the accent off and on and says so', async ({ page }) => {
  await page.keyboard.press('KeyA');
  await expect(accent(page)).not.toBeChecked();
  await expect(announcer(page)).toHaveText('Accented first beat off');
  await page.keyboard.press('KeyA');
  await expect(accent(page)).toBeChecked();
  await expect(announcer(page)).toHaveText('Accented first beat on');
});

test('S goes to the next time signature, Shift+S back, round the list', async ({ page }) => {
  await page.keyboard.press('KeyS');
  await expect(signature(page)).toHaveValue('5/4');
  await expect(announcer(page)).toHaveText('Time signature 5/4');
  await expect(page.locator('.marker')).toHaveCount(5);
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+KeyS');
  await expect(signature(page)).toHaveValue('12/8'); // з першого — на останній
  await page.keyboard.press('KeyS');
  await expect(signature(page)).toHaveValue('2/4'); // з останнього — на перший
});

test('N switches the theme and says which one', async ({ page }) => {
  await page.keyboard.press('KeyN');
  await expect.poll(() => theme(page)).toBe('night');
  await expect(announcer(page)).toHaveText('Night theme');
  await page.keyboard.press('KeyN');
  await expect.poll(() => theme(page)).toBe('day');
  await expect(announcer(page)).toHaveText('Day theme');
});

test('I opens and closes the info panel', async ({ page }) => {
  await page.keyboard.press('KeyI');
  await expect(infoButton(page)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('KeyI');
  await expect(infoButton(page)).toHaveAttribute('aria-expanded', 'false');
});

test('the letters work on any keyboard layout', async ({ page }) => {
  await pressAs(page, 'KeyA', 'ф'); // українська розкладка: на місці A — «ф»
  await expect(accent(page)).not.toBeChecked();
  await pressAs(page, 'KeyS', 'і');
  await expect(signature(page)).toHaveValue('5/4');
});

test('the letters work while a button or switch is focused', async ({ page }) => {
  await page.locator('[data-tempo-step="1"]').focus();
  await page.keyboard.press('KeyA');
  await expect(accent(page)).not.toBeChecked();
  await accent(page).focus();
  await page.keyboard.press('KeyS');
  await expect(signature(page)).toHaveValue('5/4');
});

test('on the focused time signature the letters are left to the list', async ({ page }) => {
  await signature(page).focus();
  await page.keyboard.press('KeyA');
  await page.keyboard.press('KeyN');
  await expect(accent(page)).toBeChecked();
  expect(await theme(page)).toBe('day');
});

test('with Ctrl, Cmd or Alt the letters are left to the browser', async ({ page }) => {
  await page.evaluate(() => {
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
      for (const code of ['KeyA', 'KeyN', 'KeyS']) document.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.at(-1).toLowerCase(), [modifier]: true, bubbles: true }));
    }
  });
  await expect(accent(page)).toBeChecked();
  await expect(signature(page)).toHaveValue('4/4');
  expect(await theme(page)).toBe('day');
});

test('hover hints name each action and its key, and screen readers get the key too', async ({ page }) => {
  const hints = {
    '.play-button': ['Play · Space', 'Space'],
    '[data-tempo-step="-1"]': ['Decrease tempo · ↓ (Shift+↓: by 10)', 'ArrowDown'],
    '[data-tempo-step="1"]': ['Increase tempo · ↑ (Shift+↑: by 10)', 'ArrowUp'],
    '.tap-button': ['Tap tempo · T', 'T'],
    '.time-sig__options': ['Time signature · S', 'S'],
    '.info-button button': ['About Nomometro · I', 'I'],
  };
  for (const [selector, [title, keys]] of Object.entries(hints)) {
    await expect(page.locator(selector)).toHaveAttribute('title', title);
    await expect(page.locator(selector)).toHaveAttribute('aria-keyshortcuts', keys);
  }
  // у перемикачів підказка на всій мітці, а клавіша — на самому перемикачі
  await expect(page.locator('.accented-toggle')).toHaveAttribute('title', 'Accented first beat · A');
  await expect(accent(page)).toHaveAttribute('aria-keyshortcuts', 'A');
  await expect(page.locator('.theme-toggle')).toHaveAttribute('title', 'Night theme · N');
  await expect(page.locator('.theme-toggle__input')).toHaveAttribute('aria-keyshortcuts', 'N');
});

test('the hints follow the state: Pause while playing, Close while the panel is open', async ({ page }) => {
  await page.keyboard.press('Space');
  await expect(page.locator('.play-button')).toHaveAttribute('title', 'Pause · Space');
  await page.keyboard.press('Space');
  await expect(page.locator('.play-button')).toHaveAttribute('title', 'Play · Space');
  await page.keyboard.press('KeyI');
  await expect(infoButton(page)).toHaveAttribute('title', 'Close · I');
});
