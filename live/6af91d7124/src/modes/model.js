// Fast match model: an ALLIANCE score in microseconds instead of a 160 s physics run. Numbers come from real bot matches (docs/MODES.md).
import { CAL } from './calibration.js';
import { POINTS, RP } from '../shared/constants.js';
import { gauss, poisson } from './rng.js';

const mean = o => { const v = Object.values(o); return v.reduce((a, b) => a + b, 0) / v.length; };
export const LEVELS = ['rookie', 'regional', 'worlds'];
/** Mean POLLEN-equivalent mass (kg) one robot puts into its CELL per match. Robots without calibration matches count as average. */
export const output = (robot, level) => (CAL.robot[robot] ?? mean(CAL.robot)) * CAL.level[level].tele;
/** Expected own points per match, for drafting and bot opinions. */
export const expectedPoints = (robot, level) => { const L = CAL.level[level]; return POINTS.TIP * CAL.tip.perKg * (output(robot, level) + L.auto) + POINTS.LEAVE * L.leave + POINTS.PARK * (L.autoPark + L.park); };

function alliance(team, rng) {
  const L = team.map(t => CAL.level[t.level]), pos = v => Math.max(0, v);
  const auto = team.reduce((s, t, i) => s + pos(L[i].auto * (1 + CAL.noise.auto * gauss(rng))), 0);
  const tele = team.reduce((s, t, i) => s + pos(output(t.robot, t.level) * (1 + CAL.noise.tele * gauss(rng))), 0);
  const x = CAL.tip.base + CAL.tip.perKg * (auto + tele) + CAL.tip.sd * gauss(rng), tips = Math.max(0, Math.floor(x + 0.5));
  const xa = CAL.tipAuto.base + CAL.tipAuto.perKg * auto + CAL.tipAuto.sd * gauss(rng), tipsAuto = Math.min(tips, Math.max(0, Math.floor(xa + 0.5)));
  const count = k => L.reduce((n, l) => n + (rng() < l[k]), 0);
  const leave = POINTS.LEAVE * count('leave'), autoPark = POINTS.PARK * count('autoPark'), park = POINTS.PARK * count('park');
  const left = Math.max(0, Math.round(CAL.cell.mean + CAL.cell.sd * gauss(rng))), garden = Math.max(0, Math.round(CAL.garden.mean + CAL.garden.sd * gauss(rng)));
  return { total: 0, fouls: 0, tips, tipsAuto, leave, autoPark, auto: leave + autoPark + POINTS.TIP * tipsAuto, cell: POINTS.CELL * left, flower: 0, garden: POINTS.GARDEN * garden, park,
    swarm: +(leave + autoPark + park >= RP.SWARM), p1: +(tips >= RP.POLLINATOR1), p2: +(tips >= RP.POLLINATOR2), win: 0, rp: 0 };
}
/** teams: {red:[{robot,level},..], blue:[..]}. An ALLIANCE may have one team (13.7.1). */
export function fastMatch(teams, rng) {
  const r = { red: alliance(teams.red, rng), blue: alliance(teams.blue, rng), cards: {} };
  for (const [by, to] of [['red', 'blue'], ['blue', 'red']]) {
    const m = teams[by].reduce((s, t) => s + CAL.level[t.level].major, 0), n = teams[by].reduce((s, t) => s + CAL.level[t.level].minor, 0);
    r[to].fouls = POINTS.MAJOR * poisson(m, rng) + POINTS.MINOR * poisson(n, rng);
  }
  for (const s of [r.red, r.blue]) s.total = s.auto + POINTS.TIP * (s.tips - s.tipsAuto) + s.cell + s.flower + s.garden + s.park + s.fouls;
  for (const [a, b] of [[r.red, r.blue], [r.blue, r.red]]) { a.win = a.total > b.total ? RP.WIN : a.total === b.total ? RP.TIE : 0; a.rp = a.win + a.swarm + a.p1 + a.p2; }
  return r;
}
