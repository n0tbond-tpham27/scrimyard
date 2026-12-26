// Checks saved settings. Every value is looked at by itself: a wrong one falls back to its default, all others stay. No page needed: tested in test/saved.test.mjs.
import { isObj } from '../shared/merge3.js';
const own = Object.hasOwn, BAD = new Set(['__proto__', 'constructor', 'prototype']), ID = /^[\w.:-]{1,48}$/;
const ok = f => (v, d) => f(v) ? v : d, num = (a, b) => ok(v => typeof v === 'number' && v >= a && v <= b), maybe = (a, b) => ok(v => v === null || typeof v === 'number' && v >= a && v <= b), one = (...l) => ok(v => l.includes(v)), str = r => ok(v => typeof v === 'string' && r.test(v)), like = (v, d) => typeof v === typeof d ? v : d;
const shape = rules => (v, d) => { const o = {}; for (const k in d) o[k] = isObj(v) && own(v, k) ? (rules[k] || like)(v[k], d[k]) : d[k]; return o; };
/** Free names, as robots or controllers: f returns undefined for an entry that is no good. */
const dict = (key, f) => v => { const o = {}; if (isObj(v)) for (const k of Object.keys(v).slice(0, 200)) if (!BAD.has(k) && key(k)) { const x = f(v[k]); if (x !== undefined) o[k] = x; } return o; };
const pair = (v, m) => Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'number' && Math.abs(x) <= m), list = (v, n, f) => Array.isArray(v) && v.length === n && v.every(f);

// ---- keyboard ---------------------------------------------------------------------------------------------------------
/** Keys that the browser leaves to the page while Ctrl is down. All others are its shortcuts, and it does not even ask the page about Ctrl + W, T and N. */
export const CTRL_OK = /^(Arrow(Up|Down|Left|Right)|Space|Enter|Backspace|(Shift|Control|Alt)(Left|Right))$/;
const MOVE = ['up', 'down', 'left', 'right', 'turnL', 'turnR'], CODE = /^(?!Meta|OS|Unidentified)[A-Z][A-Za-z0-9]{1,31}$/, short = c => c.replace(/^(Key|Digit)/, '');
export const uses = (kb, mod) => Object.values(kb).some(l => l.some(c => c.startsWith(mod)));
/** A key that cannot be used together with Ctrl: one that drives, or one that closes the tab, leaves it or quits. */
const risky = (kb, but) => { for (const a in kb) for (const c of kb[a]) if (c !== but && (/^Key[WTNQ]$/.test(c) || MOVE.includes(a) && !CTRL_OK.test(c))) return c; return null; };
/** The bindings after giving `code` to action `a`. */
export const bound = (kb, a, code) => { const o = {}; for (const k in kb) o[k] = k === a ? [code] : kb[k].filter(c => c !== code); return o; };
/** Why this key cannot be bound, as one short sentence, or null. */
export function refuse(kb, a, code, key = '') {
  if (key === 'Meta' || /^(Meta|OS)/.test(code)) return 'The Windows and Command keys belong to the computer. Choose another one.'; if (!CODE.test(code)) return 'The browser does not say which key this is. Choose another one.';
  const n = bound(kb, a, code); if (!uses(n, 'Control')) return null; const r = risky(n); if (!r) return null;
  return /^Control/.test(code) ? `Ctrl is a browser key: Ctrl + W closes the tab. To use it, drive with the arrow keys only and free W, T, N and Q.` : `${short(code === r ? code : r)} does not go with Ctrl, which you use too: the browser takes the two together. Change Ctrl first.`;
}
function keys(v, d) {
  const o = {}, lost = []; for (const a in d) { const l = isObj(v) && own(v, a) ? v[a] : undefined; if (Array.isArray(l) && (!l.length || l.some(c => typeof c === 'string' && CODE.test(c)))) o[a] = [...new Set(l.filter(c => typeof c === 'string' && CODE.test(c)))].slice(0, 6); else { o[a] = []; lost.push(a); } }
  const fill = l => { for (const a of l) { const used = new Set(Object.values(o).flat()); o[a] = d[a].filter(c => !used.has(c)); } }; fill(lost); // a default never takes a key that the player gave to something else
  if (uses(o, 'Control') && risky(o)) { const l = []; for (const a in o) if (o[a].some(c => c.startsWith('Control'))) { o[a] = o[a].filter(c => !c.startsWith('Control')); if (!o[a].length) l.push(a); } fill(l); } return o;
}

