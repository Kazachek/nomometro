// один стан застосунку: усе, що бачить людина, малюється з нього, а дії людини міняють лише його.
// Без DOM, тож тестується окремо; збереження (фаза 4) і звук (фаза 3) теж братимуть усе звідси
export function createStore(initial) {
  let state = Object.freeze({ ...initial });
  const listeners = [];

  return {
    get: () => state,

    // міняє лише передані поля; слухачі дізнаються, що саме змінилось, і не чують «змін» без змін
    set(patch) {
      const changed = Object.keys(patch).filter((key) => {
        if (!(key in state)) throw new Error(`Unknown state field: ${key}`);
        return !Object.is(state[key], patch[key]);
      });
      if (changed.length === 0) return;
      state = Object.freeze({ ...state, ...patch });
      for (const listener of listeners) listener(state, changed);
    },

    subscribe(listener) {
      listeners.push(listener);
    },
  };
}
