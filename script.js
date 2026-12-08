import { clampTempo, toFraction, toTickPosition, tempoFromDrag, tempoFromPosition, HOLD_DELAY, holdInterval, recordTap, tempoFromTaps, getTempoTerm, describeTempo, beatsPerBar } from './tempo.js';
import { createStore } from './state.js';
import { createScheduler, takeSounded, LOOKAHEAD, HIDDEN_LOOKAHEAD } from './scheduler.js';
import { playClick } from './audio.js';
import { shouldCloseSheet } from './sheet.js';
import { isNumberTap } from './tap.js';
import { loadSettings, saveSettings, changesSettings } from './settings.js';
import { createTracker, sendToUmami } from './analytics.js';

// далі весь код для кастомного слайдера

const TICK_COUNT = 50;
const ticksContainer = document.querySelector('.tempo-slider__ticks');

for (let i = 0; i < TICK_COUNT; i++) {
  const tick = document.createElement('div');
  tick.className = 'tempo-slider__tick';
  tick.style.setProperty('--index', i);
  ticksContainer.appendChild(tick);
}

// елементи, які показують стан і змінюють його

const input = document.querySelector('.tempo-slider input');
const slider = document.querySelector('.tempo-slider');
const bpmFigure = document.querySelector('.bpm-number .big-number__figure');
const tempoTerm = document.querySelector('.tempo-slider__term');
const tempoName = document.querySelector('.tempo-slider__name');
const tempoButtons = document.querySelectorAll('[data-tempo-step]');
const tempoAnnouncer = document.querySelector('.tempo-announcer');
const sidebar = document.querySelector('.sidebar');
const timeSignature = document.querySelector('.time-sig__options');
const accentToggle = document.querySelector('.accented-toggle__input');
const themeToggle = document.querySelector('.theme-toggle__input');
const playButton = document.querySelector('.play-button');
const tapButton = document.querySelector('.tap-button');
const themeColorMeta = document.querySelector('meta[name="theme-color"]');
const tabIcon = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
// new URL(…, import.meta.url): так збирання бачить обидва файли й кладе їх на сайт
const TAB_ICONS = {
  day: new URL('./img/favicon-day.svg', import.meta.url).href,
  night: new URL('./img/favicon-night.svg', import.meta.url).href,
};
const systemPrefersDark = matchMedia('(prefers-color-scheme: dark)');

// межі темпу — лише в атрибутах min/max у index.html
const MIN = Number(input.min);
const MAX = Number(input.max);

// localStorage. Коли браузер його блокує, сам доступ кидає помилку — тоді null, і метроном просто нічого не запам'ятовує
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

// аналітика (analytics.js): Play, Tap tempo, розмір такту, інфо-панель і її посилання
const tracker = createTracker(sendToUmami);

// стан застосунку. Початкові значення — з розмітки (видимі значення за замовчуванням живуть в index.html),
// поверх них — збережене минулого разу. theme — ручний вибір людини, null — як у системі; playing — чи звучить метроном
const store = createStore({
  bpm: Number(input.value),
  signature: timeSignature.value,
  accented: accentToggle.checked,
  theme: null,
  playing: false,
  ...loadSettings(storage, { min: MIN, max: MAX, signatures: [...timeSignature.options].map((option) => option.value) }),
});

// темп з будь-якого джерела (слайдер, «−»/«+», tap tempo) — у межах шкали й цілим; не число лишає попередній
function setTempo(bpm) {
  const clamped = clampTempo(bpm, MIN, MAX);
  if (clamped !== null) store.set({ bpm: clamped });
}

// далі сторінка малюється зі стану: кожна частина — лише коли змінилось те, що вона показує

function renderTempo({ bpm }) {
  input.value = bpm;
  const fraction = toFraction(bpm, MIN, MAX);
  slider.style.setProperty('--fraction', fraction);
  slider.style.setProperty('--normalized-value', toTickPosition(fraction, TICK_COUNT));

  bpmFigure.textContent = bpm;

  const { name, meaning } = getTempoTerm(bpm);
  tempoTerm.textContent = name;
  tempoTerm.title = meaning; // системна підказка браузера біля курсора

  // читалка екрана озвучує не голе число, а темп із назвою
  input.setAttribute('aria-valuetext', describeTempo(bpm, name));

  // на 30 «−» неактивна, на 280 — «+». aria-disabled, а не disabled: фокус лишається на кнопці, а не зникає
  for (const button of tempoButtons) {
    const step = Number(button.dataset.tempoStep);
    const atBound = step < 0 ? bpm <= MIN : bpm >= MAX;
    button.setAttribute('aria-disabled', String(atBound));
  }
}

