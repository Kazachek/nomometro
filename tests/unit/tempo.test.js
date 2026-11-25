import { describe, it, expect } from 'vitest';
import { clampTempo, toFraction, toTickPosition, tempoFromDrag, getTempoTerm, describeTempo, beatsPerBar } from '../../tempo.js';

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
    expect(describeTempo(92)).toBe('92 BPM, Andante');
    expect(describeTempo(30)).toBe('30 BPM, Largo');
    expect(describeTempo(280)).toBe('280 BPM, Prestissimo');
  });

  it('uses a term that was already looked up', () => {
    expect(describeTempo(92, 'Andante')).toBe('92 BPM, Andante');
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