// ---- controllers --------------------------------------------------------------------------------------------------------
const N = 20, B = '(?:b1?\\d)', BTN = new RegExp(`^(${B}(\\+${B})?)?$`), AXIS = /^(a[0-3])?$/, W = '(?:-|(?:~a|\\+a|-a|[abtu])\\d{1,2}|h\\d{1,2}[udlr])', SRC = new RegExp(`^${W}(\\|${W})?$`);
const binding = (a, v) => typeof v === 'string' && (a.startsWith('ax') ? AXIS : BTN).test(v);
const pads = (v, d) => { const good = a => isObj(v) && own(v, a) && binding(a, v[a]), used = new Set(Object.keys(d).filter(good).map(a => v[a])), o = {}; for (const a in d) o[a] = good(a) ? v[a] : used.has(d[a]) ? '' : d[a]; return o; };
const map = v => { if (!isObj(v)) return; const o = {}; if (v.left === true) o.left = true; if (list(v.src, N + 4, s => typeof s === 'string' && SRC.test(s))) o.src = v.src; if (isObj(v.gp)) { const g = {}; for (const a of Object.keys(v.gp)) if (/^\w{1,24}$/.test(a) && !BAD.has(a) && binding(a, v.gp[a])) g[a] = v.gp[a]; if (Object.keys(g).length) o.gp = g; } return Object.keys(o).length ? o : undefined; };

// ---- new defaults --------------------------------------------------------------------------------------------------------
/** Keys and buttons as they were until 23 December 2026. Who still has exactly these never chose them, and gets the new ones. Who changed even one keeps all of them. */
const OLD = {
  kb: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], turnL: ['KeyQ', 'ArrowLeft'], turnR: ['KeyE', 'ArrowRight'], slow: ['ShiftLeft', 'ShiftRight'], intake: ['KeyF'], reverse: ['KeyG'], shoot: ['Space'], aim: ['KeyT'], spin: ['KeyX'], flower: ['KeyR'], hoodUp: ['ArrowUp'], hoodDown: ['ArrowDown'], turretL: ['KeyZ'], turretR: ['KeyB'], rpmUp: ['Equal'], rpmDown: ['Minus'], nectar: ['KeyN'], camera: ['KeyC'], hud: ['KeyH'], centric: ['KeyV'], map: ['KeyM'], telemetry: ['KeyI'], path: ['KeyL'], pause: ['KeyP', 'Escape'], reset: ['Backspace'] },
  gp: { shoot: 'b7', intakeHold: 'b6', reverse: 'b4', slow: 'b5', intake: 'b0', flower: 'b1', aim: 'b2', nectar: 'b3', hoodUp: 'b12', hoodDown: 'b13', turretL: 'b14', turretR: 'b15', camera: 'b8', pause: 'b9', centric: 'b10', spin: 'b11', axX: 'a0', axY: 'a1', axTurn: 'a2', skip: 'b8+b0', hud: 'b8+b1', path: 'b8+b2', reset: 'b8+b3', rpmUp: 'b8+b12', rpmDown: 'b8+b13', map: 'b8+b14', telemetry: 'b8+b15' },
};
const same = (a, b) => Object.keys(b).every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));
/** Settings saved with the old defaults, brought up to date once. */
export function renew(v) {
  if (isObj(v) && !Array.isArray(v.oldTop) && isObj(v.layout)) v = { ...v, oldTop: ['e1', 'e3'].filter(k => own(v.layout, k)) };
  if (!isObj(v) || v.keys >= 2) return v; const o = { ...v, keys: 2 };
  if (isObj(o.kb)) { const k = keys(o.kb, OLD.kb), one = k.slow[0] === 'Digit1' && !OLD.kb.slow.includes('Digit1') ? k.slow : null; /* 1 was put there by the game, in browsers that hide Shift */ if (same({ ...k, ...(one && { slow: one.slice(1) }) }, OLD.kb)) o.kb = one ? { slow: one } : undefined; }
  if (isObj(o.gp) && same(pads(o.gp, OLD.gp), OLD.gp)) o.gp = undefined;
  if (isObj(o.layout) && Object.keys(o.layout).length) o.oldPlaces = true; return o;
}

