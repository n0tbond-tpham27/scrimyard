// Hooks the replays into the game: films every match while it runs, keeps it, and puts a way in on the results. The viewer itself loads only when somebody watches.
// install(app) once, after the analysis: the film carries its log. If anything here fails, the match goes on without it.
import { film } from '../../replay/film.js';
import { Hands } from '../../driving/hands.js';
import { h, btn, icon } from '../dom.js';

const quiet = f => (...a) => { try { return f(...a); } catch (e) { console.warn('replay', e); } };
let css; export const styles = () => css ||= new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./replay.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); });
const newId = () => 'f' + Date.now().toString(36) + (crypto.getRandomValues(new Uint32Array(1))[0] % 46656).toString(36);

/** Film one session. Practice and drills are not matches. */
export function attach(app, play) { if (play.film || play.practice || play.sim?.mode !== 'match' || !play.analysis || play.cfg?.guest) return; const f = play.film = { cam: film(play.sim), done: null }; if (play.cfg?.watch || play.cfg?.couch) return; const H = f.hands = new Hands(), { step } = play; play.step = dt => { step.call(play, dt); if (play.sent) H.add(Math.floor(play.sim.steps / 4), play.sent, play.me.yaw); }; }
/** The finished film of the match on screen, or null. The first call also stores it. */
function finished(play) {
  const f = play.film; if (!f || f.done) return f?.done || null; const log = play.analysis?.finish(), m = play.sim.match; if (!log?.done || f.cam.broken || play.aborted) return null;
  f.done = (async () => {
    const [{ headOf, save }, Store] = await Promise.all([import('../../replay/code.js'), import('../../replay/store.js')]), R = play.sim.robots, me = play.cfg?.watch || play.cfg?.couch ? -1 : 0, at = Date.now(), id = newId(), kind = play.cfg?.ranked ? 'ranked' : play.online ? 'online' : play.cfg?.title || '';
    const out = Object.assign(f.cam.finish(), { log, hands: f.hands?.s, head: headOf(play.sim, { me, id, at, kind: String(kind).slice(0, 20), seed: play.cfg?.seed ?? 1, names: R.map(r => r.spec.name), plates: play.plates }) }), a = me < 0 ? 'red' : play.me.alliance, s = m.score;
    out.kept = save(out).then(b => Store.put({ id, at, me, kind: out.head.kind, robots: out.head.robots.map(r => ({ id: r.id, a: r.a, slot: r.slot })), red: s.red.total, blue: s.blue.total, you: s[a].total, opp: s[a === 'red' ? 'blue' : 'red'].total }, b)).catch(e => { console.warn('replay', e); return false; }); if (me >= 0) out.kept.then(() => (play.app.testMode ? 0 : Store.list().then(l => l.length))).then(n => { if (n >= Store.KEEP - 6) setTimeout(() => import('../driving/index.js').then(m => m.rescue(play.app)).catch(e => console.warn('driving', e)), 3000); }); return out;
  })().catch(e => { console.warn('replay', e); return null; }); return f.done;
}
/** Watch a film. opts: {t: second, follow: robot, show: true for the highlights, back()} */
let opening = false; // a second click while the first one still loads must not open a second replay
export async function watch(app, film, opts = {}) { if (app.busy || app.replay || opening) return; if (!film) return app.notice('This replay cannot be read any more.'); opening = true; const el = app.el; try { const [m] = await Promise.all([import('./viewer.js'), styles()]); if (app.el !== el || app.busy) return; /* somebody went back while it loaded */ return await m.openViewer(app, film, opts); } catch (e) { console.error(e); app.notice(/robot/.test(e.message) ? e.message : 'The replay did not load. Try again in a moment.'); } finally { opening = false; } }
/** A stored film by its id. */
export async function stored(id) { const [Store, Code] = await Promise.all([import('../../replay/store.js'), import('../../replay/code.js')]), b = await Store.get(id); if (!b) return null; try { const f = await Code.load(b); f.id = id; return f; } catch (e) { console.warn('replay', e); return null; } }
/** The film of an entry in Records or in the ranked logbook ({at, you, opp}), or null. */
export async function lineOf(e) { return (await import('../../replay/store.js')).find(e).catch(() => null); }
/** The film that belongs to a log of the analysis. Without one: a simple film from the log itself, without balls. */
export async function forLog(app, { log, at, names }) {
  const p = app.session; if (p?.film && p.analysis?.log && p.analysis.log.S === log.S) return finished(p); /* the same match, whoever is looked at */ const a = log.me >= 0 ? log.robots[log.me].a : 0, S = [log.score.red.total, log.score.blue.total], l = at && await lineOf({ at, you: S[a], opp: S[1 - a] }); if (l) { const f = await stored(l.id); if (f) return f; } return (await import('../../replay/old.js')).fromLog(log, { names, at });
}
/** For the sheet of a match: a button, or null. Without a stored film the log of the analysis gives a simple one; useLog false: not that (the caller has a proof, which gives the whole match). */
export async function recordButton(app, e, back, useLog = true) {
  const l = await lineOf(e), old = l || !useLog ? null : (await import('../../analysis/store.js')).find(e); if (!l && !old) return null; return btn('Watch', async () => { document.querySelector('.veil')?.remove(); const log = old?.log; watch(app, l ? await stored(l.id) : log && (await import('../../replay/old.js')).fromLog(log, { names: old.names, at: old.at }), { back }); }, { ic: 'play', cls: 'go' });
}
/** The way in on a results screen, beside the one to the analysis. */
function card(app, play, el) {
  const done = finished(play); if (!done || el.querySelector('.rpteaser')) return; const at = el.querySelector('.anteaser'); if (!at) return; const go = show => async () => { const at = app.el, f = await done; if (app.el === at) watch(app, f, { show }); }, b = h('button', { type: 'button', class: 'anteaser rpteaser', onclick: go(false) }, icon('play', 26), h('span', {}, h('small', {}, 'Replay'), h('b', {}, 'Watch it again')));
  const pair = h('div', { class: 'anpair' }); at.replaceWith(pair); pair.append(at, b);
}
export function install(app) {
  if (app.replays) return; app.replays = { watch: (f, o) => watch(app, f, o), forLog: x => forLog(app, x), recordButton: (e, back, useLog) => recordButton(app, e, back, useLog) }; styles(); const { Play } = app.playMod, create = Play.create, finish = app.finish, results = app.screens.results, teaser = app.analysisCard;
  Play.create = async (...a) => { const p = await create.apply(Play, a); quiet(attach)(app, p); return p; };
  app.finish = function () { const s = this.session; finish.call(this); if (s?.film && !s.film.done) setTimeout(() => quiet(finished)(s), 50); }; // modes with a results screen of their own
  app.analysisCard = (play, el) => { teaser?.(play, el); quiet(card)(app, play, el); }; app.screens = { ...app.screens, results: (a, sim, stats, me) => { const el = results(a, sim, stats, me), s = app.session; if (s && s.sim === sim) quiet(card)(app, s, el); return el; } };
}
/** The list of all films (You, Replays). */
export const open = async app => (await import('./list.js')).open(app);
export const status = () => null;
