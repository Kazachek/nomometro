import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

for (const theme of ['day', 'night']) {
  test(`the checkmark takes the panel text colour, ${theme}`, async ({ page }) => {
    test.skip(!(await page.evaluate(() => CSS.supports('appearance', 'base-select'))), 'без base-select список малює сам браузер (Firefox)');
    await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, theme);
    const [mark, text] = await page.evaluate(() => {
      const option = document.querySelector('.time-sig__options option:checked');
      const mark = getComputedStyle(option, '::checkmark');
      return [{ fill: mark.backgroundColor, mask: mark.maskImage }, getComputedStyle(option).color];
    });
    expect(mark.mask).toContain('Checkmark-icon.svg');
    expect(mark.fill).toBe(text);
  });

  test(`the chevron has the surface colour, ${theme}`, async ({ page }) => {
    const [fill, surface] = await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
      const probe = document.createElement('i');
      probe.style.color = 'var(--color-surface)';
      document.body.append(probe);
      const surface = getComputedStyle(probe).color;
      probe.remove();
      return [getComputedStyle(document.querySelector('.time-sig__chevron path')).fill, surface];
    }, theme);
    expect(fill).toBe(surface);
  });
}

// без base-select (Safari, Firefox) браузер показує з select лише option, тож шеврон мусить лежати поза ним
test('the chevron sits outside the select and lets clicks through to it', async ({ page }) => {
  await expect(page.locator('.time-sig__options svg')).toHaveCount(0);

  const box = await page.locator('.time-sig__chevron').boundingBox();
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('select')?.className,
    [box.x + box.width / 2, box.y + box.height / 2]);
  expect(hit).toBe('time-sig__options');
});

test('the chevron sits inside the pill, at its right edge', async ({ page }) => {
  const [pill, chevron] = await page.evaluate(() => {
    // видима пігулка — select без прозорої рамки навколо (зона дотику, style.css)
    const select = document.querySelector('.time-sig__options');
    const box = select.getBoundingClientRect();
    const frame = parseFloat(getComputedStyle(select).borderTopWidth);
    const pill = { top: box.top + frame, bottom: box.bottom - frame, right: box.right - frame };
    return [pill, document.querySelector('.time-sig__chevron').getBoundingClientRect().toJSON()];
  });
  expect(pill.right - chevron.right).toBeCloseTo(6, 0);
  expect(Math.abs((pill.top + pill.bottom) / 2 - (chevron.top + chevron.bottom) / 2)).toBeLessThanOrEqual(0.5);
});

test('the chevron turns up while the list is open', async ({ page }) => {
  test.skip(!(await page.evaluate(() => CSS.supports('appearance', 'base-select'))), 'без base-select список малює сам браузер (Firefox)');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rotate = () => page.locator('.time-sig__chevron path').evaluate((path) => getComputedStyle(path).rotate);

  expect(await rotate()).toBe('none');
  await page.getByRole('combobox', { name: 'Time signature' }).click();
  expect(await rotate()).toBe('180deg');
  await page.keyboard.press('Escape');
  expect(await rotate()).toBe('none');
});
