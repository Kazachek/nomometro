import { test, expect } from '@playwright/test';

// рух випадайки розміру такту (варіант «пружина», рішення Kyrylo): пігулка під пальцем стискається, як кнопка, а список
// від цього не хитається; список виїжджає знизу з відскоком, пункти — сходинками; нове значення вискакує пружиною
const select = (page) => page.locator('.time-sig__options');
const hasBaseSelect = (page) => page.evaluate(() => CSS.supports('appearance', 'base-select'));
const scaleOf = (locator) => locator.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
const picker = (page) => select(page).evaluate((el) => {
  const s = getComputedStyle(el, '::picker(select)');
  return { translate: s.translate, opacity: s.opacity, duration: s.transitionDuration, timing: s.transitionTimingFunction };
});

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
});

test('a pressed pill sinks to 90%, but the element the list hangs on stays put', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоні натиск пігулки відкриває список одразу, без утримання мишкою');
  const box = await select(page).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  if (await hasBaseSelect(page)) {
    await expect.poll(() => scaleOf(select(page).locator('button'))).toBeCloseTo(0.9, 2);
    expect(await scaleOf(select(page))).toBe(1); // до select прив'язаний список — його не стискаємо
  } else {
    await expect.poll(() => scaleOf(select(page))).toBeCloseTo(0.9, 2);
  }
  await expect.poll(() => scaleOf(page.locator('.time-sig__chevron'))).toBeCloseTo(0.9, 2);
  await page.mouse.up();
  await page.keyboard.press('Escape');
});

test('the list rises from just above the pill with a spring, items one after another', async ({ page }) => {
  test.skip(!(await hasBaseSelect(page)), 'без base-select список малює сам браузер (Firefox)');
  const closed = await picker(page);
  expect(closed.translate).toBe('0px 8px'); // 0.5rem нижче: низ стартує рівно над пігулкою
  await select(page).click();
  await expect.poll(async () => (await picker(page)).translate).toMatch(/^(0px|none|0px 0px)$/);
  const open = await picker(page);
  expect(open.timing).toContain('linear('); // пружина
  const items = await page.evaluate(() => [...document.querySelectorAll('.time-sig__options--inside')].map((item) => {
    const s = getComputedStyle(item);
    return { name: s.animationName, delay: s.animationDelay };
  }));
  expect(items.every((item) => item.name === 'item-rise')).toBe(true);
  // від пігулки вгору: нижній пункт — одразу, верхній — останнім, крок 15 мс
  expect(items.at(-1).delay).toBe('0s');
  expect(items[0].delay).toBe('0.135s');
});

test('a picked value springs into the pill', async ({ page }) => {
  test.skip(!(await hasBaseSelect(page)), 'без base-select значення в пігулці малює сам браузер (Firefox)');
  await select(page).click();
  await page.getByRole('option', { name: '6/8' }).click();
  const value = page.locator('selectedcontent');
  await expect(value).toHaveClass(/is-new/);
  expect(await value.evaluate((el) => getComputedStyle(el).animationName)).toBe('value-pop');
  await expect(select(page)).toHaveValue('6/8');
});

test('with reduced motion the list just appears', async ({ page }) => {
  test.skip(!(await hasBaseSelect(page)), 'без base-select список малює сам браузер (Firefox)');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await select(page).click();
  expect((await picker(page)).duration.split(', ').every((d) => d === '0s')).toBe(true);
  const names = await page.evaluate(() => [...document.querySelectorAll('.time-sig__options--inside')].map((i) => getComputedStyle(i).animationName));
  expect(names.every((name) => name === 'none')).toBe(true);
});

// хрестик, поки інфо-панель відкрита, — інвертована кнопка; під мишкою тло на крок світліше, як у Play, що грає
for (const theme of ['day', 'night']) {
  test(`the close button lightens on hover, ${theme}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'на телефоні ховеру немає');
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    const close = page.getByRole('button', { name: 'About Nomometro' });
    await close.click();
    await page.mouse.move(0, 0);
    await page.waitForFunction(() => document.getAnimations().length === 0);
    const colour = () => close.evaluate((el) => getComputedStyle(el).backgroundColor);
    const [text, hover] = await close.evaluate((el) => ['--color-text', '--color-text-hover'].map((role) => {
      const probe = document.createElement('span');
      probe.style.color = `var(${role})`;
      el.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    }));
    expect(await colour()).toBe(text);
    await close.hover();
    await expect.poll(colour).toBe(hover);
  });
}
