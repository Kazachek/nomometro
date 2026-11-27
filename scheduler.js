// планувальник кліків: вирішує, коли звучить наступний клік і чи він акцентний. Без DOM і без звуку —
// час приходить ззовні (у браузері це годинник AudioContext), тож логіка тестується з вигаданим годинником
import { beatsPerBar } from './tempo.js';

// на скільки секунд наперед ставимо кліки в чергу: таймер браузера неточний, а черга AudioContext — точна.
// Таймер заглядає сюди кожні ~25 мс, тож запасу вистачає з головою
export const LOOKAHEAD = 0.1;

export function secondsPerBeat(bpm) {
  return 60 / bpm;
}

// getSettings() — поточні bpm, signature, accented; onBeat({ time, beat, beats, accent }) — поставити клік на time;
// beats — скільки долей у такті, до якого він належить (новий розмір діє з наступного такту, тож це не завжди signature)
export function createScheduler({ getSettings, onBeat }) {
  let startTime = 0;
  let lastTime = null; // коли прозвучав останній поставлений клік; null — ще жодного
  let beat = 0;
  let beatsInBar = 1;

  return {
    // перший клік такту — на time
    start(time) {
      startTime = time;
      lastTime = null;
      beat = 0;
    },

    // ставить у чергу всі кліки, що мають прозвучати до now + LOOKAHEAD
    tick(now) {
      for (;;) {
        const { bpm, signature, accented } = getSettings();
        // проміжок рахуємо лише тоді, коли ставимо клік, тож новий темп діє з наступного кліку
        let time = lastTime === null ? startTime : lastTime + secondsPerBeat(bpm);
        // вкладку приспали й годинник утік уперед — не вистрілюємо пачку пропущених кліків, а йдемо далі від «зараз»
        if (time < now) time = now;
        if (time >= now + LOOKAHEAD) return;

        // розмір такту береться лише на початку такту: зміна посеред такту не збиває рахунок
        if (beat === 0) beatsInBar = beatsPerBar(signature);
        onBeat({ time, beat, beats: beatsInBar, accent: beat === 0 && accented });
        lastTime = time;
        beat = (beat + 1) % beatsInBar;
      }
    },
  };
}

// які кліки вже прозвучали до now. queue — поставлені кліки { time, … } по черзі; повертає останній, що вже звучить
// (null — ще жоден), і решту черги. Кілька одразу (вкладку приспали) — показуємо лише останній
export function takeSounded(queue, now) {
  let last = null;
  let i = 0;
  while (i < queue.length && queue[i].time <= now) {
    last = queue[i];
    i++;
  }
  return { last, rest: queue.slice(i) };
}
