// чиста логіка темпу: без DOM, тож її можна тестувати окремо

// темп у межах шкали й цілим числом: так його тримає й сам range, а стан має збігатися зі слайдером.
// Не число (NaN, Infinity) — null: такий темп ігноруємо, щоб на екрані не з'явилось «NaN»
export function clampTempo(bpm, min, max) {
  if (!Number.isFinite(bpm)) return null;
  return Math.min(max, Math.max(min, Math.round(bpm)));
}

export function toFraction(value, min, max) {
  return (value - min) / (max - min);
}

export function toTickPosition(fraction, tickCount) {
  return fraction * (tickCount - 1);
}

// темп, коли тягнуть назву темпу: від темпу в мить захоплення, на стільки, на скільки зсунувся вказівник.
// deltaY — як у браузері, вниз додатне, тож угору темп росте; trackLength — довжина доріжки від min до max.
// Відлік від місця захоплення, а не від абсолютної висоти: у мить натискання темп не стрибає.
// Межі й округлення — справа clampTempo
export function tempoFromDrag(startBpm, deltaY, trackLength, min, max) {
  return startBpm - (deltaY / trackLength) * (max - min);
}

// темп за висотою пальця на шкалі: y — де палець, bottom — висота min (центр нижньої риски), top — висота max
// (центр верхньої). Як клацання мишкою по доріжці: темп — там, куди торкнулись. Межі й округлення — справа clampTempo
export function tempoFromPosition(y, bottom, top, min, max) {
  return min + ((bottom - y) / (bottom - top)) * (max - min);
}

// затискання «−»/«+»: перший повтор — через HOLD_DELAY (інакше звичайне натискання давало б зайві кроки),
// далі крок кожні 150 мс, а після HOLD_SPEEDUP утримання — кожні 50 мс: спершу точно, потім швидко
export const HOLD_DELAY = 400; // мс
export const HOLD_SPEEDUP = 1500; // мс від натискання

export function holdInterval(heldMs) {
  return heldMs < HOLD_SPEEDUP ? 150 : 50;
}

// tap tempo: людина стукає в ритм, темп — із середнього проміжку між останніми ударами.
// Пауза довша за TAP_RESET — новий відлік. 2.5 с, а не 2: на 30 BPM удари йдуть рівно кожні 2 с,
// і живий удар трохи пізніше не мусить скидати рахунок
export const TAP_RESET = 2500; // мс
// скільки останніх проміжків усереднюємо: досить, щоб згладити руку, і досить мало, щоб темп швидко йшов за зміною
export const TAP_INTERVALS = 4;

// новий список ударів після удару в time (мс): або продовжуємо, або після довгої паузи починаємо заново.
// Тримаємо лише стільки ударів, скільки потрібно для TAP_INTERVALS проміжків
export function recordTap(taps, time) {
  const last = taps.at(-1);
  if (last === undefined || time - last > TAP_RESET) return [time];
  return [...taps, time].slice(-(TAP_INTERVALS + 1));
}

// темп за ударами (мс): 60 000 на середній проміжок; з одного удару темпу ще немає — null.
// Межі й округлення — справа clampTempo
export function tempoFromTaps(taps) {
  if (taps.length < 2) return null;
  const average = (taps.at(-1) - taps[0]) / (taps.length - 1);
  return 60000 / average;
}

// назви темпів за таблицею Kyrylo. Діапазони в ній перекриваються й мають дірки,
// тож правило таке: назва діє від своєї нижньої межі до нижньої межі наступної.
// Larghissimo (<20 BPM) у наш діапазон 30–280 не потрапляє, тож нижче 45 — Largo.
export const TEMPO_TERMS = [
  { from: 0, name: 'Largo', meaning: 'Broad, stately' },
  { from: 45, name: 'Lento', meaning: 'Slowly' },
  { from: 66, name: 'Adagio', meaning: 'At ease, slow and expressive' },
  { from: 76, name: 'Andante', meaning: 'Walking pace' },
  { from: 108, name: 'Moderato', meaning: 'Moderate speed' },
  { from: 112, name: 'Allegretto', meaning: 'Moderately fast' },
  { from: 120, name: 'Allegro', meaning: 'Fast, lively' },
  { from: 156, name: 'Vivace', meaning: 'Very fast and vibrant' },
  { from: 168, name: 'Presto', meaning: 'Extremely fast' },
  { from: 200, name: 'Prestissimo', meaning: 'Faster than fast' },
];

export function getTempoTerm(bpm) {
  return TEMPO_TERMS.findLast((term) => bpm >= term.from);
}

// як темп звучить для читалки екрана: «92 beats per minute, Andante» — повними словами, бо «BPM» VoiceOver
// читає по літерах. Назву можна передати, якщо її вже знайшли
export function describeTempo(bpm, name = getTempoTerm(bpm).name) {
  return `${bpm} beats per minute, ${name}`;
}

// скільки долей у такті: верхня цифра розміру («6/8» → 6). Одна доля — один клік і один маркер
export function beatsPerBar(signature) {
  return Number.parseInt(signature, 10);
}
