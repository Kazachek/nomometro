import { test, expect } from '@playwright/test';

const DAY_BACKGROUND = 'rgb(242, 238, 230)';
const NIGHT_BACKGROUND = 'rgb(38, 38, 38)';

const nightSwitch = (page) => page.getByRole('switch', { name: 'Night theme' });
const themeColor = (page) => page.locator('meta[name="theme-color"]').getAttribute('content');
const html = (page) => page.locator('html');

test('a light system gives the day theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  await expect(html(page)).toHaveAttribute('data-theme', 'day');
  await expect(nightSwitch(page)).not.toBeChecked();
  await expect(page.locator('body')).toHaveCSS('background-color', DAY_BACKGROUND);
  expect(await themeColor(page)).toBe(DAY_BACKGROUND);
});

test('a dark system gives the night theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  await expect(html(page)).toHaveAttribute('data-theme', 'night');
  await expect(nightSwitch(page)).toBeChecked();
  await expect(page.locator('body')).toHaveCSS('background-color', NIGHT_BACKGROUND);
  expect(await themeColor(page)).toBe(NIGHT_BACKGROUND);
});

test('the browser frame colour is set in <head>, before script.js', async ({ page }) => {
  // без script.js лишається лише те, що зробив скрипт у <head>
  await page.route('**/script.js', (route) => route.abort());

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  expect(await themeColor(page)).toBe('#262626');

  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  expect(await themeColor(page)).toBe('#F2EEE6');
});

test('clicking the toggle switches the theme both ways', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  await page.locator('.theme-toggle').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'night');
  expect(await themeColor(page)).toBe(NIGHT_BACKGROUND);

  await page.locator('.theme-toggle').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'day');
  expect(await themeColor(page)).toBe(DAY_BACKGROUND);
});

test('the toggle works from the keyboard', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  await nightSwitch(page).focus();
  await page.keyboard.press('Space');

  await expect(html(page)).toHaveAttribute('data-theme', 'night');
});

test('the theme follows the system until the user picks one', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html(page)).toHaveAttribute('data-theme', 'night');

  await page.locator('.theme-toggle').click();
  await expect(html(page)).toHaveAttribute('data-theme', 'day');

  await page.emulateMedia({ colorScheme: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html(page)).toHaveAttribute('data-theme', 'day');
});

test('at night the toggle keeps quiet colours: light 100 track, text-coloured thumb', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  const [track, thumb, text] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('.theme-toggle__track')).backgroundColor,
    getComputedStyle(document.querySelector('.theme-toggle__thumb')).backgroundColor,
    getComputedStyle(document.body).color,
  ]);
  expect(track).toBe('rgba(242, 238, 230, 0.2)');
  expect(thumb).toBe(text);
});

test('hovering the toggle darkens its track one step, day and night', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоні ховеру немає — і стилі ховеру вимкнені (@media (hover: hover))');
  for (const [scheme, rest, hover] of [
    ['light', 'rgba(38, 38, 38, 0.1)', 'rgba(38, 38, 38, 0.2)'],
    ['dark', 'rgba(242, 238, 230, 0.2)', 'rgba(242, 238, 230, 0.4)'],
  ]) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('/');
    const track = page.locator('.theme-toggle__track');
    const colour = () => track.evaluate((el) => getComputedStyle(el).backgroundColor);

    await page.mouse.move(0, 0);
    await expect.poll(colour, { message: `${scheme}, at rest` }).toBe(rest);
    await page.locator('.theme-toggle').hover();
    await expect.poll(colour, { message: `${scheme}, hovered` }).toBe(hover);
  }
});
