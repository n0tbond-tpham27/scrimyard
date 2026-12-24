// A new tournament: who plays, and what. Few choices; the rest is folded away with its usual values.
import { h, btn, icon, segmented, show, page, prefs, LEVEL, allSpecs, getSpec } from '../modes/common.js';
import { select } from '../dom.js';
import { DRILLS, blockedBy, drillById } from '../../modes/drills.js';
import * as S from '../../tourney/state.js';
import * as Store from '../../tourney/store.js';
import { choices, matchesFor } from '../../tourney/plan.js';
import { KIND } from '../../tourney/text.js';
import { about, robotName } from './words.js';
import { devices, hasKeys } from './devices.js';

const FINALS = { none: 'None', final: 'Final of two', semis: 'Semifinals', double: 'Double elimination' };
const LINES = { race: 'Tip your HIVE three times, as fast as you can. No AUTO, alone on the FIELD.', full: 'AUTO and TELEOP alone on the FIELD. Your points count, what you give away with fouls is taken off.' };
let draft = null, more = false; // what was typed stays until the page is closed

/** go: { back(), started(T) } */
export function setup(app, go) {
  const was = Store.last(), robots = allSpecs(), known = id => robots.some(s => s.id === id); if (!draft) draft = { opts: { ...was.opts, robot: was.opts?.robot === '' ? '' : known(was.opts?.robot) ? was.opts.robot : prefs.robot }, people: [] };
  const D = draft, P = D.people, list = h('ul', { class: 'tnpeople' }), side = h('div', { class: 'tnopts' }), sum = h('p', { class: 'tnsum', role: 'status' }), start = btn('Start', begin, { cls: 'go big', ic: 'play' });
  const old = (Array.isArray(was.people) ? was.people : []).filter(p => p && S.cleanName(p.name)).slice(0, S.MAX), same = old.length > 1 && btn(`The same ${old.length} as last time`, () => { for (const p of old) add([p.name], known(p.robot) ? p.robot : ''); draw(); }, { cls: 'flat', ic: 'link2' });
  const box = h('input', { type: 'text', class: 'tnname', maxlength: '4000', placeholder: 'Name', autocomplete: 'off', autocapitalize: 'words', spellcheck: false, enterkeyhint: 'enter', 'aria-label': 'Name of a driver', value: D.typed || '', oninput: () => { D.typed = box.value; }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); take(); } }, onpaste: e => { const t = e.clipboardData?.getData('text') || ''; if (S.namesIn(t).length > 1) { e.preventDefault(); add(S.namesIn(t)); draw(); } } });
  /** Names into the list; what does not fit is said. */
  function add(names, robot = '') { for (const n of names) { if (P.length >= S.MAX) { app.notice(`A tournament has room for ${S.MAX} people.`); break; } P.push({ name: S.freeName(S.cleanName(n), P.map(p => p.name)), robot: robot || (known(prefs.robot) ? prefs.robot : robots[0].id) }); } }
  function take() { const l = S.namesIn(box.value); if (l.length) { add(l); box.value = D.typed = ''; draw(); } box.focus(); }
  function begin() { take(); if (P.length < S.MIN || why()) return draw(); const o = S.options(D.opts, P.length), T = S.create({ people: P, opts: o, seed: Math.random() * 2 ** 31 | 0, at: Date.now() }); Store.remember({ opts: D.opts, people: P.map(p => ({ ...p })) }); draft = null; const kept = Store.save(T); go.started(T); if (!kept) app.notice('This browser does not let the game save anything. The tournament lasts until you close the page.'); }
  /** Why it cannot begin yet, or ''. */
  const why = () => { const o = S.options(D.opts, Math.max(P.length, 2)); if (P.length < S.MIN) return P.length ? 'One more person, please.' : 'Type the names of the people who play, or paste a list.'; const bad = o.kind === 'solo' && blockedFor(o); return bad ? `${robotName(bad)} cannot do this drill. Choose another robot.` : ''; };
  const blockedFor = o => { const d = drillById(o.what); return d && (o.robot ? [o.robot] : P.map(p => p.robot)).find(id => getSpec(id) && blockedBy(d, getSpec(id))); };
  function people() {
    const own = D.opts.robot === ''; list.replaceChildren(...P.map((p, i) => h('li', {}, h('b', { translate: 'no' }, p.name), own && h('select', { 'aria-label': 'Robot', onchange: e => { p.robot = e.target.value; draw(); } }, robots.map(s => h('option', { value: s.id, selected: s.id === p.robot }, robotName(s.id)))), h('button', { type: 'button', class: 'tnx', 'aria-label': 'Take this name out', onclick: () => { P.splice(i, 1); draw(); } }, icon('bin', 22)))));
    list.classList.toggle('own', own); if (same) same.hidden = P.length > 0;
  }
  function draw() {
    const n = Math.max(P.length, 2), o = S.options(D.opts, n), set = (k, v) => { D.opts = { ...D.opts, [k]: v }; draw(); } /* only what was really chosen: usual values follow the number of people */, duel = o.kind === 'duel', need = 2 * o.size, places = devices(app, need).length; people();
    const two = segmented('How many at once', [[1, '1 against 1'], [2, '2 against 2']], o.size, v => set('size', +v)); if (P.length < 3) for (const b of two.querySelectorAll('[data-v="2"]')) b.disabled = true;
    const det = h('details', { class: 'more', ontoggle: () => { more = det.open; } }, h('summary', {}, 'More options'), h('div', { class: 'grp' }, duel ? [segmented('Matches for each person', choices(n, o.size).map(c => [c, String(c)]), o.each, v => set('each', +v)), segmented('Finals', S.finalsFor(n, o.size).map(f => [f, FINALS[f]]), o.finals, v => set('finals', v)),
        segmented(o.size === 1 ? 'AI partners' : 'AI drivers for empty seats', (o.size === 1 ? S.LEVELS : S.LEVELS.slice(1)).map(l => [l, LEVEL[l] || 'None']), o.size === 2 && o.bots === 'none' ? 'rookie' : o.bots, v => set('bots', v)), h('p', { class: 'hint' }, 'Both sides get the same robot and the same level of AI driver.')]
      : [segmented('Runs for each person', [1, 2, 3].map(c => [c, String(c)]), o.rounds, v => set('rounds', +v)), h('p', { class: 'hint' }, 'The best run counts. In each round everybody has the same field and the same luck.')])); det.open = more;
    side.replaceChildren(...[segmented('What kind', [['solo', 'Drive-off'], ['duel', 'Matches']], o.kind, v => set('kind', v)), h('p', { class: 'hint' }, duel ? 'People drive against each other. Everybody plays equally often, with ranking points as at an event.' : 'One after the other, everybody the same task. The quickest and fairest way to see who drives best.'),
      duel ? [two, segmented('Game', [['match', 'Full match'], ['tips', '3 TIPs']], o.game, v => set('game', v)), h('p', { class: 'hint' }, o.game === 'match' ? 'AUTO and two minutes, about 3 minutes in all. The robots drive AUTO themselves.' : 'The first side with 3 TIPs wins. Takes about a minute.'), places < need && h('p', { class: 'note' }, places < 2 ? hasKeys() ? 'Connect controllers.' : 'On this screen one person at a time can drive. Connect controllers for matches, or choose the drive-off.' : `${need} people drive at once. Now there is room for ${places}: connect ${need - places === 1 ? 'one more controller' : `${need - places} more controllers`}.`)]
        : [select('Task', [['race', KIND.race], ['full', 'Full match alone'], ...DRILLS.map(d => [d.id, d.name])], o.what, v => set('what', v)), h('p', { class: 'hint' }, LINES[o.what] || drillById(o.what).goal)],
      select('Robot', [...robots.map(s => [s.id, `${robotName(s.id)} for everybody`]), ['', 'Everybody chooses']], o.robot, v => set('robot', v)), det].flat().filter(Boolean));
    const w = why(), k = duel ? matchesFor(n, o.each, o.size) : n * o.rounds, t = about(S.duration(o, n)); start.disabled = !!w; const text = duel ? `${k} ${k === 1 ? 'match' : 'matches'}${{ none: '', final: ', then a final', semis: ', then semifinals and final', double: ', then double elimination' }[o.finals]}.` : `${k} runs.`; sum.replaceChildren(w || h('b', {}, `${text} ${t[0].toUpperCase()}${t.slice(1)}.`));
  }
  const el = page('New tournament', go.back, h('div', { class: 'body split tnnew' }, h('div', { class: 'now scroll' }, h('h3', {}, 'Who plays?'), h('div', { class: 'tnadd' }, box, btn('Add', take, { cls: '' })), h('p', { class: 'hint' }, 'Names stay on this device. You can paste a whole list.'), same, list), h('div', { class: 'pane scroll' }, side)), [sum, start], 'tn'); draw(); return show(app, el);
}
