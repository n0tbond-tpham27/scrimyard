// How you drove in one match: the "Driving" part of the analysis. First the one or two things that matter, then the map, then everything else on demand.
import { h, btn, icon, segmented, robotName, getSpec } from '../modes/common.js';
import { drillById, blockedBy } from '../../modes/drills.js';
import { clockAt } from '../../analysis/analyse.js';
import { driving, softly, brief, handsText, LEAST, beyond, numbers, slowed, enough } from '../../driving/report.js';
import { put } from '../../driving/keep.js';
import { among } from '../analysis/charts.js';
import { base, paths, pairs, balls, spots } from './map.js';

let css; export const styles = () => css ||= new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./driving.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); });
const pc = v => v == null ? '-' : Math.round(v * 100) + '%', f1 = v => v == null ? '-' : v.toFixed(1), big = t => t[0].toUpperCase() + t.slice(1), sec = (t, cls, ...k) => h('section', { class: 'anpanel ' + cls }, t && h('h3', {}, t), ...k), more = (t, ...k) => h('details', { class: 'anhow drmore' }, h('summary', {}, t), h('div', {}, ...k));
export const points = (p, small = 'points') => h('b', { class: 'pts' }, h('small', {}, 'about'), String(Math.round(p)), h('small', {}, small));
/** Watch a moment. t: second of the log. */
export const eye = (watch, log, t, label) => watch && h('button', { type: 'button', class: 'anwatch', 'aria-label': `Watch ${label || clockAt(log, t)} in the replay`, onclick: () => watch(Math.max(0, t - 2)) }, icon('play', 20), clockAt(log, t));
/** The button to the drill, or null when this robot cannot do it. */
export const drill = (app, id, bot, back) => { const d = drillById(id), spec = getSpec(bot); if (!d || spec && blockedBy(d, spec)) return null; return btn(d.name, async () => (await import('../progress/index.js')).openDrill(app, id, back), { ic: 'watch', cls: 'alt' }); };

/** The report of a film, once per film and robot. me: another robot than the player's own, for several people at one device. */
export async function report(app, film, alive, me = film.head.me) {
  if (film.driving?.[me]) return film.driving[me]; const spec = getSpec(film.head.robots[me]?.id); if (me < 0 || !spec || film.head.thin || !film.balls.length) return null; film.specs = film.robots.map((r, i) => getSpec(film.head.robots[i].id) || spec); const r = await softly(driving(film, me, spec, app.fieldData), { ms: 6, alive }); if (!r) return null; r.spec = spec; return (film.driving ||= {})[me] = r;
}
/** Keeps the numbers of a match for "Your driving". */
export function keep(film, r) { const H = film.head; if (!r || H.me < 0 || r.s.me !== H.me || !H.id || !H.at || H.shared || !r.enough) return; const s = film.log.score, a = film.log.robots[H.me].a, S = [s.red.total, s.blue.total]; put({ id: H.id, at: H.at, bot: H.robots[H.me].id, you: S[a], opp: S[1 - a], b: brief(r.m, r.list) }); }

/** Fills the box in the analysis. o: its report, c: its context. */
export async function fill(box, o, c) {
  const { app, log } = c, say = t => box.replaceChildren(h('p', { class: 'lead' }, t)); await styles(); if (log.me < 0 || o.me !== log.me) return say('How somebody drives is worked out for your own robot only.');
  const film = await app.replays?.forLog({ log, at: c.at, names: c.names }); if (!film || film.head.thin) return say('The replay of this match is gone. How you drove can only be read from a replay.'); const r = await report(app, film, () => box.isConnected || !box.seen, log.me); box.seen = true; if (!r) return say('This match is too short to look at your driving.'); keep(film, r); if (!r.enough) return say('You drove too little in TELEOP to say how you drive. Play a whole match.');
  const watch = c.film && (t => app.replays.watch(film, { t, follow: log.me })); box.replaceChildren(...view(r, { app, log, watch, again: c.again })); box.dataset.ready = '1'; box.r = r;
}
export const NOCOST = 'We could not measure what this habit costs.';
const row = (a, r, c) => h('li', { class: 'anadv dradv' }, a.pts >= 1 ? points(a.pts) : h('b', { class: 'pts one' }, icon('next', 30)), h('div', {}, h('h4', {}, big(a.name)), h('p', {}, a.say), h('p', { class: 'do' }, a.do), h('p', { class: 'hint' }, a.pts >= 1 ? `Somewhere between ${Math.round(a.lo)} and ${Math.round(a.hi)} points.` : NOCOST), h('p', { class: 'drgo' }, a.at.slice(0, 3).map(t => eye(c.watch, c.log, t)))), drill(c.app, a.drill, r.s.log.robots[r.s.me].id, c.again));

