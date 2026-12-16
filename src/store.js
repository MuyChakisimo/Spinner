// Saving and loading. Browser storage for now; the .exe version can swap
// load/save for a file next to the program without touching anything else.

import { createWheel, createOption, createRange, END } from './model.js';

const KEY = 'spinner.state.v1'; // internal name kept so existing saves still load
export const SCHEMA = 1;

export function sampleState() {
  const brand = createWheel('Model Kit Brand');
  const faction = createWheel('Faction');
  const character = createWheel('Character');
  const book = createWheel('Book');
  const page = createWheel('Page', 'quick');

  brand.options = ['Brand A', 'Brand B', 'Brand C', 'Brand D'].map(createOption);
  faction.options = ['Faction 1', 'Faction 2', 'Faction 3', 'Faction 4'].map(createOption);
  character.options = ['Character 1', 'Character 2', 'Character 3', 'Character 4', 'Character 5'].map(createOption);
  book.options = ['Book 1', 'Book 2', 'Book 3'].map(createOption);
  page.ranges = [createRange(10, 230)];

  // Advanced Order example from the sketches:
  // Brand A/C -> Faction -> Character -> Book -> Page -> END ; Brand B skips Faction.
  brand.defaultNext = faction.id;
  brand.options[1].next = character.id;
  faction.defaultNext = character.id;
  character.defaultNext = book.id;
  book.defaultNext = page.id;
  page.defaultNext = END;

  return {
    schema: SCHEMA,
    settings: { mode: 'spin', dartAim: 'player', sound: true },
    wheels: [brand, faction, character, book, page],
    startWheelId: brand.id,
    currentWheelId: brand.id,
    run: null,
    lastRunId: null,
    history: [],
  };
}

function isValid(s) {
  return s && typeof s === 'object' && Array.isArray(s.wheels) && s.wheels.length > 0 && Array.isArray(s.history);
}

/** Fill in fields added in later versions so old saves keep working. */
function normalize(s) {
  const base = sampleState();
  s.settings = { ...base.settings, ...(s.settings || {}) };
  for (const w of s.wheels) {
    const fresh = createWheel(w.title, w.type);
    for (const k of Object.keys(fresh)) if (w[k] === undefined) w[k] = k === 'options' || k === 'ranges' ? [] : fresh[k];
    w.options = w.options.map((o) => ({ ...createOption(), ...o }));
    w.ranges = w.ranges.map((r) => ({ ...createRange(), ...r }));
  }
  if (s.run === undefined) s.run = null;
  s.schema = SCHEMA;
  return s;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (isValid(s)) return normalize(s);
    }
  } catch (e) {
    console.warn('Could not load saved data', e);
  }
  return sampleState();
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.error('Save failed (storage full?)', e);
    return false;
  }
}

export function exportFile(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `rat-wheel-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importFile(file) {
  const s = JSON.parse(await file.text());
  if (!isValid(s)) throw new Error('This file is not a Rat Wheel save.');
  return normalize(s);
}

/** Shrink uploaded images so saves stay small. */
export function downscaleImage(file, maxSize = 320) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
