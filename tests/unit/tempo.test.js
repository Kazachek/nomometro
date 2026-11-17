import { describe, it, expect } from 'vitest';
import { toFraction, toTickPosition } from '../../tempo.js';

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
