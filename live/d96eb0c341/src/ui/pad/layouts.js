// Which physical control is which, for every kind of pad. No page needed: tested in test/pad.test.mjs. Sources for each layout: handoff/controller.md.
//
// Everything after this file sees one pad: 20 buttons and 4 axes in the order of the browser's "standard" mapping (0 = bottom face button, 1 = right, 2 = left,
// 3 = top, 4-5 bumpers, 6-7 triggers, 8 back, 9 start, 10-11 stick presses, 12-15 d-pad up/down/left/right, 16 guide, 17-19 extras; axes left x/y, right x/y).
// A layout lists where each of them comes from:  b3 button | a2 axis | ~a2 axis turned round | t2 trigger on an axis that rests at -1 | u2 the same resting at +1 |
// +a2 / -a2 one half of an axis | h9u h9d h9l h9r a hat on one axis | - not there. H = the hat of this browser, wherever it is. A stick may also come from two of
// these, minus|plus: b14|b15 is a lever with switches, t2|t5 a brake and an accelerator.
// Order of trust: the player's own set-up, the browser's standard mapping, the table here, db.js (1,900 more pads, loaded only when needed), and then the player is asked.
export const N = 20, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, BACK = 8, START = 9;
const HAT = 'Hu Hd Hl Hr';
// hid: the browser numbers axes by their HID usage, so the right stick is 2 and 5 and the hat is axis 9 (Chrome and Firefox on Windows and macOS).
// lin: the kernel's order, and the hat is the last two axes (Chrome and Firefox on Linux).
const F = {
  std: { any: 'b0 b1 b2 b3 b4 b5 b6 b7 b8 b9 b10 b11 b12 b13 b14 b15 b16 b17 b18 b19 a0 a1 a2 a3' },
  dinput: { hid: `b1 b2 b0 b3 b4 b5 b6 b7 b8 b9 b10 b11 ${HAT} b12 b13 - - a0 a1 a2 a5`, lin: `b1 b2 b0 b3 b4 b5 b6 b7 b8 b9 b10 b11 ${HAT} b12 b13 - - a0 a1 a2 a3` },
  sony: { hid: `b1 b2 b0 b3 b4 b5 t3 t4 b8 b9 b10 b11 ${HAT} b12 b13 b14 - a0 a1 a2 a5`, lin: `b1 b2 b0 b3 b4 b5 t3 t4 b8 b9 b10 b11 ${HAT} b12 b13 b14 - a0 a1 a2 a5` },
  sonyNew: { lin: `b0 b1 b3 b2 b4 b5 t2 t5 b8 b9 b11 b12 ${HAT} b10 - - - a0 a1 a3 a4` }, // the kernel's own driver, since 4.10: 13 buttons, the touch pad is a device of its own
  xinput: { hid: 'b0 b1 b2 b3 b4 b5 t2 t5 b9 b8 b6 b7 b11 b12 b13 b14 b10 - - - a0 a1 a3 a4', lin: `b0 b1 b2 b3 b4 b5 t2 t5 b6 b7 b9 b10 ${HAT} b8 - - - a0 a1 a3 a4` },
  xboxbt: { hid: `b0 b1 b3 b4 b6 b7 t3 t4 b10 b11 b13 b14 ${HAT} b12 b15 - - a0 a1 a2 a5`, lin: `b0 b1 b3 b4 b6 b7 t5 t4 b10 b11 b13 b14 ${HAT} b12 b15 - - a0 a1 a2 a3` },
  guess: { hid: `b0 b1 b2 b3 b4 b5 b6 b7 b8 b9 b10 b11 ${HAT} b12 b13 - - a0 a1 a2 a5`, lin: `b0 b1 b2 b3 b4 b5 b6 b7 b8 b9 b10 b11 ${HAT} b12 b13 - - a0 a1 a2 a3` },
};
const K = {}, add = (vendor, products, name, brand, fam = null, more = {}) => { for (const p of products.split(' ')) K[vendor + p] = { name, brand, fam, ...more }; };
add('046d', 'c216', 'Logitech F310, switch on D', 'logi', 'dinput'); add('046d', 'c218', 'Logitech F510, switch on D', 'logi', 'dinput'); add('046d', 'c219', 'Logitech F710, switch on D', 'logi', 'dinput');
add('046d', 'c21d', 'Logitech F310', 'logi', 'xinput'); add('046d', 'c21e', 'Logitech F510', 'logi', 'xinput'); add('046d', 'c21f', 'Logitech F710', 'logi', 'xinput');
add('054c', '05c4 09cc 0ba0', 'DualShock 4', 'ps', 'sony', { back: 'Share' }); add('054c', '0ce6', 'DualSense', 'ps', 'sony'); add('054c', '0df2', 'DualSense Edge', 'ps', 'sony'); add('054c', '0268', 'DualShock 3', 'ps', null, { back: 'Select', start: 'Start' }); add('7545', '0104', 'PS4-type wired controller', 'ps', null, { back: 'Share' });
add('045e', '028e 028f 0719 02a1 0291', 'Xbox 360 controller', 'xbox', 'xinput'); add('045e', '02d1 02dd 02e3 02ea 0b00 0b0a 0b12 02ff', 'Xbox controller', 'xbox', 'xinput'); add('045e', '02e0 02fd 0b05 0b0c 0b13 0b20 0b21 0b22', 'Xbox controller, Bluetooth', 'xbox', 'xboxbt');
add('057e', '2009', 'Switch Pro Controller', 'nin'); add('057e', '200e', 'Joy-Con pair', 'nin'); add('057e', '2017', 'Switch SNES controller', 'nin'); add('057e', '2019', 'Switch N64 controller', 'nin'); add('057e', '201e', 'Switch Mega Drive controller', 'nin');
add('057e', '2006', 'Joy-Con, left', 'gen', null, { no: [7, 12, 13, 14, 15] }); add('057e', '2007', 'Joy-Con, right', 'gen', null, { no: [6, 12, 13, 14, 15] }); // held sideways: one stick, letters turned round
add('18d1', '9400', 'Stadia controller', 'xbox'); add('0171', '0419', 'Luna controller', 'xbox'); add('1949', '0419', 'Luna controller', 'xbox'); add('0955', '7210 7214', 'Shield controller', 'xbox'); add('28de', '1102 1142', 'Steam Controller', 'xbox'); add('28de', '1205', 'Steam Deck', 'xbox');

