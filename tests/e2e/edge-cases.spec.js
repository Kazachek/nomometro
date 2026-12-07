import { test, expect } from '@playwright/test';

// крайні випадки звуку (фаза 7): межі темпу, швидкі зміни, повторні Play/Pause, повернення у вкладку
const playButton = (page) => page.locator('.play-button');
const slider = (page) => page.getByRole('slider', { name: 'Tempo' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // кожен клік, поставлений у чергу: коли звучить
    window.__clicks = [];
    window.__oscillators = []; // самі кліки — щоб знати, які з них забрали назад (від'єднали) і вже не прозвучать
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      window.__clicks.push(when);
      this.__when = when;
      window.__oscillators.push(this);
      return start.call(this, when);
    };
    // виходи, що зараз підключені до динаміків: два одночасно — це два метрономи, що звучать разом
    window.__live = new Set();
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...rest) {
      if (target instanceof AudioDestinationNode) window.__live.add(this);
      return connect.call(this, target, ...rest);
    };
    const disconnect = AudioNode.prototype.disconnect;
    AudioNode.prototype.disconnect = function (...args) {
      window.__live.delete(this);
      if (this instanceof OscillatorNode) this.__takenBack = true;
      return disconnect.apply(this, args);
    };
    // сам AudioContext сторінки — щоб тест міг «приспати» його, як iPhone, коли сховали вкладку
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(...args) {
        super(...args);
        window.__context = this;
      }
    };
  });
  await page.goto('/');
});

const clicks = (page) => page.evaluate(() => window.__clicks);
const gaps = (times) => times.slice(1).map((t, i) => t - times[i]);
// скільки чекати перших кліків: годинник звуку Firefox під повним прогоном рушав і за 3–5 с. На самі інтервали між
// кліками (вони рахуються за годинником звуку) це не впливає
const AUDIO_START = 10_000;

test('at 30 BPM the clicks are 2 s apart', async ({ page }) => {
  await slider(page).focus();
  await slider(page).press('Home');
  await playButton(page).click();
  // годинник звуку під повним прогоном (п'ять браузерів разом) у Firefox буває, рушає за кілька секунд — чекаємо з запасом
  await expect.poll(async () => (await clicks(page)).length, { timeout: AUDIO_START }).toBeGreaterThanOrEqual(2);
  for (const gap of gaps(await clicks(page))) expect(gap).toBeCloseTo(2, 3);
});

test('at 280 BPM the clicks are 60/280 s apart', async ({ page }) => {
  await slider(page).focus();
  await slider(page).press('End');
  await playButton(page).click();
  // 6 кліків — це лише ~1.3 с, але годинник звуку в Firefox під повним прогоном буває, рушає за кілька секунд
  await expect.poll(async () => (await clicks(page)).length, { timeout: AUDIO_START }).toBeGreaterThanOrEqual(6);
  for (const gap of gaps(await clicks(page))) expect(gap).toBeCloseTo(60 / 280, 3);
});

// швидкі зміни темпу посеред гри: кожен проміжок — проміжок одного з темпів 30–280, а не пачка чи дірка
test('quick tempo changes while playing keep every gap within 30–280 BPM', async ({ page }) => {
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThanOrEqual(1);
  await slider(page).focus();
  for (let i = 0; i < 15; i++) {
    await slider(page).press(i % 2 ? 'End' : 'Home');
    await page.waitForTimeout(60);
  }
  await slider(page).press('End'); // насамкінець — 280
  await page.waitForTimeout(1200);
  const all = gaps(await clicks(page));
  for (const gap of all) {
    expect(gap).toBeGreaterThanOrEqual(60 / 280 - 0.001);
    expect(gap).toBeLessThanOrEqual(2 + 0.001);
  }
  // і після змін — рівно в останній темп
  for (const gap of all.slice(-3)) expect(gap).toBeCloseTo(60 / 280, 3);
});

// Play/Pause раз за разом: щоразу звучить лише один вихід, а після Pause — жодного
test('repeated Play and Pause never leave two metronomes sounding', async ({ page }) => {
  const live = () => page.evaluate(() => window.__live.size);
  for (let i = 0; i < 7; i++) await playButton(page).click(); // непарна кількість — грає
  await expect(playButton(page)).toHaveAccessibleName('Pause');
  expect(await live()).toBe(1);
  await playButton(page).click();
  expect(await live()).toBe(0);
});

// iPhone: сховали вкладку чи заблокували телефон — Safari «перериває» AudioContext. Повернулись, а метроном
// досі грає — будимо звук, і кліки йдуть далі
test('coming back to the tab while playing wakes the sound up', async ({ page }) => {
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => window.__context.suspend()); // так, ніби браузер приспав звук сам
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => page.evaluate(() => window.__context.state)).toBe('running');
  const before = (await clicks(page)).length;
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThan(before);
  await expect(playButton(page)).toHaveAccessibleName('Pause');
});

// а якщо браузер звуку не віддав (у Safari буває: годинник стоїть, хоч resume() і пройшов) — чесно показуємо Play,
// щоб один тап запустив усе знову, а не кнопку «Pause» над тишею
test('if the sound does not come back, the button honestly shows Play', async ({ page }) => {
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThanOrEqual(1);
  await page.evaluate(async () => {
    await window.__context.suspend();
    window.__context.resume = async () => {}; // звук не повертається
  });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(playButton(page)).toHaveAccessibleName('Play', { timeout: 3000 });
});

// сторінку сховано (телефон заблоковано): браузер пригальмовує таймери, тож кліки стоять у черзі на секунди наперед.
// Повернулись — зайве забирають, і новий темп звучить одразу, без двох темпів упереміш
test('while hidden the clicks are queued seconds ahead; back on the page a new tempo applies at once', async ({ page }) => {
  const setVisibility = (state) => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThanOrEqual(1);

  await setVisibility('hidden');
  const ahead = await page.evaluate(() => Math.max(...window.__clicks) - window.__context.currentTime);
  expect(ahead).toBeGreaterThan(5);

  await setVisibility('visible');
  const back = await page.evaluate(() => window.__context.currentTime);
  await slider(page).focus();
  await slider(page).press('End'); // 280
  await page.waitForTimeout(1500);

  const audible = await page.evaluate(() => window.__oscillators.filter((o) => !o.__takenBack).map((o) => o.__when).sort((a, b) => a - b));
  // з черги не лишилось кліків старого темпу далі, ніж на крок наперед
  const after = audible.filter((t) => t > back + 0.6);
  expect(after.length).toBeGreaterThanOrEqual(3);
  for (const gap of gaps(after)) expect(gap).toBeCloseTo(60 / 280, 3);
  // і жодних двох кліків ближче, ніж дозволяє 280
  for (const gap of gaps(audible)) expect(gap).toBeGreaterThanOrEqual(60 / 280 - 0.001);
});

// iOS і Android не малюють сіру плямку поверх тапнутого (вона накривала б і невидиму зону дотику)
test('no grey tap highlight on phones', async ({ page }) => {
  const colour = await page.locator('.accented-toggle').evaluate((el) => getComputedStyle(el).webkitTapHighlightColor);
  test.skip(colour === undefined, 'Firefox такої плямки не малює');
  expect(colour).toBe('rgba(0, 0, 0, 0)');
});
