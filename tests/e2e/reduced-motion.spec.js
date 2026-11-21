import { test, expect } from '@playwright/test';

// всі переходи інтерфейсу: коли людина просить менше руху, вони зникають; інакше — є
const ANIMATED = ['.theme-toggle__track', '.theme-toggle__thumb', '.accented-toggle__track', '.accented-toggle__thumb', '.time-sig__chevron path', '.time-sig__options button'];

const durations = (page) => page.evaluate((selectors) =>
  Object.fromEntries(selectors.map((s) => [s, getComputedStyle(document.querySelector(s)).transitionDuration])), ANIMATED);

test('with reduced motion nothing animates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  expect(await durations(page)).toEqual(Object.fromEntries(ANIMATED.map((s) => [s, '0s'])));
});

test('without that request every transition is there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  expect(await durations(page)).toEqual(Object.fromEntries(ANIMATED.map((s) => [s, '0.2s'])));
});
