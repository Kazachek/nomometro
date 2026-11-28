import { describe, it, expect } from 'vitest';
import { shouldCloseSheet, SHEET_CLOSE_SHARE, SHEET_FLICK_SPEED, SHEET_FLICK_DISTANCE } from '../../sheet.js';

describe('shouldCloseSheet', () => {
  const height = 760;

  it('closes once the panel is pulled down past a quarter of its height', () => {
    expect(shouldCloseSheet(height * SHEET_CLOSE_SHARE + 1, 0, height)).toBe(true);
    expect(shouldCloseSheet(height * SHEET_CLOSE_SHARE - 1, 0, height)).toBe(false);
  });

  it('closes on a quick flick even if it is short, but not on a tiny twitch', () => {
    expect(shouldCloseSheet(SHEET_FLICK_DISTANCE + 8, SHEET_FLICK_SPEED + 0.1, height)).toBe(true);
    expect(shouldCloseSheet(SHEET_FLICK_DISTANCE - 8, 3, height)).toBe(false);
    expect(shouldCloseSheet(SHEET_FLICK_DISTANCE + 8, SHEET_FLICK_SPEED - 0.1, height)).toBe(false);
  });

  it('never closes on a pull up or no pull at all', () => {
    expect(shouldCloseSheet(0, 5, height)).toBe(false);
    expect(shouldCloseSheet(-100, 5, height)).toBe(false);
  });
});
