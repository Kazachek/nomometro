import { describe, it, expect } from 'vitest';
import { STORAGE_KEY, loadSettings, saveSettings, changesSettings } from '../../settings.js';

const limits = { min: 30, max: 280, signatures: ['2/4', '3/4', '4/4', '6/8'] };

// підробка localStorage: лише те, чим користується settings.js
function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value); },
  };
}
const withSaved = (value) => fakeStorage({ [STORAGE_KEY]: JSON.stringify(value) });

describe('loadSettings', () => {
  it('gives back everything that was saved', () => {
    const saved = { bpm: 92, signature: '6/8', accented: false, theme: 'night' };
    expect(loadSettings(withSaved(saved), limits)).toEqual(saved);
  });

  it('gives nothing when nothing was saved, so the page starts from its defaults', () => {
    expect(loadSettings(fakeStorage(), limits)).toEqual({});
  });

  it('skips only the fields that no longer make sense', () => {
    const saved = { bpm: 500, signature: '11/16', accented: 'yes', theme: 'sepia' };
    expect(loadSettings(withSaved(saved), limits)).toEqual({});
    expect(loadSettings(withSaved({ ...saved, bpm: 92 }), limits)).toEqual({ bpm: 92 });
  });

  it('takes only whole tempos within the range', () => {
    expect(loadSettings(withSaved({ bpm: 92.5 }), limits)).toEqual({});
    expect(loadSettings(withSaved({ bpm: '92' }), limits)).toEqual({});
    expect(loadSettings(withSaved({ bpm: 30 }), limits)).toEqual({ bpm: 30 });
    expect(loadSettings(withSaved({ bpm: 280 }), limits)).toEqual({ bpm: 280 });
    expect(loadSettings(withSaved({ bpm: 29 }), limits)).toEqual({});
  });

  it('ignores anything other than the four settings, playing included', () => {
    expect(loadSettings(withSaved({ playing: true, extra: 1 }), limits)).toEqual({});
  });

  it('survives broken JSON, a non-object and a blocked storage', () => {
    expect(loadSettings(fakeStorage({ [STORAGE_KEY]: '{not json' }), limits)).toEqual({});
    expect(loadSettings(withSaved(42), limits)).toEqual({});
    expect(loadSettings(withSaved(null), limits)).toEqual({});
    const blocked = { getItem: () => { throw new DOMException('denied', 'SecurityError'); } };
    expect(loadSettings(blocked, limits)).toEqual({});
    expect(loadSettings(null, limits)).toEqual({});
  });
});

describe('saveSettings', () => {
  const state = { bpm: 92, signature: '6/8', accented: false, theme: 'day', playing: true };

  it('saves the four settings but not whether it is playing', () => {
    const storage = fakeStorage();
    saveSettings(storage, state);
    expect(JSON.parse(storage.data[STORAGE_KEY])).toEqual({ bpm: 92, signature: '6/8', accented: false, theme: 'day' });
  });

  it('does not save a theme the person never picked, so it keeps following the system', () => {
    const storage = fakeStorage();
    saveSettings(storage, { ...state, theme: null });
    expect(JSON.parse(storage.data[STORAGE_KEY])).not.toHaveProperty('theme');
  });

  it('round-trips through loadSettings', () => {
    const storage = fakeStorage();
    saveSettings(storage, state);
    expect(loadSettings(storage, limits)).toEqual({ bpm: 92, signature: '6/8', accented: false, theme: 'day' });
  });

  it('keeps quiet when the storage is full or blocked', () => {
    const full = { setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } };
    expect(() => saveSettings(full, state)).not.toThrow();
    expect(() => saveSettings(null, state)).not.toThrow();
  });
});

describe('changesSettings', () => {
  it('is true only for changes to what is saved', () => {
    expect(changesSettings(['bpm'])).toBe(true);
    expect(changesSettings(['theme'])).toBe(true);
    expect(changesSettings(['playing'])).toBe(false);
  });
});

// скрипт у <head> index.html читає збережену тему сам (до settings.js, щоб тема не блимала) — і мусить читати
// той самий ключ. Інакше, перейменувавши ключ тут, тема мовчки почала б блимати, а жоден інший тест цього б не помітив
describe('the inline theme script in index.html', () => {
  it('reads the same storage key as settings.js', async () => {
    const { readFile } = await import('node:fs/promises');
    const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
    const keys = [...html.matchAll(/localStorage\.getItem\((['"])(.+?)\1\)/g)].map((m) => m[2]);
    expect(keys).toEqual([STORAGE_KEY]);
  });
});
