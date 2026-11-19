import { toFraction, toTickPosition, getTempoTerm, describeTempo, beatsPerBar } from './tempo.js';

// далі весь код для кастомного слайдера

const TICK_COUNT = 50;
const ticksContainer = document.querySelector('.tempo-slider__ticks');

for (let i = 0; i < TICK_COUNT; i++) {
  const tick = document.createElement('div');
  tick.className = 'tempo-slider__tick';
  tick.style.setProperty('--index', i);
  ticksContainer.appendChild(tick);
}

// далі весь код для кастомної тягалки слайдеру

const input = document.querySelector('.tempo-slider input');
const slider = document.querySelector('.tempo-slider');

// межі темпу — лише в атрибутах min/max у index.html
const MIN = Number(input.min);
const MAX = Number(input.max);

// усе, що показує темп, оновлюється тут і лише тут: і за слайдером, і коли темп змінює код
// (кнопки «−»/«+» тощо ставлять input.value й кличуть renderTempo — подія input від цього не приходить)
const bpmFigure = document.querySelector('.bpm-number .big-number__figure');
const tempoTerm = document.querySelector('.tempo-slider__term');
const tempoButtons = document.querySelectorAll('[data-tempo-step]');

function renderTempo() {
  const bpm = Number(input.value);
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

input.addEventListener('input', renderTempo);
renderTempo();

// темп з коду (кнопки «−»/«+», далі tap tempo й збереження): range сам тримає значення в межах min/max
function setTempo(bpm) {
  input.value = bpm;
  renderTempo();
}

// після «−»/«+» фокус на кнопці, тож aria-valuetext слайдера не прозвучить — кажемо темп через live-регіон
const tempoAnnouncer = document.querySelector('.tempo-announcer');

for (const button of tempoButtons) {
  button.addEventListener('click', () => {
    setTempo(Number(input.value) + Number(button.dataset.tempoStep));
    tempoAnnouncer.textContent = describeTempo(Number(input.value));
  });
}

// маркери в сайдбарі: стільки, скільки долей у такті; перший — акцентний, якщо ввімкнено «Accented»
const sidebar = document.querySelector('.sidebar');
const timeSignature = document.querySelector('.time-sig__options');
const accentToggle = document.querySelector('.accented-toggle__input');

function renderMarkers() {
  const markers = Array.from({ length: beatsPerBar(timeSignature.value) }, (_, index) => {
    const marker = document.createElement('div');
    marker.className = 'marker';
    const thumb = document.createElement('div');
    thumb.className = index === 0 && accentToggle.checked ? 'marker__thumb marker__thumb--accented' : 'marker__thumb';
    marker.append(thumb);
    return marker;
  });
  sidebar.replaceChildren(...markers);
}

timeSignature.addEventListener('change', renderMarkers);
accentToggle.addEventListener('change', renderMarkers);
renderMarkers();

// далі кнопка «i»: відкриває й закриває інфо-панель, а показ панелі робить CSS за aria-expanded

const infoButton = document.querySelector('.info-button button');
const infoPanel = document.getElementById(infoButton.getAttribute('aria-controls'));

function isInfoPanelOpen() {
  return infoButton.getAttribute('aria-expanded') === 'true';
}

function setInfoPanelOpen(isOpen) {
  infoButton.setAttribute('aria-expanded', String(isOpen));
}

infoButton.addEventListener('click', () => {
  setInfoPanelOpen(!isInfoPanelOpen());
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !isInfoPanelOpen()) return;
  // фокус усередині панелі зник би разом із нею, тож повертаємо його на кнопку «i»
  const focusWasInPanel = infoPanel.contains(document.activeElement);
  setInfoPanelOpen(false);
  if (focusWasInPanel) infoButton.focus();
});

// далі перемикач теми: початкову тему вже поставив скрипт у <head>; вибір живе до перезавантаження (запам'ятовування — у фазі 4)

const themeToggle = document.querySelector('.theme-toggle__input');
const themeColorMeta = document.querySelector('meta[name="theme-color"]');
const systemPrefersDark = matchMedia('(prefers-color-scheme: dark)');
let themeChosenByUser = false;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.checked = theme === 'night';
  // колір рамки браузера на телефоні — з самої сторінки, щоб не дублювати hex зі style.css
  themeColorMeta.content = getComputedStyle(document.body).backgroundColor;
}

themeToggle.addEventListener('change', () => {
  themeChosenByUser = true;
  applyTheme(themeToggle.checked ? 'night' : 'day');
});

systemPrefersDark.addEventListener('change', (event) => {
  if (!themeChosenByUser) applyTheme(event.matches ? 'night' : 'day');
});

applyTheme(document.documentElement.dataset.theme);