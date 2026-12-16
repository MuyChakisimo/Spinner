// Entry point: wires state, the wheel stage, the spin modes, and the panels together.

import * as store from './store.js';
import { getSlices, sliceAt, resolveLabel, END } from './model.js';
import { applyResult, currentWheel, findWheel, finishRun, startWheel, nextOf } from './engine.js';
import { Stage } from './stage.js';
import { createSpinMode } from './mode-spin.js';
import { createDartMode } from './mode-dart.js';
import { createRouletteMode } from './mode-roulette.js';
import { createEditor } from './editor.js';
import { renderResults, renderHistory, showPopup } from './panels.js';
import { audio } from './audio.js';
import { debounce } from './util.js';
import { setupScreenLock } from './screen-lock.js';

const $ = (id) => document.getElementById(id);

const app = {
  state: store.load(),
  transitioning: false, // true between a result and showing the next wheel
};

const saveSoon = debounce(() => store.save(app.state), 300);
audio.enabled = app.state.settings.sound;

// ---------- Stage & modes ----------
const stage = new Stage($('stage'));
const modeApi = {
  land: (f) => onLand(f),
  miss: (msg) => showBanner(msg, ''),
};
const modes = [
  createSpinMode(stage, modeApi),
  createDartMode(stage, modeApi, app.state.settings),
  createRouletteMode(stage, modeApi),
];
let mode = modes.find((m) => m.id === app.state.settings.mode) || modes[0];

// ---------- App API used by the panels ----------
app.viewWheel = () => currentWheel(app.state);
app.isBusy = () => stage.busy || app.transitioning;

app.change = (what = {}) => {
  saveSoon();
  if (what.stage) refreshStage();
  if (what.title) $('wheelTitle').textContent = app.viewWheel().title || 'Untitled';
  if (what.editor) editor.render();
  else if (what.flow) editor.renderFlow();
  if (what.results) refreshPanels();
};

app.selectWheel = (id) => {
  app.state.currentWheelId = id;
  mode.reset?.();
  app.change({ stage: true, title: true, editor: true });
  hideBanner();
};

app.newRun = () => {
  finishRun(app.state, true);
  app.selectWheel(startWheel(app.state).id);
  app.change({ results: true });
};

app.clearHistory = () => {
  if (!confirm('Delete all saved runs from History? This cannot be undone.')) return;
  app.state.history = [];
  app.state.lastRunId = null;
  app.change({ results: true });
};

app.exportData = () => store.exportFile(app.state);
app.exportHistory = () => store.exportHistory(app.state.history);

app.importData = () => $('importInput').click();
$('importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const s = await store.importFile(file);
    if (!confirm('Replace all your current wheels and history with this file?')) return;
    replaceState(s);
  } catch (err) {
    alert(err.message || 'Could not read that file.');
  }
});

app.resetAll = () => {
  if (!confirm('Start over with the example wheels? Your current wheels and history will be deleted. (Export first if you want to keep them.)')) return;
  replaceState(store.sampleState());
};

function replaceState(s) {
  Object.assign(app.state.settings, s.settings); // modes hold a reference to settings
  s.settings = app.state.settings;
  app.state = s;
  audio.enabled = s.settings.sound;
  store.save(s);
  setMode(modes.find((m) => m.id === s.settings.mode) || modes[0]);
  app.selectWheel(currentWheel(s).id);
  refreshPanels();
}

// ---------- Rendering ----------
const editor = createEditor($('editor'), app);

/** Each mode can divide the wheel its own way (roulette uses repeated pockets). */
function slicesFor(w) {
  return mode.slicesFor ? mode.slicesFor(w) : getSlices(w);
}

function refreshStage() {
  const w = app.viewWheel();
  stage.setWheel(slicesFor(w), w.type === 'quick');
  updateControls();
}

// ---------- ☰ menu ----------
function setMenu(open) {
  $('drawer').classList.toggle('open', open);
  $('drawer').setAttribute('aria-hidden', String(!open));
  $('backdrop').classList.toggle('hidden', !open);
  $('menuBtn').setAttribute('aria-expanded', String(open));
  if (open) $('drawer').querySelector('select, input, button')?.focus();
  else $('menuBtn').focus();
}
const menuOpen = () => $('drawer').classList.contains('open');
$('menuBtn').addEventListener('click', () => setMenu(!menuOpen()));
$('closeMenu').addEventListener('click', () => setMenu(false));
$('backdrop').addEventListener('click', () => setMenu(false));

