// Host + two drivers + one spectator over the fake room, with the real simulation on the host. Used by net.test.mjs and for measurements:
// node --import ./test/loader.mjs test/net-run.mjs --seconds=30 --latency=45 --jitter=25 --loss=0.05
import RAPIER from 'rapier';
import fs from 'node:fs';
import { FakeRoom } from './net-fake.mjs';
import { OnlineSession } from '../src/net/session.js';
import { DT } from '../src/shared/constants.js';
const root = new URL('../', import.meta.url), json = p => JSON.parse(fs.readFileSync(new URL(p, root)));
export const fieldData = json('assets/field/field.json'), IDS = ['lambdabot', 'vespa', 'wxyz-ri3d'], specs = Object.fromEntries(IDS.map(id => [id, json(`assets/robots/${id}.json`)]));
export const robotsEnv = { resolve: id => Object.hasOwn(specs, id) ? specs[id] : null, fallback: IDS[0], pick: () => IDS[1] };
export function world(opt) { const net = new FakeRoom(opt); return { net, async run(ms, each) { for (let t = 0; t < ms; t += 1000 / 60) { await net.advance(1000 / 60); each?.(net.t / 1000); } }, user(label, robot, o = {}) { const p = net.peer(label, o); return { peer: p, env: { room: p.api, lobby: p.lobby, robots: robotsEnv, now: () => net.t, sleep: ms => net.sleep(ms), random: net.rnd, profile: { nick: label, robot, auto: 'preloads-leave' } } }; } }; }
/** let virtual time pass until a promise settles */
export async function settle(w, promise, max = 30000) { let done = false, val, bad; promise.then(v => { done = true; val = v; }, e => { done = true; bad = e; }); for (let t = 0; !done && t < max; t += 20) await w.net.advance(20); if (!done) throw new Error('timed out'); if (bad) throw bad; return val; }
export const ticker = (w, list) => { let n = 0; return () => { if (n++ % 6 === 0) for (const s of list) s.tick(); }; };
export const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/** ready-made room: host drives red 1, ann drives blue 1, bo drives red 2, cy watches; AI on blue 2 */
export async function party(opt = {}, { mode = 'practice' } = {}) {
  const w = world(opt), U = { host: w.user('hosty', IDS[0], { level: 'admin', by: 'u_h' }), ann: w.user('ann', IDS[1], { by: 'u_a' }), bo: w.user('bo', IDS[2], { by: 'u_b' }), cy: w.user('cy', IDS[3], { level: 'view' }) };
  const host = await settle(w, OnlineSession.create(U.host.env, { pub: true })), all = [host], tick = ticker(w, all);
  const ann = await settle(w, OnlineSession.join(U.ann.env, host.code)); all.push(ann); await w.run(600, tick); const bo = await settle(w, OnlineSession.join(U.bo.env, host.code)); all.push(bo); const cy = await settle(w, OnlineSession.join(U.cy.env, host.code)); all.push(cy); await w.run(1000, tick);
  cy.requestSeat(-1); await w.run(600, tick); ann.requestSeat(3); await w.run(600, tick); bo.requestSeat(1); await w.run(600, tick); ann.requestSeat(2); await w.run(600, tick); host.setBot(3, 'regional', IDS[3]); host.setSettings({ mode }); ann.setReady(true); bo.setReady(true); await w.run(600, tick); return { w, U, host, ann, bo, cy, all, tick };
}
export async function begin(P) { const why = P.host.startMatch(); if (why) throw new Error(why); await P.w.run(700, P.tick); const sims = []; for (const s of P.all) { if (!s.game) throw new Error('no game for ' + s.profile.nick); sims.push(await s.game.createSim({ RAPIER, fieldData })); } sims[0].match.start(); await P.w.run(300, P.tick); return sims; }

/** scripted driving: smooth stick patterns with turns and stops, driving into things on purpose */
export const drive = (cmd, t, k) => { const a = t * (0.9 + 0.13 * k) + k * 2; Object.assign(cmd, { fwd: Math.sin(a) * 0.95, strafe: k === 0 ? Math.sin(a * 0.7) * 0.6 : 0, turn: Math.sin(a * 0.53 + k) > 0.3 ? 0.5 * Math.sin(a * 1.7) : 0, intake: 1, shoot: t % 9 > 7, spin: false, autoAim: true, turret: 0, hood: 0, flower: false, rpmTrim: 0 }); };