// маркери в сайдбарі: стільки, скільки долей у такті, що звучить; перший — акцентний, якщо ввімкнено «Accented».
// Під час гри новий розмір діє з наступного такту (так рахує планувальник), тож і маркери міняються тоді ж —
// їх перемальовує showBeats, коли звучить перша доля нового такту. Поки тихо — одразу
let shownBeats = beatsPerBar(store.get().signature);

function renderMarkers({ signature, accented, playing }) {
  timeSignature.value = signature;
  accentToggle.checked = accented;
  if (!playing) shownBeats = beatsPerBar(signature);
  drawMarkers(accented);
}

function drawMarkers(accented) {
  sidebar.style.setProperty('--beats', shownBeats); // на телефоні рядок маркерів щільнішає, коли їх багато (style.css)
  const markers = Array.from({ length: shownBeats }, (_, index) => {
    const marker = document.createElement('div');
    marker.className = 'marker';
    const thumb = document.createElement('div');
    thumb.className = index === 0 && accented ? 'marker__thumb marker__thumb--accented' : 'marker__thumb';
    marker.append(thumb);
    return marker;
  });
  sidebar.replaceChildren(...markers);
  renderBeat(currentBeat); // перемалювали маркери посеред гри — доля, що звучить, лишається підсвіченою
}

// доля, що звучить зараз (null — тиша): її маркер кольору тексту, розмір свій.
// Не в store: міняється щокадру й ніде не зберігається
let currentBeat = null;

function renderBeat(beat) {
  currentBeat = beat;
  sidebar.querySelectorAll('.marker__thumb').forEach((thumb, index) => {
    thumb.classList.toggle('marker__thumb--active', index === beat);
  });
}

// тема: вибір людини, а поки його немає — як у системі. Початкову тему вже поставив скрипт у <head>
function renderTheme({ theme }) {
  const shown = theme ?? (systemPrefersDark.matches ? 'night' : 'day');
  document.documentElement.dataset.theme = shown;
  themeToggle.checked = shown === 'night';
  // колір рамки браузера на телефоні — з самої сторінки, щоб не дублювати hex зі style.css
  themeColorMeta.content = getComputedStyle(document.body).backgroundColor;
}

// звук: планувальник щоразу бере свіжий стан, тож темп, розмір і акцент міняються на ходу
const TICK_INTERVAL = 25; // мс: так часто таймер ставить кліки в чергу наперед
let context = null;
let output = null;
let timer = null;

const scheduler = createScheduler({
  getSettings: () => store.get(),
  onBeat: ({ time, beat, beats, accent }) => {
    const oscillator = playClick(context, output, time, accent);
    beatQueue.push({ time, beat, beats, oscillator });
  },
});

// поки сторінку сховано, таймер пригальмовано — кліки ставимо далеко наперед (scheduler.js)
const lookahead = () => (document.visibilityState === 'hidden' ? HIDDEN_LOOKAHEAD : LOOKAHEAD);

// повернулись у сторінку — кліки, поставлені далеко наперед, забираємо назад, і далі знову по 0.1 с: інакше новий темп
// чи розмір діяли б аж за кілька секунд. Від'єднаний клік не прозвучить, а планувальник поставить його знову
function takeBack() {
  const keepUntil = context.currentTime + LOOKAHEAD;
  const later = beatQueue.findIndex((click) => click.time >= keepUntil);
  if (later === -1) return;
  const first = beatQueue[later];
  for (const click of beatQueue.slice(later)) click.oscillator.disconnect();
  beatQueue = beatQueue.slice(0, later);
  scheduler.rewind(first.time, first.beat, first.beats);
}

// кліки стоять у черзі наперед, тож маркер підсвічуємо не тоді, коли клік поставили, а коли він звучить:
// щокадру дивимось на годинник звуку. outputLatency — затримка до динаміків (де браузер її не знає — 0)
let beatQueue = [];
let frame = null;

function showBeats() {
  const heard = context.currentTime - (context.outputLatency || 0);
  const { last, rest } = takeSounded(beatQueue, heard);
  beatQueue = rest;
  if (last !== null) {
    // зазвучав такт іншого розміру — тепер і маркерів стільки ж
    if (last.beats !== shownBeats) {
      shownBeats = last.beats;
      drawMarkers(store.get().accented);
    }
    renderBeat(last.beat);
  }
  frame = requestAnimationFrame(showBeats);
}

