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

input.addEventListener('input', () => {
  const value = Number(input.value);
  slider.style.setProperty('--value', value);
});