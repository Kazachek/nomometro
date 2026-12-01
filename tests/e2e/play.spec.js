import { test, expect } from '@playwright/test';

const playButton = (page) => page.locator('.play-button');

// записуємо кожен клік, який сторінка ставить у чергу: коли він звучить і якої висоти
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__clicks = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      window.__clicks.push({ when, frequency: this.frequency.value });
      return start.call(this, when);
    };
  });
  await page.goto('/');
});

const clicks = (page) => page.evaluate(() => window.__clicks);

// іконку видно: не прихована й не прозора (прихована перетікає в прозорість — фідбек кнопок)
const shown = (locator) => locator.evaluate((el) => {
  const s = getComputedStyle(el);
  return s.display !== 'none' && s.opacity === '1';
});

// кольори й іконки перетікають (фідбек кнопок) — читаємо, коли всі переходи на сторінці скінчились
const settled = (page) => page.waitForFunction(() => document.getAnimations().length === 0);


test('Play and Pause swap the button name and icon', async ({ page }) => {
  const play = playButton(page).locator('.play-button__icon--play');
  const pause = playButton(page).locator('.play-button__icon--pause');
  await expect(playButton(page)).toHaveAccessibleName('Play');
  await expect(playButton(page)).not.toHaveAttribute('aria-pressed');
  expect(await shown(play)).toBe(true);
  expect(await shown(pause)).toBe(false);

  await playButton(page).click();
  await expect(playButton(page)).toHaveAccessibleName('Pause');
  await expect.poll(() => shown(play)).toBe(false);
  await expect.poll(() => shown(pause)).toBe(true);

  await playButton(page).click();
  await expect(playButton(page)).toHaveAccessibleName('Play');
  await expect.poll(() => shown(play)).toBe(true);
});

test('nothing sounds until Play', async ({ page }) => {
  await page.waitForTimeout(300);
  expect(await clicks(page)).toHaveLength(0);
});

test('Play clicks at the tempo with the accent on the first beat', async ({ page }) => {
  // 120 BPM за замовчуванням: клік кожні 0.5 с, 4/4 з акцентом
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length, { timeout: 4000 }).toBeGreaterThanOrEqual(5);

  const played = (await clicks(page)).slice(0, 5);
  const gaps = played.slice(1).map((c, i) => c.when - played[i].when);
  for (const gap of gaps) expect(gap).toBeCloseTo(0.5, 3);

  const [first, ...rest] = played;
  expect(rest.slice(0, 3).every((c) => c.frequency < first.frequency)).toBe(true);
  expect(played[4].frequency).toBe(first.frequency); // новий такт — знову акцент
});

test('without Accented every beat sounds the same', async ({ page }) => {
  await page.locator('.accented-toggle').click(); // як людина — по підпису: прихований чекбокс WebKit і Firefox не клацають
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThanOrEqual(3);
  const frequencies = new Set((await clicks(page)).map((c) => c.frequency));
  expect(frequencies.size).toBe(1);
});

test('Pause stops the clicks', async ({ page }) => {
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length).toBeGreaterThanOrEqual(1);
  await playButton(page).click();
  const after = (await clicks(page)).length;
  await page.waitForTimeout(800);
  expect(await clicks(page)).toHaveLength(after);
});

test('a new tempo is picked up while playing', async ({ page }) => {
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length).toBeGreaterThanOrEqual(2);
  const slider = page.getByRole('slider');
  await slider.focus();
  await slider.press('End'); // 280 BPM
  const from = (await clicks(page)).length;
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThanOrEqual(from + 4);
  const recent = (await clicks(page)).slice(-3);
  expect(recent[2].when - recent[1].when).toBeCloseTo(60 / 280, 3);
});

// на паузі звук приспано цілком, а Play знову будить його — і кліки йдуть далі
test('Pause puts the audio to sleep and Play wakes it up', async ({ page }) => {
  const state = () => page.evaluate(() => window.__audio?.state);
  await page.evaluate(() => {
    const create = AudioContext.prototype.createGain;
    AudioContext.prototype.createGain = function () { window.__audio = this; return create.call(this); };
  });
  await playButton(page).click();
  await expect.poll(state).toBe('running');

  await playButton(page).click();
  await expect.poll(state).toBe('suspended');

  const before = (await clicks(page)).length;
  await playButton(page).click();
  await expect.poll(state).toBe('running');
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThan(before);
});