/** Until 26 December 2026 a routine drove in AUTO, and for most players nobody but the game had chosen it. Everybody gets the new default once; what is chosen after that stays. `hands` says that it was done. */
export const handsOn = v => !isObj(v) || v.hands >= 1 ? v : { ...v, hands: 1, setup: isObj(v.setup) ? { ...v.setup, auto: undefined } : v.setup };

/** What quality.js has written: all of it, or nothing. */
const pace = v => isObj(v) && ['of', 'ql', 'tries'].every(k => Number.isInteger(v[k]) && v[k] >= 0 && v[k] <= 4) && ['dpr', 'at'].every(k => typeof v[k] === 'number' && v[k] >= 0) && list(v.slow, 5, n => Number.isInteger(n) && n >= 0) ? { of: v.of, dpr: v.dpr, ql: v.ql, steady: v.steady === true, tries: v.tries, slow: v.slow, good: v.good === true || typeof v.good === 'number' && v.good >= 0 && v.good < 1e9 && v.good, at: v.at } : null;
const id = str(ID), level = one('rookie', 'regional', 'worlds'), who = k => k.length > 0 && k.length < 200;
const RULES = shape({
  keys: one(2), hands: one(1), lang: one('', 'en', 'vi'),
  robot: id, variant: dict(k => ID.test(k), v => typeof v === 'string' && v.length <= 48 ? v : undefined), garageFilter: one('all', 'team', 'starter'),
  setup: shape({ mode: one('match', 'practice'), alliance: one('red', 'blue'), slot: one(1, 2), start: v => isObj(v) && pair([v.x, v.z], 3) ? { x: v.x, z: v.z } : null, turn: one(0, 1, 2, 3), auto: str(/^[\w.:-]{1,48}$/), partner: id, partnerLevel: level, opp1: id, opp2: id, oppLevel: level, defence: one('none', 'light', 'heavy'), calibration: one('official', 'varied', 'loose') }),
  view: shape({ camera: one('driver', 'chase', 'robot', 'top', 'broadcast'), centric: one('field', 'robot'), seat: one('auto', 'audience', 'middle', 'far'), fov: num(30, 100) }),
  replay: shape({ camera: one('driver', 'chase', 'robot', 'top', 'broadcast', 'free'), jump: one('main', 'shots', 'tips') }),
  audio: shape({ volume: num(0, 1), musicVolume: num(0, 1) }),
  aside: one('auto', 'on', 'off'), stepMs: num(0, 1000), quality: one('auto', 'low', 'mid', 'high'), pace, fpsCap: one(0, 30, 60, 120), number: str(/^[^<>\u0000-\u001f]{0,8}$/), expo: num(0, 1), deadzone: num(0, .6), turnRate: num(.1, 1), stickSize: num(.5, 2), screen: one('landscape', 'auto'), oldTop: ok(v => Array.isArray(v) && v.length < 3 && v.every(k => k === 'e1' || k === 'e3')), layout: dict(k => /^\w{1,12}$/.test(k), v => pair(v, 2) ? v : undefined),
  kb: keys, gp: pads, pad: shape({ dzL: maybe(0, .6), dzR: maybe(0, .6), curveD: maybe(0, 1), curveT: maybe(0, 1), speed: num(.1, 1), turn: num(.1, 1), slow: num(.05, 1), trig: num(.05, .95), rumble: num(0, 1), names: one('auto', 'xbox', 'ps', 'nin'), maps: dict(who, map), zero: dict(who, v => list(v, 4, x => typeof x === 'number' && Math.abs(x) <= .5) ? v : undefined) }),
});
/** Settings that are safe to use, from whatever was saved. The defaults are not touched. */
export const mend = (saved, defaults) => RULES(handsOn(renew(saved)), structuredClone(defaults));
