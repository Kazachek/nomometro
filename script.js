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

const MIN = 30;
const MAX = 280;

function updateSliderVisuals() {
  const value = Number(input.value);
  const normalized = (value - MIN) / (MAX - MIN) * (TICK_COUNT - 1);

  slider.style.setProperty('--value', value);
  slider.style.setProperty('--normalized-value', normalized);
}

input.addEventListener('input', updateSliderVisuals);
updateSliderVisuals();

// далі кнопка «i»: відкриває й закриває інфо-панель, а показ панелі робить CSS за aria-expanded

const infoButton = document.querySelector('.info-button button');

function setInfoPanelOpen(isOpen) {
  infoButton.setAttribute('aria-expanded', String(isOpen));
}

infoButton.addEventListener('click', () => {
  setInfoPanelOpen(infoButton.getAttribute('aria-expanded') !== 'true');
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setInfoPanelOpen(false);
});