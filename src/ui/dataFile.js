// Settings, Game: everything saved in this browser into one file, and back (shared/keep.js).
import { h, btn } from './dom.js';
import { saveFile } from './progress/kit.js';
import { pack, unpack, restore, MAX } from '../shared/keep.js';

export function dataFile() {
  const note = h('p', { class: 'hint', role: 'status' }), ask = h('div', { class: 'grp' });
  const say = text => { ask.replaceChildren(); note.textContent = text; };
  const chosen = async f => {
    let keys = null; try { if (f.size <= MAX) keys = unpack(await f.text()); } catch { /* cannot be read */ }
    if (!keys) return say('This file cannot be loaded. Nothing was changed.');
    note.textContent = 'The file replaces what is saved in this browser.'; queueMicrotask(() => ask.scrollIntoView?.({ block: 'nearest' }));
    ask.replaceChildren(btn('Load it', () => { if (restore(keys)) location.reload(); else say('There is no room in this browser. Nothing was changed.'); }), btn('Cancel', () => say(''), { cls: 'flat' }));
  };
  const pick = () => { const i = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { const f = i.files[0]; i.remove(); if (f) chosen(f); } }); document.body.append(i); i.click(); };
  const save = () => { try { saveFile('scrimyard-data.json', pack(), 'application/json'); say(''); } catch { say('This browser does not let the game save anything.'); } };
  return h('div', { class: 'grp' }, btn('Save my data to a file', save, { cls: 'flat' }), btn('Load from file', pick, { cls: 'flat' }), note, ask);
}
