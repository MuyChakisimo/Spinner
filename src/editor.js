// Right-hand panel: manage wheels, their options, and the Advanced Order (which wheel comes next).

import { h, fill } from './util.js';
import * as rng from './rng.js';
import { END, INHERIT, createWheel, createOption, createRange, paletteColor } from './model.js';
import { findWheel, startWheel, removeWheel, resetLocks, nextOf } from './engine.js';
import { downscaleImage } from './store.js';

export function createEditor(root, app) {
  const expanded = new Set(); // option ids with details open
  let flowEl = null;
  let wheelSelect = null;

  const wheel = () => app.viewWheel();

  function nextSelect(value, onChange, { inherit = false } = {}) {
    const sel = h('select', { onChange: (e) => onChange(e.target.value) },
      inherit && h('option', { value: INHERIT }, 'Wheel default'),
      h('option', { value: END }, 'End'),
      app.state.wheels.map((w) => h('option', { value: w.id }, `→ ${w.title || 'Untitled'}`)),
    );
    sel.value = value;
    return sel;
  }

  // ---------- Wheels & order ----------
  function wheelsSection() {
    const s = app.state;
    wheelSelect = h('select', { onChange: (e) => app.selectWheel(e.target.value) },
      s.wheels.map((w) => h('option', { value: w.id }, w.title || 'Untitled')));
    wheelSelect.value = wheel().id;

    const startSel = h('select', {
      onChange: (e) => { s.startWheelId = e.target.value; app.change({ editor: true }); },
    }, s.wheels.map((w) => h('option', { value: w.id }, w.title || 'Untitled')));
    startSel.value = startWheel(s).id;

    return h('div', { class: 'section' },
      h('h2', null, 'Advanced Order'),
      h('label', { class: 'field' }, h('span', null, 'Current wheel'), wheelSelect),
      h('div', { class: 'btn-row', style: { marginBottom: '10px' } },
        h('button', { class: 'btn', onClick: addWheel }, '+ Add Wheel'),
        h('button', { class: 'btn', onClick: duplicateWheel }, 'Duplicate'),
        h('button', { class: 'btn danger', onClick: deleteWheel, disabled: s.wheels.length <= 1 }, 'Remove'),
      ),
      h('label', { class: 'field' }, h('span', null, 'Every run starts with'), startSel),
    );
  }

  function addWheel() {
    const w = createWheel(`Wheel ${app.state.wheels.length + 1}`);
    app.state.wheels.push(w);
    app.selectWheel(w.id);
  }

  function duplicateWheel() {
    const src = wheel();
    const copy = structuredClone(src);
    copy.id = createWheel().id;
    copy.title = `${src.title} (copy)`;
    for (const it of [...copy.options, ...copy.ranges]) it.id = createOption().id;
    app.state.wheels.splice(app.state.wheels.indexOf(src) + 1, 0, copy);
    app.selectWheel(copy.id);
  }

  function deleteWheel() {
    if (app.isBusy()) return;
    const w = wheel();
    if (!confirm(`Remove the wheel "${w.title}"? Options pointing to it will fall back to their wheel's default.`)) return;
    removeWheel(app.state, w.id);
    app.selectWheel(app.state.currentWheelId);
  }

  // ---------- Current wheel ----------
  function wheelSection() {
    const w = wheel();
    const title = h('input', {
      type: 'text', value: w.title, placeholder: 'Wheel title',
      onInput: (e) => {
        w.title = e.target.value;
        wheelSelect.selectedOptions[0].textContent = w.title || 'Untitled';
        app.change({ title: true, flow: true });
      },
      onChange: () => app.change({ editor: true }),
    });
    const seg = h('div', { class: 'seg' },
      h('button', { class: w.type === 'default' ? 'on' : '', onClick: () => setType('default') }, 'Default'),
      h('button', { class: w.type === 'quick' ? 'on' : '', onClick: () => setType('quick') }, 'Quick (numbers)'),
    );
    return h('div', { class: 'section' },
      h('h2', null, 'Wheel'),
      h('label', { class: 'field' }, h('span', null, 'Title'), title),
      h('div', { class: 'field' }, seg),
      h('label', { class: 'field' }, h('span', null, 'After this wheel, go to'),
        nextSelect(w.defaultNext, (v) => { w.defaultNext = v; app.change({ flow: true }); })),
    );
  }

  function setType(type) {
    const w = wheel();
    if (w.type === type) return;
    w.type = type;
    if (type === 'quick' && !w.ranges.length) w.ranges.push(createRange(1, 100));
    if (type === 'default' && !w.options.length) w.options.push(createOption('Option A', 0));
    app.change({ stage: true, editor: true });
  }

  // ---------- Default wheel: options ----------
  function optionsSection() {
    const w = wheel();
    const anyLocked = w.options.some((o) => o.lockLeft > 0 || o.wins > 0);
    return h('div', { class: 'section' },
      h('h2', null, 'Options',
        h('span', { class: 'btn-row' },
          h('button', {
            class: 'icon-btn small' + (w.locked ? ' active' : ''),
            title: w.locked ? 'Unlock editing' : 'Lock editing (prevents accidental changes)',
            onClick: () => { w.locked = !w.locked; app.change({ editor: true }); },
          }, w.locked ? '🔒' : '🔓'),
          h('button', {
            class: 'btn', title: 'Shuffle the order of the options',
            onClick: () => { rng.shuffle(w.options); app.change({ stage: true, editor: true }); },
          }, 'Shuffle'),
        ),
      ),
      h('div', { class: 'opt-list' }, w.options.map((o, i) => optionRow(w, o, i))),
      h('div', { class: 'btn-row', style: { marginTop: '8px' } },
        !w.locked && h('button', { class: 'btn', onClick: () => addOption(w, w.options.length) }, '+ Add option'),
        anyLocked && h('button', { class: 'btn', onClick: () => { resetLocks(w); app.change({ stage: true, editor: true }); } }, 'Reset locks'),
      ),
      h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, 'Tip: press Enter in an option to add a new one below it.'),
    );
  }

  function addOption(w, index) {
    const o = createOption('', w.options.length);
    w.options.splice(index, 0, o);
    app.change({ stage: true, editor: true });
    root.querySelector(`[data-opt="${o.id}"]`)?.focus();
  }

  function optionRow(w, o, i) {
    const open = expanded.has(o.id);
    const status = o.lockLeft > 0 ? `locked ${o.lockLeft}` : '';
    const text = h('input', {
      type: 'text', class: 'opt-text', value: o.text, placeholder: `Option ${i + 1}`,
      readOnly: w.locked, 'data-opt': o.id,
      onInput: (e) => { o.text = e.target.value; app.change({ stage: true, flow: true }); },
      onKeydown: (e) => {
        if (e.key === 'Enter' && !w.locked) { e.preventDefault(); addOption(w, i + 1); }
      },
    });
    return h('div', { class: 'opt' + (o.enabled ? '' : ' off') },
      h('div', { class: 'opt-row' },
        h('input', {
          type: 'checkbox', checked: o.enabled, title: o.enabled ? 'On (click to grey out)' : 'Greyed out',
          onChange: (e) => { o.enabled = e.target.checked; app.change({ stage: true, editor: true }); },
        }),
        h('input', {
          type: 'color', value: o.color, title: 'Slice colour',
          onInput: (e) => { o.color = e.target.value; app.change({ stage: true }); },
        }),
        text,
        status && h('span', { class: 'opt-badge', title: 'Spins left until it unlocks' }, '🔒' + o.lockLeft),
        h('button', {
          class: 'icon-btn small', title: 'More settings',
          onClick: () => { open ? expanded.delete(o.id) : expanded.add(o.id); app.change({ editor: true }); },
        }, open ? '▴' : '▾'),
        !w.locked && h('button', {
          class: 'icon-btn small', title: 'Delete option',
          onClick: () => { w.options.splice(i, 1); app.change({ stage: true, editor: true }); },
        }, '✕'),
      ),
      open && optionDetails(w, o),
    );
  }

  function optionDetails(w, o) {
    const fileInput = h('input', {
      type: 'file', accept: 'image/*', hidden: true,
      onChange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        o.image = await downscaleImage(f);
        app.change({ stage: true, editor: true });
      },
    });
    return h('div', { class: 'opt-details' },
      h('div', { class: 'field' },
        h('span', { class: 'muted small' }, 'Background image'),
        h('div', { class: 'btn-row', style: { alignItems: 'center', marginTop: '4px' } },
          o.image && h('img', { class: 'thumb', src: o.image, alt: '' }),
          h('button', { class: 'btn', onClick: () => fileInput.click() }, o.image ? 'Change' : 'Add image'),
          o.image && h('button', { class: 'btn danger', onClick: () => { o.image = null; app.change({ stage: true, editor: true }); } }, 'Remove'),
          fileInput,
        ),
      ),
      h('label', { class: 'field' }, h('span', null, 'Pop-up message when it wins'),
        h('textarea', {
          rows: 2, value: o.popup, placeholder: 'Optional',
          onInput: (e) => { o.popup = e.target.value; app.change({}); },
        })),
      h('label', { class: 'field' }, h('span', null, 'When it wins, go to'),
        nextSelect(o.next, (v) => { o.next = v; app.change({ flow: true }); }, { inherit: true })),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, h('span', null, 'Lock after N wins (0 = never)'),
          h('input', {
            type: 'number', min: 0, value: o.maxRepeats,
            onChange: (e) => { o.maxRepeats = Math.max(0, parseInt(e.target.value, 10) || 0); app.change({}); },
          })),
        h('label', { class: 'field' }, h('span', null, 'Unlock after N spins'),
          h('input', {
            type: 'number', min: 1, value: o.cooldown, disabled: !o.maxRepeats,
            onChange: (e) => { o.cooldown = Math.max(1, parseInt(e.target.value, 10) || 1); app.change({}); },
          })),
      ),
      o.maxRepeats > 0 && h('p', { class: 'muted small', style: { margin: 0 } },
        o.lockLeft > 0 ? `Locked: unlocks in ${o.lockLeft} spin(s).` : `Won ${o.wins} of ${o.maxRepeats} before locking.`),
    );
  }

  // ---------- Quick wheel: number ranges ----------
  function rangesSection() {
    const w = wheel();
    return h('div', { class: 'section' },
      h('h2', null, 'Number ranges'),
      w.ranges.map((r, i) => {
        const num = (key) => h('input', {
          type: 'number', value: r[key],
          onInput: (e) => {
            const v = parseInt(e.target.value, 10);
            r[key] = Number.isNaN(v) ? NaN : v;
            app.change({ stage: true });
          },
          onChange: () => app.change({ editor: true }),
        });
        const invalid = !(Number.isInteger(r.min) && Number.isInteger(r.max) && r.min <= r.max);
        return h('div', null,
          h('div', { class: 'range-row' },
            h('span', { style: { width: '12px', height: '12px', borderRadius: '3px', background: paletteColor(i), flex: 'none' } }),
            num('min'), h('span', { class: 'muted' }, '–'), num('max'),
            w.ranges.length > 1 && h('button', {
              class: 'icon-btn small', title: 'Remove range',
              onClick: () => { w.ranges.splice(i, 1); app.change({ stage: true, editor: true }); },
            }, '✕'),
          ),
          w.ranges.length > 1 && h('div', { class: 'range-row small' }, h('span', { class: 'muted' }, 'then'),
            nextSelect(r.next, (v) => { r.next = v; app.change({ flow: true }); }, { inherit: true })),
          invalid && h('p', { class: 'small', style: { color: 'var(--accent-2)', margin: '0 0 6px' } }, 'The first number must be smaller or equal to the second.'),
        );
      }),
      h('button', {
        class: 'btn', onClick: () => {
          const last = w.ranges[w.ranges.length - 1];
          const start = last && Number.isInteger(last.max) ? last.max + 10 : 1;
          w.ranges.push(createRange(start, start + 20));
          app.change({ stage: true, editor: true });
        },
      }, '+ Add another range'),
      h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, 'Every number in every range has the same chance.'),
    );
  }

  // ---------- Flow overview ----------
  function renderFlow() {
    if (!flowEl) return;
    const s = app.state;
    const visit = (w, path) => {
      if (path.has(w.id)) return h('li', null, h('span', { class: 'loop' }, `↻ back to ${w.title || 'Untitled'}`));
      const p = new Set(path).add(w.id);
      const items = w.type === 'quick' ? w.ranges : w.options.filter((o) => o.text.trim());
      const groups = new Map();
      for (const it of items) {
        const n = nextOf(s, w, it);
        if (!groups.has(n)) groups.set(n, []);
        groups.get(n).push(w.type === 'quick' ? `${it.min}–${it.max}` : it.text);
      }
      if (!groups.size) groups.set(nextOf(s, w, null), []);
      const many = groups.size > 1;
      return h('li', null,
        h('span', { class: 'node' }, w.title || 'Untitled'),
        h('ul', null, [...groups].map(([n, labels]) => {
          const via = many ? h('span', { class: 'via' }, `${labels.join(', ')}: `) : null;
          if (n === END) return h('li', null, via, h('span', { class: 'end' }, 'END'));
          const target = findWheel(s, n);
          return many ? h('li', null, via, h('ul', null, visit(target, p))) : visit(target, p);
        })),
      );
    };
    fill(flowEl, h('ul', null, visit(startWheel(s), new Set())));
  }

  function flowSection() {
    flowEl = h('div', { class: 'flow' });
    renderFlow();
    return h('div', { class: 'section' }, h('h2', null, 'Order overview'), flowEl);
  }

  // ---------- Save data ----------
  function dataSection() {
    return h('div', { class: 'section' },
      h('h2', null, 'Backup'),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onClick: app.exportData }, 'Export'),
        h('button', { class: 'btn', onClick: app.importData }, 'Import'),
        h('button', { class: 'btn danger', onClick: app.resetAll }, 'Start over'),
      ),
      h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, 'Changes save automatically on this device. Export makes a backup file (wheels + history) you can Import on another device. For a spreadsheet of results, use Export in the History tab.'),
    );
  }

  return {
    render() {
      const scroll = root.scrollTop;
      const w = wheel();
      fill(root, 
        wheelsSection(),
        wheelSection(),
        w.type === 'quick' ? rangesSection() : optionsSection(),
        flowSection(),
        dataSection(),
      );
      root.scrollTop = scroll;
    },
    renderFlow,
  };
}
