import { test, expect } from '@playwright/test';

const term = (page) => page.locator('.tempo-slider__term');

const centreY = async (locator) => {
  const box = await locator.boundingBox();
  return box.y + box.height / 2;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

// на телефоні назви темпу немає (рішення Kyrylo), тож і тягати за неї нічого
test.skip(({ isMobile }) => isMobile, 'на телефоні назву темпу сховано');

test('the tempo name follows the slider', async ({ page }) => {
  const slider = page.getByRole('slider');
  await expect(term(page)).toHaveText('Allegro');

  await slider.focus();
  await page.keyboard.press('Home');
  await expect(term(page)).toHaveText('Largo');

  await page.keyboard.press('End');
  await expect(term(page)).toHaveText('Prestissimo');

  await slider.fill('160');
  await expect(term(page)).toHaveText('Vivace');
});

test('the tempo name sits at the height of the line', async ({ page }) => {
  const slider = page.getByRole('slider');

  for (const value of ['30', '160', '280']) {
    await slider.fill(value);
    const gap = Math.abs((await centreY(term(page))) - (await centreY(page.locator('.tempo-slider__thumb'))));
    expect(gap, `at ${value}`).toBeLessThanOrEqual(1);
  }
});

// системну підказку малює браузер, тож перевіряємо її текст у title
test('the name explains itself in a system tooltip', async ({ page }) => {
  await expect(term(page)).toHaveAttribute('title', 'Fast, lively');

  await page.getByRole('slider').fill('160');
  await expect(term(page)).toHaveAttribute('title', 'Very fast and vibrant');
});

test('the name does not cover the slider', async ({ page }) => {
  const range = await page.getByRole('slider').boundingBox();
  const name = await term(page).boundingBox();
  expect(name.x).toBeGreaterThanOrEqual(range.x + range.width);
});

// назва — друга ручка слайдера: тягнеш її, і темп іде, як від лінії
const centre = async (locator) => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('the name can be dragged like the slider, without a jump on grab', async ({ page }) => {
  const slider = page.getByRole('slider');
  const { x, y } = await centre(term(page));

  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(slider).toHaveValue('120'); // схопили — темп не стрибнув

  await page.mouse.move(x, y - 60, { steps: 5 });
  const raised = Number(await slider.inputValue());
  expect(raised).toBeGreaterThan(120);
  // назва їде разом із лінією й лишається під вказівником
  expect(Math.abs((await centreY(term(page))) - (y - 60))).toBeLessThanOrEqual(2);

  await page.mouse.move(x + 200, y + 120, { steps: 5 }); // вказівник утік з назви — тягання триває
  expect(Number(await slider.inputValue())).toBeLessThan(120);
  await page.mouse.up();

  const released = await slider.inputValue();
  await page.mouse.move(x, y - 100);
  await expect(slider).toHaveValue(released); // відпустили — далі рух мишки темп не міняє
  await expect(slider).toBeFocused(); // далі можна стрілками, як після тягання лінії
  // але без рамки фокусу: тягали мишкою, а не клавіатурою
  expect(await slider.evaluate((el) => el.matches(':focus-visible'))).toBe(false);
});

test('dragging the name past the ends stops at 30 and 280', async ({ page }) => {
  const slider = page.getByRole('slider');
  const { x, y } = await centre(term(page));
  await page.mouse.move(x, y);
  await page.mouse.down();
  // до самих країв вікна: шкала коротша, тож обидва рази — далі за її кінці (за вікно Firefox у тесті подій не шле)
  const { height } = page.viewportSize();
  await page.mouse.move(x, 0, { steps: 5 });
  await expect(slider).toHaveValue('280');
  await page.mouse.move(x, height - 1, { steps: 5 });
  await expect(slider).toHaveValue('30');
  await page.mouse.up();
});

test('the name shows a pointer cursor, like the slider', async ({ page }) => {
  await expect(page.locator('.tempo-slider__name')).toHaveCSS('cursor', 'pointer');
});

// вузьке десктопне вікно з відкритою інфо-панеллю: найдовша назва темпу налазила на панель — тоді її ховаємо
test('with the info panel open in a narrow window the tempo name hides instead of running into the panel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоні назви темпу немає');
  const slider = page.getByRole('slider', { name: 'Tempo' });
  await slider.focus();
  await slider.press('End'); // 280 — Prestissimo, найдовша назва
  const name = page.locator('.tempo-slider__name');
  await page.locator('.info-button button').click();
  for (const width of [737, 800, 900, 976]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(name, `${width}px`).toBeHidden();
  }
  for (const width of [977, 1100, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(name, `${width}px`).toBeVisible();
    const [right, panelLeft] = await page.evaluate(() => [
      document.querySelector('.tempo-slider__term').getBoundingClientRect().right,
      document.querySelector('.info-panel').getBoundingClientRect().left,
    ]);
    expect(right, `${width}px`).toBeLessThan(panelLeft - 8);
  }
  // панель закрили — назва знову на місці й у вузькому вікні
  await page.setViewportSize({ width: 800, height: 800 });
  await page.locator('.info-button button').click();
  await expect(name).toBeVisible();
});
