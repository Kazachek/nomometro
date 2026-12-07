import { describe, it, expect } from 'vitest';
import { isNumberTap, TAP_SLOP, TAP_MAX_DURATION, TAP_REST } from '../../tap.js';

describe('isNumberTap', () => {
  it('takes a short touch that barely moved', () => {
    expect(isNumberTap(0, 80)).toBe(true);
    expect(isNumberTap(TAP_SLOP, TAP_MAX_DURATION)).toBe(true);
  });

  it('ignores a finger that slid away, say from the tempo scale', () => {
    expect(isNumberTap(TAP_SLOP + 1, 80)).toBe(false);
  });

  it('ignores a long press', () => {
    expect(isNumberTap(0, TAP_MAX_DURATION + 1)).toBe(false);
  });

  it('ignores a tap right after the previous toggle, so rhythmic tapping does not flicker it', () => {
    expect(isNumberTap(0, 80, TAP_REST - 1)).toBe(false);
    expect(isNumberTap(0, 80, TAP_REST)).toBe(true);
  });
});
