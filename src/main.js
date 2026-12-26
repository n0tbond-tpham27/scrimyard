// Boot, screen navigation and the render loop.
import { h, btn } from './ui/dom.js';
import { mountMark, line, VOICE } from './ui/brand.js';
import { prefs, save, isTouch, reducedMotion } from './ui/store.js';
import { view, pt, rect, refresh, isPhone, goFull, toggleFull, fellOut } from './ui/view.js';
import { Back, typing } from './ui/back.js';
import { Notices } from './ui/notice.js';
import { FrameClock, Pace } from './ui/clock.js';
import { PUBLIC_MULTIPLAYER, SERVED } from './net/where.js';
import { Quality, SHARP, PLAIN } from './ui/quality.js';
import { dresser, myLook } from './ui/looks/dresser.js';
import { begin, choose, say } from './ui/lang.js';
import { need, handsOff } from './ui/wake.js';
refresh(); // before the first frame of the loading screen
const words = begin(prefs.lang); // Vietnamese, when that is the language: its sentences are on their way

const $ = id => document.getElementById(id), boot = $('boot'), msg = $('boot-msg'), ui = $('ui'), canvas = $('gl');
// Loading screen: the Chomp bot eats while real progress fills the tape strip. The first frame is static markup in index.html.
const barFill = document.querySelector('#boot-bar i'), botBox = $('boot-bot'); let bot = null;
const wake = first => { if (!bot) { bot = mountMark(document.createElement('span'), { size: 200, variant: 'yard' }); botBox.replaceChildren(bot.el); } if (first) bot.play('boot').then(() => { if (!boot.hidden) bot.play('chomp'); }); else bot.play('chomp'); };
const parts = {}; let shown = 0;
const progress = (k, w, v, text) => { parts[k] = [w, v]; let a = 0, b = 0; for (const [ww, vv] of Object.values(parts)) { a += ww * vv; b += ww; } shown = Math.max(shown, a / b); barFill.style.transform = `scaleX(${shown})`; boot.setAttribute('aria-valuenow', Math.round(shown * 100)); if (text) msg.textContent = text; };
const showBoot = text => { shown = 0; for (const k in parts) delete parts[k]; boot.hidden = false; boot.style.display = ''; wake(); progress('x', 1, 0, text); };
/** One button on the loading screen, after a while: a way out when something does not arrive. Esc and the pad's back button press it too. */
let out = null, outT = 0; const noOut = () => { clearTimeout(outT); out?.remove(); out = null; app.wayOut = null; boot.setAttribute('role', 'progressbar'); };
const offer = (label, run, after = 4000) => { noOut(); outT = setTimeout(() => { app.wayOut = () => { noOut(); run(); }; boot.setAttribute('role', 'group'); boot.append(out = btn(label, () => app.wayOut?.())); }, after); };
/** Lets the player give up on whatever goes through wait(). */
const gate = () => { let no; const end = new Promise((_, f) => { no = f; }); end.catch(() => {}); return { stop: () => no(Object.assign(new Error('cancelled'), { cancelled: true })), wait: p => Promise.race([end, p]) /* end first: a press counts even when everything has just arrived */ }; };
const hideBoot = () => { noOut(); bot?.stop(); boot.hidden = true; boot.style.display = 'none'; };
const fail = e => { console.error(e); if (globalThis.__heal?.(e)) return; /* index.html loads itself afresh once */ bot?.play('loss'); const back = app.up && !app.stopped; offer(back ? 'Back to the menu' : 'Reload the page', () => { if (!back) return location.reload(); hideBoot(); app.go('menu'); }, 0); boot.hidden = false; boot.style.display = ''; msg.textContent = /webgl context/i.test(e.message) ? 'This browser gives the game no 3D graphics (WebGL). LibreWolf and some others keep it switched off: allow WebGL in the settings, then reload the page. Otherwise update the browser or try another one.' : e.slow || /failed to fetch|networkerror|load failed/i.test(e.message) ? 'The game’s files did not arrive. Check your connection, then try again.' : `Could not start: ${e.message}. Reload the page to try again; a browser with WebGL 2 is needed.`; };