// екран не гасне, поки метроном грає: інакше телефон засинає посеред вправи, і маркерів не видно.
// Де цього API немає чи браузер відмовив (наприклад, режим економії батареї) — граємо далі без нього
let wakeLock = null;

async function keepAwake() {
  if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    // поки чекали, метроном могли вже зупинити — тоді блок одразу знімаємо. А ще могли встигнути Pause і знову
    // Play: тоді приходить і попередній запит, і цей — старий блок знімаємо, щоб після Pause не лишилось жодного
    if (store.get().playing) {
      wakeLock?.release();
      wakeLock = lock;
    } else lock.release();
  } catch {
    wakeLock = null;
  }
}

function letSleep() {
  wakeLock?.release();
  wakeLock = null;
}

// iPhone: поки вкладку сховано чи телефон заблоковано, Safari «перериває» звук (стан AudioContext — interrupted).
// Повернулись, а метроном досі грає — будимо звук. Буває, що він так і не вертається (годинник стоїть, хоч resume()
// і пройшов), — тоді зупиняємо метроном: кнопка чесно показує Play, і один тап запускає все знову
const SOUND_CHECK = 500; // мс: за стільки годинник звуку, що ожив, точно рушить

async function wakeSound() {
  context.resume().catch(() => {}); // не чекаємо: у Safari буває, що resume() не закінчується ніколи
  const before = context.currentTime;
  await new Promise((resolve) => setTimeout(resolve, SOUND_CHECK));
  const stuck = context.state !== 'running' || context.currentTime === before;
  if (stuck && store.get().playing && document.visibilityState === 'visible') store.set({ playing: false });
}

// сховали сторінку — одразу ставимо кліки далеко наперед: таймер от-от пригальмують.
// Повернулись, а метроном досі грає — забираємо зайве з черги, знову просимо екран не гаснути (браузер знімав блок сам)
// і будимо звук
document.addEventListener('visibilitychange', () => {
  if (!store.get().playing) return;
  if (document.visibilityState === 'hidden') {
    scheduler.tick(context.currentTime, HIDDEN_LOOKAHEAD);
    return;
  }
  takeBack();
  keepAwake();
  wakeSound();
});

function startSound() {
  // iPhone й iPad: за замовчуванням звук сторінки глушиться беззвучним перемикачем. 'playback' — метроном чутно
  // завжди, але музика з інших застосунків на цей час замовкає (рішення Kyrylo). Де цього API немає
  // (Chrome, Firefox, Android) — нічого не міняється
  if ('audioSession' in navigator) navigator.audioSession.type = 'playback';
  // AudioContext — лише з дотику людини: інакше браузер (особливо Safari на iOS) звуку не дасть
  context ??= new AudioContext();
  context.resume();
  // свій вихід на кожен запуск: на паузі його відключаємо, і кліки, що вже стоять у черзі, не дозвучують
  output = context.createGain();
  output.connect(context.destination);
  beatQueue = [];
  scheduler.start(context.currentTime + 0.05);
  scheduler.tick(context.currentTime, lookahead());
  timer = setInterval(() => scheduler.tick(context.currentTime, lookahead()), TICK_INTERVAL);
  frame = requestAnimationFrame(showBeats);
  keepAwake();
}

function stopSound() {
  clearInterval(timer);
  output.disconnect();
  // приспати звук цілком: інакше аудіосистема телефона працює далі, поки відкрита вкладка (батарея, а на iOS —
  // зайнята звукова сесія). Play будить його через resume()
  context.suspend();
  letSleep();
  cancelAnimationFrame(frame);
  beatQueue = [];
  renderBeat(null);
}

// Play/Pause: читалка чує назву кнопки («Play» ↔ «Pause»), а вигляд іде за data-playing
function renderPlaying({ playing }) {
  playButton.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  playButton.title = `${playing ? 'Pause' : 'Play'} · Space`; // системна підказка на ховері, разом із клавішею
  playButton.dataset.playing = String(playing);
  if (playing) {
    startSound();
    const { bpm } = store.get();
    tracker.trackOnce('play', { bpm, tempo: getTempoTerm(bpm).name }); // темп першого запуску: на чому грають
  } else {
    stopSound();
    renderMarkers(store.get()); // розмір, змінений посеред останнього такту, — одразу
  }
}

store.subscribe((state, changed) => {
  if (changed.includes('bpm')) renderTempo(state);
  if (changed.includes('playing')) renderPlaying(state);
  if (changed.includes('signature') || changed.includes('accented')) renderMarkers(state);
  if (changed.includes('theme')) renderTheme(state);
  if (changesSettings(changed)) saveSettings(storage, state);
});

