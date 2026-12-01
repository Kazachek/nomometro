import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'night'));
});

test('at night button icons follow the text colour', async ({ page }) => {
  await page.waitForFunction(() => document.getAnimations().length === 0); // колір іконки перетікає (фідбек кнопок)
  const [button, body] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('[aria-label="Increase tempo"]')).color,
    getComputedStyle(document.body).color,
  ]);

  expect(button).toBe(body);
});
