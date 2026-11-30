import { test, expect } from '@playwright/test';

const toggle = (page) => page.getByRole('checkbox', { name: 'Accented first beat' });
const accented = (page) => page.locator('.sidebar .marker__thumb--accented');
const firstThumb = (page) => page.locator('.sidebar .marker__thumb').first();

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the accent is on by default and marks the first beat', async ({ page }) => {
  await expect(toggle(page)).toBeChecked();
  await expect(accented(page)).toHaveCount(1);
  await expect(firstThumb(page)).toHaveClass(/marker__thumb--accented/);
});

test('turning the accent off makes all markers alike, and back on', async ({ page }) => {
  await page.locator('.accented-toggle').click();
  await expect(toggle(page)).not.toBeChecked();
  await expect(accented(page)).toHaveCount(0);

  await page.locator('.accented-toggle').click();
  await expect(toggle(page)).toBeChecked();
  await expect(accented(page)).toHaveCount(1);
});

test('the toggle works from the keyboard', async ({ page }) => {
  await toggle(page).focus();
  await page.keyboard.press('Space');
  await expect(accented(page)).toHaveCount(0);
});

test('the accent setting survives a time signature change', async ({ page }) => {
  await page.locator('.accented-toggle').click();
  await page.getByRole('combobox', { name: 'Time signature' }).selectOption('7/8');
  await expect(page.locator('.sidebar .marker')).toHaveCount(7);
  await expect(accented(page)).toHaveCount(0);
});

test('hovering the Accented toggle darkens its circle one step, day and night', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоні ховеру немає — і стилі ховеру вимкнені (@media (hover: hover))');
  for (const [scheme, rest, hover] of [
    ['light', 'rgba(38, 38, 38, 0.1)', 'rgba(38, 38, 38, 0.2)'],
    ['dark', 'rgba(242, 238, 230, 0.2)', 'rgba(242, 238, 230, 0.4)'],
  ]) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    const circle = page.locator('.accented-toggle__track');
    const colour = () => circle.evaluate((el) => getComputedStyle(el).backgroundColor);

    await page.mouse.move(0, 0);
    await expect.poll(colour, { message: `${scheme}, at rest` }).toBe(rest);
    await page.locator('.accented-toggle').hover();
    await expect.poll(colour, { message: `${scheme}, hovered` }).toBe(hover);
  }
});

// точка вискакує з нуля з відскоком (пружина), а не з'являється одразу
test('the Accented dot springs in from nothing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const look = () => page.locator('.accented-toggle__thumb').evaluate((el) => {
    const s = getComputedStyle(el);
    return { property: s.transitionProperty, duration: s.transitionDuration, spring: s.transitionTimingFunction.includes('linear('), scale: s.scale };
  });
  expect(await look()).toEqual({ property: 'opacity, scale', duration: '0.15s, 0.45s', spring: true, scale: '1' });
  await page.locator('.accented-toggle').click();
  await expect.poll(async () => (await look()).scale).toBe('0');
});
