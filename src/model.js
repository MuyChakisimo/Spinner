// Data shapes and wheel geometry.
//
// Every spin mode lands on a *position* (a fraction 0..1 around the wheel), and the
// slice under that position is the result. Slice sizes come from weightOf(), so
// adding weighted slices later only means changing weightOf() and adding a field
// to the editor: every mode stays fair automatically.

import { uid } from './util.js';

export const END = 'END';
export const INHERIT = 'inherit';

export const PALETTE = [
  '#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5',
  '#f78c6b', '#83d483', '#4cc9f0', '#f15bb5', '#fee440',
  '#00bbf9', '#e76f51',
];

export function paletteColor(i) {
  return PALETTE[i % PALETTE.length];
}

export function createOption(text = '', index = 0) {
  return {
    id: uid(),
    text,
    color: paletteColor(index),
    image: null,        // data URL (downscaled)
    enabled: true,      // false = greyed out, never lands
    popup: '',          // message shown when this option wins
    next: INHERIT,      // INHERIT | END | wheel id
    maxRepeats: 0,      // lock after this many wins (0 = never)
    cooldown: 1,        // spins of this wheel before it unlocks
    wins: 0,            // runtime: wins since last lock
    lockLeft: 0,        // runtime: spins left until unlocked
  };
}

export function createRange(min = 1, max = 10) {
  return { id: uid(), min, max, next: INHERIT };
}

export function createWheel(title = 'New Wheel', type = 'default') {
  return {
    id: uid(),
    title,
    type,               // 'default' (text options) | 'quick' (number ranges)
    locked: false,      // protects options from accidental edits/deletes
    defaultNext: END,   // where to go after this wheel unless an option says otherwise
    options: type === 'default'
      ? ['Option A', 'Option B', 'Option C', 'Option D'].map(createOption)
      : [],
    ranges: type === 'quick' ? [createRange(1, 100)] : [],
  };
}

/**
 * Relative size of a slice. Equal chance for every option today.
 * Quick wheels: each *number* has equal chance, so a range's size is its count.
 * FUTURE weighted slices: multiply by (item.weight ?? 1) here.
 */
export function weightOf(item, wheel) {
  if (wheel.type === 'quick') return Math.max(0, item.max - item.min + 1);
  return 1;
}

export function isRangeValid(r) {
  return Number.isInteger(r.min) && Number.isInteger(r.max) && r.min <= r.max;
}

export function isOptionAvailable(o) {
  return o.enabled && !(o.lockLeft > 0) && o.text.trim() !== '';
}

/** Items that can currently be landed on. */
export function activeItems(wheel) {
  if (wheel.type === 'quick') return wheel.ranges.filter(isRangeValid);
  return wheel.options.filter(isOptionAvailable);
}

/** Slices: [{item, start, end, color, label}] with start/end as fractions 0..1, clockwise from the top. */
export function getSlices(wheel) {
  const items = activeItems(wheel);
  const weights = items.map((it) => weightOf(it, wheel));
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) return [];
  let acc = 0;
  return items.map((item, i) => {
    const start = acc / total;
    acc += weights[i];
    const end = acc / total;
    const quick = wheel.type === 'quick';
    return {
      item,
      start,
      end,
      color: quick ? paletteColor(wheel.ranges.indexOf(item)) : item.color,
      label: quick ? (item.min === item.max ? String(item.min) : `${item.min} – ${item.max}`) : item.text,
      image: quick ? null : item.image,
    };
  });
}

/**
 * Roulette pockets: every option gets the same number of pockets, spread around the
 * wheel in repeating order (A B C A B C ...), aiming for about `target` pockets total.
 * FUTURE weighted slices: give each option round(weight * perOption) pockets.
 * Quick wheels keep their continuous ranges (each number still equally likely).
 */
export function getPocketSlices(wheel, target = 24) {
  const base = getSlices(wheel);
  if (wheel.type === 'quick' || !base.length) return base;
  const perOption = Math.max(1, Math.round(target / base.length));
  const total = base.length * perOption;
  const out = [];
  for (let k = 0; k < perOption; k++) {
    base.forEach((s, i) => {
      const n = out.length;
      out.push({ ...s, start: n / total, end: (n + 1) / total, pocket: true });
    });
  }
  return out;
}

export function sliceAt(slices, f) {
  for (const s of slices) if (f >= s.start && f < s.end) return s;
  return slices[slices.length - 1];
}

/** The text result for a landing position. Quick wheels map the position inside a range to a number. */
export function resolveLabel(wheel, slice, f) {
  if (wheel.type !== 'quick') return slice.item.text;
  const { min, max } = slice.item;
  const count = max - min + 1;
  const local = (f - slice.start) / (slice.end - slice.start);
  return String(Math.min(max, min + Math.floor(local * count)));
}
