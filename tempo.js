// чиста логіка темпу: без DOM, тож її можна тестувати окремо

export function toFraction(value, min, max) {
  return (value - min) / (max - min);
}

export function toTickPosition(fraction, tickCount) {
  return fraction * (tickCount - 1);
}