renderTempo(store.get());
renderMarkers(store.get());
renderTheme(store.get());

// далі дії людини: вони лише міняють стан

input.addEventListener('input', () => setTempo(Number(input.value)));

// пальцем range на телефоні не тягнеться: iOS бере вертикальний жест по ньому за прокрутку сторінки.
// Тож дотик ведемо самі: темп — там, де палець на шкалі, і далі за пальцем. Мишка й клавіатура — у самого range
function tempoAtFinger(touch) {
  const low = ticksContainer.firstElementChild.getBoundingClientRect(); // нижня риска — MIN (риски йдуть знизу вгору)
  const high = ticksContainer.lastElementChild.getBoundingClientRect();
  return tempoFromPosition(touch.clientY, low.top + low.height / 2, high.top + high.height / 2, MIN, MAX);
}

input.addEventListener('touchstart', (event) => {
  event.preventDefault(); // ні прокрутки сторінки, ні власного руху range
  input.focus({ focusVisible: false });
  setTempo(tempoAtFinger(event.touches[0]));
}, { passive: false });

input.addEventListener('touchmove', (event) => {
  event.preventDefault();
  setTempo(tempoAtFinger(event.touches[0]));
}, { passive: false });

// назва темпу — друга ручка слайдера: за неї теж можна тягнути вгору-вниз
let nameDrag = null; // { startY, startBpm, trackLength }, поки тягнуть

tempoName.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  event.preventDefault(); // без виділення тексту назви під час тягання
  tempoName.setPointerCapture(event.pointerId); // рух і відпускання приходять сюди, навіть коли вказівник утік з назви
  // як при таганні самого слайдера: фокус на ньому, далі можна стрілками, але без рамки — це мишка, не клавіатура
  input.focus({ focusVisible: false });
  // доріжка — від центру нижньої риски до центру верхньої, тобто шлях лінії від 30 до 280
  const trackLength = ticksContainer.clientHeight - ticksContainer.firstElementChild.offsetHeight;
  nameDrag = { startY: event.clientY, startBpm: store.get().bpm, trackLength };
});

tempoName.addEventListener('pointermove', (event) => {
  if (!nameDrag) return;
  const { startY, startBpm, trackLength } = nameDrag;
  setTempo(tempoFromDrag(startBpm, event.clientY - startY, trackLength, MIN, MAX));
});

for (const type of ['pointerup', 'pointercancel']) {
  tempoName.addEventListener(type, () => { nameDrag = null; });
}

// після «−»/«+» фокус на кнопці, тож aria-valuetext слайдера не прозвучить — кажемо темп через live-регіон
function announceTempo() {
  tempoAnnouncer.textContent = describeTempo(store.get().bpm);
}

// затискання «−»/«+»: поки тримають, темп іде сам — спершу повільно, потім швидше (tempo.js)
let hold = null; // { timer, repeated } поточного затискання

function startHold(button) {
  stopHold(); // друге затискання (другим пальцем) замінює перше, а не лишає його таймер без господаря
  const step = Number(button.dataset.tempoStep);
  const started = performance.now();
  const repeat = () => {
    if (button.getAttribute('aria-disabled') === 'true') return stopHold(); // уперлись у 30 чи 280
    setTempo(store.get().bpm + step);
    hold.repeated = true;
    hold.timer = setTimeout(repeat, holdInterval(performance.now() - started));
  };
  hold = { repeated: false, timer: setTimeout(repeat, HOLD_DELAY) };
}

function stopHold() {
  if (!hold?.timer) return;
  clearTimeout(hold.timer);
  hold.timer = null;
  if (hold.repeated) announceTempo();
}

