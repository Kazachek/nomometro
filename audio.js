// звук метронома: синтезований клік без файлів (рішення в PLAN.md). Лише Web Audio, без DOM

// звичайна доля й акцент: акцент вищий і гучніший, щоб перша доля такту читалась на слух
const CLICK = { frequency: 1320, volume: 0.5 }; // E6
const ACCENT = { frequency: 1760, volume: 1 }; // A6
const LENGTH = 0.04; // секунди: коротко, як удар палички, без «хвоста»

// один клік на time за годинником context. output — вузол, через який іде звук (його вимикають на паузі)
export function playClick(context, output, time, accent) {
  const { frequency, volume } = accent ? ACCENT : CLICK;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();

  oscillator.frequency.value = frequency;
  // миттєва атака й швидке згасання: експонента не вміє до нуля, тож від і до майже-нуля
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.exponentialRampToValueAtTime(volume, time + 0.002);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + LENGTH);

  oscillator.connect(envelope).connect(output);
  oscillator.start(time);
  oscillator.stop(time + LENGTH);
  return oscillator; // щоб клік, поставлений наперед, можна було забрати назад (від'єднати)
}
