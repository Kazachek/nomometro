import { test, expect } from '@playwright/test';

// у HTML лежить те, що видно до запуску JS (щоб не блимало порожнім), а JS малює те саме ще раз.
// Якщо хтось змінить одне й забуде інше — цей тест упаде
const visibleState = (page) => page.evaluate(() => ({
  figure: document.querySelector('.bpm-number .big-number__figure').textContent.trim(),
  term: document.querySelector('.tempo-slider__term').textContent.trim(),
  tempo: document.querySelector('.tempo-slider input').value,
  signature: document.querySelector('.time-sig__options').value,
  accent: document.querySelector('.accented-toggle__input').checked,
  markers: document.querySelectorAll('.sidebar .marker').length,
  accented: [...document.querySelectorAll('.sidebar .marker__thumb')].map((t) => t.classList.contains('marker__thumb--accented')),
  // червона лінія темпу — там, де темп з розмітки, а не по центру шкали (Firefox малює ще до script.js)
  line: Math.round(document.querySelector('.tempo-slider__thumb').getBoundingClientRect().top),
}));

test('the page looks the same before and after script.js runs', async ({ page, context }) => {
  const withJs = await context.newPage();
  await withJs.goto('/');
  const rendered = await visibleState(withJs);

  await page.route('**/script.js', (route) => route.abort());
  await page.goto('/');
  expect(await visibleState(page)).toEqual(rendered);
});