for (const button of tempoButtons) {
  button.addEventListener('pointerdown', (event) => {
    if (event.button === 0) startHold(button);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    button.addEventListener(type, stopHold);
  }
  button.addEventListener('contextmenu', (event) => event.preventDefault()); // довгий дотик на Android — без меню

  button.addEventListener('click', (event) => {
    // відпустили після затискання — темп уже пішов, зайвого кроку не робимо. Клавіатура (detail = 0) — завжди крок
    if (event.detail !== 0 && hold?.repeated) {
      hold = null;
      return;
    }
    setTempo(store.get().bpm + Number(button.dataset.tempoStep));
    announceTempo();
  });
}

// tap tempo: стукаєш у ритм — темп із середнього проміжку між ударами (tempo.js)
let taps = [];

// удар видно: від кнопки розходиться кільце (style.css, .is-tapped). Клас знімаємо й ставимо знову,
// щоб та сама анімація починалась на кожен удар, навіть якщо попередня ще не скінчилась
function showTap() {
  tapButton.classList.remove('is-tapped');
  void tapButton.offsetWidth; // браузер «забуває» стару анімацію
  tapButton.classList.add('is-tapped');
}

function tap(time) {
  showTap();
  tracker.trackOnce('tap-tempo');
  taps = recordTap(taps, time);
  const bpm = tempoFromTaps(taps);
  if (bpm === null) return;
  setTempo(bpm);
  announceTempo(); // фокус на кнопці — кажемо темп, як після «−»/«+»
}

// мишка й палець — у мить натискання, а не відпускання: удар — це натиск, і так не заважає, скільки тримаєш.
// Клавіатура (Enter, пробіл) дає лише click, і в нього detail = 0
tapButton.addEventListener('pointerdown', (event) => {
  if (event.button === 0) tap(event.timeStamp);
});
tapButton.addEventListener('click', (event) => {
  if (event.detail === 0) tap(event.timeStamp);
});

timeSignature.addEventListener('change', () => store.set({ signature: timeSignature.value }));

// розмір такту рахуємо той, на якому зупинились: клавішею S його гортають по колу, і кожен проміжний
// не має ставати подією. Тож шлемо, лише коли 2 секунди нічого не міняли
const SIGNATURE_SETTLED = 2000;
let signatureTimer = null;
timeSignature.addEventListener('change', () => {
  clearTimeout(signatureTimer);
  signatureTimer = setTimeout(() => tracker.track('time-signature', { signature: timeSignature.value }), SIGNATURE_SETTLED);
});

// нове значення в пігулці вискакує пружиною (style.css, .is-new): клас знімаємо й ставимо знову на кожну зміну
const selectedValue = timeSignature.querySelector('selectedcontent');
timeSignature.addEventListener('change', () => {
  if (!selectedValue) return; // Firefox: без base-select значення малює сам браузер
  selectedValue.classList.remove('is-new');
  void selectedValue.offsetWidth;
  selectedValue.classList.add('is-new');
});

accentToggle.addEventListener('change', () => store.set({ accented: accentToggle.checked }));
// перехід між темами: браузер знімає «фото» старої теми й плавно перетікає в нову одним шаром (View Transitions),
// тож кнопки й тло не міняються кожне в своєму темпі. Тривалість і крива — у style.css.
// Без підтримки чи з «менше руху» — миттєво
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function withThemeTransition(change) {
  if (!document.startViewTransition || reducedMotion.matches) change();
  else document.startViewTransition(change);
}

themeToggle.addEventListener('change', () => {
  const theme = themeToggle.checked ? 'night' : 'day';
  withThemeTransition(() => store.set({ theme }));
});
playButton.addEventListener('click', () => store.set({ playing: !store.get().playing }));

// сенсорний екран (телефон, планшет): тап пальцем по числу темпу — теж Play/Pause, бо в число легко влучити великим пальцем. Що вважати тапом —
// tap.js. Лише палець: мишкою число лишається числом, а читалка й клавіатура мають кнопку Play і пробіл, тож
// для них число не стає другою кнопкою. Поки палець на числі, воно трохи просідає, як кнопка (style.css, .is-pressed)
const bpmValue = document.querySelector('.bpm-number .big-number__value');
let numberTouch = null;
let lastNumberToggle = -Infinity;

function releaseNumber() {
  numberTouch = null;
  bpmValue.classList.remove('is-pressed');
}

bpmValue.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || numberTouch) return;
  numberTouch = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, moved: 0 };
  bpmValue.classList.add('is-pressed');
});
bpmValue.addEventListener('pointermove', (event) => {
  if (numberTouch?.id !== event.pointerId) return;
  numberTouch.moved = Math.max(numberTouch.moved, Math.hypot(event.clientX - numberTouch.x, event.clientY - numberTouch.y));
  if (!isNumberTap(numberTouch.moved, 0)) bpmValue.classList.remove('is-pressed'); // палець поїхав — це вже не тап
});
bpmValue.addEventListener('pointerup', (event) => {
  if (numberTouch?.id !== event.pointerId) return;
  const tapped = isNumberTap(numberTouch.moved, event.timeStamp - numberTouch.time, event.timeStamp - lastNumberToggle);
  releaseNumber();
  if (!tapped) return;
  lastNumberToggle = event.timeStamp;
  store.set({ playing: !store.get().playing });
});
bpmValue.addEventListener('pointercancel', releaseNumber);

