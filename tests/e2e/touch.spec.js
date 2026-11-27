import { test, expect } from '@playwright/test';

// дотик на телефоні: справжні touch-події через протокол Chromium (у WebKit і Firefox цього немає — фаза 7)
test.use({ hasTouch: true, viewport: { width: 393, height: 852 } });
test.skip(({ browserName }) => browserName !== 'chromium', 'touch-події через CDP — лише в Chromium');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

// центри нижньої й верхньої рисок — там темп 30 і 280
async function scale(page) {
  return page.evaluate(() => {
    const ticks = document.querySelector('.tempo-slider__ticks');
    const centre = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    return { low: centre(ticks.firstElementChild), high: centre(ticks.lastElementChild) };
  });
}

async function touch(page, points) {
  const cdp = await page.context().newCDPSession(page);
  const [first, ...rest] = points;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] });
  for (const point of rest) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('a finger sets the tempo where it touches the scale and drags it, without scrolling the page', async ({ page }) => {
  const slider = page.getByRole('slider');
  // сторінка сама скасовує дотик до слайдера: так iOS не прокручує сторінку замість темпу (Chromium і без цього рухає range)
  await page.evaluate(() => {
    window.__touches = [];
    for (const type of ['touchstart', 'touchmove']) {
      document.addEventListener(type, (e) => window.__touches.push(`${type} ${e.defaultPrevented}`));
    }
  });
  const { low, high } = await scale(page);
  const x = low.x;
  const middle = (low.y + high.y) / 2;

  await touch(page, [{ x, y: middle }]);
  await expect(slider).toHaveValue('155');

  await touch(page, [{ x, y: middle }, { x, y: (middle + high.y) / 2 }, { x, y: high.y - 40 }]);
  await expect(slider).toHaveValue('280'); // палець утік вище шкали — темп на межі

  await touch(page, [{ x, y: low.y }]);
  await expect(slider).toHaveValue('30');
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
  const touches = await page.evaluate(() => window.__touches);
  expect(touches.length).toBeGreaterThan(0);
  expect(touches.filter((t) => t.endsWith('false'))).toEqual([]);
});

test('buttons do not zoom the page on quick taps and show no long-press menu', async ({ page }) => {
  const styles = await page.locator('button').evaluateAll((buttons) =>
    [...new Set(buttons.map((b) => `${getComputedStyle(b).touchAction} ${getComputedStyle(b).userSelect}`))]);
  expect(styles).toEqual(['manipulation none']);
  await expect(page.getByRole('slider')).toHaveCSS('touch-action', 'none');
});

// на телефоні мишки немає: після тапу кнопка не лишається «наведеною»
test.describe('on a touch screen without a mouse', () => {
  test.use({ isMobile: true });

  test('a tapped button does not keep its hover colour', async ({ page }) => {
    expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(false);
    const plus = page.getByRole('button', { name: 'Increase tempo' });
    const before = await plus.evaluate((b) => getComputedStyle(b).backgroundColor);
    await plus.tap();
    await expect(page.getByRole('slider')).toHaveValue('121');
    expect(await plus.evaluate((b) => getComputedStyle(b).backgroundColor)).toBe(before);
  });
});

test('with a mouse, hover still darkens a button', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: false, isMobile: false }); // звичайний компʼютер: мишка є
  await page.goto('/');
  const plus = page.getByRole('button', { name: 'Increase tempo' });
  const before = await plus.evaluate((b) => getComputedStyle(b).backgroundColor);
  await plus.hover();
  await expect.poll(() => plus.evaluate((b) => getComputedStyle(b).backgroundColor)).not.toBe(before);
  await page.close();
});

test('a long press selects no text on buttons, toggles and the tempo name', async ({ page }) => {
  const selectable = await page.evaluate(() =>
    [...document.querySelectorAll('button, .theme-toggle, .accented-toggle, .tempo-slider__name')]
      .filter((el) => getComputedStyle(el).webkitUserSelect !== 'none')
      .map((el) => el.className || el.getAttribute('aria-label')));
  expect(selectable).toEqual([]);
});
