// The licence: classes per discipline, feats, robot goals, workshop (looks) and moving progress to another device.
import { h, btn, icon, show, page, sheet, robotName, robotPic, getSpec, allSpecs, prefs, savePrefs, mySpec, saveFile, pickFile, badge, pips, check, lock } from './kit.js';
import { segmented } from '../modes/common.js';
import { plateNumber } from '../specs.js';
import { isTouch } from '../store.js';
import { tell } from '../pad/glyph.js';
import { Store, Skills, Feats, Mastery, Looks } from '../../progress/index.js';
import { paintPlate } from './effects.js';
import { openDrill } from './today.js';
import { breakNote } from './results.js';

let tab = 'skills', robot = null;
export const open = (app, at) => licence(app, at);
/** Short line for a menu button. */
export function status() { const l = Skills.licence(); return Looks.unseen().length ? 'New unlock' : l ? Skills.CLASSES[l] : null; }

export function licence(app, at) {
  if (at) tab = at; const body = h('div', { class: 'body scroll pghub' }), fresh = Looks.unseen().length;
  const tabs = segmented('Show', [['skills', 'Licence'], ['feats', 'Feats'], ['robots', 'Robots'], ['shop', fresh ? 'Workshop (new)' : 'Workshop']], tab, v => { tab = v; draw(); }), draw = () => { body.replaceChildren(...({ skills, feats, robots, shop }[tab])(app, draw).filter(Boolean)); body.scrollTop = 0; }; draw();
  return show(app, page('Licence', () => app.go('menu'), h('div', { class: 'pgcol' }, h('div', { class: 'pgtabs' }, tabs), body), null, 'pgp pglic'));
}
const spread = (list, robotSpec) => list.map(s => Skills.pathOf(s, robotSpec));

