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

// як темп звучить для читалки екрана: «92 BPM, Andante». Назву можна передати, якщо її вже знайшли
export function describeTempo(bpm, name = getTempoTerm(bpm).name) {
  return `${bpm} BPM, ${name}`;
}

// скільки долей у такті: верхня цифра розміру («6/8» → 6). Одна доля — один клік і один маркер
export function beatsPerBar(signature) {
  return Number.parseInt(signature, 10);
}
