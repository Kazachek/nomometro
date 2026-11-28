import { test, expect } from '@playwright/test';

// зони дотику: у все, у що влучають пальцем, тап влучає в колі діаметром щонайменше 44 навколо центру (як радить Apple;
// коло, бо палець круглий, а заокруглені кути кнопок 48×48 тапів не ловлять), навіть коли на вигляд елемент менший. І влучає саме в нього — не в сусіда. У всіх п'яти браузерах, на телефоні й десктопі
const TARGET = 44;

const controls = [
  ['Day/Night', '.theme-toggle'],
  ['time signature', '.time-sig__options'],
  ['Accented', '.accented-toggle'],
  ['Play', '.play-button'],
  ['−', '[data-tempo-step="-1"]'],
  ['+', '[data-tempo-step="1"]'],
  ['Tap', '.tap-button'],
  ['i', '.info-button button'],
];

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

for (const [name, selector] of controls) {
  test(`a tap anywhere within 44 across ${name} lands on it`, async ({ page }) => {
    const misses = await page.evaluate(({ selector, half }) => {
      const control = document.querySelector(selector);
      const box = control.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      // вісім точок по колу (на пів точки всередині, щоб не влучати в саму межу) і центр
      const radius = half - 0.5;
      const points = [...Array.from({ length: 8 }, (_, i) => i * Math.PI / 4)
        .map((angle) => [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius]), [x, y]];
      return points
        .filter(([px, py]) => !control.contains(document.elementFromPoint(px, py)))
        .map(([px, py]) => {
          const hit = document.elementFromPoint(px, py);
          return `${Math.round(px)},${Math.round(py)} → ${hit ? hit.tagName.toLowerCase() + '.' + hit.className : 'nothing'}`;
        });
    }, { selector, half: TARGET / 2 });
    expect(misses).toEqual([]);
  });
}

// на вигляд — як було: зона невидима
test('the pill still looks 2rem tall and the toggles keep their size', async ({ page }) => {
  const pill = await page.evaluate(() => {
    const select = document.querySelector('.time-sig__options');
    const drawn = CSS.supports('appearance', 'base-select') ? select.querySelector('button') : select;
    const s = getComputedStyle(drawn);
    // без base-select тло малюється лише під прозорою рамкою: видима висота — висота без рамки
    const frame = drawn === select ? parseFloat(s.borderTopWidth) * 2 : 0;
    return drawn.getBoundingClientRect().height - frame;
  });
  expect(pill).toBe(32);
  expect((await page.locator('.accented-toggle__track').boundingBox()).height).toBe(16);
  expect((await page.locator('.info-button button').boundingBox()).width).toBe(32);
});
