// збереження налаштувань між візитами: темп, розмір такту, акцент і тема, яку людина вибрала сама.
// Без DOM: сховище (localStorage) передають ззовні, тож тестується з підробкою
export const STORAGE_KEY = 'nomometro';

// що з'явиться після перезавантаження. playing — ні: метроном не має починати грати сам
const SAVED = ['bpm', 'signature', 'accented', 'theme'];

// збережене, яке ще можна взяти: лише поля, що проходять перевірку, решта — як у розмітці.
// Сховище недоступне (заблоковане в браузері) чи там сміття — порожньо, і сторінка просто починає зі значень за замовчуванням
export function loadSettings(storage, { min, max, signatures }) {
  let saved;
  try {
    saved = JSON.parse(storage.getItem(STORAGE_KEY));
  } catch {
    return {};
  }
  if (typeof saved !== 'object' || saved === null) return {};

  const settings = {};
  if (Number.isInteger(saved.bpm) && saved.bpm >= min && saved.bpm <= max) settings.bpm = saved.bpm;
  if (signatures.includes(saved.signature)) settings.signature = saved.signature;
  if (typeof saved.accented === 'boolean') settings.accented = saved.accented;
  if (saved.theme === 'day' || saved.theme === 'night') settings.theme = saved.theme;
  return settings;
}

// theme: null — людина не вибирала, тож і не зберігаємо: тема далі йде за системою
export function saveSettings(storage, state) {
  const settings = {};
  for (const key of SAVED) if (state[key] !== null) settings[key] = state[key];
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // сховище повне чи заблоковане — метроном працює далі, лише не запам'ятає
  }
}

// чи зміна торкнулась того, що зберігаємо
export const changesSettings = (changed) => changed.some((key) => SAVED.includes(key));