// іконка у вкладці — за темою системи, а не сторінки: панель вкладок фарбує система. SVG з @media всередині
// Chromium-браузери (Chrome, Dia, Arc) малюють раз і на зміну теми не оновлюють, тож підміняємо сам файл
function renderTabIcon() {
  tabIcon.href = TAB_ICONS[systemPrefersDark.matches ? 'night' : 'day'];
}

renderTabIcon();
systemPrefersDark.addEventListener('change', renderTabIcon);

// поки людина не вибрала тему сама, вона йде за системою
systemPrefersDark.addEventListener('change', () => {
  if (store.get().theme === null) withThemeTransition(() => renderTheme(store.get()));
});

// далі кнопка «i»: відкриває й закриває інфо-панель, а показ панелі робить CSS за aria-expanded

const infoButton = document.querySelector('.info-button button');
const infoCorner = document.querySelector('.info-button'); // поки панель відкрита — хрестик у куті над нею
const infoPanel = document.getElementById(infoButton.getAttribute('aria-controls'));

function isInfoPanelOpen() {
  return infoButton.getAttribute('aria-expanded') === 'true';
}

// поки панель від'їжджає, кнопка лишається в куті (style.css, .info-button--closing): сторінка ще вузька, і в рядку
// футера кнопка стрибнула б ліворуч. 0.3s — як закриття панелі; з «менше руху» панель зникає одразу
const PANEL_CLOSING = 300;
let closingTimer = null;

function setInfoPanelOpen(isOpen) {
  clearTimeout(closingTimer);
  const wasOpen = isInfoPanelOpen();
  infoCorner.classList.toggle('info-button--closing', wasOpen && !isOpen && !reducedMotion.matches);
  if (infoCorner.classList.contains('info-button--closing')) {
    closingTimer = setTimeout(() => infoCorner.classList.remove('info-button--closing'), PANEL_CLOSING);
  }
  if (isOpen && !wasOpen) tracker.trackOnce('info-panel');
  infoButton.setAttribute('aria-expanded', String(isOpen));
  infoButton.title = isOpen ? 'Close · I' : 'About Nomometro · I'; // кнопка стає хрестиком
  coverPageWithPanel();
  // відкрилась — фокус на саму панель: читалка одразу читає її, а не лишається на кнопці (VoiceOver на Mac доходив до
  // панелі лише за кілька кроків). Tab далі — на посилання в ній, Shift+Tab — назад на хрестик. Для пробілу й стрілок
  // фокус на панелі — те саме, що «ні на чому» (гарячі клавіші нижче)
  if (isOpen && !wasOpen) infoPanel.focus({ preventScroll: true });
}

infoButton.addEventListener('click', () => {
  setInfoPanelOpen(!isInfoPanelOpen());
});

// посилання панелі (фідбек, кава, сайт, код): яке — у data-track
infoPanel.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-track]');
  if (link) tracker.track(link.dataset.track);
});

// закрити панель не кнопкою (Escape, свайп): фокус усередині панелі зник би разом із нею, тож повертаємо його на «i»
function closeInfoPanel() {
  const focusWasInPanel = infoPanel.contains(document.activeElement);
  setInfoPanelOpen(false);
  moveSheet('');
  if (focusWasInPanel) infoButton.focus();
}

// Escape: відкрита панель — закрити її; інакше — зняти фокус, щоб пробіл і стрілки знову керували метрономом.
// Відкритий список розміру такту закриває сам браузер, тож тоді не втручаємось
const pickerOpen = () => {
  try {
    return timeSignature.matches(':open');
  } catch {
    return false; // браузер без :open (Firefox) малює список сам, і Escape до сторінки не доходить
  }
};

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (isInfoPanelOpen()) closeInfoPanel();
  else if (!pickerOpen()) document.activeElement?.blur();
});

// клік мишкою чи пальцем не лишає фокус на кнопці чи перемикачі: Chrome і Firefox лишають його, хоч рамки й не видно,
// і пробіл після кліку по «+» тиснув би «+» ще раз замість Play. З клавіатури фокус лишається, де був. Слайдер і
// випадайку не чіпаємо: після них стрілки мають рухати саме їх. Знімаємо, коли кнопку вже відпустили — у кліку: якщо
// зняти ще під пальцем, Chrome скидає :active, і кнопка не просідає (фідбек натиску). Перемикач отримує фокус від своєї
// мітки вже посеред кліку — його знімаємо, щойно прийде
const RELEASED = 'button, input[type="checkbox"]';
let pressed = null; // кнопка чи перемикач під пальцем або курсором, поки триває натиск

// що саме натиснули: кнопку чи перемикач (мітка перемикача віддає фокус своєму input)
function pressedControl(target) {
  const control = target.closest('label')?.control ?? target.closest('button');
  return control?.matches(RELEASED) ? control : null;
}

