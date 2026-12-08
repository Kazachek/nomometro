import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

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

// у тексті — посилання на сайт Kyrylo й на код Nomometro (відкритий репозиторій), обидва в новій вкладці
for (const [name, href] of [['Kyrylo Kazachek', 'https://kazachek.me/'], ['open source', 'https://github.com/Kazachek/nomometro']]) {
  test(`the text links ${name} to ${href} in a new tab`, async ({ page }) => {
    await infoButton(page).click();
    const link = page.getByRole('link', { name });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(link).toHaveAccessibleName(`${name} (opens in a new tab)`);
  });
}

// Send feedback відкриває поштовий застосунок: лист Kyrylo з темою, у якій уже стоїть версія
test('Send feedback opens a mail to Kyrylo with the version in the subject', async ({ page }) => {
  await infoButton(page).click();
  const feedback = page.getByRole('link', { name: 'Send feedback' });
  await expect(feedback).toHaveAttribute('href', `mailto:kyrylo@kazachek.me?subject=Nomometro%20feedback%20(v${version})`);
  await expect(feedback).not.toHaveAttribute('target', '_blank'); // поштовий застосунок, а не нова вкладка
});

// внизу панелі — версія з package.json: тестувальник може сказати, на якій побачив проблему
test('the info panel shows the version from package.json', async ({ page }) => {
  await infoButton(page).click();
  await expect(page.locator('.info-panel__version')).toHaveText(`v${version}`);
  // видно саме так, з малою v: стиль Caption пише великими, але не номер версії
  expect(await page.locator('.info-panel__version').evaluate((el) => el.innerText)).toBe(`v${version}`);
  expect(await page.locator('#info-panel').innerHTML()).not.toContain('__VERSION__');
});

// без squircle (Safari, Firefox) радіус у половину висоти робить кнопку пігулкою: запасний — менший
test('the panel links keep soft corners, not a pill, where squircle is missing', async ({ page }) => {
  await infoButton(page).click();
  const link = page.getByRole('link', { name: 'Send feedback' });
  const { radius, height, squircle } = await link.evaluate((el) => {
    const style = getComputedStyle(el);
    return { radius: parseFloat(style.borderTopLeftRadius), height: el.getBoundingClientRect().height, squircle: CSS.supports('corner-shape: squircle') };
  });
  if (squircle) expect(radius).toBe(24);
  else expect(radius).toBe(12);
  expect(height).toBe(32);
});
