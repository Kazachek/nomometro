import { test, expect } from '@playwright/test';

const infoButton = (page) => page.getByRole('button', { name: 'About Nomometro' });
const panel = (page) => page.locator('#info-panel');

// іконку видно: не прихована й не прозора (прихована перетікає в прозорість — фідбек кнопок)
const shown = (locator) => locator.evaluate((el) => {
  const s = getComputedStyle(el);
  return s.display !== 'none' && s.opacity === '1';
});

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
  await page.getByRole('link', { name: 'Buy me a coffee' }).focus();

  await page.keyboard.press('Escape');

  await expect(panel(page)).toBeHidden();
  await expect(infoButton(page)).toBeFocused();
});

// «деінде» — перемикач теми: на телефоні решта застосунку під відкритою панеллю inert, а хедер над нею живий
test('Escape elsewhere closes the panel and leaves focus where it was', async ({ page }) => {
  await infoButton(page).click();
  const themeSwitch = page.getByRole('switch', { name: 'Night theme' });
  await themeSwitch.focus();

  await page.keyboard.press('Escape');

  await expect(panel(page)).toBeHidden();
  await expect(themeSwitch).toBeFocused();
});

test('the info button stays in the screen corner while the panel is open', async ({ page }) => {
  const before = await infoButton(page).boundingBox();

  await infoButton(page).click();
  await page.waitForFunction(() => document.getAnimations().length === 0); // після натиску кнопка ще пружинить до 100%

  expect(await infoButton(page).boundingBox()).toEqual(before);
});

test('on a narrow screen the panel lies over the page', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });

  await infoButton(page).click();

  await expect(panel(page)).toBeVisible();
  await expect(panel(page)).toHaveCSS('position', 'fixed');
});

test('the panel takes 30% of the window but never more than 40rem', async ({ page }) => {
  for (const width of [1440, 1920, 2560, 3440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'About Nomometro' }).click();
    // відсотки рахуються від ширини батька без його внутрішніх відступів
    const [panelWidth, containerWidth] = await panel(page).evaluate((el) => {
      const parent = getComputedStyle(el.parentElement);
      return [el.getBoundingClientRect().width, el.parentElement.clientWidth - parseFloat(parent.paddingLeft) - parseFloat(parent.paddingRight)];
    });
    // 40rem = 640px за звичайного розміру шрифту
    expect(Math.abs(panelWidth - Math.min(containerWidth * 0.3, 640)), `${width}px window`).toBeLessThanOrEqual(1);
  }
});

test('the info button shows "i" while closed and a cross while open', async ({ page }) => {
  const info = infoButton(page).locator('.info-button__icon--info');
  const close = infoButton(page).locator('.info-button__icon--close');
  expect(await shown(info)).toBe(true);
  expect(await shown(close)).toBe(false);

  await infoButton(page).click();
  await expect.poll(() => shown(info)).toBe(false);
  await expect.poll(() => shown(close)).toBe(true);

  await infoButton(page).click();
  await expect.poll(() => shown(info)).toBe(true);
  await expect.poll(() => shown(close)).toBe(false);
});

// «Buy me a coffee» — посилання (а не кнопка) на сторінку Kyrylo, у новій вкладці: метроном не зупиняється.
// Читалка чує, що відкриється нова вкладка
test('Buy me a coffee links to Kyrylo’s page in a new tab', async ({ page }) => {
  await infoButton(page).click();
  const coffee = page.getByRole('link', { name: 'Buy me a coffee' });
  await expect(coffee).toHaveAttribute('href', 'https://buymeacoffee.com/kazachek');
  await expect(coffee).toHaveAttribute('target', '_blank');
  await expect(coffee).toHaveAttribute('rel', /noopener/);
  await expect(coffee).toHaveAccessibleName('Buy me a coffee (opens in a new tab)');
});
