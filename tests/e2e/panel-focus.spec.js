import { test, expect } from '@playwright/test';

// у телефонній розкладці відкрита інфо-панель — як модальне вікно: те, що під нею, inert, і Tab (а з ним свайпи
// VoiceOver) ходить лише по хедеру над панеллю, хрестику й посиланню в панелі. На десктопі панель поруч — усе доступне
const infoButton = (page) => page.getByRole('button', { name: 'About Nomometro' });
const coffee = (page) => page.getByRole('link', { name: /Buy me a coffee/ });
const PHONE = { width: 375, height: 812 };
const DESKTOP = { width: 1280, height: 800 };

// що з керування зараз недоступне (сидить усередині inert)
const inertControls = (page) => page.evaluate(() => [...document.querySelectorAll('button, input, select, a')]
  .filter((el) => el.closest('[inert]'))
  .map((el) => el.getAttribute('aria-label') || el.textContent.trim()));

// WebKit на Маці пропускає кнопки й посилання на звичайний Tab (налаштування macOS), Option+Tab бере все
const tabKey = (browserName) => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');

test('on a phone the open panel covers the app: everything under it is inert', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  expect(await inertControls(page)).toEqual([]);
  await infoButton(page).click();
  const covered = await inertControls(page);
  for (const name of ['Tempo', 'Time signature', 'Accented first beat', 'Play', 'Decrease tempo', 'Increase tempo', 'Tap tempo']) {
    expect(covered).toContain(name);
  }
  expect(covered).not.toContain('About Nomometro');
  expect(covered).not.toContain('Night theme'); // хедер над панеллю видно — перемикач теми працює
  expect(covered.some((name) => name.startsWith('Buy me a coffee'))).toBe(false);
});

test('on a phone Tab goes round the header, the close button and the panel links only', async ({ page, browserName }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await infoButton(page).focus();
  await page.keyboard.press('Enter');
  const reached = new Set();
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press(tabKey(browserName));
    reached.add(await page.evaluate(() => {
      const el = document.activeElement;
      return el === document.body ? null : el.getAttribute('aria-label') || el.textContent.trim().split('\n')[0].trim();
    }));
  }
  reached.delete(null); // за останнім елементом Tab на мить іде з сторінки
  expect([...reached].sort()).toEqual(['About Nomometro', 'Buy me a coffee', 'Kyrylo Kazachek (opens in a new tab)', 'Night theme', 'Send feedback', 'open source (opens in a new tab)']);
});

test('on a phone closing the panel gives the app back', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await infoButton(page).click();
  await infoButton(page).click();
  expect(await inertControls(page)).toEqual([]);
  await infoButton(page).click();
  await coffee(page).focus();
  await page.keyboard.press('Escape');
  expect(await inertControls(page)).toEqual([]);
});

test('on a desktop the panel sits beside the app and nothing is inert', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  await infoButton(page).click();
  expect(await inertControls(page)).toEqual([]);
});

// вікно звузили чи розширили, поки панель відкрита: inert іде за розкладкою
test('resizing the window with the panel open follows the layout', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  await infoButton(page).click();
  await page.setViewportSize(PHONE);
  await expect.poll(async () => (await inertControls(page)).length).toBeGreaterThan(0);
  await page.setViewportSize(DESKTOP);
  await expect.poll(async () => (await inertControls(page)).length).toBe(0);
});

// регіон, через який читалка оголошує новий темп, лежить поза тим, що панель робить inert: інакше на телефоні
// з відкритою панеллю темп, змінений стрілками, не прозвучав би
test('on a phone the tempo is still announced with the panel open', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await infoButton(page).click();
  await page.locator('.info-panel__text p').nth(1).click(); // фокус — ні на чому
  expect(await page.locator('.tempo-announcer').evaluate((el) => el.closest('[inert]'))).toBeNull();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.tempo-announcer')).toHaveText('121 beats per minute, Allegro');
});

// відкрита панель забирає фокус собі: читалка (VoiceOver на Mac доходив до неї лише за кілька кроків) одразу читає
// її, Tab іде на перше посилання в ній, Shift+Tab — назад на хрестик. Пробіл і далі вмикає метроном, рамки навколо
// всієї панелі немає
const panel = (page) => page.getByRole('complementary', { name: 'About Nomometro' });

for (const [layout, size] of [['desktop', DESKTOP], ['phone', PHONE]]) {
  test(`on a ${layout} the open panel takes the focus, by click, Enter or I`, async ({ page, browserName }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await infoButton(page).click();
    await expect(panel(page)).toBeFocused();

    await page.goto('/'); // з чистої сторінки: щойно після кліку фокус із кнопки знімається (focus-release)
    await infoButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(panel(page)).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(page.getByRole('link', { name: 'Kyrylo Kazachek (opens in a new tab)' })).toBeFocused();
    await panel(page).focus();
    await page.keyboard.press(`Shift+${tabKey(browserName)}`);
    await expect(infoButton(page)).toBeFocused();
    await page.keyboard.press('Enter'); // закрити

    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('KeyI');
    await expect(panel(page)).toBeFocused();
  });
}

test('with the focus on the open panel space still plays, and no ring goes round the panel', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('/');
  await infoButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeFocused();
  expect(await panel(page).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
  await page.keyboard.press(' ');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(panel(page)).toBeFocused();
  await page.keyboard.press(' ');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
});
