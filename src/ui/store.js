// Saved preferences. Every storage call is guarded: the page may run in a sandbox without storage.
const KEY = 'biobuzz-drive.v1';
export const KB_DEFAULT = {
  up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], turnL: ['KeyQ', 'ArrowLeft'], turnR: ['KeyE', 'ArrowRight'],
  slow: ['ShiftLeft', 'ShiftRight'], intake: ['KeyF'], reverse: ['KeyG'], shoot: ['Space'], aim: ['KeyT'], spin: ['KeyX'], flower: ['KeyR'],
  hoodUp: ['ArrowUp'], hoodDown: ['ArrowDown'], turretL: ['KeyZ'], turretR: ['KeyB'], rpmUp: ['Equal'], rpmDown: ['Minus'],
  nectar: ['KeyN'], camera: ['KeyC'], hud: ['KeyH'], centric: ['KeyV'], map: ['KeyM'], telemetry: ['KeyI'], path: ['KeyL'], pause: ['KeyP', 'Escape'], reset: ['Backspace'],
};
export const GP_DEFAULT = {
  shoot: 'b7', intakeHold: 'b6', reverse: 'b4', slow: 'b5', intake: 'b0', flower: 'b1', aim: 'b2', nectar: 'b3',
  hoodUp: 'b12', hoodDown: 'b13', turretL: 'b14', turretR: 'b15', camera: 'b8', pause: 'b9', centric: 'b10', spin: 'b11',
  axX: 'a0', axY: 'a1', axTurn: 'a2',
};
export const ACTIONS = {
  up: 'Drive away from you', down: 'Drive towards you', left: 'Strafe left', right: 'Strafe right', turnL: 'Turn left', turnR: 'Turn right',
  slow: 'Slow mode (hold)', intake: 'Intake on / off', intakeHold: 'Intake (hold)', reverse: 'Reverse intake (hold)', shoot: 'Shoot (hold)', aim: 'Auto-aim on / off', spin: 'Pre-spin flywheel on / off',
  flower: 'Flower mechanism (hold)', hoodUp: 'Hood up', hoodDown: 'Hood down', turretL: 'Turret left', turretR: 'Turret right', rpmUp: 'Flywheel faster', rpmDown: 'Flywheel slower',
  nectar: 'Ask for a NECTAR', camera: 'Next camera', hud: 'Hide the display (for recording)', centric: 'Field / robot centric', map: 'Minimap', telemetry: 'Telemetry', path: 'Shot preview', pause: 'Pause', reset: 'Reset robot (practice)',
  axX: 'Strafe axis', axY: 'Drive axis', axTurn: 'Turn axis',
};
const DEF = {
  robot: 'lambdabot', variant: {}, garageFilter: 'all',
  setup: { mode: 'match', practiceBots: false, alliance: 'red', slot: 1, start: null, turn: 0, auto: '', driveAuto: false, partner: 'auto', partnerLevel: 'regional', opp1: 'auto', opp2: 'auto', oppLevel: 'regional', defence: 'none', calibration: 'official' },
  view: { camera: 'driver', centric: 'field', map: !(matchMedia('(pointer: coarse)').matches || innerWidth < 760), telemetry: false, path: true, fov: 66, seat: 'auto', fps: false },
  audio: { volume: 0.6, mute: false },
  coached: false, quality: 'auto', fpsCap: 0, flipAB: false, flipXY: false, number: '', expo: 0.35, deadzone: 0.08, rumble: true, turnRate: 0.8, stickSize: 1, swapSticks: false,
  screen: 'landscape', autoFull: true, autoFace: true, stopFull: true, allButtons: false, turnHint: true, layout: {}, // phones
  kb: KB_DEFAULT, gp: GP_DEFAULT,
};
const merge = (d, s) => { const o = Array.isArray(d) ? d.slice() : { ...d }; if (!Object.keys(d).length) return { ...s }; for (const k in s || {}) if (k in d) o[k] = d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) ? merge(d[k], s[k]) : s[k]; return o; };
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
export const prefs = merge(DEF, saved);
let t; export function save() { clearTimeout(t); t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} }, 200); }
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && innerWidth < 1100;
