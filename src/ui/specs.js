// Plain-language facts about a robot, computed from its spec.
import { MOTORS } from '../shared/constants.js';
export const OUR_TEAM = '36789';
/** The robot of the team behind this game. On screen it is named after the team, as every other robot is. */
export const OUR_NAME = 'Lambda Robotics', isOurs = s => s.id === 'lambdabot' || String(s.team) === OUR_TEAM;
export const teamLine = s => { const t = s.team ? /^\d+$/.test(String(s.team)) ? 'Team ' + s.team : String(s.team) : '', b = s.builder || ''; return !t || b.includes(String(s.team)) ? b || t : b ? `${b}, ${t.toLowerCase()}` : t; };
export const plateNumber = (s, fallback) => { const d = String(s.team ?? '').match(/\d{2,5}/); return d ? d[0] : fallback; };
const clamp = v => Math.min(1, Math.max(.05, v));
export function topSpeed(s) { const w = s.drive?.wheels?.[0], m = MOTORS[s.drive?.motors?.[0]?.model]; return w && m ? m.freeRPM / (s.drive.gear || 1) * 2 * Math.PI / 60 * w.r * .88 : null; } // 88% of free speed: roller and rolling drag (estimate)
const secs = v => `${v.toFixed(1)} s`, less = (v, best, worst) => clamp(1 - .9 * (v - best) / (worst - best));
/** Bars, each [label, 0..1, value]. Where the robot has been test-driven (spec.measured, made by test/measure.mjs) these are results from the simulation, not formulas. The scale ends are what the best and worst robots here do. */
export function ratings(s) {
  const M = s.measured, v = M?.speed || topSpeed(s), sh = s.shooter || {}, cat = sh.type === 'catapult', cap = s.path?.capacity || 4, volley = M?.volley ?? (cat ? (sh.catapult?.resetS || .8) * cap / (sh.catapult?.balls || 1) : Math.max(.3, (sh.feedInterval || .3) * (cap - 1))), mouth = (s.intake?.mouth?.h?.[2] || .1) * 2, d = s.dims || { l: .45, w: .45, h: .4 }, n = M?.shots || cap;
  return [['Speed', clamp((v || 1) / 2.8), v ? `${M ? '' : 'about '}${v.toFixed(1)} m/s` : 'unknown'], M && ['Acceleration', clamp(M.accel / 4.3), `${M.accel.toFixed(1)} m/s²`], M && ['Turning', clamp(M.turn / 540), `${M.turn}° a second`],
    ['Shooting', clamp(1.05 - volley / 4 + (sh.turret ? 0 : -.18)), volley < .05 ? `${n} balls at once` : `${n} balls in ${volley.toFixed(1)} s`], M?.spinup && ['Spin-up', less(M.spinup, .2, 1.7), secs(M.spinup)], M?.range && ['Range', clamp((M.range[1] - M.range[0] + .1) / 1.3), M.range[1] - M.range[0] < .15 ? `at ${M.range[1].toFixed(1)} m` : `${M.range[0].toFixed(1)} to ${M.range[1].toFixed(1)} m`],
    ['Intake', clamp(mouth / .42), `${Math.round(mouth * 100)} cm${M?.load ? `, 4 balls in ${M.load.toFixed(1)} s` : ' wide'}`], M && ['Pushing', clamp(M.push / 100), `${M.push} N`], ['Size', clamp(d.l * d.w * d.h / .0955), `${[d.l, d.w, d.h].map(x => Math.round(x * 100)).join(' × ')} cm`]].filter(Boolean);
}
/** Smaller numbers under the bars, each [label, value]. */
export const numbers = s => { const M = s.measured; return M ? [M.strafe && ['Sideways', `${M.strafe.toFixed(1)} m/s`], ['1.5 m from standstill', secs(M.sprint)], ['Stops from full speed in', `${Math.round(M.brake * 100)} cm`], ['Half turn', secs(M.half)]].filter(Boolean) : []; };
export const facts = s => [`${s.mass?.toFixed(1)} kg`, s.drive?.type === 'tank' ? 'tank drive' : 'mecanum drive', s.shooter?.type === 'catapult' ? 'catapult' : s.shooter?.dual ? 'dual flywheels' : 'flywheel', s.shooter?.turret ? 'turret' : null, s.flower?.extract ? 'empties FLOWERS' : null, `holds ${s.path?.capacity ?? 4}`].filter(Boolean);
/** 'path.zones.grip' becomes 'path zones grip'; 'feedInterval' 'feed interval'. */
export const plainKey = k => String(k).replace(/\[\d*\]/g, '').replace(/[._]+/g, ' ').replace(/([a-z])([A-Z])/g, (_, a, b) => a + ' ' + b.toLowerCase()).trim();
/** Notes for players; those about our own files stay out. */
export const plainNotes = s => (s.notes || []).filter(n => !/\.json|contract|\bnode\b|axis signs|source angle|path\.|slip is/i.test(n));
export function provenance(s) {
  const kinds = { cad: 'From the CAD', published: 'Published by the team or maker', guide: 'From the build guide' }, by = new Map();
  for (const [k, v] of Object.entries(s.prov || {})) { const est = /^estimate/i.test(v), key = est ? 'Estimated' : kinds[String(v).split(/[ :(;]/)[0]] || 'Other'; if (!by.has(key)) by.set(key, []); by.get(key).push([k, est ? String(v).replace(/^estimate:?\s*/i, '') : '']); }
  return by;
}
