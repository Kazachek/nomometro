import { describe, it, expect } from 'vitest';
import { createScheduler, secondsPerBeat, takeSounded, LOOKAHEAD, HIDDEN_LOOKAHEAD } from '../../scheduler.js';

// планувальник із налаштуваннями, які тест може міняти на ходу, і списком поставлених кліків
function setup(initial = {}) {
  const settings = { bpm: 120, signature: '4/4', accented: true, ...initial };
  const beats = [];
  const scheduler = createScheduler({ getSettings: () => settings, onBeat: (b) => beats.push(b) });
  return { settings, beats, scheduler };
}

// крутить таймер, як браузер: кожні 25 мс до часу until
function run(scheduler, from, until) {
  for (let now = from; now <= until + 1e-9; now += 0.025) scheduler.tick(now);
}

const times = (beats) => beats.map((b) => Number(b.time.toFixed(6)));

describe('secondsPerBeat', () => {
  it('turns BPM into the gap between clicks', () => {
    expect(secondsPerBeat(60)).toBe(1);
    expect(secondsPerBeat(120)).toBe(0.5);
  });
});

describe('createScheduler', () => {
  it('schedules clicks evenly at the tempo, starting at the start time', () => {
    const { beats, scheduler } = setup({ bpm: 120 });
    scheduler.start(1);
    run(scheduler, 1, 3);
    expect(times(beats).slice(0, 5)).toEqual([1, 1.5, 2, 2.5, 3]);
  });

  it('schedules only a little ahead of now', () => {
    const { beats, scheduler } = setup({ bpm: 60 });
    scheduler.start(0);
    scheduler.tick(0);
    expect(beats).toHaveLength(1);
    scheduler.tick(1 - LOOKAHEAD + 0.01);
    expect(beats).toHaveLength(2);
  });

  it('accents the first beat of every bar', () => {
    const { beats, scheduler } = setup({ bpm: 120, signature: '3/4' });
    scheduler.start(0);
    run(scheduler, 0, 2.9);
    expect(beats.map((b) => b.beat)).toEqual([0, 1, 2, 0, 1, 2]);
    expect(beats.map((b) => b.accent)).toEqual([true, false, false, true, false, false]);
  });

  it('plays no accent when Accented is off', () => {
    const { beats, scheduler } = setup({ accented: false });
    scheduler.start(0);
    run(scheduler, 0, 2);
    expect(beats.some((b) => b.accent)).toBe(false);
  });

  it('applies a new tempo from the next click', () => {
    const { settings, beats, scheduler } = setup({ bpm: 120 });
    scheduler.start(0);
    run(scheduler, 0, 1); // кліки на 0, 0.5, 1
    settings.bpm = 60;
    run(scheduler, 1.025, 3.1);
    expect(times(beats).slice(0, 5)).toEqual([0, 0.5, 1, 2, 3]);
  });

  it('applies a new time signature from the next bar, not mid-bar', () => {
    const { settings, beats, scheduler } = setup({ bpm: 120, signature: '4/4' });
    scheduler.start(0);
    run(scheduler, 0, 0.5); // долі 0 і 1 такту на 4
    settings.signature = '3/4';
    run(scheduler, 0.525, 4);
    expect(beats.map((b) => b.beat).slice(0, 8)).toEqual([0, 1, 2, 3, 0, 1, 2, 0]);
    // кожен клік знає розмір свого такту: долі 2 і 3 ще з такту на 4 — по ньому малюються маркери
    expect(beats.map((b) => b.beats).slice(0, 8)).toEqual([4, 4, 4, 4, 3, 3, 3, 3]);
  });

  it('does not fire a burst of missed clicks after the tab slept', () => {
    const { beats, scheduler } = setup({ bpm: 120 });
    scheduler.start(0);
    run(scheduler, 0, 0.5);
    const before = beats.length;
    scheduler.tick(10); // десять секунд без жодного тіку
    expect(beats.length - before).toBe(1);
    expect(beats.at(-1).time).toBe(10);
  });

  // заблокований телефон: таймер тікає раз на секунду. З запасом 0.1 с кліки йшли б з швидкістю таймера (так було),
  // а з далеким запасом — рівно в темп
  it('keeps the tempo when the timer is slowed down to once a second, if it looks far ahead', () => {
    const slowed = (lookahead) => {
      const { beats, scheduler } = setup({ bpm: 120 });
      scheduler.start(0);
      for (let now = 0; now <= 5; now += 1) scheduler.tick(now, lookahead);
      return beats.filter((b) => b.time <= 5);
    };
    const gaps = (beats) => beats.slice(1).map((b, i) => b.time - beats[i].time);
    expect(Math.max(...gaps(slowed(LOOKAHEAD)))).toBeGreaterThan(0.9); // вдвічі повільніше — те, що чув Kyrylo
    for (const gap of gaps(slowed(HIDDEN_LOOKAHEAD))) expect(gap).toBeCloseTo(0.5, 9);
  });

  it('takes back clicks scheduled far ahead: the next one is scheduled again, at the new tempo after it', () => {
    const { settings, beats, scheduler } = setup({ bpm: 120 });
    scheduler.start(0);
    scheduler.tick(0, HIDDEN_LOOKAHEAD); // 20 кліків наперед
    const first = beats.find((b) => b.time >= 1.1); // повернулись о 1.0: забираємо все від 1.5 (доля 3)
    beats.splice(beats.indexOf(first));
    scheduler.rewind(first.time, first.beat, first.beats);
    settings.bpm = 240;
    run(scheduler, 1.0, 2.0);
    expect(times(beats)).toEqual([0, 0.5, 1, 1.5, 1.75, 2]);
    expect(beats.map((b) => b.beat)).toEqual([0, 1, 2, 3, 0, 1]); // рахунок долей не збився
    expect(beats[4].accent).toBe(true);
  });

  it('starts a new bar on every start', () => {
    const { beats, scheduler } = setup({ bpm: 120 });
    scheduler.start(0);
    run(scheduler, 0, 0.5);
    scheduler.start(5);
    scheduler.tick(5);
    expect(beats.at(-1)).toEqual({ time: 5, beat: 0, beats: 4, accent: true });
  });
});

describe('takeSounded', () => {
  const queue = [{ time: 1, beat: 0 }, { time: 1.5, beat: 1 }, { time: 2, beat: 2 }];

  it('shows nothing before the first click sounds', () => {
    expect(takeSounded(queue, 0.9)).toEqual({ last: null, rest: queue });
  });

  it('shows the click that is sounding and keeps the ones still to come', () => {
    expect(takeSounded(queue, 1.2)).toEqual({ last: queue[0], rest: queue.slice(1) });
    expect(takeSounded(queue, 1.5)).toEqual({ last: queue[1], rest: queue.slice(2) });
  });

  it('after a sleep shows only the latest click, not every missed one', () => {
    expect(takeSounded(queue, 10)).toEqual({ last: queue[2], rest: [] });
  });
});
