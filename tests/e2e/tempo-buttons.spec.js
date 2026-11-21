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