function refreshPanels() {
  renderResults($('results'), app);
  renderHistory($('history'), app);
}

function updateControls() {
  const empty = !getSlices(app.viewWheel()).length;
  $('primaryBtn').textContent = mode.button;
  $('primaryBtn').disabled = app.isBusy() || empty;
  $('modeName').textContent = mode.label;
  $('hint').textContent = empty ? 'This wheel has no available options. Add some or reset locks in the editor.' : mode.hint;
  $('dartAimWrap').classList.toggle('hidden', mode.id !== 'dart');
  $('modePrev').disabled = $('modeNext').disabled = app.isBusy();
  $('soundBtn').innerHTML = app.state.settings.sound ? '&#128266;' : '&#128263;';
}

function setMode(m) {
  mode = m;
  app.state.settings.mode = m.id;
  stage.setMode(m);
  refreshStage();
  saveSoon();
}

function showBanner(text, sub) {
  const b = $('banner');
  b.replaceChildren(text, ...(sub ? [Object.assign(document.createElement('small'), { textContent: sub })] : []));
  b.classList.add('show');
}
function hideBanner() {
  $('banner').classList.remove('show');
}

// ---------- Spinning ----------
function primary() {
  if (app.isBusy() || $('modal').classList.contains('hidden') === false) return;
  hideBanner();
  mode.primary();
  updateControls();
}

async function onLand(f) {
  const w = app.viewWheel();
  const slices = stage.slices; // the slices that were on screen during the spin
  if (!slices.length) return;
  const slice = sliceAt(slices, f);
  const item = slice.item;
  const label = resolveLabel(w, slice, f);
  const nextId = nextOf(app.state, w, item);
  const res = applyResult(app.state, w, item, label, mode.id);

  app.transitioning = true;
  audio.win();
  const nextWheel = nextId !== END ? findWheel(app.state, nextId) : null;
  showBanner(label, res.ended ? 'End of the run · saved to History' : `Next: ${nextWheel?.title || ''}`);
  store.save(app.state);
  refreshPanels();
  stage.flushPending();
  updateControls();

  if (item.popup || item.image) {
    await showPopup({ heading: w.title, result: label, image: item.image, message: item.popup });
  } else {
    await new Promise((r) => setTimeout(r, res.ended ? 1800 : 1300));
  }

  app.transitioning = false;
  if (res.goTo !== w.id || res.ended) {
    app.state.currentWheelId = res.goTo;
    mode.reset?.();
    app.change({ stage: true, title: true, editor: true });
    if (!res.ended) hideBanner();
  } else {
    // Same wheel again (loop): refresh in case options got locked
    app.change({ stage: true, editor: true });
  }
  updateControls();
}

// ---------- Events ----------
$('primaryBtn').addEventListener('click', primary);
$('stage').addEventListener('click', () => primary());
$('modePrev').addEventListener('click', () => { if (!app.isBusy()) setMode(modes[(modes.indexOf(mode) + modes.length - 1) % modes.length]); });
$('modeNext').addEventListener('click', () => { if (!app.isBusy()) setMode(modes[(modes.indexOf(mode) + 1) % modes.length]); });
$('dartAim').value = app.state.settings.dartAim;
$('dartAim').addEventListener('change', (e) => {
  app.state.settings.dartAim = e.target.value;
  mode.reset?.();
  stage.wake();
  saveSoon();
  updateControls();
});
$('soundBtn').addEventListener('click', () => {
  app.state.settings.sound = audio.enabled = !app.state.settings.sound;
  saveSoon();
  updateControls();
});
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t));
  $('results').classList.toggle('hidden', t.dataset.tab !== 'results');
  $('history').classList.toggle('hidden', t.dataset.tab !== 'history');
}));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuOpen() && $('modal').classList.contains('hidden')) { setMenu(false); return; }
  const typing = /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) || e.target.isContentEditable;
  if (e.code === 'Space' && !typing && !e.repeat && !menuOpen()) { e.preventDefault(); primary(); }
});
window.addEventListener('beforeunload', () => store.save(app.state));

// Keep the button state honest while a spin is running
setInterval(updateControls, 250);

// ---------- Start ----------
setupScreenLock();
stage.setMode(mode);
app.selectWheel(app.viewWheel().id);
refreshPanels();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker not registered', e));
}
