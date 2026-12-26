// "Report a bug": the ways in, the moments marked while driving, and what goes into a report. install(app) once, after the replays.
// The screens (form.js) load only when somebody reports or opens a report. If anything here fails, the game goes on without it.
import { film } from '../../replay/film.js';
import { Recorder } from '../../analysis/recorder.js';
import { momentOf, snapshot } from '../../report/snapshot.js';
import { scrub, MARKS } from '../../report/code.js';
import { SIM } from '../../net/where.js';
import { prefs } from '../store.js';
import { btn } from '../dom.js';

const KEEP = 'biobuzz-drive.bugs' /* what a stored replay does not know: {film id: {marks, match, mode, seed, physics}} */, LONG = 600 /* s of practice kept at most */;
const meta = n => globalThis.document?.querySelector(`meta[name=${n}]`)?.content || '';
export const BUILD = meta('scrimyard-server') || /\/live\/(\w+)\//.exec(import.meta.url)?.[1] || 'dev';
export const VERSION = SIM || BUILD; // the simulation that exact inputs need
const errors = [];
const note = e => { const s = scrub(e?.stack ? `${e.message} ${String(e.stack).split('\n')[1] || ''}` : String(e?.message || e || '')); if (s && errors.at(-1) !== s) { errors.push(s); if (errors.length > 10) errors.shift(); } };
const kept = () => { try { return JSON.parse(localStorage.getItem(KEEP)) || {}; } catch { return {}; } };
function keep(id, x) { try { const all = kept(); all[id] = x; localStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-40)))); } catch {} }

const camera = p => p?.film?.cam || p?.bug?.cam;
const about = p => ({ mode: p.practice ? 'practice' : p.cfg?.ranked ? 'climb' : p.cfg?.board ? 'leaderboard' : p.online ? 'online' : p.cfg?.couch ? 'together' : p.cfg?.title || p.sim.mode || 'solo', seed: p.cfg?.seed ?? null, match: p.online?.id || '', physics: p.far ? 'worker' : 'main', ping: p.online?.status?.().ping ?? null });
/** Practice is not filmed for replays, so it has a film of its own for reports: the last ten minutes or less. */
function roll(p) {
  const rec = new Recorder(p.sim, { me: 0, balance: p.sim.options?.hiveCalibration || 'official' }); p.bug = { cam: film(p.sim), rec, since: p.sim.time }; p.bugMarks = [];
}
function practice(p) {
  roll(p); const { step, event } = p;
  p.event = e => { event.call(p, e); try { p.bug.rec.event(e); } catch {} };
  p.step = dt => { step.call(p, dt); try { p.bug.rec.sample(); if (p.sim.time - p.bug.since > LONG) { p.bug.cam.over = true; roll(p); } } catch (e) { note(e); p.bug.cam.over = true; } };
}
/** Everything about the match in `p` for a report, or nothing when there is no film of it. */
export function draftOf(p) {
  if (!p?.sim) return null;
  const cam = camera(p), A = p.analysis, couch = p.cfg?.watch || p.cfg?.couch; let f = null;
  try { if (cam && cam.k >= 60) f = snapshot(p.sim, { cam, log: A?.log, rec: p.bug?.rec || (A && !A.off ? A.rec : null) }, { me: couch ? -1 : 0, kind: about(p).mode.slice(0, 20), seed: p.cfg?.seed ?? 1 }); } catch (e) { note(e); }
  return { film: f, marks: [...p.bugMarks || []], info: { ...about(p), fps: p.fps }, inputs: null, make: p.reportInputs || null };
}
/** The same for a replay that is being watched. */
export function draftOfReplay(v) { const x = kept()[v.film.head.id] || {}; return { film: v.film, marks: [...x.marks || []], info: { mode: x.mode || v.film.head.kind || '', seed: x.seed ?? v.film.head.seed, match: x.match || '', physics: x.physics || '', ping: null, fps: null }, inputs: null }; }
/** The facts about this device and this page. */
export const device = app => ({ sim: VERSION, build: BUILD, screen: `${innerWidth}x${innerHeight}@${Math.round((devicePixelRatio || 1) * 100) / 100}`, browser: navigator.userAgent, lang: `${prefs.lang || 'en'}/${navigator.language}`, quality: `${prefs.quality} ${app.quality}`, errors: [...errors] });

const form = () => import('./form.js');
export function install(app) {
  if (app.reports) return;
  addEventListener('error', e => note(e.error || e.message)); addEventListener('unhandledrejection', e => note(e.reason));
  for (const k of ['warn', 'error']) { const was = console[k]; console[k] = (...a) => { for (const x of a) if (x instanceof Error) note(x); was.apply(console, a); }; }
  const later = f => form().then(f).catch(e => { console.warn('report', e); app.notice('That page did not load. Try again in a moment.'); });
  const R = app.reports = {
    /** One press while driving. */
    mark() {
      const p = app.session; if (!p || app.screen !== 'play' || p.isReplay || p.cfg?.watch) return false;
      const cam = camera(p); if (!cam || cam.t0 === null) return false;
      (p.bugMarks ||= []).push(momentOf(p.sim, cam)); if (p.bugMarks.length > MARKS) p.bugMarks.shift(); p.hud.toast(`Marked at ${p.hud.clock.textContent}`, '', 1600); return true;
    },
    open() {
      const p = app.session; app.closeSettings?.();
      // An online match does not stop for anybody: the moment is noted, the rest comes after the match.
      if (p && app.screen === 'play' && p.online) { const ok = R.mark(); app.resume(); app.notice(ok ? 'This moment is marked. Send the report after the match.' : 'Send the report after the match.'); return; }
      if (p?.isReplay) return later(m => m.inViewer(app, p, draftOfReplay(p)));
      const d = draftOf(p); if (d && app.screen === 'play' && !app.overlay) app.pause();
      if (d?.film && app.screen === 'play') { const now = momentOf(p.sim, camera(p)); if (!d.marks.length || Math.abs(d.marks.at(-1) - now) > 1) d.now = now; }
      later(m => m.start(app, d));
    },
    openText: (text, back) => form().then(m => m.openReport(app, text, back)),
    mounted(el) { if (el.matches?.('.results') && !el.querySelector('.rpbug')) (el.querySelector('.bar') || el).append(btn('Report a bug', () => R.open(), { cls: 'flat rpbug', ic: 'flag' })); },
  };
  app.input.on('bugmark', () => R.mark());
  const { Play } = app.playMod, create = Play.create, finish = app.finish;
  Play.create = async (...a) => { const p = await create.apply(Play, a); try { if (p.practice && !p.cfg?.guest) practice(p); } catch (e) { console.warn('report', e); } return p; };
  app.finish = function () {
    const p = this.session; finish.call(this);
    if (p?.film) setTimeout(() => p.film.done?.then(f => { if (f && (p.bugMarks?.length || p.online)) keep(f.head.id, { ...about(p), marks: p.bugMarks || [] }); }), 200);
  };
}

