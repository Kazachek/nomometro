import { test, expect } from '@playwright/test';

const tapButton = (page) => page.getByRole('button', { name: 'Tap tempo' });
const sliderValue = async (page) => Number(await page.getByRole('slider').inputValue());

// Playwright між діями додає власні мілісекунди, тож справжні проміжки довші за waitForTimeout.
// Тому записуємо, коли сторінка насправді отримала кожен удар (мишка — pointerdown, клавіатура — click з detail 0),
// і рахуємо очікуваний темп із цих моментів
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__taps = [];
    addEventListener('DOMContentLoaded', () => {
      const button = document.querySelector('.tap-button');
      button.addEventListener('pointerdown', (e) => window.__taps.push(e.timeStamp));
      button.addEventListener('click', (e) => { if (e.detail === 0) window.__taps.push(e.timeStamp); });
    });
  });
  await page.goto('/');
});

// темп, який мав вийти з останніх ударів (до 4 проміжків), — так само, як рахує застосунок
async function expectedTempo(page, fromIndex = 0) {
  const taps = (await page.evaluate(() => window.__taps)).slice(fromIndex).slice(-5);
  const average = (taps.at(-1) - taps[0]) / (taps.length - 1);
  return Math.min(280, Math.max(30, Math.round(60000 / average)));
}

async function tapEvery(page, gap, count, press) {
  for (let i = 0; i < count; i++) {
    if (i > 0) await page.waitForTimeout(gap);
    await press();
  }
}

test('tapping with the mouse sets the tempo from the gaps between taps', async ({ page }) => {
  await tapEvery(page, 400, 6, () => tapButton(page).click()); // близько 150 BPM
  const bpm = await sliderValue(page);
  expect(bpm).toBe(await expectedTempo(page));
  // лише на око: під навантаженням п'яти браузерів Playwright б'є рідше, ніж кожні 400 мс (бувало й 118 BPM),
  // а точність уже перевірено рядком вище — за справжніми моментами ударів
  expect(bpm).toBeGreaterThan(90);
  expect(bpm).toBeLessThanOrEqual(150);
  await expect(page.locator('.big-number__figure')).toHaveText(String(bpm));
});

test('a single tap does not change the tempo', async ({ page }) => {
  await tapButton(page).click();
  await expect(page.getByRole('slider')).toHaveValue('120');
});

test('tapping works from the keyboard and announces the tempo', async ({ page }) => {
  await tapButton(page).focus();
  await tapEvery(page, 750, 4, () => page.keyboard.press('Enter')); // близько 80 BPM
  const bpm = await sliderValue(page);
  expect(bpm).toBe(await expectedTempo(page));
  expect(bpm).toBeGreaterThan(65);
  expect(bpm).toBeLessThanOrEqual(80);
  await expect(page.locator('.tempo-announcer')).toHaveText(new RegExp(`^${bpm} beats per minute, `));
});

test('one mouse click counts as one tap, not two', async ({ page }) => {
  // мишка дає і pointerdown, і click — удар лише один; клавіатура дає лише click — і його рахуємо
  await tapButton(page).focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  await tapButton(page).click();
  await page.waitForTimeout(500);
  await tapButton(page).click();
  expect(await page.evaluate(() => window.__taps.length)).toBe(3);
  expect(await sliderValue(page)).toBe(await expectedTempo(page));
});

test('after a long pause the count starts again', async ({ page }) => {
  await tapEvery(page, 300, 3, () => tapButton(page).click()); // близько 200 BPM
  await page.waitForTimeout(2700); // довше за 2.5 с — новий відлік
  await tapEvery(page, 1000, 2, () => tapButton(page).click()); // близько 60 BPM, без попередніх ударів
  const bpm = await sliderValue(page);
  expect(bpm).toBe(await expectedTempo(page, 3));
  expect(bpm).toBeLessThanOrEqual(60);
  expect(bpm).toBeGreaterThan(50);
});

test('tapping too fast stops at 280', async ({ page }) => {
  // force: Playwright інакше чекає, поки кнопка допружинить після натиску (0.5s), і б'є рідше, ніж кожні 50 мс
  await tapEvery(page, 50, 4, () => tapButton(page).click({ force: true }));
  expect(await expectedTempo(page)).toBe(280); // справді швидше за 280
  await expect(page.getByRole('slider')).toHaveValue('280');
});
