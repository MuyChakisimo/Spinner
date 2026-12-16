// Left-hand panel (Results + History) and the pop-up dialog.

import { h, fill, formatDateTime } from './util.js';
import { displayedRun } from './engine.js';

const MODE_NAMES = { spin: 'Spin', dart: 'Dart', roulette: 'Roulette' };

export function renderResults(el, app) {
  const s = app.state;
  const run = displayedRun(s);
  if (!run) {
    fill(el, h('div', { class: 'empty' }, 'Spin the wheel to start. Each result shows up here.'));
    return;
  }
  const inProgress = run === s.run;
  fill(el, 
    h('div', { class: 'status' + (inProgress ? '' : ' done') },
      inProgress ? `Run in progress (${run.steps.length} so far)` : `Run complete · ${formatDateTime(run.endedAt)}`),
    h('table', { class: 'res-table' },
      h('tbody', null, run.steps.map((st, i) =>
        h('tr', { class: i === run.steps.length - 1 ? 'latest' : '' },
          h('td', null, st.wheelTitle), h('td', null, st.result))))),
    inProgress && h('div', { class: 'btn-row', style: { marginTop: '12px' } },
      h('button', { class: 'btn', onClick: app.newRun, title: 'Stop this run, save it to History, and start over' }, 'Start new run')),
  );
}

export function renderHistory(el, app) {
  const list = app.state.history;
  if (!list.length) {
    fill(el, h('div', { class: 'empty' }, 'Finished runs are saved here with their date and results.'));
    return;
  }
  fill(el, 
    h('div', { class: 'btn-row', style: { marginBottom: '10px', justifyContent: 'space-between', alignItems: 'center' } },
      h('span', { class: 'muted small' }, `${list.length} run${list.length === 1 ? '' : 's'}`),
      h('span', { class: 'btn-row' },
        h('button', { class: 'btn', onClick: app.exportHistory, title: 'Save History as a spreadsheet (.csv) for Excel or Google Sheets' }, 'Export'),
        h('button', { class: 'btn danger', onClick: app.clearHistory }, 'Clear'))),
    list.map((run) => h('div', { class: 'hist-item' },
      h('header', null,
        h('span', null, formatDateTime(run.startedAt)),
        h('span', null, [...new Set(run.steps.map((x) => MODE_NAMES[x.mode] || ''))].filter(Boolean).join(', ') + (run.incomplete ? ' · stopped early' : ''))),
      h('div', { class: 'chain' }, run.steps.map((st, i) => [
        i > 0 && h('span', { class: 'muted' }, '›'),
        h('span', { class: 'chip', title: st.wheelTitle }, `${st.wheelTitle}: `, h('b', null, st.result)),
      ])),
    )),
  );
}

/** Show a pop-up; resolves when closed. */
export function showPopup({ heading, result, image, message }) {
  const modal = document.getElementById('modal');
  return new Promise((resolve) => {
    const close = () => {
      modal.classList.add('hidden');
      document.removeEventListener('keydown', onKey);
      resolve();
    };
    const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close(); } };
    const btn = h('button', { class: 'btn accent', onClick: close }, 'Continue');
    fill(modal, h('div', { class: 'modal-card' },
      h('h3', null, heading),
      h('div', { class: 'big' }, result),
      image && h('img', { src: image, alt: '' }),
      message && h('p', null, message),
      btn,
    ));
    modal.onclick = (e) => { if (e.target === modal) close(); };
    modal.classList.remove('hidden');
    document.addEventListener('keydown', onKey);
    btn.focus();
  });
}