// iPhone: у беззвучному режимі метроном чутно, бо звук сторінки — у режимі 'playback' (Chromium цього API не має,
// тож підставляємо його самі й дивимось, що сторінка ставить режим ще до першого кліку)
test('Play switches the audio session to playback where the browser has one', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.audioSession = { type: 'auto' };
    const create = window.AudioContext;
    window.AudioContext = function (...args) {
      window.__sessionAtStart = navigator.audioSession.type;
      return new create(...args);
    };
  });
  await page.goto('/');
  await playButton(page).click();
  await expect.poll(() => page.evaluate(() => window.__sessionAtStart)).toBe('playback');
});

// екран не гасне, поки грає: блок на Play, знято на Pause, знову — коли вкладка повертається (браузер його знімає сам)
test('the screen stays awake while playing and may sleep after Pause', async ({ page }) => {
  await page.addInitScript(() => {
    window.__wake = [];
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        request: async (type) => {
          window.__wake.push(`request ${type}`);
          return { release: async () => { window.__wake.push('release'); } };
        },
      },
    });
  });
  await page.goto('/');
  const log = () => page.evaluate(() => window.__wake);

  await playButton(page).click();
  await expect.poll(log).toEqual(['request screen']);

  // вкладку сховали й повернули, поки метроном грає
  // (подія тут несправжня, тож браузер старого блоку не зняв — сторінка знімає його сама, отримавши новий)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(log).toEqual(['request screen', 'request screen', 'release']);

  await playButton(page).click();
  await expect.poll(log).toEqual(['request screen', 'request screen', 'release', 'release']);

  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // на паузі — не просимо
  await page.waitForTimeout(200);
  expect(await log()).toEqual(['request screen', 'request screen', 'release', 'release']);
});

// Play → Pause → Play швидше, ніж браузер видає блок: обидва запити приходять, поки грає, — після Pause не лишається жодного
test('a quick Play, Pause, Play leaves no wake lock behind after Pause', async ({ page }) => {
  await page.addInitScript(() => {
    window.__held = new Set(); // блоки, які сторінка отримала й ще не зняла
    let next = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        request: () => new Promise((resolve) => {
          const id = ++next;
          setTimeout(() => {
            window.__held.add(id);
            resolve({ release: async () => { window.__held.delete(id); } });
          }, 300);
        }),
      },
    });
  });
  await page.goto('/');
  await playButton(page).click();
  await playButton(page).click();
  await playButton(page).click(); // обидва запити ще в дорозі
  await page.waitForTimeout(500);
  await playButton(page).click(); // Pause
  await expect.poll(() => page.evaluate(() => window.__held.size)).toBe(0);
});

test('without a wake lock the metronome still plays', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { throw new Error('denied'); } } });
  });
  await page.goto('/');
  await playButton(page).click();
  await expect.poll(async () => (await clicks(page)).length, { timeout: 3000 }).toBeGreaterThan(0);
  await expect(playButton(page)).toHaveAccessibleName('Pause');
});

// поки грає, Play інвертований: тло кольору тексту, іконка паузи — кольору тла; вночі так само, бо це ролі
test('while playing the Play button is inverted, by day and at night', async ({ page }) => {
  const look = () => playButton(page).evaluate((b) => {
    const s = getComputedStyle(b);
    const body = getComputedStyle(document.body);
    return { bg: s.backgroundColor, icon: s.color, text: body.color, page: body.backgroundColor };
  });
  const idle = await look();
  expect(idle.bg).not.toBe(idle.text);

  await playButton(page).click();
  await page.mouse.move(0, 0); // без ховеру: під мишкою тло на крок світліше
  await settled(page);
  const day = await look();
  expect(day.bg).toBe(day.text);
  expect(day.icon).toBe(day.page);

  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'night'));
  await settled(page);
  const night = await look();
  expect(night.bg).toBe(night.text);
  expect(night.icon).toBe(night.page);
  expect(night.bg).not.toBe(day.bg);

  await playButton(page).click();
  await settled(page);
  expect((await look()).bg).not.toBe(night.text);
});