/** Vendor and product from what the browser calls the pad. Chrome: "... (STANDARD GAMEPAD Vendor: 046d Product: c216)", Firefox: "046d-c216-Name". Safari: "DualSense Wireless Controller Extended Gamepad", and like Firefox for pads that macOS does not know itself. */
export function parseId(id = '') {
  let m = /Vendor: ([0-9a-f]{4}) Product: ([0-9a-f]{4})/i.exec(id) || /^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i.exec(id); if (!m) return { vendor: '', product: '' };
  return { vendor: m[1].toLowerCase().padStart(4, '0'), product: m[2].toLowerCase().padStart(4, '0') };
}
const bare = id => id.replace(/\(.*\)\s*$/, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').replace(/ (Extended )?Gamepad$/, '').trim();
/** Name, whose buttons it has, and whether the game knows it. */
export function identify(id = '') {
  const { vendor, product } = parseId(id), k = K[vendor + product]; if (k) return { ...k, known: true };
  if (vendor === '054c' || /dual ?(sense|shock)|playstation|\bps[345]\b/i.test(id)) return { name: bare(id) || 'PlayStation controller', brand: 'ps', fam: vendor ? 'sony' : null };
  if (vendor === '057e' || /\b(switch|joy-?con)\b|^pro controller/i.test(id)) return { name: bare(id) || 'Switch controller', brand: 'nin', fam: null, aFirst: !vendor };
  if (vendor === '045e' || /xbox|xinput/i.test(id)) return { name: /xinput/i.test(id) ? 'Xbox-type controller' : bare(id) || 'Xbox controller', brand: 'xbox', fam: null };
  return { name: bare(id) || 'Controller', brand: null, fam: null };
}
/** Which computer: layouts of one pad differ between them. */
export const osOf = (n = globalThis.navigator) => { const u = `${n?.userAgent || ''} ${n?.platform || ''}`; return /Android|iPhone|iPad/.test(u) ? null : /Win/.test(u) ? 'win' : /Mac/.test(u) ? 'mac' : /Linux|X11|CrOS/.test(u) ? 'lin' : null; };
/** How this browser counts axes. Windows and macOS report 10 of them, with the hat on axis 9. */
export const shapeOf = (gp, os = null) => os === 'lin' ? 'lin' : os || gp.axes.length >= 10 ? 'hid' : 'lin';
const hatOf = (gp, shape) => shape === 'hid' ? { u: 'h9u', d: 'h9d', l: 'h9l', r: 'h9r' } : gp.axes.length >= 6 ? (n => ({ u: `-a${n - 1}`, d: `+a${n - 1}`, l: `-a${n - 2}`, r: `+a${n - 2}` }))(gp.axes.length) : null;
/** db.js counts axes in order of the ones that exist, browsers by what they are for. An axis that exists is never exactly 0 once the pad has spoken, not even at rest. */
function real(gp, need) { if (gp.axes.length <= need) return [0, 1, 2, 3, 4, 5, 6, 7, 8]; /* Safari leaves no gaps */ const l = []; for (let i = 0; i < Math.min(9, gp.axes.length); i++) if (gp.axes[i] !== 0) l.push(i); return l.length >= need ? l : need <= 4 ? [0, 1, 2, 5] : [0, 1, 2, 3, 4, 5, 6, 7, 8]; }
let table = null, asking = null;
/** Fetch the big table, once. Resolves to true when it is there. */
export const loadDb = () => asking ||= import('./db.js').then(m => { table = {}; for (const os in m.default) { const t = table[os] = new Map(); for (const [p, ids] of Object.entries(m.default[os])) for (let i = 0; i < ids.length; i += 8) { const k = ids.slice(i, i + 8); t.has(k) ? t.get(k).push(p) : t.set(k, [p]); } } return true; }).catch(() => { asking = null; return false; });
export const dbReady = () => !!table;
function fromDb(gp, os) {
  const { vendor, product } = parseId(gp.id), l = table?.[os]?.get(vendor + product); if (!l) return null; let best = null, low = 1e9;
  for (const p of l) { const src = p.replace(/-(\d+)(?= |$)/g, (_, n) => '- '.repeat(n).trim()).split(' '), brand = src.shift(), top = Math.max(-1, ...src.join(' ').match(/b\d+/g)?.map(x => +x.slice(1)) || [-1]), spare = gp.buttons.length - 1 - top; if (spare >= 0 && spare < low) { low = spare; best = { brand, src }; } } // several drivers, several layouts: the one that fits the number of buttons
  if (!best) return null; const n = 1 + Math.max(-1, ...best.src.join(' ').match(/a\d+|[tu]\d+/g)?.map(x => +x.slice(1)) || [-1]), map = os === 'lin' ? null : real(gp, n); return { brand: best.brand, src: map ? best.src.map(s => s.replace(/([atu])(\d+)/g, (_, k, i) => k + (map[+i] ?? 15))) : best.src };
}
/** The layout for a pad. how: own, standard, known, or guess. */
export function layoutFor(gp, saved, os = osOf()) {
  const who = identify(gp.id), shape = shapeOf(gp, os); if (saved?.src?.length === N + 4) return { ...who, brand: who.brand || 'gen', src: saved.src, how: 'own' };
  if (gp.mapping === 'standard') { const src = F.std.any.split(' '); for (const i of who.no || []) src[i] = '-'; for (let i = 0; i < N; i++) if (i >= gp.buttons.length) src[i] = '-'; for (let i = 0; i < 4; i++) if (i >= gp.axes.length) src[N + i] = '-'; return { ...who, brand: who.brand || 'xbox', src, how: 'standard' }; }
  let fam = who.fam; if (fam === 'sony' && shape === 'lin' && gp.buttons.length <= 13) fam = 'sonyNew'; if (!F[fam]?.[shape]) fam = null; const db = fam ? null : fromDb(gp, os);
  if (!fam && !db && shape === 'lin' && gp.axes.length === 8 && gp.buttons.length === 11) fam = 'xinput'; // the shape every Xbox-type pad has on Linux
  const hat = hatOf(gp, shape), src = (db?.src || F[fam || 'guess'][shape].split(' ')).map(s => s.replace(/H([udlr])/g, (_, d) => hat?.[d] || '-'));
  if (!hat && !fam && !db) for (let i = 0; i < 4; i++) src[UP + i] = 'b' + (UP + i);
  return { ...who, brand: who.brand || db?.brand || (fam === 'xinput' ? 'xbox' : 'gen'), src, how: fam || db ? 'known' : 'guess' };
}

// ---- reading ----------------------------------------------------------------------------------------------------------
const KIND = { '-': 0, b: 1, a: 2, '~a': 3, t: 4, u: 5, '+a': 6, '-a': 7, hu: 8, hd: 9, hl: 10, hr: 11 };
const word = s => { const m = /^(~a|\+a|-a|[abtuh])(\d+)([udlr]?)$/.exec(s || ''); return m && KIND[m[1] + m[3]] ? [KIND[m[1] + m[3]], +m[2]] : [0, 0]; };
/** Turn the words into small tables so that reading a pad makes no garbage. The second half holds the minus side of two-part sticks. */
export function compile(src) { const n = src.length, kind = new Uint8Array(2 * n), idx = new Uint8Array(2 * n); src.forEach((s, i) => { const [a, b] = s.split('|'); [kind[i], idx[i]] = word(b ?? a); if (b !== undefined) [kind[i + n], idx[i + n]] = word(a); }); return { kind, idx }; }
/** Which of the 24 controls this pad really has. */
export const haves = (gp, c) => { const n = c.kind.length / 2, there = (k, i) => k && (k === 1 ? i < gp.buttons.length : i < gp.axes.length); return Array.from({ length: n }, (_, i) => !!(there(c.kind[i], c.idx[i]) || there(c.kind[i + n], c.idx[i + n]))); };
/** A hat on one axis: -1 is up and it goes clockwise in steps of 2/7. Resting it is above 1, or 0 before the first press. Returns 0-7, or -1. */
export const hatDir = v => v === 0 || v > 1.05 || v < -1.05 ? -1 : Math.round((v + 1) * 3.5);
const HATS = [[7, 0, 1], [3, 4, 5], [5, 6, 7], [1, 2, 3]]; // up, down, left, right
/** seen: one byte per axis. A trigger on an axis says 0, which is half pressed, until it first moves. */
export function source(gp, kind, i, seen) {
  if (!kind) return 0; if (kind === 1) { const b = gp.buttons[i]; return !b ? 0 : typeof b === 'number' ? b : b.value || (b.pressed ? 1 : 0); }
  const v = gp.axes[i]; if (v === undefined || v !== v) return 0; if (v !== 0) seen[i] = 1;
  if (kind === 2) return v; if (kind === 3) return -v; if (kind === 4) return seen[i] ? (v + 1) / 2 : 0; if (kind === 5) return seen[i] ? (1 - v) / 2 : 0; if (kind === 6) return v > 0 ? v : 0; if (kind === 7) return v < 0 ? -v : 0;
  const d = hatDir(v), h = HATS[kind - 8]; return d >= 0 && (h[0] === d || h[1] === d || h[2] === d) ? 1 : 0;
}

// ---- names ------------------------------------------------------------------------------------------------------------
const NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick press', 'Right stick press'], logi: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Left stick press', 'Right stick press'],
  ps: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'], nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', 'Minus', 'Plus', 'Left stick press', 'Right stick press'],
  gen: ['Bottom button', 'Right button', 'Left button', 'Top button', 'Left bumper', 'Right bumper', 'Left trigger', 'Right trigger', 'Back', 'Start', 'Left stick press', 'Right stick press'],
};
const REST = ['D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Guide', 'Touch pad', 'Extra 1', 'Extra 2'];
export const AXES = ['Left stick, sideways', 'Left stick, up and down', 'Right stick, sideways', 'Right stick, up and down'];
/** flipAB and flipXY: the player says these two are the wrong way round, so the letters follow. aFirst: Safari lists a Switch pad by its letters. */
export function buttonName(i, brand = 'xbox', { flipAB = false, flipXY = false, aFirst = false, back = null, start = null } = {}) { if (i === BACK && back && brand === 'ps') return back; if (i === START && start && brand === 'ps') return start; if (brand === 'nin' && i < 4 && (aFirst || (i < 2 ? flipAB : flipXY))) i ^= 1; return NAMES[brand]?.[i] || REST[i - 12] || 'Button ' + i; }
/** The button that says yes: the bottom one, but on Nintendo-style pads the one marked A. */
export const yesButton = (brand, { flipAB = false, aFirst = false } = {}) => brand === 'nin' && !flipAB && !aFirst ? 1 : 0;
export { K as KNOWN, F as FAMILIES };