const flags = location.hash;
const app = {
  testMode: flags.includes('test-'), forceTouch: flags.includes('test-touch'), autos: [], session: null, screen: null, mobile: isTouch() || Math.min(innerWidth, innerHeight) < 560, quality: 'high', ql: 0, work: 0, /* ms of physics and display per frame, without the drawing */
  // ---- navigation
  mount(el, dark) { this.overlay?.remove(); this.overlay = null; this.el?.remove(); this.el = el; ui.append(el); document.body.classList.toggle('dark', !!dark); el.querySelector('h1,h2')?.setAttribute('tabindex', '-1'); this.reports?.mounted(el); this.layout(); this.notes?.place(); },
  go(name, arg) {
    if (this.lobbyHome && ['menu', 'play', 'setup', 'garage', 'compete', 'you'].includes(name)) {
      const tab = { menu: this.menuTab, setup: 'solo', garage: 'robots', compete: 'compete', you: 'you' }[name] || this.lobbyTab;
      if (name === 'setup' && arg) prefs.setup.mode = arg;
      this.lobbyHome(this, { tab });
      if (name === 'setup') this.openSetup();
      return;
    }
    this.leave(); if (!this.lobbyHome) this.net?.leaveOnline(); this.net = null; this.screen = name; this.input.active = false; const S = this.screens;
    if (name === 'menu') name = this.tab || 'play'; const sheet = name === 'setup'; if (sheet) { if (arg) prefs.setup.mode = arg; name = 'play'; }
    this.tab = name; this.screen = name === 'play' ? 'home' : name; const T = this.tabs; this.mount(name === 'garage' ? S.garage(this) : name === 'compete' ? T.compete(this) : name === 'you' ? T.you(this) : T.home(this));
    if (name === 'play') this.robotChanged(); if (sheet) this.openSetup();
  },
  openSetup() { this.setupEl?.remove(); this.setupEl = this.tabs.setupSheet(this, () => { this.setupEl.remove(); this.setupEl = null; }); this.setupEl.addEventListener('pointerdown', e => { if (e.target === this.setupEl) { this.setupEl.remove(); this.setupEl = null; } }); ui.append(this.setupEl); },
  /** The chosen robot changed: update whatever shows it. */
  robotChanged() { const s = this.mySpec(); if (!s) return; this.el?.setRobot?.(s); this.showRobot(s).then(() => this.layout()); this.layout(); },
  stepRobot(d) { const all = this.assets.allSpecs(), at = this.el?.picked?.(), i = all.findIndex(s => s.id === (at || prefs.robot)), n = all[(i + d + all.length) % all.length]; if (at) return this.el.select(n.id); /* there Equip takes it */ prefs.robot = n.id; save(); if (this.el?.select) this.el.select(n.id); else this.robotChanged(); },
  /** Play button: whatever the settings say. The lesson only starts when asked for. */
  launch() { return this.play(); },
  lesson() { if (this.busy) return; this.coaching = true; return this.play(); },
  /** Practice with the chosen robot, whatever the Play tab is set to. */
  drive() { if (this.busy) return; this.trying = true; return this.play().finally(() => { this.trying = false; }); },
  async toRoom() { (await import('./ui/online.js')).open(this); },
  async legal(page, options) { try { const { mountLegal } = await import('./ui/legal.js'); const el = h('main', { class: 'screen opaque' }); this.leave(); this.screen = 'mode'; mountLegal(el, this, page, options); this.mount(el); } catch (e) { console.error(e); this.notice('That page did not load. Try again in a moment.'); } },
  mySpec() { return this.assets.withVariant(this.getSpec(prefs.robot), prefs.variant[prefs.robot]); },
  /** The physics library, started. Asked for again if it did not arrive. */
  physics() { return this.phys ||= import('rapier').then(async R => { const P = R.default?.init ? R.default : R; await P.init?.(); try { P.__ready = true; } catch {} this.RAPIER = P; }).catch(e => { this.phys = null; throw e; }); },
  /** Physics for the next session: in a worker where that is better (aside/link.js), otherwise on the page. */
  async engine(cfg) { const A = await import('./aside/link.js'); this.aside = A.wanted(this, cfg); if (this.aside) try { return await A.warm(); } catch (e) { console.warn('worker', e); this.aside = false; } return this.physics(); },
  leave() { this.endEdit = null; this.refill = false; if (!this.session) return this.lend(false); if (this.up) this.learned(); this.session.dispose(); this.session = null; this.lend(false); if (this.sharpen()) requestAnimationFrame(() => { if (!this.session) this.frame(0); }); },
  showRobot(spec, onProgress) { return this.stage.show(spec, { onProgress, lo: this.mobile }); },
  preload(id) { const s = this.getSpec(id); if (s) this.assets.loadGLB(this.assets.robotModelPath(s, this.mobile)).catch(() => {}); },
  async play(cfg) { cfg = cfg?.robots || cfg?.online ? cfg : null; // a mode's session, see docs/MODES.md
    if (this.busy) return; if (prefs.autoFull && isPhone() && !this.testMode) goFull(); /* must run inside the tap */ this.busy = true; this.audio.unlock(); this.leave(); this.el?.remove(); this.el = null; this.overlay?.remove(); this.overlay = null; showBoot(line(VOICE.loading)); const G = this.gate = gate(); offer('Cancel', G.stop); await new Promise(r => setTimeout(r, 30)); if (cfg?.couch) this.lend(true); else if (this.Q.begin()) this.again = true; this.setQuality(this.Q.ql);
    try {
      if (cfg?.online) { this.net = await import('./ui/online.js'); this.lobbyTab = 'play'; } const { Play, buildVenue } = this.playMod; progress('physics', 1, 0); await G.wait(Promise.all([buildVenue(this.renderer, this.fieldData, this.mobile, p => progress('field', 2, p)), this.engine(cfg).then(() => progress('physics', 1, 1))])); progress('field', 2, 1);
      const s = this.session = await Play.create(this, p => progress('robots', 2, p), cfg); s.cfg?.onReady?.(s); this.screen = 'play'; this.setupEl?.remove(); this.setupEl = null; this.stage.rest(); this.sharpen(); this.mount(s.hud.root, true); await G.wait(this.compile(s)); await this.measure(s); await G.wait(new Promise(r => setTimeout(r))); /* presses that came while the page was busy */ s.paused = false; this.input.active = true; hideBoot(); document.activeElement?.blur?.(); if (document.hidden) this.pause(); /* the player is in another tab: wait for them */ if (s.views.some(v => v.isBox && this.assets.robotModelPath(v.spec, v.lo))) s.hud.toast('Not every robot model arrived, so you see simple bodies. The next match tries again.', '', 6000);
      if (this.testMode) return s; if (cfg && !s.online && s.practice) return s; if (s.online && (s.practice || s.online.counted || s.sim.match.phase !== 'pre')) { /* a server counts down itself; no countdown over a match that already runs */ s.sim.match.start(); return s; } if (s.coach) return s; if (s.practice) s.hud.say('Practice', this.touch ? null : 'Balls stay in play. Reset whenever you like.', 1800);
      else { let n = 3; const tick = () => { if (this.session !== s) return; if (s.paused) return setTimeout(tick, 300); if (n) { s.hud.say(String(n--), null, 0); this.audio.sfx.tick(); setTimeout(tick, 800); } else s.sim.match.start(); }; setTimeout(tick, 500); }
    } catch (e) { this.coaching = false; this.leave(); this.busy = false; if (!e.cancelled) return fail(e); hideBoot(); if (cfg?.onLeave) cfg.onLeave(); else this.go('menu'); } finally { this.busy = false; this.gate = null; }
  },
  /** Shaders, buffers and textures of a match, made ready behind the loading screen: the card builds the shaders side by side while the loading screen goes on, then one frame is drawn that nobody sees. */
  async compile(s) { try { const d = s.draw(0, view.W, view.H); if (this.renderer.extensions.has('KHR_parallel_shader_compile')) await Promise.race([this.renderer.compileAsync(d.scene, d.camera), new Promise(r => setTimeout(r, 8000))]); if (this.session === s) { this.renderer.shadowMap.needsUpdate = this.ql < PLAIN; this.renderer.render(d.scene, d.camera); } } catch (e) { console.warn(e); } },
  /** The same for the hall while the menu is up and nothing else happens, so that Play starts sooner. */
  async warm() { const r = this.renderer, V = this.playMod, scene = V.venue(); if (!scene || this.session || this.busy || this.warmed || !r.extensions.has('KHR_parallel_shader_compile')) return; /* without it the menu would stop for a moment */ this.warmed = true; const views = []; try {
      const S = prefs.setup, all = this.assets.allSpecs(), idle = () => new Promise(f => (globalThis.requestIdleCallback || setTimeout)(f, { timeout: 2000 })), free = () => !this.session && !this.busy && !this.glEl; // the robots that a match will probably bring
      for (const s of all.length <= 4 ? all : [S.partner, S.opp1, S.opp2].map(this.getSpec).filter(Boolean)) { if (!free()) return; await idle(); const v = V.warmRobot(s, this.mobile); views.push(v); await v.load(); }
      const cam = V.warmCamera(); for (const v of views) scene.add(v.group); await r.compileAsync(scene, cam); if (!free()) return; const auto = r.shadowMap.autoUpdate; r.shadowMap.needsUpdate = this.ql < PLAIN; r.setScissorTest(true); r.setScissor(0, 0, 1, 1); r.render(scene, cam); r.setScissorTest(false); r.shadowMap.autoUpdate = auto; this.frame(0); } catch (e) { console.warn(e); } finally { for (const v of views) v.dispose(); } },
  finish() { const s = this.session; if (!s) return; s.paused = true; this.audio.hush(); this.input.active = false; this.screen = 'results'; this.ended = performance.now(); this.learned(); s.hud.root.hidden = true; if (!s.cfg && !s.practice && !s.online) import('./ui/modes/index.js').then(m => m.noteMatch(s, { legal: !s.skipped })); const el = s.cfg?.onEnd ? s.cfg.onEnd(s) : this.screens.results(this, s.sim, s.stats, s.me); if (!el) return; this.el = null; this.mount(el, true); s.rig.set('broadcast'); this.orbiting = true; },
  pause() { const s = this.session; if (!s || this.screen !== 'play' || this.overlay) return; s.paused = !s.online; /* an online match never stops for one player */ s.cfg?.onPause?.(); this.input.active = false; this.audio.hush(!s.online); this.overlay = this.screens.pause(this, { practice: s.practice && !s.cfg?.noReset, cfg: s.cfg }); ui.append(this.overlay); },
  resume() { if (this.glEl) return; /* nothing to see yet */ if (this.endEdit) return this.endEdit(); /* first done with moving the buttons, then back to the pause sheet */ this.closeSettings?.(); this.overlay?.remove(); this.overlay = null; if (this.session) { this.session.paused = false; this.Q.pass(); this.input.active = true; document.activeElement?.blur?.(); if (this.refill && prefs.autoFull && isPhone()) goFull(); } this.refill = false; },
  settings() { const p = this.sheet = this.screens.settings(this, () => { this.closeSettings(); }, this.input.device === 'gamepad' ? 'pad' : undefined); this.closeSettings = () => { this.input.capture = null; p.remove(); this.closeSettings = null; }; ui.append(p); },
  /** Drag the touch controls around over the paused game. */
  editPad() { const t = this.session?.touch; if (!t) return; this.closeSettings?.(); const o = this.overlay; if (o) o.hidden = true; this.endEdit = t.edit(() => { this.endEdit = null; if (o) o.hidden = false; }); },
  nextCamera() { this.session?.nextCamera(); }, resetField() { this.session?.resetField(); },
  hideHud() { this.session?.hideHud(); },
  /** With a pad: walk over the buttons of the match display (chat, record a run, skip). The robot waits, and so does a match against bots. */
  walkHud() { this.overlay?.remove(); this.overlay = null; this.session?.hideHud(false); this.pad.nav.hud = true; }, leaveHud() { this.pad.nav.hud = false; this.resume(); },
  hudButtons() { return [...this.session?.hud.root.querySelectorAll('button') || []].filter(b => !b.closest('.touch,.corner') && b.getClientRects().length); },
  async openModule(m) { if (this.busy) return; const el = this.el; try { const x = await m.load(); if (this.el !== el || this.busy) return; /* went somewhere else meanwhile */ await x.open(this); } catch (e) { console.error(e); this.notice(`${m.name} did not load. Check your connection and try again.`); } },
  /** A short message over the menus: ui/notice.js. */
  notice(t, ms) { (this.notes ||= new Notices(ui, () => this.back?.top() || this.el)).say(t, ms); },
  mute() { prefs.audio.mute = !prefs.audio.mute; save(); this.audio.applyVolume(); this.session?.hud.syncButtons(); },
  fullscreen() { toggleFull(); },
  /** English or Vietnamese, at once and for the next visits. */
  language(l) { prefs.lang = l; save(); return choose(l).then(() => { this.session?.coach?.again(); this.el?.refresh?.(); this.layout(); }); },
  applyPrefs() { this.audio.applyVolume(); if (this.qKey === prefs.quality + prefs.fpsCap) this.resize(); else this.setQuality(); const s = this.session; if (s) { s.hud.syncButtons(); s.touch?.place(); } this.el?.refresh?.(); },
  // ---- rendering
  /** level: what the rules in ui/quality.js say (app.Q). Without it the choice in the settings counts, with what an earlier visit has learned about this device. */
  setQuality(level) {
    if (level == null) { const auto = prefs.quality === 'auto', q = this.quality = auto ? this.mobile ? 'mid' : 'high' : prefs.quality; this.qKey = prefs.quality + prefs.fpsCap; this.rest = 0; this.Q = new Quality({ start: q === 'low' ? PLAIN : q === 'mid' ? 1 : 0, mobile: this.mobile, dpr: devicePixelRatio || 1, saved: auto && !this.testMode ? prefs.pace : null, now: Date.now() }); level = this.Q.ql; }
    this.ql = level; this.playMod?.fieldQuality(level >= PLAIN); this.playMod?.plain(level >= PLAIN, this.renderer, !!this.session && boot.hidden && !this.testMode); document.body.classList.toggle('lite', level >= PLAIN || this.steady); this.sharpen(); this.resize();
  },
  /** A phone that cannot hold 60 gets an even 30. */
  get steady() { return !!this.Q?.steady; },
  /** Points of the picture for each point of the page. The garage of the menu is a small scene with a picture of its own: it does without the plain one. */
  sharpen() { const was = this.renderer.getPixelRatio(), max = this.session ? SHARP[this.ql] : Math.min([2, 1, .8][this.rest || 0], this.ql < PLAIN ? SHARP[this.ql] : 1); const r = Math.min(devicePixelRatio || 1, max); if (r !== was) this.renderer.setPixelRatio(r); return r !== was; /* a new size empties the picture */ },
  resize() { const w = view.W, k = view.H; refresh(); if (view.W !== w || view.H !== k) this.Q.pass(); this.renderer.setSize(view.W, view.H, false); if (this.session?.hud) this.session.hud.arms = null; this.session?.touch?.place(); this.layout(); this.notes?.place(); },
  layout() { // where the garage robot may sit: the gap the current screen leaves free
    const q = this.el?.querySelector?.('[data-stage]'), r = q && rect(q); const st = this.nowStage; if (st) st.setFrame(r && r.width > 40 ? { x: r.x, y: r.y, w: r.width, h: Math.max(r.height, 90) } : null);
  },
  /** what stands behind the menus: the garage, or the lobby with its up to four robots (ui/online/party.js) */
  get nowStage() { return this.el?.classList.contains('lb') && this.lobbyStage || this.stage; },
  /** A screen refresh without a picture (30 or 60 pictures a second on a faster screen), t seconds after the last picture. With the physics in a worker the sticks are read now too, so that the next picture already shows it. */
  between(t) { const s = this.session; if (!s?.far || s.paused || this.screen !== 'play' || !boot.hidden || t > .1) return; const d = t - (this.ahead || 0); if (d > .006) { this.ahead = t; try { s.step(d); } catch (e) { console.error(e); } } },
  frame(dt) {
    try { this.pad?.tick(); } catch (e) { if (!this.padErr) console.error(this.padErr = e); } // a pad must never stop the game
    if (!boot.hidden) return; // nobody sees it, and loading needs the time
    const W = view.W, H = view.H, s = this.session, t0 = performance.now(); let d; if (this.el?.matches('.an')) return; // the analysis covers everything
    if (s && this.screen !== 'loading') { const did = this.ahead || 0; this.ahead = 0; if (!s.paused) s.step(Math.max(0, dt - did)); if (this.screen === 'results' && !reducedMotion()) s.rig.orbit.a += dt * .12; d = s.draw(dt, W, H); }
    else { if (this.el?.matches('.setup,.opaque')) return; d = this.nowStage; d.update(dt, W, H); }
    // Phones refresh shadows every other frame; a robot's shadow is at most one frame old. At 30 frames a second it would show, so there every frame has its own.
    const sm = this.renderer.shadowMap; sm.autoUpdate = !s || !this.mobile && this.ql < PLAIN; if (!sm.autoUpdate && this.ql < PLAIN && ((this.fn = (this.fn || 0) + 1) % 2 === 0 || dt > .025)) sm.needsUpdate = true;
    this.work += (performance.now() - t0 - this.work) * .05; if (d.paint) d.paint(this.renderer); /* split screen (ui/couch/) */ else this.renderer.render(d.scene, d.camera); s?.drawn?.(this.renderer.domElement); /* a replay that is being saved as a video */
  },
  /** Frames a second worth drawing now. A phone in the menus or in a pause has nothing to show that needs more, and stays cool. */
  fpsLimit() {
    const cap = Math.min(prefs.fpsCap || Infinity, this.steady ? 30 : Infinity); if (!this.mobile || this.stage?.grab > 1.4 || this.testMode) return isFinite(cap) ? cap : 0;
    const s = this.session, rest = s ? s.paused && !!this.overlay || s.rest ? 10 : this.screen === 'results' ? 30 : 0 : this.screen === 'loading' ? 0 : 30; return rest ? Math.min(cap, rest) : isFinite(cap) ? cap : 0;
  },
  /** ms since the picture before: decides how sharp, how rich and how often (ui/quality.js). */
  adapt(ms) {
    if (document.hidden || this.glEl || !boot.hidden) return; const s = this.session; this.acc = (this.acc || 0) + ms; this.cnt = (this.cnt || 0) + 1; if (this.cnt >= 60) { if (s) s.fps = Math.round(1000 * this.cnt / this.acc); this.acc = this.cnt = 0; }
    if (prefs.quality !== 'auto') return; if (!s) return this.adaptMenu(ms); if (s.paused || this.screen !== 'play' && this.screen !== 'replay') return;
    if (this.Q.feed(ms, this.work, this.fpsLimit() || 60)) { this.setQuality(this.Q.ql); this.learned(); if (this.ql === PLAIN - 1) this.playMod.plainSoon(); /* it may be next */ }
  },
  /** Kept for the next visit. Not from several players on one screen, a replay or a test. */
  learned() { const s = this.session; if (this.testMode || prefs.quality !== 'auto' || !s || s.cfg?.couch || this.screen === 'replay') return; const n = this.Q.note(Date.now()); if (JSON.stringify(n) !== JSON.stringify(prefs.pace)) { prefs.pace = n; save(); } },
  /** Several players on one screen and replays get a copy of the rules, so that they teach nothing about matches (true), and give it back (false). */
  lend(v) { if (v) { if (!this.lent) this.Q = this.lent = Object.assign(this.Q.copy(), { own: this.Q }); return; } const q = this.lent; this.lent = null; if (!q || q !== this.Q) return; this.Q = q.own; if (this.ql !== this.Q.ql || q.steady !== this.Q.steady) this.setQuality(this.Q.ql); },
  /** The garage: only its sharpness changes, and nothing is learned from it about matches. */
  adaptMenu(ms) { if (ms > 1000 || this.rest > 1) return; this.mSum = (this.mSum || 0) + ms; this.mN = (this.mN || 0) + 1; if (this.mSum < 1500 || this.mN < 8) return; const avg = this.mSum / this.mN; this.mSum = this.mN = 0; if (avg <= Math.max(28, 1000 / (this.fpsLimit() || 60) * 1.25)) return void (this.mBad = 0); if ((this.mBad = (this.mBad || 0) + 1) < 2) return; this.mBad = 0; this.rest = (this.rest || 0) + 1; this.sharpen(); },
  /** Before the first match on this device, and before one that tries a better picture again (`again`), behind the loading screen: how long does the card need for a picture? Then the match begins with one that fits, instead of finding out while the player drives. */
  async measure(s) {
    if (this.testMode && !flags.includes('measure') || prefs.quality !== 'auto' || s.cfg?.couch || !this.again && (this.Q.known || this.measured)) return; const again = !!this.again && this.Q.known, most = again ? 20 : 26; this.measured = true; this.again = false; const r = this.renderer, g = r.getContext(), px = new Uint8Array(4), was = this.ql;
    const draw = () => { if (this.ql !== this.Q.ql) this.setQuality(this.Q.ql); let best = Infinity; const t0 = performance.now(); for (let i = 0; i < 4 || best > most && i < 24 && performance.now() - t0 < 400 /* a card that has slept needs a moment to get up to speed */; i++) { const d = s.draw(0, view.W, view.H), t = performance.now(); if (this.ql < PLAIN) r.shadowMap.needsUpdate = i % 2 > 0; r.render(d.scene, d.camera); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); /* waits for the card */ if (i) best = Math.min(best, performance.now() - t); } return best; };
    try { if (this.Q.probe(draw, again) || this.ql !== was) { this.setQuality(this.Q.ql); this.learned(); await this.playMod.plain(this.ql >= PLAIN, r); } } catch (e) { console.warn(e); }
  },
  // ---- the browser took the graphics card away, and mostly gives it back
  glLost() {
    if (this.glEl) return; this.pause(); const p = h('p', { class: 'hint' }, 'The browser switched off the 3D picture. It should be back in a moment.'), b = btn('Reload the page', () => location.reload(), { cls: 'go' }); b.hidden = true;
    this.glEl = h('div', { class: 'veil gl' }, h('div', { class: 'sheet small', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'Picture lost' }, h('header', {}, h('h2', {}, 'Picture lost')), h('div', { class: 'body' }, p, b))); ui.append(this.glEl); setTimeout(() => { b.hidden = false; p.textContent = 'The browser switched off the 3D picture. If it does not come back, reload the page. A match that is running is lost then.'; }, 5000);
  },
  glBack() { this.playMod.relight(this.renderer); this.stage?.relight(this.renderer); this.lobbyStage?.relight(this.renderer); this.renderer.shadowMap.needsUpdate = true; this.resize(); this.glEl?.remove(); this.glEl = null; },
  /** The browser hides the clock, and with it Shift and controllers (clock.js): give slow mode a key that arrives. */
  guarded() { this.input.guarded = true; const k = prefs.kb; if (k.slow.every(c => /^Shift/.test(c)) && !Object.values(k).some(l => l.includes('Digit1'))) k.slow = ['Digit1', ...k.slow]; },
};

