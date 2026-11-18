import { test, expect } from '@playwright/test';

// dev-сервер спільний для всіх тестів: один кривий запит не має його валити
test('a malformed URL gets 400 and the server keeps running', async ({ request }) => {
  const bad = await request.get('/%E0%A4%A');
  expect(bad.status()).toBe(400);

  const page = await request.get('/');
  expect(page.status()).toBe(200);
});

test('hidden files are not served', async ({ request }) => {
  expect((await request.get('/.git/config')).status()).toBe(404);
});
