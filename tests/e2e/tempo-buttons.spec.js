import { test, expect } from '@playwright/test';

const minus = (page) => page.getByRole('button', { name: 'Decrease tempo' });
const plus = (page) => page.getByRole('button', { name: 'Increase tempo' });
const figure = (page) => page.locator('.bpm-number .big-number__figure');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the buttons change the tempo by 1 and redraw everything', async ({ page }) => {
  const slider = page.getByRole('slider');
  const thumbBefore = (await page.locator('.tempo-slider__thumb').boundingBox()).y;

  await plus(page).click();
  await expect(slider).toHaveValue('121');
  await expect(figure(page)).toHaveText('121');
  expect((await page.locator('.tempo-slider__thumb').boundingBox()).y).toBeLessThan(thumbBefore);

  await minus(page).click();
  await minus(page).click();
  await expect(slider).toHaveValue('119');
  await expect(figure(page)).toHaveText('119');
  await expect(page.locator('.tempo-slider__term')).toHaveText('Allegretto');
});

test('the tempo stays within 30–280', async ({ page }) => {
  const slider = page.getByRole('slider');

  // на межі кнопка неактивна; force — щоб клікнути, як людина, і переконатись, що нічого не зміниться
  await slider.fill('280');
  await plus(page).click({ force: true });
  await expect(slider).toHaveValue('280');
  await expect(figure(page)).toHaveText('280');

  await slider.fill('30');
  await minus(page).click({ force: true });
  await expect(slider).toHaveValue('30');
  await expect(figure(page)).toHaveText('30');
});

test('the buttons work from the keyboard', async ({ page }) => {
  await plus(page).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(figure(page)).toHaveText('122');

  await minus(page).focus();
  await page.keyboard.press('Enter');
  await expect(figure(page)).toHaveText('121');
});

test('at the bounds the matching button turns inactive', async ({ page }) => {
  const slider = page.getByRole('slider');
  await expect(minus(page)).toHaveAttribute('aria-disabled', 'false');
  await expect(plus(page)).toHaveAttribute('aria-disabled', 'false');

  await slider.fill('30');
  await expect(minus(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(plus(page)).toHaveAttribute('aria-disabled', 'false');

  await slider.fill('280');
  await expect(plus(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(minus(page)).toHaveAttribute('aria-disabled', 'false');

  await minus(page).click();
  await expect(plus(page)).toHaveAttribute('aria-disabled', 'false');
});

test('an inactive button looks muted and keeps focus', async ({ page }) => {
  await page.getByRole('slider').fill('279');
  await plus(page).focus();
  await page.keyboard.press('Enter');

  await expect(figure(page)).toHaveText('280');
  await expect(plus(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(plus(page)).toBeFocused();

  // ще одне натискання нічого не міняє, а колір іконки — приглушений
  await page.keyboard.press('Enter');
  await expect(figure(page)).toHaveText('280');
  await page.waitForFunction(() => document.getAnimations().length === 0); // колір іконки перетікає — читаємо, коли доперетікав
  const [button, muted] = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-text-muted)';
    document.body.append(probe);
    const result = [getComputedStyle(document.querySelector('[aria-label="Increase tempo"]')).color, getComputedStyle(probe).color];
    probe.remove();
    return result;
  });
  expect(button).toBe(muted);
});

test('an inactive button: dark 50 background and dark 200 icon by day, light 50 and light 200 at night, hover or not', async ({ page }) => {
  for (const [scheme, background, icon] of [
    ['light', 'rgba(38, 38, 38, 0.05)', 'rgba(38, 38, 38, 0.2)'],
    ['dark', 'rgba(242, 238, 230, 0.05)', 'rgba(242, 238, 230, 0.4)'],
  ]) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await page.getByRole('slider').fill('280');
    const look = () => plus(page).evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.backgroundColor, s.color];
    });

    await expect.poll(look, { message: `${scheme}, at rest` }).toEqual([background, icon]);
    await plus(page).hover({ force: true });
    await expect.poll(look, { message: `${scheme}, hovered` }).toEqual([background, icon]);
  }
});

// затискання: поки тримають, темп іде сам; відпустили — стоїть, і зайвого кроку від відпускання немає
test('holding + keeps raising the tempo until released', async ({ page }) => {
  const slider = page.getByRole('slider');
  await plus(page).hover();
  await page.mouse.down();
  await page.waitForTimeout(1000); // перший повтор через 0.4 с, далі кожні 0.15 с
  // відпускаємо одразу після чергового кроку: до наступного ще 0.15 с, тож усе, що додасться, — від самого відпускання
  const before = await slider.inputValue();
  await page.waitForFunction((v) => document.querySelector('.tempo-slider input').value !== v, before);
  const held = Number(await slider.inputValue());
  await page.mouse.up();
  expect(held).toBeGreaterThanOrEqual(122);
  await page.waitForTimeout(400);
  await expect(slider).toHaveValue(String(held)); // відпустили — темп стоїть
  await expect(page.locator('.tempo-announcer')).toHaveText(`${held} beats per minute, ${held >= 156 ? 'Vivace' : 'Allegro'}`);
});

// «−» і «+» двома пальцями: відпустили обидва — темп стоїть, а не повзе далі сам
test('holding − and + at once stops once both are released', async ({ page }) => {
  const slider = page.getByRole('slider');
  await minus(page).dispatchEvent('pointerdown', { button: 0, pointerId: 1, isPrimary: true });
  await plus(page).dispatchEvent('pointerdown', { button: 0, pointerId: 2, isPrimary: false });
  await page.waitForTimeout(800);
  await plus(page).dispatchEvent('pointerup', { button: 0, pointerId: 2 });
  await minus(page).dispatchEvent('pointerup', { button: 0, pointerId: 1 });
  const released = await slider.inputValue();
  await page.waitForTimeout(800);
  await expect(slider).toHaveValue(released);
});

test('a short press is still exactly one step', async ({ page }) => {
  await plus(page).click();
  await page.waitForTimeout(600);
  await expect(page.getByRole('slider')).toHaveValue('121');
});

test('holding − stops at 30', async ({ page }) => {
  const slider = page.getByRole('slider');
  await slider.focus();
  await slider.press('Home');
  await slider.press('ArrowUp');
  await slider.press('ArrowUp'); // 32
  await minus(page).hover();
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await expect(slider).toHaveValue('30');
  await expect(minus(page)).toHaveAttribute('aria-disabled', 'true');
});