function skills(app) {
  const spec = mySpec(), all = spread(Skills.SKILLS, spec), l = Skills.licence(), tip = Skills.advice(spec), at4 = all.filter(p => p.level > l).length, name = prefs.number ? `Team ${prefs.number}` : 'Driver';
  const card = h('div', { class: 'pgcard' }, h('div', { class: 'cl' }, badge(l, 104)), h('div', {}, h('h3', {}, l ? `Driver licence, ${Skills.CLASSES[l].toLowerCase()}` : 'Learner’s licence'), h('p', {}, name), h('p', { class: 'hint' }, l >= 5 ? 'Nothing left to prove. Go and drive the real one.' : `Get class ${l + 1} in 4 of the 6 skills to reach class ${l + 1}. You have ${at4} of 4.`)));
  const rows = all.map(p => { const o = h('details', { class: 'pgskill', open: tip?.id === p.id }, h('summary', {}, badge(p.level, 40), h('span', { class: 'tx' }, h('b', {}, p.name), h('small', {}, p.last ? `Last: ${p.last}` : p.why)), pips(p.level)), h('div', { class: 'in' }, p.max ? h('p', {}, 'Highest class. ' + p.why) : [h('p', { class: 'nx' }, h('b', {}, `For class ${p.level + 1}: `), p.match, p.drill && [', or in the drill: ', p.drill], '.', p.need > 1 && ` ${p.need} such results, you have ${p.have}.`), p.last && h('p', { class: 'hint' }, p.why), p.blocked && h('p', { class: 'note' }, p.blocked), h('div', { class: 'acts' }, p.drillId && !p.blocked && btn('Do the drill', () => openDrill(app, p.drillId, () => licence(app)), { cls: 'go' }), btn('Play a match', () => app.go('setup', 'match'), { cls: p.drillId && !p.blocked ? 'flat' : 'go' }))])); return o; });
  for (const r of rows) r.addEventListener('toggle', () => { if (r.open) for (const x of rows) if (x !== r) x.open = false; });
  return [card, h('div', { class: 'pgskills' }, rows), h('div', { class: 'pgkeep' }, h('p', { class: 'hint' }, 'Your progress is stored in this browser only.'), btn('Save to a file', () => saveFile('scrimyard-progress.json', Store.exportText(), 'application/json'), { cls: 'flat' }), btn('Load a file', () => pickFile('.json,application/json', t => { const e = Store.importText(t); app.notice(e || 'Progress added.'); if (!e) licence(app); }), { cls: 'flat' })), breakNote()];
}
function feats(app) {
  const all = Feats.openFeats(allSpecs()), n = all.filter(f => Feats.hasFeat(f.id)).length, touch = isTouch();
  return [h('p', { class: 'lead' }, `${n} of ${all.length} done. Each one is a rule or a skill that wins real matches.`), ...Feats.GROUPS.map(([g, name]) => h('section', { class: 'pgset' }, h('h3', {}, name), h('ul', {}, all.filter(f => f.g === g).map(f => { const on = Feats.hasFeat(f.id); return h('li', { class: on ? 'on' : '' }, check(on), h('div', {}, h('b', {}, f.name), h('p', {}, f.how), h('p', { class: 'learn' }, tell(f.learn, app.input, touch)))); }))))];
}
function robots(app, draw) {
  robot ||= prefs.robot; const spec = getSpec(robot) || mySpec(), done = Mastery.doneGoals(spec.id), goals = Mastery.goalsFor(spec), n = goals.filter(g => done[g.id]).length;
  const strip = h('div', { class: 'pgstrip scroll', role: 'group', 'aria-label': 'Robots' }, allSpecs().map(s => { const d = Mastery.doneGoals(s.id), k = Mastery.goalsFor(s).filter(g => d[g.id]).length; return h('button', { type: 'button', class: 'pgbot', 'data-id': s.id, 'aria-pressed': String(s.id === spec.id), onclick: () => { robot = s.id; draw(); } }, robotPic(s.id), h('span', {}, s.name), pips(k)); })); queueMicrotask(() => strip.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }));
  return [strip, h('section', { class: 'pgset' }, h('h3', {}, spec.name), h('p', { class: 'hint' }, n === 5 ? 'All five done. You know this robot.' : `${n} of 5 done. These goals show what this design is good at.`), h('ul', {}, goals.map(g => h('li', { class: done[g.id] ? 'on' : '' }, check(!!done[g.id]), h('div', {}, h('p', { class: 'big' }, g.text)))))), h('div', { class: 'acts' }, btn('Play a match', () => { prefs.robot = spec.id; savePrefs(); app.go('setup', 'match'); }, { cls: 'go', ic: 'play' }))];
}
function shop(app, draw) {
  const wear = Looks.wearing(), spec = mySpec(), num = prefs.number || plateNumber(spec, 'R1'), a = prefs.setup.alliance, unseen = Looks.unseen(), plate = id => paintPlate(h('canvas', { class: 'plate' }), { text: num, alliance: a, style: id });
  const input = h('input', { type: 'text', inputmode: 'numeric', maxlength: '5', placeholder: 'Your number', value: prefs.number || '', oninput: () => { input.value = input.value.replace(/\D/g, ''); prefs.number = input.value; savePrefs(); clearTimeout(input._t); input._t = setTimeout(() => { for (const c of document.querySelectorAll('.pglook canvas.plate')) paintPlate(c, { text: prefs.number || plateNumber(spec, 'R1'), alliance: a, style: c.dataset.s }); }, 150); } });
  const art = (slot, l) => { if (slot === 'plate') { const c = plate(l.id); c.dataset.s = l.id; return c; } if (slot === 'accent') return h('span', { class: 'sw', style: l.color ? { '--c': '#' + l.color.toString(16).padStart(6, '0') } : {} }); return h('span', { class: `fx ${slot}-${l.id}` }, h('i'), h('i'), h('i'), h('i')); };
  return [h('label', { class: 'field pgnum' }, h('span', { class: 'lab' }, 'Team number on your plate'), input), ...Looks.SLOTS.map(([slot, name]) => h('section', { class: 'pgset' }, h('h3', {}, name), h('div', { class: 'pglooks' }, Looks.LOOKS[slot].map(l => { const ok = l.unlock.ok(Store.get()); return h('button', { type: 'button', class: `pglook${ok ? '' : ' locked'}`, 'aria-pressed': String(wear[slot] === l.id), 'aria-disabled': String(!ok), onclick: () => { if (!ok) return app.notice(`${l.name}: ${need(l)}`); Looks.wear(slot, l.id); const top = document.querySelector('.pghub')?.scrollTop || 0; draw(); const b = document.querySelector('.pghub'); if (b) b.scrollTop = top; } }, h('span', { class: 'art' }, art(slot, l)), h('b', {}, l.name, unseen.includes(`${slot}.${l.id}`) && h('em', {}, 'New')), h('small', {}, ok ? wear[slot] === l.id ? 'On your robot' : 'Tap to use' : [lock(), l.unlock.text])); })))), h('p', { class: 'hint' }, 'Looks never change how a robot drives.')];
}
const need = l => l.unlock.feat ? Feats.featById(l.unlock.feat).how : l.unlock.text;
