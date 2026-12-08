import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { BUILT_PORT } from '../../playwright.config.js';

// решта e2e ганяється на робочій теці, а на хостинг іде лише те, що зібрав scripts/build.js.
// Тут — головний сценарій на зібраному сайті (dist-e2e) і з тією CSP, що в його .htaccess:
// якщо збирання пропустить файл, тест упаде тут, а не на сайті
test.use({ baseURL: `http://127.0.0.1:${BUILT_PORT}` });

test('the built site has every file it asks for and works under its own CSP', async ({ page }) => {
  const rules = await readFile(new URL('../../dist-e2e/.htaccess', import.meta.url), 'utf8');
  const csp = rules.match(/^Header set Content-Security-Policy "(.+)"$/m)[1];
  await page.route('**/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': csp } });
  });

  const broken = [];
  page.on('response', (r) => { if (r.status() >= 400) broken.push(`${r.status()} ${r.url()}`); });
  page.on('requestfailed', (r) => broken.push(`failed ${r.url()}`));
  await page.addInitScript(() => {
    window.__blocked = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__blocked.push(`${e.violatedDirective} ${e.blockedURI}`));
  });

  await page.goto('/');
  expect(await page.evaluate(async () => (await document.fonts.ready, document.fonts.check('500 16px "Fixel Text"') && document.fonts.check('500 16px "Fixel Display"')))).toBe(true);
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', /beats per minute/);
  await page.locator('.play-button').click();
  await expect(page.locator('.sidebar .marker__thumb--active')).toHaveCount(1, { timeout: 3000 });
  await page.getByRole('button', { name: 'About Nomometro' }).click();
  await expect.poll(() => page.locator('#info-panel img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  // збирання підставило версію з package.json — у сторінку й у тему листа фідбеку
  const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  await expect(page.locator('.info-panel__version')).toHaveText(`v${version}`);
  await expect(page.getByRole('link', { name: 'Send feedback' })).toHaveAttribute('href', new RegExp(`\\(v${version.replaceAll('.', '\\.')}\\)$`));

  // іконки й картка для соцмереж теж на сайті (картку збирання знаходить за її повною адресою)
  for (const file of ['img/favicon-day.svg', 'img/favicon-night.svg', 'img/favicon.ico', 'img/apple-touch-icon.png', 'manifest.webmanifest',
    'img/icon-192.png', 'img/icon-512.png', 'img/social-card.png']) {
    expect((await page.request.get(file)).status(), file).toBe(200);
  }

  expect(broken).toEqual([]);
  expect(await page.evaluate(() => window.__blocked)).toEqual([]);
});
