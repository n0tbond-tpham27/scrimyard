// Saved preferences. Every storage call is guarded: the page may run in a sandbox without storage. What comes out of it is checked in saved.js.
import { mend } from './saved.js';
import { merge3, isObj } from '../shared/merge3.js';
const KEY = 'biobuzz-drive.v1';
export const KB_DEFAULT = {
  up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], turnL: ['KeyQ', 'ArrowLeft'], turnR: ['KeyE', 'ArrowRight'],
  slow: ['ShiftLeft', 'ShiftRight'], shoot: ['Space'], spin: ['KeyR', 'KeyX'], flower: ['KeyF'], reverse: ['KeyG'], aim: ['KeyT'], intake: ['KeyI'],
  hoodUp: ['ArrowUp'], hoodDown: ['ArrowDown'], turretL: ['KeyZ'], turretR: ['KeyB'], rpmUp: ['Equal'], rpmDown: ['Minus'],
  nectar: ['KeyN'], camera: ['KeyC'], hud: ['KeyH'], centric: ['KeyV'], map: ['KeyM'], telemetry: ['KeyU'], path: ['KeyL'], pause: ['KeyP', 'Escape'], reset: ['Backspace'], bugmark: ['KeyO'],
};
export const GP_DEFAULT = {
  shoot: 'b7', spin: 'b6', reverse: 'b4', slow: 'b5', intake: 'b0', flower: 'b1', aim: 'b2', nectar: 'b3', intakeHold: '', /* the intake runs by itself */
  hoodUp: 'b12', hoodDown: 'b13', turretL: 'b14', turretR: 'b15', camera: 'b8', pause: 'b9', centric: 'b10',
  axX: 'a0', axY: 'a1', axTurn: 'a2',
  skip: 'b8+b0', hud: 'b8+b1', path: 'b8+b2', reset: 'b8+b3', bugmark: 'b8+b4', rpmUp: 'b8+b12', rpmDown: 'b8+b13', map: 'b8+b14', telemetry: 'b8+b15', // hold Back and press
};
/** Controller feel. null = follow the older setting that also serves the touch sticks (deadzone, expo). maps: own button set-ups, zero: resting positions, both by pad id. */
export const PAD_DEFAULT = { dzL: null, dzR: null, curveD: null, curveT: null, speed: 1, turn: 1, slow: .4, swap: false, invX: false, invY: false, invT: false, trig: .35, rumble: 1, names: 'auto', hints: true, maps: {}, zero: {} };
export const ACTIONS = {
  up: 'Drive away from you', down: 'Drive towards you', left: 'Strafe left', right: 'Strafe right', turnL: 'Turn left', turnR: 'Turn right',
  slow: 'Slow mode (hold)', intake: 'Intake on / off', intakeHold: 'Intake (hold)', reverse: 'Reverse intake (hold)', shoot: 'Shoot (hold)', aim: 'Auto-aim on / off', spin: 'Spin up the flywheel',
  flower: 'FLOWER: empty it, place or drop NECTAR', hoodUp: 'Hood up', hoodDown: 'Hood down', turretL: 'Turret left', turretR: 'Turret right', rpmUp: 'Flywheel faster', rpmDown: 'Flywheel slower',
  nectar: 'Ask for a NECTAR', camera: 'Next camera', hud: 'Hide the display (for recording)', centric: 'Field / robot centric', map: 'Minimap', telemetry: 'Telemetry', path: 'Shot preview', pause: 'Pause', reset: 'Reset the field (practice)', skip: 'Skip AUTO or the lesson', bugmark: 'Mark a bug',
  axX: 'Strafe axis', axY: 'Drive axis', axTurn: 'Turn axis',
};
const DEF = {
  keys: 2, /* which set of default keys and buttons these settings were made with (saved.js, renew) */ hands: 1, /* these settings know that driving in AUTO is the default (saved.js, handsOn) */ oldPlaces: false, oldTop: [], /* which of e1 and e3 (Intake, Aim) had been moved while they stood at the top left: those are measured from there */ /* touch buttons were moved while there were three beside Shoot: those stay where they are */
  lang: '', /* the language that was chosen: en or vi; empty: not chosen (lang.js) */
  robot: 'lambdabot', variant: {}, garageFilter: 'all',
  setup: { mode: 'match', practiceBots: false, alliance: 'red', slot: 1, start: null, turn: 0, auto: 'drive', /* an AUTOS id (game/autos.js); 'drive': no routine, the player drives in AUTO */ partner: 'auto', partnerLevel: 'regional', opp1: 'auto', opp2: 'auto', oppLevel: 'regional', defence: 'none', calibration: 'official' },
  view: { camera: 'driver', centric: 'field', map: !(matchMedia('(pointer: coarse)').matches || innerWidth < 760), telemetry: false, path: true, fov: 66, seat: 'auto', fps: false, odds: false },
  replay: { camera: 'broadcast', jump: 'main', slow: true },
  audio: { volume: 0.6, mute: false, music: true, musicVolume: 0.5 },
  flowerAssist: true, autoSpin: true, keyHints: true, coached: false, drove: false, /* has driven, collected and shot once on a phone without the lesson (firstTip in play.js) */ quality: 'auto', pace: null, /* what the game has learned about this device's graphics card (quality.js) */ aside: 'auto', stepMs: 0, /* physics in a worker: auto, on, off (aside/link.js) */ fpsCap: matchMedia('(pointer: coarse)').matches ? 60 : 0, /* a 120 Hz phone would only get hot */ flipAB: false, flipXY: false, number: '', expo: 0.35, deadzone: 0.08, rumble: true, turnRate: 0.8, stickSize: 1, swapSticks: false,
  screen: 'landscape', autoFull: true, autoFace: true, stopFull: true, allButtons: false, turnHint: true, layout: {}, // phones
  kb: KB_DEFAULT, gp: GP_DEFAULT, pad: PAD_DEFAULT,
};
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const prefs = mend(read(), DEF); // a copy: changing a setting must not change the defaults that Restore goes back to
let t, base = structuredClone(prefs); // base: what this tab had when it last read or saved. Another tab may have saved since, so only what changed here is written over it.
const write = () => { clearTimeout(t); t = 0; const now = structuredClone(prefs), there = read(), all = isObj(there) ? merge3(base, now, mend(there, DEF)) : now; base = now; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} };
export function save() { clearTimeout(t); t = setTimeout(write, 200); }
globalThis.addEventListener?.('pagehide', () => { if (t) write(); }); // closed or loaded again right after a change
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && innerWidth < 1100 && matchMedia('(any-pointer: coarse)').matches; // LibreWolf claims 5 touch points on every computer
