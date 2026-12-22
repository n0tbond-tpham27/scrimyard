// Plain-language facts about a robot, computed from its spec.
import { MOTORS } from '../shared/constants.js';
export const OUR_TEAM = '36789';
export const isOurs = s => s.id === 'lambdabot' || String(s.team) === OUR_TEAM;
export const teamLine = s => { const t = s.team ? /^\d+$/.test(String(s.team)) ? 'Team ' + s.team : String(s.team) : '', b = s.builder || ''; return !t || b.includes(String(s.team)) ? b || t : b ? `${b}, ${t.toLowerCase()}` : t; };
export const plateNumber = (s, fallback) => { const d = String(s.team ?? '').match(/\d{2,5}/); return d ? d[0] : fallback; };
const clamp = v => Math.min(1, Math.max(.05, v));
export function topSpeed(s) { const w = s.drive?.wheels?.[0], m = MOTORS[s.drive?.motors?.[0]?.model]; return w && m ? m.freeRPM / (s.drive.gear || 1) * 2 * Math.PI / 60 * w.r * .88 : null; } // 88% of free speed: roller and rolling drag (estimate)
/** Four bars, each [label, 0..1, value]. The scale ends are the best and worst a legal robot could plausibly do. */
export function ratings(s) {
  const v = topSpeed(s), sh = s.shooter || {}, cat = sh.type === 'catapult', cap = s.path?.capacity || 4, volley = cat ? (sh.catapult?.resetS || .8) * cap / (sh.catapult?.balls || 1) : Math.max(.3, (sh.feedInterval || .3) * (cap - 1)), mouth = (s.intake?.mouth?.h?.[2] || .1) * 2, d = s.dims || { l: .45, w: .45, h: .4 };
  return [['Speed', clamp((v || 1) / 3.2), v ? `about ${v.toFixed(1)} m/s` : 'unknown'], ['Shooting', clamp(1.05 - volley / 4 + (sh.turret ? 0 : -.18)), `${cap} balls in ${volley.toFixed(1)} s`], ['Intake', clamp(mouth / .42), `${Math.round(mouth * 100)} cm wide`], ['Size', clamp(d.l * d.w * d.h / .0955), `${[d.l, d.w, d.h].map(x => Math.round(x * 100)).join(' × ')} cm`]];
}
export const facts = s => [`${s.mass?.toFixed(1)} kg`, s.drive?.type === 'tank' ? 'tank drive' : 'mecanum drive', s.shooter?.type === 'catapult' ? 'catapult' : s.shooter?.dual ? 'dual flywheels' : 'flywheel', s.shooter?.turret ? 'turret' : null, s.flower?.extract ? 'empties FLOWERS' : null, `holds ${s.path?.capacity ?? 4}`].filter(Boolean);
export function provenance(s) {
  const kinds = { cad: 'From the CAD', published: 'Published by the team or maker', guide: 'From the build guide' }, by = new Map();
  for (const [k, v] of Object.entries(s.prov || {})) { const est = /^estimate/i.test(v), key = est ? 'Estimated' : kinds[String(v).split(/[ :(;]/)[0]] || 'Other'; if (!by.has(key)) by.set(key, []); by.get(key).push([k, est ? String(v).replace(/^estimate:?\s*/i, '') : '']); }
  return by;
}
