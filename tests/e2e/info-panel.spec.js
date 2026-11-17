import { test, expect } from '@playwright/test';

const infoButton = (page) => page.getByRole('button', { name: 'Information about Nomometro' });
const panel = (page) => page.locator('#info-panel');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the info button opens and closes the panel', async ({ page }) => {
  await expect(panel(page)).toBeHidden();

  await infoButton(page).click();
  await expect(infoButton(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(panel(page)).toBeVisible();

  await infoButton(page).click();
  await expect(infoButton(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(panel(page)).toBeHidden();
});

test('Escape from inside the panel closes it and returns focus to the button', async ({ page }) => {
  await infoButton(page).click();
  await page.getByRole('button', { name: 'Buy me a coffee' }).focus();

  await page.keyboard.press('Escape');

  await expect(panel(page)).toBeHidden();
  await expect(infoButton(page)).toBeFocused();
});

test('Escape elsewhere closes the panel and leaves focus where it was', async ({ page }) => {
  await infoButton(page).click();
  const slider = page.getByRole('slider');
  await slider.focus();

  await page.keyboard.press('Escape');

  await expect(panel(page)).toBeHidden();
  await expect(slider).toBeFocused();
});

test('the info button stays in the screen corner while the panel is open', async ({ page }) => {
  const before = await infoButton(page).boundingBox();

  await infoButton(page).click();

  expect(await infoButton(page).boundingBox()).toEqual(before);
});

test('on a narrow screen the panel lies over the page', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });

  await infoButton(page).click();

  await expect(panel(page)).toBeVisible();
  await expect(panel(page)).toHaveCSS('position', 'fixed');
});