/** Came by a link to a room, or was in one before a reload. */
const online = () => { try { return /[#&](join|friend)=/.test(location.hash) || !!sessionStorage.getItem('biobuzz-drive.friends') || Date.now() - (JSON.parse(localStorage.getItem('biobuzz-drive.server'))?.match || 0) < 240000; /* a ranked match was running a moment ago */ } catch { return false; } };

async function start() {
  wake(true); offer('Reload the page', () => location.reload(), 20000);
  progress('engine', 3, .05, 'Loading the engine'); progress('robot', 3, 0);
  // What the menu needs comes first: scripts, the chosen robot. The physics and the field, two thirds of all bytes, follow at once, but only Play waits for them.
  const early = import('./render/assets.js').then(a => { const quiet = p => { p.catch(() => {}); return p; }; const glb = a.loadGLB, list = quiet(a.loadCatalogue().then(() => { const s = a.getSpec(prefs.robot), m = s && a.robotModelPath(s, app.mobile); return { robot: m && quiet(a.loadGLB(m, p => progress('robot', 3, p))) }; })); return { data: quiet(a.fetchJSON('assets/field/field.json')), list, glb }; });
  const some = ms => new Promise(r => setTimeout(r, ms)), rest = early.then(e => Promise.race([e.list.then(l => l.robot), some(3000)])).catch(() => {}).then(async () => { app.engine().catch(() => {}); (await early).glb('assets/field/field.glb', p => progress('field', 2, p)).catch(() => {}); }); early.catch(() => {});
  const [THREE, assets, stageMod, screens, inputMod, audio, tabs, padMod] = await Promise.all([import('three'), import('./render/assets.js'), import('./render/garageStage.js'), import('./ui/screens.js'), import('./ui/input.js'), import('./ui/audio.js'), import('./ui/home.js'), import('./ui/pad/index.js')]);
  progress('engine', 3, .6); const [autos, playMod] = await Promise.all([import('./game/autos.js').catch(() => ({ AUTOS: [] })), import('./ui/play.js')]);
  Object.assign(app, { THREE, assets, screens, tabs, audio, autos: autos.AUTOS, playMod, getSpec: assets.getSpec, input: new inputMod.Input() }); audio.setScene(() => document.hidden || app.overlay && app.session?.paused ? 'off' : app.session && app.screen === 'play' ? 'match' : 'menu'); app.back = new Back(app); app.pad = new padMod.PadUI(app); progress('engine', 3, 1, 'Loading the field');
  const r = app.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; app.setQuality();
  { const e = await early; rest.catch(() => {}); app.fieldData = await e.data; await e.list; } if (!assets.allSpecs().length) assets.setSpec((await import('./sim/placeholderSpec.js')).PLACEHOLDER_MECANUM); if (!assets.getSpec(prefs.robot)) prefs.robot = assets.allSpecs()[0].id;
  app.stage = new stageMod.GarageStage(r, { mobile: app.mobile, still: reducedMotion() || app.testMode }); { const worn = dresser(); app.stage.dress = (v, t) => worn.frame(v, myLook(), t, { text: String(prefs.number || ''), alliance: prefs.setup.alliance, plates: !!app.el?.matches('.looksp') }); }
  const G = gate(); offer('Start without waiting', G.stop, 6000); // Play loads what is missing, and the robot appears when it arrives
  await G.wait(Promise.all([Promise.race([document.fonts?.load?.('400 20px "Gasoek One"').catch(() => {}), new Promise(r => setTimeout(r, 2500))]), app.showRobot(app.mySpec(), p => progress('robot', 3, p, 'Loading your robot'))])).catch(e => { if (!e.cancelled) throw e; });
  progress('robot', 3, 1);
  const venue = rest.then(() => playMod.buildVenue(r, app.fieldData, app.mobile, p => progress('field', 2, p))).then(() => { if (app.ql >= PLAIN) app.setQuality(app.ql); }); venue.catch(() => {}); /* Play tries again */ await Promise.race([Promise.allSettled([venue, rest.then(() => app.phys)]), some(600)]); // here in a moment? Then build it behind the loading screen, not while the menu is in use
  const I = app.input, S = () => app.session; I.on('pause', () => app.overlay ? app.resume() : app.pause()); I.on('camera', () => S()?.nextCamera()); I.on('map', () => S()?.flip('map')); I.on('telemetry', () => S()?.flip('telemetry')); I.on('path', () => S()?.flip('path')); I.on('hud', () => { S()?.hideHud(); if (S()?.bare) app.notice(`Display hidden. ${I.device === 'gamepad' ? I.name(I.gp.hud) : inputMod.keyName(prefs.kb.hud[0])} shows it again.`); }); I.on('refused', w => S()?.refused(w)); I.on('toggle', a => a === 'intake' ? S()?.intakeSays() : a === 'aim' && S()?.aimSays?.()); I.on('intakefull', () => S()?.intakeSays(true)); I.on('nectar', () => S()?.nectar()); I.on('reset', () => S()?.resetField());
  I.on('centric', () => { prefs.view.centric = prefs.view.centric === 'field' ? 'robot' : 'field'; save(); S()?.hud.toast(prefs.view.centric === 'field' ? 'Field centric' : 'Robot centric', '', 1300); });
  // Esc is the way back everywhere but while driving, where it is a key of the game (ui/back.js). The pause key also closes the pause sheet, when key input to the robot is off.
  addEventListener('keydown', e => {
    const esc = e.code === 'Escape', p = prefs.kb.pause.includes(e.code), done = () => { e.stopImmediatePropagation(); e.preventDefault(); }; if (I.capture || e.isComposing || !esc && !p) return; if (app.glEl) return e.stopImmediatePropagation();
    if (!esc) { if (app.endEdit) { done(); app.endEdit(); } else if (app.overlay) { done(); app.resume(); } return; }
    if (app.back.driving) return; const a = document.activeElement; if (a && a !== document.body && typing(a) && !a.closest('.veil')) { done(); a.blur(); } else if (app.back.step('key')) done();
  }, true);
  for (const t of ['resize', 'orientationchange']) addEventListener(t, () => app.resize()); for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { app.resize(); app.el?.refresh?.(); if (fellOut() && app.screen === 'play' && !app.overlay) { if (!(isPhone() && app.back?.frail())) app.pause(); app.refill = true; } }); /* a phone's Back first ends full screen, and nothing else: the match waits */ document.addEventListener('visibilitychange', () => { if (document.hidden) { app.pause(); app.audio.hush(true); app.learned(); } }); for (const t of ['pointerdown', 'pointerup', 'keydown']) addEventListener(t, () => audio.unlock(), { capture: true }); /* which of these may start sound differs between browsers */
  // Drag to turn the garage robot or orbit the broadcast camera.
  let pid = null, px, py, x0, y0, t0; const drag = e => { if (e.pointerId !== pid) return; const p = pt(e), dx = p.x - px, dy = p.y - py; px = p.x; py = p.y; S() ? S().rig.dragOrbit(dx, dy) : app.stage.drag(dx, dy); };
  canvas.style.touchAction = 'none'; canvas.addEventListener('pointerdown', e => { if (pid != null) return; if (S()?.bare) S().hideHud(false); pid = e.pointerId; ({ x: x0, y: y0 } = pt(e)); px = x0; py = y0; t0 = performance.now(); try { canvas.setPointerCapture(pid); } catch {} }); canvas.addEventListener('pointermove', drag); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { if (e.pointerId !== pid) return; pid = null; const p = pt(e), dx = p.x - x0, dy = p.y - y0; if (!S() && t === 'pointerup' && !app.lobbyHome /* there a robot is chosen on its own page */ && !app.el?.classList.contains('garage') /* there the list is beside it, and a quick drag only turns the robot */ && Math.abs(dx) > 45 && Math.abs(dx) > 2 * Math.abs(dy) && performance.now() - t0 < 450) app.stepRobot(dx < 0 ? 1 : -1); }); canvas.addEventListener('wheel', e => { e.preventDefault(); S()?.rig.zoomOrbit(e.deltaY > 0 ? 1.08 : .93); }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault()); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); app.glLost(); }); canvas.addEventListener('webglcontextrestored', () => app.glBack());
  addEventListener('hashchange', () => { if (online() && app.up && !app.busy && app.screen !== 'play') import('./ui/online.js').then(m => m.boot(app)).catch(() => {}); });
  addEventListener('online', () => { if (!app.session && !app.busy && app.stage.view?.isBox) app.robotChanged(); });
  try { (await import('./ui/progress/index.js')).install(app); } catch (e) { console.warn('progress', e); } // the game works without it
  try { (await import('./ui/analysis/index.js')).install(app); } catch (e) { console.warn('analysis', e); } // after progress: it adds to that results screen
  need(() => handsOff(app)); // the screen stays on during AUTO and replays
  try { (await import('./ui/replay/index.js')).install(app); } catch (e) { console.warn('replay', e); } // last: it takes the log from the analysis
    try { (await import('./ui/report/index.js')).install(app); } catch (e) { console.warn('report', e); }
  await Promise.race([words, some(5000)]); // late is not lost: then the page changes when it arrives
  if (PUBLIC_MULTIPLAYER) {
    const lobby = await import('./ui/online.js');
    await lobby.loadStyles();
    app.lobbyHome = lobby.open;
    lobby.boot(app);
  } else {
    app.go('menu');
    if (SERVED || online()) import('./ui/online.js').then(m => m.boot(app)).catch(e => { console.error(e); app.notice('Online play did not load. Reload the page to try again.'); });
  }
  app.up = true; hideBoot(); app.back.listen();
  if (!flags.includes('test-noloop')) venue.then(() => setTimeout(() => (globalThis.requestIdleCallback || setTimeout)(() => app.warm()), 1500), () => {});
  if (view.turned && prefs.turnHint && !app.testMode) { prefs.turnHint = false; save(); app.notice('Turn your phone sideways. To play upright: You > Settings > Touch > Follow the phone.'); }
  const clock = app.clock = new FrameClock(); let ms = 0;
  const pace = app.pace = new Pace(); // first the sharpness, then the picture: the other way round the changed canvas would stay empty for one frame, and flicker
  const loop = now => { if (!app.stopped) requestAnimationFrame(loop); const t = clock.tick(now); ms += t; if (clock.n === 60 && clock.blurred) app.guarded(); if (!pace.due(t, app.fpsLimit())) return app.between(ms / 1000); if (ms < 250) app.adapt(ms); try { app.frame(Math.min(.1, Math.max(0, ms / 1000))); } catch (e) { console.error(e); if ((app.errs = (app.errs || 0) + 1) > 5) { app.stopped = true; fail(e); } } ms = 0; };
  const shared = () => { const c = /^#lab=([^&]+)/.exec(location.hash)?.[1]; if (!c) return; history.replaceState(history.state, '', location.pathname + location.search); if (!app.session) import('./ui/modules.js').then(m => m.MODULES.find(x => x.id === 'lab').load()).then(m => m.open(app, { code: c })).catch(e => { console.error(e); app.notice('That robot did not load. Open the link again.'); }); }; // a link to a robot of the Robot lab
  addEventListener('hashchange', shared); shared();
  if (!flags.includes('test-noloop')) requestAnimationFrame(loop);
}
window.__game = { app, get sim() { return app.session?.sim; }, setCmd(c) { if (app.session) app.session.manual = c; }, frame: dt => app.frame(dt), step(n = 1) { const s = app.session; for (let i = 0; i < n; i++) { if (s.manual) Object.assign(s.me.cmd, s.manual); s.sim.step(); for (const e of s.sim.drainEvents()) s.event(e); if (i % 12 === 11) s.stats.sample(.05); } s.snap(); s.acc = 0; }, prefs };
if (!window.__old) start().then(() => { window.__game.ready = true; }).catch(fail); // __old: index.html found the browser too old and says so
