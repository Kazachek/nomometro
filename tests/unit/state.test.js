import { describe, it, expect, vi } from 'vitest';
import { createStore } from '../../state.js';

const initial = { bpm: 120, signature: '4/4', accented: true, theme: null };

describe('createStore', () => {
  it('starts from the initial state', () => {
    expect(createStore(initial).get()).toEqual(initial);
  });

  it('changes only the given fields', () => {
    const store = createStore(initial);
    store.set({ bpm: 92 });
    expect(store.get()).toEqual({ ...initial, bpm: 92 });
  });

  it('tells listeners the new state and what changed', () => {
    const store = createStore(initial);
    const listener = vi.fn();
    store.subscribe(listener);

    store.set({ signature: '6/8', accented: true });

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith({ ...initial, signature: '6/8' }, ['signature']);
  });

  it('stays quiet when nothing changes', () => {
    const store = createStore(initial);
    const listener = vi.fn();
    store.subscribe(listener);

    store.set({ bpm: 120, theme: null });

    expect(listener).not.toHaveBeenCalled();
  });

  it('refuses fields it does not know', () => {
    expect(() => createStore(initial).set({ tempo: 92 })).toThrow('Unknown state field: tempo');
  });

  it('cannot be changed from outside, only through set', () => {
    const store = createStore(initial);
    expect(() => { store.get().bpm = 1; }).toThrow();
    expect(store.get().bpm).toBe(120);
  });
});