export function view(r, c) {
  const { m, list, good, s } = r, dear = list.filter(a => a.pts >= LEAST), top = dear.slice(0, 2), rest = list.filter(a => !top.includes(a)), head = h('div', { class: 'drhead' }, h('h1', { class: 'anline' }, top.length ? big(top[0].name) + '.' : list.length ? 'No habit cost you much in this match.' : 'No driving habit stands out.'), h('p', { class: 'lead' }, r.style.join(' ')));
  return [h('div', { class: 'drtop' }, head, top.length ? h('ol', { class: 'drlist' }, top.map(a => row(a, r, c))) : null, good.length ? h('ul', { class: 'angood' }, good.map(t => h('li', {}, t))) : null),
    map(r, c), h('div', { class: 'drwide' },
      rest.length ? more(`${rest.length} ${top.length ? 'more ' : ''}${rest.length === 1 ? 'habit' : 'habits'}${dear.length > 2 ? '' : ' that cost little or nothing'}`, h('ol', { class: 'drlist' }, rest.map(a => row(a, r, c)))) : null,
      Object.assign(more('You at your best', best(r, c)), { open: !top.length }), r.lane || r.unused ? more('Ways you like', [r.lane && h('p', {}, r.lane.text), r.unused && h('p', {}, r.unused.text)]) : null, more('Under pressure', press(r, c)), more('At the shooting place', aim(m)), m.hands ? more('Your hands', h('ul', { class: 'drpress' }, handsText(m).map(t => h('li', {}, t))), h('p', { class: 'hint' }, 'All the way out on long drives and both hands at once is what quick drivers do. Your sticks are kept on this device only.')) : null, more('All numbers beside the bots', table(m)),
      h('p', { class: 'hint' }, 'Points: your own pace, and what this habit cost bots that were given it. Habits overlap, so do not add them up.'))];
}
function map(r, c) {
  const { s, m, L } = r, box = h('div', { class: 'anmapbox' }), under = h('div', { class: 'drunder' }), key = l => h('ul', { class: 'ankey' }, l.map(([k, t]) => h('li', {}, h('i', { class: 'k-' + k }), t))), D = c.app.fieldData;
  const go = l => h('p', { class: 'drgo' }, l.map((t, i) => h('span', {}, h('i', { class: 'drno' }, String(i + 1)), eye(c.watch, c.log, t))));
  const show = v => { const e = base(D, s.a); if (v === 'speed') { paths(e, s, [[0, s.n - 1]]); under.replaceChildren(key([['slow', 'Slow'], ['mid', 'Half speed'], ['fast', 'Fast']]), h('p', { class: 'hint' }, `${Math.round(m.dist)} m in TELEOP`)); }
    else if (v === 'ways') { const l = m.direct.legs.slice(0, 3); pairs(e, s, l); under.replaceChildren(l.length ? key([['yours', 'Your way'], ['short', 'Shortest free way']]) : '', l.length ? go(l.map(x => x.t0)) : h('p', {}, 'No drive was much longer than it had to be.')); }
    else if (v === 'balls') { const l = [...m.pick.list].filter(o => o.lost > .8).slice(0, 3); balls(e, s, l); under.replaceChildren(l.length ? key([['yours', 'Ball you took first'], ['short', 'Better first ball']]) : '', l.length ? go(l.map(x => x.t)) : h('p', {}, m.pick.n < 3 ? 'Too few balls to compare.' : 'You always chose a good ball first.')); }
    else { const n = spots(e, s, m); under.replaceChildren(key([['stop', `Stood still (${n.stop})`], ['over', `Drove past and back (${n.over})`], ['bump', `Hit something (${n.bump})`]])); } box.replaceChildren(e); };
  const seg = segmented('Map', [['speed', 'Speed'], ['ways', 'Ways'], ['balls', 'Balls'], ['spots', 'Stops']], 'speed', show); show('speed'); return h('section', { class: 'anpanel map drmap' }, seg, box, under);
}
const bar = (v, cls, t) => h('div', { class: 'drbar ' + cls }, h('i', { style: { width: Math.min(100, v * 100) + '%' } }), h('span', {}, t));
export function bars(b) { return h('div', { class: 'drbars' }, bar(b.best, 'on', `Your quickest quarter: ${pc(b.best)} or more`), bar(b.mid, '', `Usually: ${pc(b.mid)}`)); }
function best(r, c) { const b = r.best; if (!b) return h('p', {}, 'Too few longer drives in this match to compare you with yourself.'); return [h('p', {}, b.text), bars(b), h('p', {}, b.gain), h('p', { class: 'hint' }, '100% is a drive on the shortest free way with full speed. Nobody gets there on every drive, but you have shown the upper bar yourself.'), h('p', { class: 'drgo' }, h('b', {}, 'Your best drives'), b.top.map(x => eye(c.watch, c.log, x.t0)))]; }
function press(r, c) { return r.press.length ? h('ul', { class: 'drpress' }, r.press.map(p => h('li', { class: p.sure ? 'sure' : '' }, h('span', {}, p.text), p.enough && p.sure && p.at.length ? eye(c.watch, c.log, p.at[0]) : null)), r.press[0].k === 'defended' && r.press[0].sure ? h('li', { class: 'hint' }, slowed()) : null) : h('p', {}, 'Nothing in this match put you under pressure for long.'); }
function aim(m) { const a = m.aim; if (!a.n) return h('p', {}, 'No load to look at.'); const P = [['roll', 'Still rolling'], ['turn', 'Turning'], ['hold', 'Ready, but Shoot not pressed'], ['spin', 'Shoot pressed, no ball yet']]; return [h('table', { class: 'tbl' }, h('tbody', {}, P.map(([k, t]) => h('tr', {}, h('th', { scope: 'row' }, t), h('td', {}, f1(a[k]) + ' s'))))), h('p', { class: 'hint' }, `From arriving to the first ball, middle of ${a.n} ${a.n === 1 ? 'load' : 'loads'}. The parts are middles too, so they need not add up.`)]; }
/** What each number is called in the table, and how it is written. */
export const SHOW = { direct: ['Needed share of your way', pc], peak: ['Share of possible speed on long drives', pc], brake: ['Extra seconds before a goal', f1], after: ['Seconds stood still after the last shot', f1], stops: ['Seconds stood still without a reason', f1], creep: ['Seconds driven at a crawl', f1], bumps: ['Hits on walls and bars', v => String(v)], back: ['Drives that began the wrong way', v => String(v)], weave: ['Changes of bend in 10 m', f1], spin: ['Share of turning done on the spot', pc], side: ['Share of metres driven sideways', pc], pick: ['Seconds lost by the choice of ball', f1], part: ['Loads that had room for more', pc], place: ['Metres too far to the shooting place', f1], over: ['Ways past the shooting place', pc], again: ['Balls with a second try', pc], hold: ['Seconds ready without shooting', f1], react: ['Seconds until you leave a tipping HIVE', f1] };
export function table(m) { const N = numbers(m); return [h('table', { class: 'tbl ancyc drtab' }, h('thead', {}, h('tr', {}, ['', 'You', 'You among bots'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, Object.keys(SHOW).filter(id => N[id] && enough(id, N[id][0], N[id][1])).map(id => h('tr', {}, h('th', { scope: 'row' }, SHOW[id][0]), h('td', {}, SHOW[id][1](N[id][0])), h('td', { class: 'viz' }, among(beyond(id, N[id][0]), [-1, 0, 1], { lo: -1.6, hi: 2.4 })))))), h('p', { class: 'hint' }, 'Left is better. The mark is the middle of Medium and Hard bots. Only one of ten bots is further right than the thick line.')]; }
export { h, btn, icon, pc, f1, big, sec, more, robotName, slowed };
