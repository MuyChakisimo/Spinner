// Game flow: applies a result, updates option locks, decides the next wheel ("Advanced Order"),
// and moves finished runs into History. Pure state changes: no DOM here.

import { END, INHERIT } from './model.js';
import { uid } from './util.js';

const MAX_STEPS = 50;      // safety stop for wheels that loop back on each other
const MAX_HISTORY = 500;

export function findWheel(state, id) {
  return state.wheels.find((w) => w.id === id) || null;
}

export function startWheel(state) {
  return findWheel(state, state.startWheelId) || state.wheels[0];
}

export function currentWheel(state) {
  return findWheel(state, state.currentWheelId) || startWheel(state);
}

/** Where a given item sends the run next (resolving INHERIT and missing wheels). */
export function nextOf(state, wheel, item) {
  const n = item && item.next && item.next !== INHERIT ? item.next : wheel.defaultNext;
  return n !== END && findWheel(state, n) ? n : END;
}

/**
 * Record a landed result.
 * Returns { label, goTo, ended } where goTo is the wheel id to show next.
 */
export function applyResult(state, wheel, item, label, mode) {
  const now = Date.now();

  if (wheel.type === 'default') {
    for (const o of wheel.options) {
      if (o !== item && o.lockLeft > 0) o.lockLeft--;
    }
    item.wins = (item.wins || 0) + 1;
    if (item.maxRepeats > 0 && item.wins >= item.maxRepeats) {
      item.lockLeft = Math.max(1, item.cooldown | 0);
      item.wins = 0;
    }
  }

  if (!state.run) state.run = { id: uid(), startedAt: now, steps: [] };
  state.run.steps.push({ wheelId: wheel.id, wheelTitle: wheel.title || 'Untitled', result: label, mode, at: now });

  let goTo = nextOf(state, wheel, item);
  if (state.run.steps.length >= MAX_STEPS) goTo = END;

  if (goTo === END) {
    finishRun(state, false);
    return { label, goTo: startWheel(state).id, ended: true };
  }
  return { label, goTo, ended: false };
}

/** Move the current run into History. incomplete = stopped before reaching END. */
export function finishRun(state, incomplete) {
  const run = state.run;
  state.run = null;
  if (!run || !run.steps.length) return;
  run.endedAt = Date.now();
  if (incomplete) run.incomplete = true;
  state.history.unshift(run);
  if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY;
  state.lastRunId = run.id;
}

/** The run to show in the Results tab: in progress, or the one that just finished. */
export function displayedRun(state) {
  return state.run || state.history.find((r) => r.id === state.lastRunId) || null;
}

/** Remove a wheel and repair every reference to it. */
export function removeWheel(state, id) {
  state.wheels = state.wheels.filter((w) => w.id !== id);
  for (const w of state.wheels) {
    if (w.defaultNext === id) w.defaultNext = END;
    for (const it of [...w.options, ...w.ranges]) if (it.next === id) it.next = INHERIT;
  }
  if (state.startWheelId === id) state.startWheelId = state.wheels[0]?.id;
  if (state.currentWheelId === id) state.currentWheelId = state.startWheelId;
}

export function resetLocks(wheel) {
  for (const o of wheel.options) { o.wins = 0; o.lockLeft = 0; }
}
