import { test, expect } from '@playwright/test';

// рух інфо-панелі (у дусі бічної панелі Enter the Cobra і списку розміру такту): панель виїжджає м'якою пружиною, вміст виринає сходинками
// (0.15s, далі кожні 0.04s); закриваючись, панель лишається видимою, поки не від'їде. З «менше руху» — одразу на місці
const infoButton = (page) => page.getByRole('button', { name: 'About Nomometro' });
const settled = (page) => page.waitForFunction(() => document.getAnimations().length === 0);

// що відбувається з панеллю й вмістом посеред відкриття і в кінці. Анімації ставимо на паузу на 60-й мілісекунді й
// міряємо — не залежить від того, наскільки зайнятий комп'ютер; тоді доводимо до кінця й міряємо ще раз.
// Під навантаженням тестів Chromium зрідка одразу після завантаження не запускає на сторінці жодної анімації взагалі
// (навіть відгуку кнопки) — це стан браузера, не панелі; тоді закриваємо й пробуємо ще раз, до трьох спроб
const watchOpening = (page) => page.evaluate(() => new Promise((resolve) => {
  const panel = document.querySelector('.info-panel');
  const button = document.querySelector('.info-button button');
  const read = () => {
    const r = panel.getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), page: Math.round(document.querySelector('.page').getBoundingClientRect().width),
      greeting: Number(getComputedStyle(document.querySelector('.info-panel__greeting > h2')).opacity) };
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const attempt = (left) => requestAnimationFrame(() => requestAnimationFrame(() => {
    button.click();
    const animations = document.getAnimations();
    if (!reduced && animations.length === 0 && left > 1) {
      button.click(); // браузер не анімував нічого — закрили, пробуємо ще
      for (const animation of document.getAnimations()) animation.finish();
      attempt(left - 1);
      return;
    }
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 60;
    }
    const middle = read();
    for (const animation of animations) animation.finish();
    requestAnimationFrame(() => resolve({ middle, end: read() }));
  }));
  attempt(3);
}));

test.describe('on a desktop', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
  });

  test('the panel slides in from the right while the page narrows, the content comes in after it', async ({ page }) => {
    const { middle, end } = await watchOpening(page);
    expect(middle.left).toBeGreaterThan(end.left); // ще їде зправа
    expect(middle.top).toBe(end.top); // лише вбік, не знизу
    expect(middle.page).toBeGreaterThan(end.page); // сторінка звужується разом із нею
    expect(middle.greeting).toBe(0); // вміст — пізніше, коли панель на півдорозі
    expect(end.greeting).toBe(1);
  });

  test('the content comes in small steps, 0.03s apart, while the panel still moves', async ({ page }) => {
    await infoButton(page).click();
    const delays = await page.evaluate(() => [
      '.info-panel__greeting > h2', '.info-panel__greeting > img',
      '.info-panel__text > p:nth-child(1)', '.info-panel__text > p:nth-child(2)', '.info-panel__text > p:nth-child(3)',
      '.info-panel__action:nth-of-type(1)', '.info-panel__action:nth-of-type(2)', '.info-panel__version',
    ].map((selector) => getComputedStyle(document.querySelector(selector)).transitionDelay.split(', ').at(-1)));
    expect(delays).toEqual(['0.12s', '0.15s', '0.18s', '0.21s', '0.24s', '0.3s', '0.33s', '0.36s']);
    const line = await page.locator('.info-panel__links').evaluate((el) => getComputedStyle(el, '::before').transitionDelay);
    expect(line).toBe('0.27s');
    // панель — м'якою пружиною 0.6s, вміст — пружиною 0.35s з меншим відскоком, ніж у пунктів випадайки
    const panel = await page.locator('.info-panel').evaluate((p) => [getComputedStyle(p).transitionDuration, getComputedStyle(p).transitionTimingFunction]);
    expect(panel[0]).toBe('0.6s, 0.6s, 0s');
    expect(panel[1]).toMatch(/^linear\(/);
    const content = await page.locator('.info-panel__text > p').first().evaluate((el) => [getComputedStyle(el).transitionDuration, getComputedStyle(el).transitionTimingFunction]);
    expect(content[0]).toBe('0.15s, 0.35s');
    expect(content[1]).toContain('linear(');
  });

  test('closing, the panel stays visible until it has slid away', async ({ page }) => {
    await infoButton(page).click();
    await settled(page);
    const states = await page.evaluate(() => new Promise((resolve) => {
      const panel = document.querySelector('.info-panel');
      document.querySelector('.info-button button').click();
      setTimeout(() => {
        const during = [getComputedStyle(panel).visibility, Math.round(panel.getBoundingClientRect().left)];
        setTimeout(() => resolve({ during, after: getComputedStyle(panel).visibility }), 500);
      }, 60);
    }));
    expect(states.during[0]).toBe('visible'); // ще видно — від'їжджає
    expect(states.during[1]).toBeLessThan(1280); // і ще в межах вікна
    expect(states.after).toBe('hidden'); // від'їхала — сховалась: не видно, без фокусу, читалка мовчить
  });
});

test.describe('on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/');
  });

  test('the panel rises from the bottom like a sheet', async ({ page }) => {
    const { middle, end } = await watchOpening(page);
    expect(middle.top).toBeGreaterThan(end.top); // ще піднімається знизу
    expect(middle.left).toBe(end.left);
    expect(end.greeting).toBe(1);
  });
});

test('with reduced motion the panel is just there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const { middle, end } = await watchOpening(page);
  expect(middle).toEqual(end);
  expect(middle.greeting).toBe(1);
});

// кнопка «i»/× стоїть на місці весь час: і поки панель виїжджає, і поки від'їжджає (раніше при закритті стрибала)
for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 393, height: 852 }]]) {
  test(`the info button does not move while the panel opens and closes, ${name}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(viewport);
    await page.goto('/');
    const track = () => page.evaluate(() => new Promise((resolve) => {
      const button = document.querySelector('.info-button button');
      const seen = new Set();
      const t0 = performance.now();
      const loop = () => {
        const r = button.getBoundingClientRect();
        seen.add(`${Math.round(r.left)},${Math.round(r.top)}`);
        if (performance.now() - t0 < 700) requestAnimationFrame(loop);
        else resolve([...seen]);
      };
      button.click();
      requestAnimationFrame(loop);
    }));
    const opening = await track();
    const closing = await track();
    expect(opening).toHaveLength(1);
    expect(closing).toEqual(opening);
  });
}
