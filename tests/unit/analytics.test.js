import { describe, it, expect } from 'vitest';
import { createTracker, sendToUmami } from '../../analytics.js';

describe('createTracker', () => {
  const setup = () => {
    const sent = [];
    return { sent, tracker: createTracker((name, data) => sent.push([name, data])) };
  };

  it('sends every event it is asked to track, with its data', () => {
    const { sent, tracker } = setup();
    tracker.track('time-signature', { signature: '3/4' });
    tracker.track('time-signature', { signature: '6/8' });
    expect(sent).toEqual([['time-signature', { signature: '3/4' }], ['time-signature', { signature: '6/8' }]]);
  });

  it('sends a once-per-visit event only the first time, whatever the data later', () => {
    const { sent, tracker } = setup();
    tracker.trackOnce('play', { bpm: 120 });
    tracker.trackOnce('play', { bpm: 90 });
    tracker.trackOnce('tap-tempo');
    tracker.trackOnce('tap-tempo');
    expect(sent).toEqual([['play', { bpm: 120 }], ['tap-tempo', undefined]]);
  });
});

describe('sendToUmami', () => {
  it('does nothing when the tracker is not on the page (blocked or not loaded)', () => {
    expect(() => sendToUmami('play')).not.toThrow();
  });

  it('hands the event to the Umami tracker when it is there', () => {
    const sent = [];
    globalThis.umami = { track: (...args) => sent.push(args) };
    try {
      sendToUmami('play', { bpm: 120 });
    } finally {
      delete globalThis.umami;
    }
    expect(sent).toEqual([['play', { bpm: 120 }]]);
  });
});
