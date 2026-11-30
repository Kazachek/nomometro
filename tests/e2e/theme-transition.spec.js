import { test, expect } from '@playwright/test';

// перехід між темами: стара тема плавно тане, нова проступає (View Transitions, 0.4s ease).
// Кліком і коли тема йде за системою; з «менше руху» — миттєво
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // кожен перехід, який запускає сторінка, — і тривалість його анімацій
    window.__transitions = [];
    if (!document.startViewTransition) return;
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(update);
      const record = { durations: [] };
      window.__transitions.push(record);
      transition.ready.then(() => {
        record.durations = document.getAnimations()
          .filter((a) => String(a.effect?.pseudoElement).includes('view-transition'))
          .map((a) => a.effect.getComputedTiming().duration);
      }).catch(() => {});
      return transition;
    };
  });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
  await page.goto('/');
  const supported = await page.evaluate(() => 'startViewTransition' in document);
  test.skip(!supported, 'браузер не вміє View Transitions — тема міняється миттєво');
});

const transitions = (page) => page.evaluate(() => window.__transitions);
const html = (page) => page.locator('html');

test('clicking the toggle fades the whole page into the new theme over 0.4 s', async ({ page }) => {
  await page.locator('.theme-toggle').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'night');
  await expect.poll(async () => (await transitions(page)).length).toBe(1);
  await expect.poll(async () => (await transitions(page))[0].durations.length).toBeGreaterThan(0);
  for (const duration of (await transitions(page))[0].durations) expect(duration).toBe(400);
});

test('the theme following the system fades too', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' });
  await expect(html(page)).toHaveAttribute('data-theme', 'night');
  await expect.poll(async () => (await transitions(page)).length).toBe(1);
});

test('with reduced motion the theme switches at once, without a transition', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.locator('.theme-toggle').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'night');
  expect(await transitions(page)).toEqual([]);
});
