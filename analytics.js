// Аналітика без cookies (Umami): що люди роблять на сторінці. Без DOM: куди слати, передають ззовні,
// тож тестується з підробкою. Сам трекер (umami.js) шле дані лише з kazachek.me (data-domains в index.html):
// з localhost і з тестів нічого не йде. Немає трекера (заблокував блокувальник реклами) — дії просто не рахуються
export function createTracker(send) {
  const sentOnce = new Set();
  return {
    track(name, data) {
      send(name, data);
    },
    // те, що цікавить «чи користувались», а не «скільки разів»: одна подія за відвідування сторінки
    trackOnce(name, data) {
      if (sentOnce.has(name)) return;
      sentOnce.add(name);
      send(name, data);
    },
  };
}

// трекер Umami кладе себе в window.umami; якщо його немає — нічого
export const sendToUmami = (name, data) => globalThis.umami?.track(name, data);
