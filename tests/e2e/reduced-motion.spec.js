import { test, expect } from '@playwright/test';

// всі переходи інтерфейсу: коли людина просить менше руху, вони зникають; інакше — є, з такими тривалостями
const ANIMATED = {
  '.theme-toggle__track': '0.2s',
  '.theme-toggle__thumb': '0.25s',
  '.theme-toggle__label': '0.2s',
  '.accented-toggle__track': '0.2s',
  '.accented-toggle__thumb': '0.15s, 0.45s',
  '.time-sig__chevron path': '0.45s',
  '.time-sig__chevron': '0.15s, 0.5s',
  '.time-sig__options button': '0.15s, 0.5s',
  '[data-tempo-step="1"]': '0.15s, 0.15s, 0.5s',
  '.play-button__icon': '0.2s, 0.45s, 0.45s',
  '.info-button__icon': '0.2s, 0.45s, 0.45s',
};
const selectors = Object.keys(ANIMATED);

const durations = (page) => page.evaluate((list) =>
  Object.fromEntries(list.map((s) => [s, getComputedStyle(document.querySelector(s)).transitionDuration])), selectors);

test('with reduced motion nothing animates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const all = await durations(page);
  for (const s of selectors) expect(all[s].split(', ').every((d) => d === '0s'), s).toBe(true);
});

test('without that request every transition is there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  expect(await durations(page)).toEqual(ANIMATED);
});