document.addEventListener('pointerdown', (event) => { pressed = pressedControl(event.target); }, true);
let clicking = false; // триває клік натиснутого: кнопку вже відпустили
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, () => setTimeout(() => { pressed = null; }), true); // клік іде ще до цього
}
document.addEventListener('keydown', () => { pressed = null; }, true); // далі — клавіатура
document.addEventListener('focusin', (event) => {
  if (clicking && event.target === pressed) pressed.blur();
});
document.addEventListener('click', () => {
  if (!pressed) return;
  if (document.activeElement === pressed) pressed.blur();
  clicking = true;
  setTimeout(() => { clicking = false; }); // мітка перемикача віддає фокус ще в цьому кліку
}, true);

// гарячі клавіші: пробіл — Play/Pause, стрілки — темп на 1, з Shift — на 10 (вгору й праворуч — швидше, як у самого
// слайдера). Лише коли фокус ні на чому (клік у порожнє місце, щойно відкрита сторінка): слайдер, випадайка, кнопки й
// перемикачі самі користуються цими клавішами, і там вони мусять робити своє. Пробіл працює й при відкритій інфо-панелі,
// а стрілки — лише коли її текст вміщується: прокручується (телефонна розкладка на малому екрані) — стрілки гортають його
const TEMPO_KEYS = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
const BIG_STEP = 10;

const infoPanelScrolls = () => isInfoPanelOpen() && infoPanel.scrollHeight > infoPanel.clientHeight;

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  const focused = document.activeElement;
  if (focused && focused !== document.body && focused !== infoPanel) return;

  if (event.key === ' ' && !event.shiftKey) {
    event.preventDefault(); // без прокрутки сторінки
    if (!event.repeat) store.set({ playing: !store.get().playing }); // затиснутий пробіл не клацає Play/Pause раз за разом
  } else if (event.key in TEMPO_KEYS && !infoPanelScrolls()) {
    event.preventDefault();
    const step = TEMPO_KEYS[event.key] * (event.shiftKey ? BIG_STEP : 1);
    setTempo(store.get().bpm + step); // затиснута стрілка веде темп далі, як на слайдері
    announceTempo(); // фокус не на слайдері, тож його aria-valuetext не прозвучить
  }
});

// літери для решти дій: T — Tap tempo, A — акцент, S — наступний розмір такту (Shift+S — попередній), N — нічна тема,
// I — інфо-панель. Беремо фізичну клавішу (event.code), а не літеру, тож усе працює й на українській розкладці.
// На відміну від пробілу й стрілок — і тоді, коли фокус на кнопці чи перемикачі: літер вони не використовують.
// Не чіпаємо лише випадайку: у її списку літери й цифри шукають пункт
function announce(text) {
  tempoAnnouncer.textContent = text;
}

function stepSignature(direction) {
  const options = [...timeSignature.options];
  const next = (timeSignature.selectedIndex + direction + options.length) % options.length;
  timeSignature.value = options[next].value;
  timeSignature.dispatchEvent(new Event('change', { bubbles: true })); // далі — як після вибору в списку
  announce(`Time signature ${timeSignature.value}`);
}

const LETTER_KEYS = {
  KeyT: (event) => tap(event.timeStamp),
  KeyA: () => {
    accentToggle.click();
    announce(`Accented first beat ${accentToggle.checked ? 'on' : 'off'}`);
  },
  KeyS: (event) => stepSignature(event.shiftKey ? -1 : 1),
  KeyN: () => {
    themeToggle.click();
    announce(themeToggle.checked ? 'Night theme' : 'Day theme');
  },
  KeyI: () => (isInfoPanelOpen() ? closeInfoPanel() : setInfoPanelOpen(true)),
};

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  if (!(event.code in LETTER_KEYS) || (event.shiftKey && event.code !== 'KeyS')) return;
  if (timeSignature.contains(document.activeElement)) return;
  event.preventDefault();
  if (!event.repeat) LETTER_KEYS[event.code](event); // затиснута клавіша — одна дія, а не черга
});

// підказки на ховері — системні (title, дизайн-система «Підказка на ховері»): що робить елемент і його клавіша.
// aria-keyshortcuts каже ту саму клавішу читалці
function hint(element, text, keys, target = element) {
  element.title = text;
  target.setAttribute('aria-keyshortcuts', keys);
}