export async function measure({ seconds = 30, mode = 'practice', script = drive, ...opt } = {}) {
  const P = await party(opt, { mode }), sims = await begin(P), [H, A, B, C] = sims, truth = [], own = [[], [], []], own2 = [], push = [], yawP = [], others = [], balls = [], beside = []; const lagS = [];
  const stat0 = Object.fromEntries(Object.entries(P.U).map(([k, u]) => [k, { ...u.peer.stats }])), t0 = P.w.net.t, frames = [];
  await P.w.run(seconds * 1000, () => {
    const t = H.time; P.tick(); sims.forEach((s, i) => { if (s.me !== -1 && i < 3 && ['practice', 'teleop'].includes(s.match.phase)) script(s.robots[0].cmd, t, i); });
    for (const s of sims) for (let i = 0; i < 4; i++) s.step(); H.drainEvents();
    truth.push({ t: H.time, r: H.robots.map(r => ({ x: r.pos.x, z: r.pos.z, yaw: r.yaw })), b: new Map(H.balls.list.filter(b => b.state === 'free').map(b => [b.id, { ...b.pos }])) });
    [A, B, C].forEach((s, j) => { s.drainEvents(); if (s.T == null || P.w.net.t - t0 < 1500) return; const base = { T: s.T, inv: s.inv, j }; if (s.predicting && s.ref) { frames.push({ ...base, own: { t: s.ref.t + s.L - s.ref.l, x: s.robots[0].pos.x, z: s.robots[0].pos.z, yaw: s.robots[0].yaw, host: s.inv[0] } }); lagS.push(s.lag); }
      if (s.predicting) s.robots.forEach((r, d) => { if (d !== s.me && r.near > 0.5) beside.push(Math.hypot(r.pos.x - H.robots[s.inv[d]].pos.x, r.pos.z - H.robots[s.inv[d]].pos.z)); }); frames.push({ ...base, others: s.robots.map((r, d) => d === s.me || r.near > 0 ? null /* beside your own robot it is drawn ahead, at its place now */ : { x: r.pos.x, z: r.pos.z, yaw: r.yaw, host: s.inv[d] }).filter(Boolean), balls: s.balls.list.filter(b => b.state === 'free' && !b.mine).map(b => ({ id: b.id, ...b.raw })) }); });
  });
  const mix = (a, b, k) => a + (b - a) * k; // truth between two recorded frames: rounding to the nearest one is worth 7 cm on a ball at 8 m/s
  const at = t => { const u = (t - truth[0].t) / (4 * DT), i = Math.floor(u + 1e-6), a = truth[i], b = truth[i + 1], k = Math.max(0, u - i); if (!a || !b) return a; const m = new Map(); for (const [id, p] of a.b) { const q = b.b.get(id); if (q) m.set(id, { x: mix(p.x, q.x, k), y: mix(p.y, q.y, k), z: mix(p.z, q.z, k) }); }
    return { t, b: m, r: a.r.map((p, j) => { const q = b.r[j]; return { x: mix(p.x, q.x, k), z: mix(p.z, q.z, k), yaw: p.yaw + wrap(q.yaw - p.yaw) * k }; }) }; }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), yawE = [];
  for (const f of frames) { const q = at(f.own ? f.own.t : f.T); if (!q) continue; if (f.own) { const r = q.r[f.own.host]; const touch = q.r.some((o, i) => i !== f.own.host && Math.hypot(o.x - r.x, o.z - r.z) < 0.62); (touch ? push : own2).push(Math.hypot(r.x - f.own.x, r.z - f.own.z)); (touch ? yawP : yawE).push(Math.abs(wrap(r.yaw - f.own.yaw)) * 57.3); } else { for (const o of f.others) { const r = q.r[o.host]; others.push(Math.hypot(r.x - o.x, r.z - o.z)); if (process.env.FAR && others.at(-1) > 0.1) console.log('far', f.T.toFixed(2), f.j, o.host, others.at(-1).toFixed(2)); } for (const b of f.balls) { const r = q.b.get(b.id); const r0 = r && at(f.T - 4 * DT)?.b.get(b.id); if (r0 && Math.hypot(r.x - r0.x, r.y - r0.y, r.z - r0.z) > 0.0015) balls.push(Math.hypot(r.x - b.x, r.y - b.y, r.z - b.z)); } } }
  const dur = (P.w.net.t - t0) / 1000, cm = a => ({ median: +(pct(a, 0.5) * 100).toFixed(2), p95: +(pct(a, 0.95) * 100).toFixed(2), max: +(pct(a, 1) * 100).toFixed(1), n: a.length });
  const bw = Object.fromEntries(Object.entries(P.U).map(([k, u]) => { const s = u.peer.stats, z = stat0[k]; return [k, { sentBps: Math.round((s.out - z.out) / dur), msgs: +((s.msgs - z.msgs) / dur).toFixed(1), recvBps: Math.round((s.in - z.in) / dur), biggest: s.max, dropped: s.dropped }]; }));
  return { P, sims, bw, ownCm: cm(own2), ownYawDeg: { median: +pct(yawE, 0.5).toFixed(2), p95: +pct(yawE, 0.95).toFixed(2) }, pushingCm: cm(push), pushingYawDeg: { median: +pct(yawP, 0.5).toFixed(2), p95: +pct(yawP, 0.95).toFixed(2) }, othersCm: cm(others), besideCm: cm(beside), ballsCm: cm(balls), lagMs: Math.round(pct(lagS, 0.5) * 1000), delayMs: sims.slice(1).map(s => Math.round(s.delay * 1000)), errors: P.w.net.errors };
}
if (process.argv[1]?.endsWith('net-run.mjs')) { const o = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.slice(2).split('='); return [k, isNaN(+v) ? v : +v]; })), t = Date.now(), { P, sims, ...r } = await measure(o); console.log(JSON.stringify(r, null, 1), 'wall', (Date.now() - t) / 1000 | 0, 's'); process.exit(0); }
