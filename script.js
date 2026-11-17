import { toFraction, toTickPosition } from './tempo.js';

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

function updateSliderVisuals() {
  const fraction = toFraction(Number(input.value), MIN, MAX);

  slider.style.setProperty('--fraction', fraction);
  slider.style.setProperty('--normalized-value', toTickPosition(fraction, TICK_COUNT));
}

input.addEventListener('input', updateSliderVisuals);
updateSliderVisuals();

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