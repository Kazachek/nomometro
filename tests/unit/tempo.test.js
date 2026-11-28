import { describe, it, expect } from 'vitest';
import { clampTempo, toFraction, toTickPosition, tempoFromDrag, tempoFromPosition, HOLD_DELAY, HOLD_SPEEDUP, holdInterval, recordTap, tempoFromTaps, TAP_RESET, TAP_INTERVALS, getTempoTerm, describeTempo, beatsPerBar } from '../../tempo.js';

describe('clampTempo', () => {
  it('keeps the tempo within the range', () => {
    expect(clampTempo(29, 30, 280)).toBe(30);
    expect(clampTempo(281, 30, 280)).toBe(280);
    expect(clampTempo(120, 30, 280)).toBe(120);
  });

  it('rounds to a whole number', () => {
    expect(clampTempo(92.6, 30, 280)).toBe(93);
  });

  it('gives null for something that is not a number', () => {
    expect(clampTempo(Number.NaN, 30, 280)).toBeNull();
    expect(clampTempo(Infinity, 30, 280)).toBeNull();
  });
});

describe('toFraction', () => {
  it('maps the ends of the range to 0 and 1', () => {
    expect(toFraction(30, 30, 280)).toBe(0);
    expect(toFraction(280, 30, 280)).toBe(1);
  });

  it('maps the middle of the range to 0.5', () => {
    expect(toFraction(155, 30, 280)).toBe(0.5);
  });
});

describe('toTickPosition', () => {
  it('puts the ends on the first and last tick', () => {
    expect(toTickPosition(0, 50)).toBe(0);
    expect(toTickPosition(1, 50)).toBe(49);
  });

  it('lands between ticks for values in between', () => {
    expect(toTickPosition(0.5, 50)).toBe(24.5);
  });
});

describe('tempoFromDrag', () => {
  // доріжка 250px на 30–280: рівно 1 BPM на піксель
  it('keeps the tempo where it was grabbed until the pointer moves', () => {
    expect(tempoFromDrag(120, 0, 250, 30, 280)).toBe(120);
  });

  it('raises the tempo when dragged up and lowers it when dragged down', () => {
    expect(tempoFromDrag(120, -40, 250, 30, 280)).toBe(160);
    expect(tempoFromDrag(120, 40, 250, 30, 280)).toBe(80);
  });

  it('scales the move to the length of the track', () => {
    expect(tempoFromDrag(120, -50, 500, 30, 280)).toBe(145);
  });
});

describe('recordTap', () => {
  it('starts counting from the first tap', () => {
    expect(recordTap([], 1000)).toEqual([1000]);
  });

  it('adds taps that come in time', () => {
    expect(recordTap([0, 500], 1000)).toEqual([0, 500, 1000]);
  });

  it('keeps a 2 s gap, so 30 BPM can be tapped even a little late', () => {
    expect(recordTap([0], 2000)).toEqual([0, 2000]);
    expect(recordTap([0], TAP_RESET)).toEqual([0, TAP_RESET]);
  });

  it('starts again after a longer pause', () => {
    expect(recordTap([0, 500, 1000], 1000 + TAP_RESET + 1)).toEqual([1000 + TAP_RESET + 1]);
  });

  it('keeps only the taps for the last few gaps', () => {
    let taps = [];
    for (let t = 0; t <= 5000; t += 500) taps = recordTap(taps, t);
    expect(taps).toHaveLength(TAP_INTERVALS + 1);
    expect(taps.at(-1)).toBe(5000);
  });
});

describe('tempoFromTaps', () => {
  it('has no tempo from a single tap', () => {
    expect(tempoFromTaps([])).toBeNull();
    expect(tempoFromTaps([1000])).toBeNull();
  });

  it('turns the gap between taps into BPM', () => {
    expect(tempoFromTaps([0, 500])).toBe(120);
    expect(tempoFromTaps([0, 1000, 2000])).toBe(60);
  });

  it('averages an uneven hand', () => {
    // 480, 520, 490, 510 мс — у середньому 500, тобто 120
    expect(tempoFromTaps([0, 480, 1000, 1490, 2000])).toBe(120);
  });
});

describe('getTempoTerm', () => {
  it('names each range from its lower bound', () => {
    expect(getTempoTerm(30).name).toBe('Largo');
    expect(getTempoTerm(44).name).toBe('Largo');
    expect(getTempoTerm(45).name).toBe('Lento');
    expect(getTempoTerm(65).name).toBe('Lento');
    expect(getTempoTerm(66).name).toBe('Adagio');
    expect(getTempoTerm(76).name).toBe('Andante');
    expect(getTempoTerm(108).name).toBe('Moderato');
    expect(getTempoTerm(112).name).toBe('Allegretto');
    expect(getTempoTerm(120).name).toBe('Allegro');
    expect(getTempoTerm(155).name).toBe('Allegro');
    expect(getTempoTerm(156).name).toBe('Vivace');
    expect(getTempoTerm(168).name).toBe('Presto');
    expect(getTempoTerm(199).name).toBe('Presto');
    expect(getTempoTerm(200).name).toBe('Prestissimo');
    expect(getTempoTerm(280).name).toBe('Prestissimo');
  });

  it('gives a meaning for every tempo in the slider range', () => {
    for (let bpm = 30; bpm <= 280; bpm++) {
      expect(getTempoTerm(bpm).meaning).toBeTruthy();
    }
  });
});

describe('describeTempo', () => {
  it('reads the tempo with its term', () => {
    expect(describeTempo(92)).toBe('92 beats per minute, Andante');
    expect(describeTempo(30)).toBe('30 beats per minute, Largo');
    expect(describeTempo(280)).toBe('280 beats per minute, Prestissimo');
  });

  it('uses a term that was already looked up', () => {
    expect(describeTempo(92, 'Andante')).toBe('92 beats per minute, Andante');
  });
});

describe('beatsPerBar', () => {
  it('takes the top number of the time signature', () => {
    expect(beatsPerBar('2/4')).toBe(2);
    expect(beatsPerBar('4/4')).toBe(4);
    expect(beatsPerBar('7/8')).toBe(7);
    expect(beatsPerBar('12/8')).toBe(12);
  });
});

describe('tempoFromPosition', () => {
  // шкала: min на висоті 500 px (нижня риска), max — на 100 px (верхня); y росте вниз, як у браузері
  it('gives min at the bottom tick, max at the top one and the middle in between', () => {
    expect(tempoFromPosition(500, 500, 100, 30, 280)).toBe(30);
    expect(tempoFromPosition(100, 500, 100, 30, 280)).toBe(280);
    expect(tempoFromPosition(300, 500, 100, 30, 280)).toBe(155);
  });

  it('goes past the ends when the finger does — clampTempo keeps it in range', () => {
    expect(tempoFromPosition(20, 500, 100, 30, 280)).toBeGreaterThan(280);
    expect(tempoFromPosition(560, 500, 100, 30, 280)).toBeLessThan(30);
  });
});

describe('holdInterval', () => {
  it('waits before the first repeat, so a plain press is one step', () => {
    expect(HOLD_DELAY).toBeGreaterThanOrEqual(300);
  });

  it('steps slowly at first and faster after holding for a while', () => {
    expect(holdInterval(HOLD_DELAY)).toBe(150);
    expect(holdInterval(HOLD_SPEEDUP - 1)).toBe(150);
    expect(holdInterval(HOLD_SPEEDUP)).toBe(50);
    expect(holdInterval(10000)).toBe(50);
  });
});
