// Randomness lives in one place so it can be audited or swapped.
// Uses the browser's cryptographic generator, which is unbiased and not seedable/predictable.

const buf = new Uint32Array(1);

/** Uniform float in [0, 1). */
export function random() {
  crypto.getRandomValues(buf);
  return buf[0] / 4294967296;
}

/** Uniform float in [lo, hi). */
export function range(lo, hi) {
  return lo + random() * (hi - lo);
}

/** Unbiased integer in [0, n). */
export function int(n) {
  if (n <= 0) return 0;
  const limit = Math.floor(4294967296 / n) * n;
  let x;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % n;
}

/** Standard normal sample (Box-Muller). */
export function gaussian() {
  let u = 0;
  while (u === 0) u = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

/** Fisher-Yates shuffle, in place. */
export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
