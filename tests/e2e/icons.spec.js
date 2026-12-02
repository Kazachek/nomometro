import { test, expect } from '@playwright/test';

// іконки: вкладка (SVG за темою системи і .ico), екран iPhone, маніфест для екрана Android
test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the page names its icons and the manifest, and all of them load', async ({ page }) => {
  const links = await page.evaluate(() => [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')]
    .map((link) => [link.rel, link.getAttribute('href')]));
  expect(links).toEqual([
    ['icon', expect.stringMatching(/img\/favicon-(day|night)\.svg$/)],
    ['icon', 'img/favicon.ico'],
    ['apple-touch-icon', 'img/apple-touch-icon.png'],
    ['manifest', 'manifest.webmanifest'],
  ]);
  for (const [, href] of links) {
    const response = await page.request.get(href);
    expect(response.status(), href).toBe(200);
  }
});

test('the manifest lets Android install the metronome as an app', async ({ page }) => {
  const response = await page.request.get('manifest.webmanifest');
  expect(response.headers()['content-type']).toContain('application/manifest+json');
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'Nomometro', start_url: './', display: 'standalone' });
  const sizes = manifest.icons.map((icon) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons) {
    const image = await page.request.get(icon.src);
    expect(image.status(), icon.src).toBe(200);
    expect(image.headers()['content-type']).toBe('image/png');
  }
});

// знак у вкладці йде за темою системи (панель вкладок фарбує вона), і одразу, без перезавантаження: SVG з @media
// Chromium-браузери малюють раз, тож script.js підміняє файл. Тема сторінки (перемикач Day/Night) на нього не впливає
const tabIcon = (page) => page.locator('link[rel="icon"][type="image/svg+xml"]');

test('the tab icon follows the system theme as it changes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await expect(tabIcon(page)).toHaveAttribute('href', /img\/favicon-day\.svg$/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(tabIcon(page)).toHaveAttribute('href', /img\/favicon-night\.svg$/);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(tabIcon(page)).toHaveAttribute('href', /img\/favicon-day\.svg$/);
});

test('the page theme switch leaves the tab icon to the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await page.locator('.theme-toggle').click(); // мітку, як людина: прихований input Firefox кліком не перемикає
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(tabIcon(page)).toHaveAttribute('href', /img\/favicon-day\.svg$/);
});

test('the day icon is a dark mark, the night icon a light one', async ({ page }) => {
  const colour = (file) => page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const context = canvas.getContext('2d');
    context.drawImage(img, 0, 0, 32, 32);
    return [...context.getImageData(16, 3, 1, 1).data].slice(0, 3).join(',');
  }, file);
  expect(await colour('img/favicon-day.svg')).toBe('38,38,38');
  expect(await colour('img/favicon-night.svg')).toBe('242,238,230');
});