hint(tapButton, 'Tap tempo · T', 'T');
hint(accentToggle.closest('label'), 'Accented first beat · A', 'A', accentToggle);
hint(timeSignature, 'Time signature · S', 'S');
hint(themeToggle.closest('label'), 'Night theme · N', 'N', themeToggle);
hint(infoButton, 'About Nomometro · I', 'I'); // відкрита панель — «Close · I» (setInfoPanelOpen)
for (const button of tempoButtons) {
  const faster = Number(button.dataset.tempoStep) > 0;
  hint(button, faster ? 'Increase tempo · ↑ (Shift+↑: by 10)' : 'Decrease tempo · ↓ (Shift+↓: by 10)', faster ? 'ArrowUp' : 'ArrowDown');
}
hint(playButton, 'Play · Space', 'Space'); // далі Play ↔ Pause міняє renderPlaying

// телефон: панель — як нижня панель у застосунках. Тягнеш униз — їде за пальцем; відпустив далеко чи швидко —
// закрилась (sheet.js), ні — плавно повернулась. Лише коли текст у ній прокручений до верху: інакше жест — прокрутка
const phoneLayout = matchMedia('(max-width: 46em)');

// у телефонній розкладці відкрита панель лягає поверх застосунку, тож поводиться як модальне вікно: те, що під нею,
// inert — ні Tab (зовнішня клавіатура, вузьке вікно на Маці), ні свайпи VoiceOver, ні тапи по краях не дістаються туди.
// Лишаються панель, хрестик над нею і хедер: панель починається під ним, тож лого й Day/Night видно й можна клацнути.
// На десктопі панель стоїть поруч і нічого не закриває — там усе доступне
const coveredByPanel = document.querySelectorAll('.sidebar, .bpm-number, .time-sig, .controls');

function coverPageWithPanel() {
  const covered = isInfoPanelOpen() && phoneLayout.matches;
  for (const part of coveredByPanel) part.inert = covered;
}

phoneLayout.addEventListener('change', coverPageWithPanel); // вікно стало вужчим чи ширшим, поки панель відкрита
let sheetDrag = null; // { startY, lastY, lastTime, velocity, dragging }, поки палець на панелі

infoPanel.addEventListener('touchstart', (event) => {
  if (!phoneLayout.matches || infoPanel.scrollTop > 0) return;
  const y = event.touches[0].clientY;
  sheetDrag = { startY: y, lastY: y, lastTime: event.timeStamp, velocity: 0, dragging: false };
}, { passive: true });

infoPanel.addEventListener('touchmove', (event) => {
  if (!sheetDrag) return;
  const y = event.touches[0].clientY;
  const distance = y - sheetDrag.startY;
  if (!sheetDrag.dragging && distance <= 0) {
    sheetDrag = null; // перший рух угору — це прокрутка тексту, не тягання
    return;
  }
  sheetDrag.dragging = true;
  event.preventDefault(); // ні прокрутки, ні пружини сторінки — панель їде сама
  const dt = event.timeStamp - sheetDrag.lastTime;
  if (dt > 0) sheetDrag.velocity = (y - sheetDrag.lastY) / dt;
  sheetDrag.lastY = y;
  sheetDrag.lastTime = event.timeStamp;
  setSettling(false);
  infoPanel.classList.add('info-panel--dragging'); // за пальцем — без плавного переходу, інакше панель відставала б
  moveSheet(`0 ${Math.max(0, distance)}px`);
}, { passive: false });

// панель і хрестик над нею рухаються разом: хрестик — частина панелі, а не окрема кнопка в куті
function moveSheet(translate) {
  infoPanel.style.translate = translate;
  infoCorner.style.translate = translate;
}

function setSettling(on) {
  infoPanel.classList.toggle('info-panel--settling', on);
  infoCorner.classList.toggle('info-panel--settling', on);
}

// повернути панель на місце (плавно — лише коли людина не просила менше руху, це вирішує CSS)
function settleSheet() {
  setSettling(true);
  moveSheet('');
}

infoPanel.addEventListener('transitionend', () => setSettling(false));

infoPanel.addEventListener('touchend', () => {
  if (!sheetDrag?.dragging) {
    sheetDrag = null;
    return;
  }
  const { startY, lastY, velocity } = sheetDrag;
  sheetDrag = null;
  infoPanel.classList.remove('info-panel--dragging'); // відпустили — далі панель доїжджає плавно: униз чи назад
  if (shouldCloseSheet(lastY - startY, velocity, infoPanel.offsetHeight)) closeInfoPanel();
  else settleSheet();
});

infoPanel.addEventListener('touchcancel', () => {
  if (sheetDrag?.dragging) settleSheet();
  sheetDrag = null;
});
