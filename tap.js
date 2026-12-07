// що вважати тапом пальцем по числу темпу (Play/Pause на сенсорному екрані). Без DOM — тестується окремо

// лише короткий дотик без руху: палець, що з'їхав зі шкали чи протягнувся, або затримався, — не тап
export const TAP_SLOP = 10; // px
export const TAP_MAX_DURATION = 400; // мс
// після перемикання наступні тапи якийсь час не діють: випадковий подвійний тап не скасовує сам себе.
// Тапи рідші за цей час (звичайний темп) перемикають щоразу, як кнопка Play
export const TAP_REST = 300; // мс

// moved — на скільки зрушив палець від місця дотику (px), duration — скільки тримали (мс),
// sinceToggle — скільки минуло від попереднього перемикання тапом (мс)
export function isNumberTap(moved, duration, sinceToggle = Infinity) {
  return moved <= TAP_SLOP && duration <= TAP_MAX_DURATION && sinceToggle >= TAP_REST;
}
