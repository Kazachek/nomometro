import { test, expect } from '@playwright/test';

// computed colours come back as rgb()/rgba() or, for color-mix(), as color(srgb …)
const parseColor = (value) => {
  const rgb = value.match(/^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/);
  if (rgb) return { r: +rgb[1], g: +rgb[2], b: +rgb[3], a: rgb[4] === undefined ? 1 : +rgb[4] };
  const srgb = value.match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/);
  if (srgb) return { r: srgb[1] * 255, g: srgb[2] * 255, b: srgb[3] * 255, a: srgb[4] === undefined ? 1 : +srgb[4] };
  throw new Error(`Unknown colour format: ${value}`);
};

const brightness = ({ r, g, b }) => r + g + b;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'night'));
});

test('at night the info panel is solid and lighter than the page', async ({ page }) => {
  await page.getByRole('button', { name: 'Information about Nomometro' }).click();

  const [panel, body] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('#info-panel')).backgroundColor,
    getComputedStyle(document.body).backgroundColor,
  ]);

  expect(parseColor(panel).a).toBe(1);
  expect(brightness(parseColor(panel))).toBeGreaterThan(brightness(parseColor(body)));
});

test('at night button icons follow the text colour', async ({ page }) => {
  const [button, body] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('[aria-label="Add tempo"]')).color,
    getComputedStyle(document.body).color,
  ]);

  expect(button).toBe(body);
});
