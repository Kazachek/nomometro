// закриття інфо-панелі свайпом униз на телефоні, як нижні панелі в застосунках. Без DOM — тестується окремо

// відпустили далі за чверть висоти панелі — закрити
export const SHEET_CLOSE_SHARE = 0.25;
// або коротким швидким рухом: швидше за 0.5 px/мс і хоч трохи вниз (щоб випадковий смик пальцем не закривав)
export const SHEET_FLICK_SPEED = 0.5; // px/мс
export const SHEET_FLICK_DISTANCE = 32; // px

// distance — на скільки панель потягли вниз (px), velocity — швидкість у мить відпускання (px/мс, униз додатна),
// height — висота панелі
export function shouldCloseSheet(distance, velocity, height) {
  if (distance <= 0) return false;
  if (distance > height * SHEET_CLOSE_SHARE) return true;
  return velocity > SHEET_FLICK_SPEED && distance > SHEET_FLICK_DISTANCE;
}
