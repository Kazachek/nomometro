import { test, expect } from '@playwright/test';

// збереження налаштувань (фаза 4): темп, розмір такту, акцент і вибрана тема переживають перезавантаження
const slider = (page) => page.getByRole('slider', { name: 'Tempo' });
const figure = (page) => page.locator('.bpm-number .big-number__figure');
const signature = (page) => page.locator('.time-sig__options');
const accent = (page) => page.locator('.accented-toggle__input');
const html = (page) => page.locator('html');
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('nomometro')));
const save = (page, settings) => page.evaluate((s) => localStorage.setItem('nomometro', JSON.stringify(s)), settings);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
});

test('tempo, time signature, accent and theme come back after a reload', async ({ page }) => {
  await slider(page).focus();
  await slider(page).press('ArrowDown'); // 119
  await page.evaluate(() => {
    const select = document.querySelector('.time-sig__options');
    select.value = '6/8';
    select.dispatchEvent(new Event('change'));
  });
  await page.locator('.accented-toggle').click();
  await page.locator('.theme-toggle').click();
  // тема міняється на кадр пізніше, після знімка для переходу між темами — тож чекаємо
  await expect.poll(() => saved(page)).toEqual({ bpm: 119, signature: '6/8', accented: false, theme: 'night' });

  await page.reload();
  await expect(figure(page)).toHaveText('119');
  await expect(slider(page)).toHaveValue('119');
  await expect(page.locator('.tempo-slider__term')).toHaveText('Allegretto');
  await expect(signature(page)).toHaveValue('6/8');
  await expect(page.locator('.sidebar .marker__thumb')).toHaveCount(6);
  await expect(accent(page)).not.toBeChecked();
  await expect(page.locator('.sidebar .marker__thumb--accented')).toHaveCount(0);
  await expect(html(page)).toHaveAttribute('data-theme', 'night');
});

test('the metronome does not start playing by itself after a reload', async ({ page }) => {
  await page.locator('.play-button').click();
  await slider(page).focus();
  await slider(page).press('ArrowUp');
  await page.reload();
  await expect(page.locator('.play-button')).toHaveAccessibleName('Play');
  expect(await saved(page)).not.toHaveProperty('playing');
});

test('a theme the person never picked keeps following the system', async ({ page }) => {
  await slider(page).focus();
  await slider(page).press('ArrowUp');
  expect(await saved(page)).not.toHaveProperty('theme');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'night');
});

test('a picked theme wins over the system from the very first paint', async ({ page }) => {
  await save(page, { theme: 'day' });
  await page.emulateMedia({ colorScheme: 'dark' });
  // тему ставить скрипт у <head>, ще до script.js: навіть без нього тема вже збережена
  await page.route('**/script.js', (route) => route.abort());
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'day');
  expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toBe('#F2EEE6');
});

test('nonsense in storage is ignored field by field', async ({ page }) => {
  await save(page, { bpm: 9000, signature: '6/8', accented: 'nope', theme: 'sepia' });
  await page.reload();
  await expect(figure(page)).toHaveText('120');
  await expect(signature(page)).toHaveValue('6/8');
  await expect(accent(page)).toBeChecked();
  await expect(html(page)).toHaveAttribute('data-theme', 'day');
});

test('broken JSON in storage just gives the defaults', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('nomometro', '{oops'));
  await page.reload();
  await expect(figure(page)).toHaveText('120');
  await expect(html(page)).toHaveAttribute('data-theme', 'day');
});

// браузер, де сховище заблоковано (сам доступ до localStorage кидає помилку): усе працює, лише не запам'ятовує
test('with storage blocked the metronome still works', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'day');
  await slider(page).focus();
  await slider(page).press('ArrowUp');
  await expect(figure(page)).toHaveText('121');
  expect(errors).toEqual([]);
});

// перше, що людина бачить, — уже збережений темп, а не 120, яке за мить стрибає. script.js тут навмисно
// повільний, щоб сторінка встигла б намалюватись без нього
test('the first paint already shows the saved tempo', async ({ page }) => {
  const supported = await page.evaluate(() => 'blocking' in HTMLScriptElement.prototype);
  test.skip(!supported, 'Firefox не знає blocking="render": малює до script.js, і збережене з\'являється мить по тому');
  await save(page, { bpm: 92, signature: '3/4' });
  await page.addInitScript(() => {
    // коли на сторінці з'явилось збережене число
    new MutationObserver((_, observer) => {
      const figure = document.querySelector('.bpm-number .big-number__figure');
      if (figure?.textContent !== '92') return;
      window.__restoredAt = performance.now();
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await page.route('**/script.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.reload();
  await expect(figure(page)).toHaveText('92');
  const { restoredAt, firstPaint } = await page.evaluate(async () => {
    // перше малювання записується трохи згодом
    for (let i = 0; i < 50 && !performance.getEntriesByName('first-contentful-paint').length; i++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return { restoredAt: window.__restoredAt, firstPaint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime };
  });
  expect(firstPaint).toBeDefined();
  expect(firstPaint).toBeGreaterThanOrEqual(restoredAt);
});
