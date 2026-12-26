// One ranked match in the page: puts it on the field, writes the driver's input down, keeps the logbook up to date and decides how it ends.
import { h, btn, sheet, prefs, getSpec, signed, pct } from './kit.js';
import { autoOf } from '../autoPick.js';
import { withVariant } from '../../render/assets.js';
import { redCard } from '../stats.js';
import { verdict } from '../../shared/verdict.js';
import * as Rec from '../../modes/records.js';
import * as Store from '../../ranked/store.js';
import * as Book from '../../ranked/book.js';
import { propose, chance, rate, cfgOf } from '../../ranked/match.js';
import { Recorder, setup, encode, dataPrint } from '../../ranked/replay.js';
import { allSpecs } from '../../render/assets.js';

export const SLOW = .6, MARKED = .9;                         // a match slower than 60 % of real time does not count; below 90 % the logbook says so
export const BUILD = /\/live\/(\w+)\//.exec(import.meta.url)?.[1] || 'dev';
const newId = () => { const a = new Uint32Array(2); crypto.getRandomValues(a); return Date.now().toString(36) + '-' + a[0].toString(36); }, newSeed = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; };

/** The match that is waiting: it stays the same until it is played, so nobody can turn it down for a better one. */
export function nextMatch(S = Store.standing()) {
  const have = allSpecs().map(s => s.id), ok = m => m && [m.partner, ...m.opps].every(b => have.includes(b.robot)); let n = Store.get().next; if (ok(n)) return n;
  n = { id: newId(), ...propose(S.me, { seed: newSeed(), games: S.games + (S.total.n ? 1 : 0), robots: have }) }; Store.change(d => { if (!ok(d.next)) d.next = n; }); return Store.get().next || n;
}
/** What the driver brings along. */
export const mine = app => { const s = withVariant(getSpec(prefs.robot), prefs.variant[prefs.robot]); return { robot: s.id, variant: s.variant, auto: autoOf(app) }; };

/** One tap: the waiting match starts. over(outcome) shows the result; back() is where leaving leads. */
export function play(app, { over, back }) {
  const S = Store.standing(), m = nextMatch(S), me = mine(app), cfg = cfgOf(m, me), resolve = (id, v) => withVariant(getSpec(id), v), { robots, options } = setup(cfg, app.fieldData, resolve), R = { m, me, cfg, S, id: m.id, ended: false };
  return app.play({ mode: 'match', robots: robots.map(({ start, ...r }) => r), seed: m.seed, options, ranked: R, noRestart: true, leaveLabel: 'Leave the match',
    onReady: p => attach(app, p, R), onEnd: p => over(finish(app, p, R), p), onLeave: () => { if (R.ended || !R.begun) return back(); if (R.over()) return app.resume(); /* played to the end: the result comes in a moment */ askLeave(app, R, back); },
    stake: () => !R.begun || R.ended || R.over() ? null : `You lose ${cost(R)} points.`, quit: () => { if (R.begun && !R.ended && !R.over()) lose(R); } }); // to a friend's lobby (ui/online/invites.js)
}
function attach(app, p, R) {
  const rec = R.rec = p.far ? p.far.record(R.cfg) : new Recorder(p.sim, R.cfg, () => p.manual || p.cmd), start = p.sim.match.start, step = p.step.bind(p), free = Store.hold(R.id); let last = 0, simAt = 0; R.real = R.sim = 0;
  const now = () => { const s = p.sim.match.score, a = p.me.alliance; return { you: s[a].total, opp: s[a === 'red' ? 'blue' : 'red'].total }; };
  R.now = now; R.over = () => p.sim.match.phase === 'post'; R.stop = () => { clearInterval(R.beat); free(); }; const gone = p.dispose.bind(p); p.dispose = () => { R.stop(); gone(); };
  // It counts from the start of AUTO on. Before that, somebody who goes back has not seen anything of the match.
  p.sim.match.start = () => { start(); if (R.begun) return; R.begun = true; Store.change(d => { Book.begin(d, { ...R.m, ...R.me }, Date.now()); }); };
  R.beat = setInterval(() => { if (R.begun && !R.ended) Store.change(d => { const o = d.open[R.id]; if (o) Object.assign(o, { beat: Date.now() }, now()); }); }, 5000);
  p.step = dt => { const t = performance.now(), d = (t - last) / 1000, live = p.sim.match.phase === 'teleop' || p.sim.match.phase === 'auto' && p.driving; last = t; step(dt); if (live && d < 1) { R.real += d; R.sim += p.sim.time - simAt; } simAt = p.sim.time; };
}
export const pace = R => R.real > 20 ? Math.min(1, R.sim / R.real) : 1;
/** The match is over. Returns {id, S (before), T (after), line, m, verdict, voided, replay (promise of the text)}.
 *  voided: why it does not count: 'slow', 'gone' (the logbook was deleted during the match) or 'twice' (the same match has ended in another tab); then there is no line. */
function finish(app, p, R) {
  R.ended = true; R.stop(); const s = p.sim.match.score, a = p.me.alliance, { you, opp } = R.now(), card = redCard(p.sim, p.me), v = verdict({ you, opp, card }), score = v.score, k = pace(R), slow = k < SLOW, at = Date.now(), out = { id: R.id, S: R.S, m: R.m, verdict: v, score, you, opp, card, pace: k, R, voided: null };
  Rec.addMatch(Rec.entryFrom(p.sim, p.me, { kind: 'ranked', label: 'Climb', stats: p.stats }));
  Store.change(d => { if (!d.open[R.id]) out.voided = [...d.matches, ...d.voids].some(m => m.id === R.id) ? 'twice' : 'gone'; else if (slow) { out.voided = 'slow'; Book.drop(d, R.id, 'slow', at); } else Book.finish(d, R.id, { score, how: 'played', you, opp, card, pace: k < MARKED ? +k.toFixed(2) : 0 }, at); }); out.T = Store.standing(); out.line = out.voided ? null : out.T.log.find(l => l.id === R.id) || null; out.kept = Store.kept(); p.reportInputs = () => out.replay; if (!out.line) { out.voided ||= 'gone'; out.replay = Promise.resolve(null); return out; }
  const rep = R.rec.replay({ id: R.id, at, build: BUILD, data: dataPrint(app.fieldData, p.sim.robots.map(r => r.spec)) }); out.replay = rep ? encode(rep).then(t => { Store.addTape(R.id, t); return t; }).catch(e => { console.warn('replay', e); return null; }) : Promise.resolve(null); return out;
}
const cost = R => Math.abs(Math.round(rate(R.S.me, R.m, 0).r) - Math.round(R.S.me.r)), lose = R => { R.ended = true; R.stop(); Store.change(b => { Book.finish(b, R.id, { score: 0, how: 'left', ...R.now() }, Date.now()); }); };
/** Leaving is a loss, and that is said before, with the number. */
function askLeave(app, R, back) {
  const p = chance(R.S.me, R.m); let done;
  const go = () => { lose(R); done(); back(R.id); };
  done = sheet('Leave the match?', [h('p', { class: 'lead' }, `Leaving counts as a loss. It costs you ${cost(R)} points${R.S.games < 5 ? ' and one placement match' : ''}.`), h('p', {}, `You can pause as long as you like, nobody is waiting. You were expected to win ${pct(p)}, and the match is still open.`)], [btn('Leave and lose', go, { cls: 'flat' }), btn('Keep driving', () => { done(); app.resume(); }, { cls: 'go', ic: 'play' })]);
}
