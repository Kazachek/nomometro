import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { ANALYTICS_ORIGIN, contentSecurityPolicy } from '../../scripts/build.js';

// що рахує сторінка: трекер Umami підмінено на запис подій у window.__events
test.describe('events', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/umami.js', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: 'window.__events = []; window.umami = { track: (name, data) => window.__events.push([name, data ?? null]) };',
    }));
    await page.goto('/');
  });

  const events = (page) => page.evaluate(() => window.__events);

  test('Play, Tap tempo and the info panel count once per visit; Play with its tempo', async ({ page }) => {
    const play = page.locator('.play-button');
    await play.click();
    await play.click();
    await play.click();
    const tap = page.getByRole('button', { name: 'Tap tempo' });
    await tap.click();
    await tap.click();
    const info = page.locator('.info-button button');
    await info.click();
    await info.click();
    await page.keyboard.press('KeyI');

    expect(await events(page)).toEqual([
      ['play', { bpm: 120, tempo: 'Allegro' }],
      ['tap-tempo', null],
      ['info-panel', null],
    ]);
  });

  test('the time signature counts the one settled on, not each passed by with S', async ({ page }) => {
    await page.keyboard.press('KeyS');
    await page.keyboard.press('KeyS');
    await page.keyboard.press('KeyS');
    await expect(page.locator('.time-sig__options')).toHaveValue('5/8');
    await expect.poll(() => events(page), { timeout: 4000 }).toEqual([['time-signature', { signature: '5/8' }]]);
  });

  test('each link of the info panel counts by its name', async ({ page }) => {
    await page.locator('.info-button button').click();
    // посилання не відкриваємо: лист і нові вкладки тесту ні до чого
    await page.evaluate(() => document.addEventListener('click', (e) => e.preventDefault()));
    const panel = page.locator('.info-panel');
    await panel.getByRole('link', { name: 'Kyrylo Kazachek' }).click();
    await panel.getByRole('link', { name: 'open source' }).click();
    await panel.getByRole('link', { name: 'Send feedback' }).click();
    await panel.getByRole('link', { name: 'Buy me a coffee' }).click();

    expect((await events(page)).slice(1)).toEqual([
      ['kazachek-me', null],
      ['source-code', null],
      ['feedback', null],
      ['buy-coffee', null],
    ]);
  });
});

// справжній трекер: з localhost (і з тестів) він мовчить, хоч і завантажився
test('the real tracker sends nothing from localhost', async ({ page }) => {
  const foreign = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:')) foreign.push(r.url()); });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => typeof window.umami?.track)).toBe('function');
  await page.locator('.play-button').click();
  await page.locator('.info-button button').click();
  await page.waitForTimeout(500);
  expect(foreign).toEqual([]);
});

// а на kazachek.me — шле, і CSP сайту це пропускає. Сторінку віддаємо під адресою сайту з локального сервера,
// а Umami підмінено: запити записуємо й нікуди не пускаємо
test('on kazachek.me the real tracker sends the visit and events to Umami, under the site CSP', async ({ page, baseURL }) => {
  const csp = contentSecurityPolicy(await readFile(new URL('../../index.html', import.meta.url), 'utf8'));
  await page.route('https://kazachek.me/nomometro/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/nomometro/, '');
    const response = await route.fetch({ url: new URL(path, baseURL).href });
    const headers = { ...response.headers() };
    if (path === '/') headers['content-security-policy'] = csp;
    await route.fulfill({ response, headers });
  });
  const sent = [];
  await page.route(`${ANALYTICS_ORIGIN}/**`, async (route) => {
    const cors = {
      'access-control-allow-origin': 'https://kazachek.me',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST',
    };
    if (route.request().method() === 'POST') sent.push({ url: route.request().url(), ...route.request().postDataJSON() });
    await route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{}' });
  });
  await page.addInitScript(() => {
    window.__blocked = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__blocked.push(`${e.violatedDirective} ${e.blockedURI}`));
  });

  await page.goto('https://kazachek.me/nomometro/');
  await page.locator('.play-button').click();

  await expect.poll(() => sent.map((request) => request.payload.name ?? 'visit')).toEqual(['visit', 'play']);
  expect(sent[0].url).toBe(`${ANALYTICS_ORIGIN}/api/send`);
  expect(sent[0].payload).toMatchObject({ website: '48fe0d4c-cd6a-44ee-9bbc-316a5482ccf1', hostname: 'kazachek.me' });
  expect(sent[1].payload.data).toEqual({ bpm: 120, tempo: 'Allegro' });
  expect(await page.evaluate(() => window.__blocked)).toEqual([]);
});
