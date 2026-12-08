import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { contentSecurityPolicy } from '../../scripts/build.js';

// на хостингу сторінка йде з CSP, яку рахує збирання, а локальний сервер її не шле.
// Тут додаємо ту саму CSP до сторінки й дивимось, що нічого свого вона не блокує
test('the page works under the Content-Security-Policy it is deployed with', async ({ page }) => {
  const csp = contentSecurityPolicy(await readFile(new URL('../../index.html', import.meta.url), 'utf8'));
  await page.route('**/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': csp } });
  });
  await page.addInitScript(() => {
    window.__blocked = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__blocked.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.goto('/');

  // вбудований скрипт теми виконався, модулі завантажились, шрифт свій
  await expect(page.locator('html')).toHaveAttribute('data-theme', /day|night/);
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', /beats per minute/);
  expect(await page.evaluate(async () => (await document.fonts.ready, document.fonts.check('500 16px "Fixel Text"') && document.fonts.check('500 16px "Fixel Display"')))).toBe(true);

  await page.locator('.play-button').click();
  await expect(page.locator('.sidebar .marker__thumb--active')).toHaveCount(1, { timeout: 3000 });
  await page.getByRole('button', { name: 'About Nomometro' }).click();

  expect(await page.evaluate(() => window.__blocked)).toEqual([]);
});

test('the page asks nothing from other sites', async ({ page }) => {
  const foreign = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:')) foreign.push(r.url()); });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  expect(foreign).toEqual([]);
});
