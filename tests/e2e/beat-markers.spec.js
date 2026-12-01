import { test, expect } from '@playwright/test';

const playButton = (page) => page.locator('.play-button');
const thumbs = (page) => page.locator('.sidebar .marker__thumb');
const active = (page) => page.locator('.sidebar .marker__thumb--active');

// дочекатись, поки маркер i засвітиться, і в ту ж мить прочитати вигляд усіх маркерів. Доля світиться лише
// 0.5 с із 2 с такту, а звичайне очікування перевіряє дедалі рідше — під навантаженням (п'ять браузерів разом)
// воно цю мить пропускає, а наступний крок тесту читав би вже іншу долю
const whenLit = (page, i) => page.evaluate((index) => new Promise((resolve) => {
  const thumbs = () => [...document.querySelectorAll('.sidebar .marker__thumb')];
  const read = () => thumbs().map((t) => {
    const s = getComputedStyle(t);
    return { size: s.width, colour: s.backgroundColor };
  });
  const lit = () => thumbs()[index]?.classList.contains('marker__thumb--active');
  if (lit()) return resolve(read());
  // стежимо за всім сайдбаром: маркери перемальовуються (новий розмір такту, Accented), і старий вузол зникає
  new MutationObserver((_, observer) => {
    if (!lit()) return;
    observer.disconnect();
    resolve(read());
  }).observe(document.querySelector('.sidebar'), { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
}), i);

// записуємо, який маркер підсвічувався, щоразу коли підсвітка переходить
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__lit = [];
    addEventListener('DOMContentLoaded', () => {
      new MutationObserver(() => {
        const all = [...document.querySelectorAll('.sidebar .marker__thumb')];
        const index = all.findIndex((t) => t.classList.contains('marker__thumb--active'));
        if (index !== -1 && window.__lit.at(-1) !== index) window.__lit.push(index);
      }).observe(document.querySelector('.sidebar'), { subtree: true, attributes: true, attributeFilter: ['class'] });
    });
  });
  await page.goto('/');
});

test('no marker is lit until Play', async ({ page }) => {
  await expect(active(page)).toHaveCount(0);
});

test('markers light up one by one in time and start over each bar', async ({ page }) => {
  const slider = page.getByRole('slider');
  await slider.focus();
  await slider.press('End'); // 280 BPM, щоб такт пройшов швидко
  await playButton(page).click();
  await expect.poll(() => page.evaluate(() => window.__lit.length), { timeout: 4000 }).toBeGreaterThanOrEqual(6);
  expect((await page.evaluate(() => window.__lit)).slice(0, 6)).toEqual([0, 1, 2, 3, 0, 1]);
  await expect(active(page)).toHaveCount(1); // завжди лише один
});

test('when stopped every marker is quiet; the accented one is only bigger', async ({ page }) => {
  const look = (i) => thumbs(page).nth(i).evaluate((t) => {
    const s = getComputedStyle(t);
    return { size: s.width, colour: s.backgroundColor };
  });
  const [accented, quiet] = [await look(0), await look(1)];
  expect(accented.size).toBe('12px');
  expect(quiet.size).toBe('8px');
  expect(accented.colour).toBe(quiet.colour);
});

test('the lit marker turns text-coloured and keeps its size; the accented one stays bigger', async ({ page }) => {
  await playButton(page).click();
  const [accented, lit, quiet] = await whenLit(page, 1);
  const text = await page.evaluate(() => getComputedStyle(document.body).color);
  expect(lit).toEqual({ size: '8px', colour: text });
  expect(quiet.size).toBe('8px');
  expect(quiet.colour).not.toBe(text);
  expect(accented).toEqual({ size: '12px', colour: quiet.colour }); // поки не звучить, акцентний лише більший

  // і коли звучить — той самий розмір
  const [litFirst] = await whenLit(page, 0);
  expect(litFirst).toEqual({ size: '12px', colour: text });
});

test('without Accented the first marker lights up small, like the rest', async ({ page }) => {
  await page.locator('.accented-toggle').click(); // як людина — по підпису: прихований чекбокс WebKit і Firefox не клацають
  await playButton(page).click();
  const [first] = await whenLit(page, 0);
  expect(first.size).toBe('8px');
});

test('Pause switches the light off', async ({ page }) => {
  await playButton(page).click();
  await expect(active(page)).toHaveCount(1, { timeout: 3000 });
  await playButton(page).click();
  await expect(active(page)).toHaveCount(0);
});

test('toggling Accented while playing keeps the beat lit', async ({ page }) => {
  await playButton(page).click();
  await expect(active(page)).toHaveCount(1, { timeout: 3000 });
  // маркери перемальовуються — підсвітка не мусить зникати до наступної долі
  const litAfterRedraw = await page.evaluate(() => {
    document.querySelector('.accented-toggle__input').click();
    return document.querySelectorAll('.sidebar .marker__thumb--active').length;
  });
  expect(litAfterRedraw).toBe(1);
});

// новий розмір такту звучить з наступного такту — і маркери міняються тоді ж, а не посеред такту,
// де долі, яких уже немає на сайдбарі, звучали б без підсвітки
test('a new time signature redraws the markers when its first bar starts', async ({ page }) => {
  await playButton(page).click();
  await whenLit(page, 1);
  await page.evaluate(() => {
    window.__lit = [];
    const select = document.querySelector('.time-sig__options');
    select.value = '2/4';
    select.dispatchEvent(new Event('change'));
  });
  await expect(thumbs(page)).toHaveCount(4); // такт на 4 ще звучить
  await expect(thumbs(page)).toHaveCount(2, { timeout: 3000 });
  // перемалювали — доля 1 світиться далі; долі 2 і 3 старого такту світились, потім новий такт почався з першої
  expect((await page.evaluate(() => window.__lit)).slice(0, 4)).toEqual([1, 2, 3, 0]);
});

test('when stopped, a new time signature redraws the markers at once', async ({ page }) => {
  await page.locator('.time-sig__options').selectOption('6/8');
  await expect(thumbs(page)).toHaveCount(6);
});

// удар у долю: маркер загоряється одразу й на мить більшає в 1.5 раза (акцентний теж — він і так більший) і осідає за 0.2s
const popOf = (page, i) => page.evaluate((index) => new Promise((resolve) => {
  const thumb = () => document.querySelectorAll('.sidebar .marker__thumb')[index];
  const read = () => {
    const animation = thumb().getAnimations().find((a) => a.animationName?.startsWith('marker-pop'));
    const from = animation?.effect.getKeyframes()[0];
    resolve({ name: animation?.animationName ?? null, from: from?.scale ?? null, duration: animation?.effect.getTiming().duration ?? null });
  };
  new MutationObserver((_, observer) => {
    if (!thumb()?.classList.contains('marker__thumb--active')) return;
    observer.disconnect();
    read();
  }).observe(document.querySelector('.sidebar'), { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
}), i);

test('each beat pops its marker ×1.5, the accented one too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await playButton(page).click();
  expect(await popOf(page, 1)).toEqual({ name: 'marker-pop', from: '1.5', duration: 200 });
  expect(await popOf(page, 0)).toEqual({ name: 'marker-pop', from: '1.5', duration: 200 });
});

test('with reduced motion the marker just lights up', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await playButton(page).click();
  expect((await popOf(page, 1)).name).toBeNull();
});
