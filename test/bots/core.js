// Plays one bot match and reports where the time of every robot went. The same code runs in Node (study.mjs) and in a browser worker.
// job = {k, seed, balance?, folk?: [numbers of robots that count as people], r: [[robot id, level name or strength, style?, own habits?] x4: red 1, red 2, blue 1, blue 2]}
export const NAMES = ['total', 'tips', 'auto', 'cell', 'garden', 'park', 'flower', 'foulPts'], PER = ['shots', 'hits', 'moving', 'movingHits', 'gets', 'collect', 'shoot', 'flower', 'park', 'wait', 'defense', 'pause', 'stuck', 'still', 'aimS', 'tipWait', 'escapes', 'fouls', 'rub', 'mate', 'parked', 'chase', 'lost'];
const nameOf = r => r[1];
export async function playStudy(job, { RAPIER, createSim, startPoseFor, fieldData, spec, Recorder, trace = null, tune = null }) {
  const robots = job.r.map(([id, lv, style, own], i) => { const S = spec(id), alliance = i < 2 ? 'red' : 'blue', slot = 1 + i % 2; return { spec: S, alliance, slot, controller: 'bot', start: startPoseFor(fieldData, alliance, slot, S), bot: { ...(typeof lv === 'number' ? { strength: lv } : { level: lv }), style: style === 'd' ? 'defense' : 'offense', ...(own ? { own } : {}) } }; });
  const sim = await createSim({ RAPIER, fieldData, robots, mode: 'match', seed: job.seed, options: { hiveCalibration: job.balance || 'official' } }), m = sim.match; sim.world.mapNewSoftBodies = () => {}; const rec = new Recorder(sim, {}); tune?.(sim, job);
  const P = sim.robots.map(() => Object.fromEntries(PER.map(k => [k, 0]))), foul = {}; m.start(); const H = 1 / 20;
  for (let i = 0; m.phase !== 'post' && i < 60000; i++) {
    sim.step(); if (i % 12) continue;
    for (const e of sim.drainEvents()) { rec.event(e); if (e.type === 'foul') { foul[e.rule] = (foul[e.rule] || 0) + 1; if (P[e.robot]) P[e.robot].fouls++; } if (e.type === 'intake') P[e.robot].gets++; }
    rec.sample(); trace?.(sim, i);
    if (m.phase === 'teleop' && job.folk) for (const k of job.folk) sim.robots[k].controller = 'player';            // still driven by the bot, but its partner takes it for a person
    if (m.phase === 'teleop') sim.robots.forEach((r, k) => {
      const d = m.drivers[k], c = r.cmd, p = P[k], v = Math.hypot(r.vel.x, r.vel.z), w = Math.abs(r.angvel.y), ask = Math.hypot(c.fwd, c.strafe) > .15 || Math.abs(c.turn) > .3, slow = v < .06 && w < .3;
      if (d.pause > 0) p.pause += H; else p[d.mode] = (p[d.mode] || 0) + H; if (ask && slow) p.stuck += H; else if (!ask && slow && !c.shoot && d.mode !== 'park') p.still += H;
      if (d.mode === 'shoot' && !(d.pause > 0)) { if (m.sim.field.hives[r.alliance].state === 'tipping') p.tipWait += H; else if (v < .2) p.aimS += H; }
      for (const o of sim.robots) if (o !== r && Math.hypot(o.pos.x - r.pos.x, o.pos.z - r.pos.z) < .5) { if (o.alliance === r.alliance) p.mate += H; else p.rub += H; }
      p.parked = m.scoring.isParked?.(r) ? 1 : 0;
    });
  }
  const log = rec.finish(); for (const s of log.shots) { const p = P[s.r]; p.shots++; const hit = s.res === 'in' ? 1 : 0; p.hits += hit; if (s.v > .4) { p.moving++; p.movingHits += hit; } }
  sim.robots.forEach((r, k) => { P[k].escapes = r.pilot?.escAll || 0; });
  const side = a => { const s = m.score[a], t = s.tele; return [s.total, s.tips, s.auto.leave + s.auto.park + s.auto.tip, t.cell, t.garden, t.park, t.flower + t.flowerBottom, s.foulsFor]; };
  const out = { k: job.k, seed: job.seed, red: side('red'), blue: side('blue'), cards: m.result?.disqualified?.length || 0, foul, p: P.map(p => PER.map(k => Math.round(p[k] * 10) / 10)) }; sim.dispose(); return out;
}
const IDS = ['lambdabot', 'vespa', 'wxyz-ri3d'], rngOf = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** Match k of a level against itself: robots drawn, same for every version of the code, so two versions can be compared match by match. */
export const levelJob = (k, lv, own) => { const r = rngOf(31e6 + k); return { k, seed: 5000000 + k, r: [0, 1, 2, 3].map(() => [IDS[r() * 3 | 0], lv, 'o', ...(own ? [own] : [])]) }; };
/** New habits (red or blue by lot) against the old ones, with the same robots on both sides. */
export const duelJob = (k, lv, a, b) => { const r = rngOf(37e6 + k), x = IDS[r() * 3 | 0], y = IDS[r() * 3 | 0], flip = r() < .5, A = [[x, lv, 'o', a], [y, lv, 'o', a]], B = [[x, lv, 'o', b], [y, lv, 'o', b]]; return { k, seed: 6000000 + k, flip, r: flip ? [...B, ...A] : [...A, ...B] }; };
/** Means over robots and alliances */
export function table(list) { const n = list.length, o = {}; NAMES.forEach((k, i) => { o[k] = list.reduce((s, m) => s + m.red[i] + m.blue[i], 0) / (2 * n); }); PER.forEach((k, i) => { o['r.' + k] = list.reduce((s, m) => s + m.p.reduce((a, p) => a + p[i], 0), 0) / (4 * n); }); o.cards = list.reduce((s, m) => s + m.cards, 0) / n; const f = {}; for (const m of list) for (const k in m.foul) f[k] = (f[k] || 0) + m.foul[k]; o.fouls = f; return o; }
