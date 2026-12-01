import { test, expect } from '@playwright/test';

// фідбек кнопок і перемикачів (варіант «пружина», рішення Kyrylo): натиск глибокий і одразу, відпускання з відскоком,
// іконки вкручуються, точка теми ледь пружинить, удар Tap розходиться кільцем. З «менше руху» — миттєво
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
});

const scaleOf = (locator) => locator.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);

test('a pressed button sinks to 90% and springs back when released', async ({ page }) => {
  const plus = page.locator('[data-tempo-step="1"]');
  const box = await plus.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect.poll(() => scaleOf(plus)).toBeCloseTo(0.9, 2);
  await page.mouse.up();
  await expect.poll(() => scaleOf(plus)).toBeCloseTo(1, 2);
  // відпускання — пружиною (linear() із відскоком), натиск — коротким ease-out
  const timing = await plus.evaluate((el) => getComputedStyle(el).transitionTimingFunction);
  expect(timing).toContain('linear(');
});

test('an inactive button does not sink', async ({ page }) => {
  await page.getByRole('slider').fill('280');
  const plus = page.locator('[data-tempo-step="1"]');
  await expect(plus).toHaveAttribute('aria-disabled', 'true');
  const box = await plus.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(200);
  expect(await scaleOf(plus)).toBe(1);
  await page.mouse.up();
});

test('the hidden Play/Pause icon waits small, turned and transparent', async ({ page }) => {
  const look = (selector) => page.locator(selector).evaluate((el) => {
    const s = getComputedStyle(el);
    return { opacity: s.opacity, scale: s.scale, rotate: s.rotate };
  });
  expect(await look('.play-button__icon--pause')).toEqual({ opacity: '0', scale: '0.4', rotate: '-90deg' });
  await page.locator('.play-button').click();
  await expect.poll(() => look('.play-button__icon--play')).toEqual({ opacity: '0', scale: '0.4', rotate: '-90deg' });
  await expect.poll(() => look('.play-button__icon--pause')).toEqual({ opacity: '1', scale: 'none', rotate: 'none' });
});

test('the theme dot moves with only a slight bounce', async ({ page }) => {
  const transition = await page.locator('.theme-toggle__thumb').evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.transitionDuration, s.transitionTimingFunction];
  });
  expect(transition).toEqual(['0.25s', 'cubic-bezier(0.3, 1.5, 0.6, 1)']);
});

test('every Tap sends out a ring, even in quick succession', async ({ page }) => {
  const tap = page.getByRole('button', { name: 'Tap tempo' });
  const rings = () => tap.evaluate((el) => el.getAnimations().filter((a) => a.animationName === 'tap-ring').length);
  await tap.click();
  await expect(tap).toHaveClass(/is-tapped/);
  expect(await rings()).toBe(1);
  await tap.click(); // наступний удар перезапускає кільце, а не чекає, поки скінчиться попереднє
  expect(await rings()).toBe(1);
  const progress = await tap.evaluate((el) => el.getAnimations()[0].currentTime);
  expect(progress).toBeLessThan(200);
});

test('with reduced motion a Tap sends no ring', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const tap = page.getByRole('button', { name: 'Tap tempo' });
  await tap.click();
  expect(await tap.evaluate((el) => el.getAnimations().length)).toBe(0);
});
