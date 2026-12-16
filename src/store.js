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

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Save a file. On phones/tablets, use the share sheet when available (installed
 * PWAs, especially on iPhone, often ignore normal downloads); otherwise download.
 */
export async function saveFile(blob, filename) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare) {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: filename });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return; // user closed the share sheet
        // anything else: fall through to a normal download
      }
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Full backup: wheels, settings and history. */
export function exportFile(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  return saveFile(blob, `rat-wheel-${today()}.json`);
}

const MODE_NAMES = { spin: 'Spin', dart: 'Dart', roulette: 'Roulette' };

/** History as a spreadsheet (CSV): one row per spin, opens in Excel / Google Sheets. */
export function historyToCSV(history) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [['Run', 'Date', 'Time', 'Step', 'Wheel', 'Result', 'Spin style', 'Run status']];
  // Oldest run first, so run numbers count up like a log
  [...history].reverse().forEach((run, i) => {
    run.steps.forEach((st, j) => {
      const d = new Date(st.at);
      rows.push([
        i + 1,
        d.toLocaleDateString(),
        d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        j + 1,
        st.wheelTitle,
        st.result,
        MODE_NAMES[st.mode] || st.mode || '',
        run.incomplete ? 'Stopped early' : 'Complete',
      ]);
    });
  });
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function exportHistory(history) {
  // The BOM makes Excel read accents/emoji correctly
  const blob = new Blob(['﻿' + historyToCSV(history)], { type: 'text/csv;charset=utf-8' });
  return saveFile(blob, `rat-wheel-history-${today()}.csv`);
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
