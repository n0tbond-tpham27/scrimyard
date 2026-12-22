// Plays a highlight clip in the running session: lends the session the recorded poses while it draws, then gives everything back.
import * as THREE from 'three';
import { frameAt, cameraAt, speedAt } from '../../progress/replay.js';
import { h, btn } from './kit.js';
import { reducedMotion } from '../store.js';

const ID = { x: 0, y: 0, z: 0, w: 1 }, MASS = { pollen: .0249, nectarRed: .0413, nectarBlue: .0413 }, R = { pollen: .0355, nectarRed: .0457, nectarBlue: .0457 };
/** Returns stop(). The session must be paused. onDone runs once, after the clip or when skipped. */
export function playClip(app, play, clip, { onDone, effects = null } = {}) {
  const { sim } = play, draw = play.draw.bind(play), had = Object.hasOwn(play, 'draw') ? play.draw : null, cam = new THREE.PerspectiveCamera(40, 1, .03, 40), still = reducedMotion(), me = sim.robots.indexOf(play.me), hud = play.hud.root.hidden, pose = sim.robots.map(r => ({ p: { ...xyz(r.pos) }, q: { ...xyz(r.quat), w: r.quat.w }, mech: r.telemetry?.mech }));
  let t = clip.t0, s = 0, over = false, popped = false; play.hud.root.hidden = true;
  const bar = h('div', { class: 'pgreplay', role: 'dialog', 'aria-label': 'Replay' }, h('b', {}, clip.title), h('i', {}, h('u')), btn('Skip', () => stop(), { cls: 'flat' })), fill = bar.querySelector('u'); document.getElementById('ui').append(bar); if (app.el) app.el.style.visibility = 'hidden';
  const key = e => { if (['Escape', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); stop(); } }; addEventListener('keydown', key, true); if (matchMedia('(hover:hover)').matches) bar.querySelector('button').focus({ preventScroll: true });
  play.draw = (dt, W, H) => {
    t += dt * speedAt(clip, t); s += dt; if (t >= clip.t1 - .02) { queueMicrotask(stop); t = clip.t1 - .02; } const f = frameAt(clip, t), list = sim.balls.list, angle = {}, enabled = play.me.enabled; fill.style.transform = `scaleX(${((t - clip.t0) / (clip.t1 - clip.t0)).toFixed(3)})`;
    if (!popped && t >= clip.t) { popped = true; if (clip.type === 'tip') effects?.burst(clip.pivot); }
    sim.robots.forEach((r, i) => { const p = f.robots[i]; Object.assign(r.pos, p.pos); Object.assign(r.quat, p.quat); if (r.telemetry) r.telemetry.mech = { ...r.telemetry.mech, ...p.mech }; }); for (const a of ['red', 'blue']) { angle[a] = sim.field.hives[a].angle; sim.field.hives[a].angle = f.hives[a]; } play.me.enabled = false;
    let d; try { sim.balls.list = f.balls.map(b => ({ ...b, state: 'free', pos: { x: b.x, y: b.y, z: b.z }, quat: ID, m: MASS[b.kind], r: R[b.kind] })); play.acc = 0; sim.robots.forEach((r, i) => { play.prev[i].p.copy(r.pos); play.prev[i].q.copy(r.quat); }); for (const a in angle) play.hives[a] = f.hives[a]; d = draw(dt, W, H); }
    finally { sim.balls.list = list; for (const a in angle) sim.field.hives[a].angle = angle[a]; play.me.enabled = enabled; }
    play.ring.visible = false; const c = cameraAt(clip, t, s, { robot: me, aspect: W / H, still }); cam.position.set(c.pos.x, c.pos.y, c.pos.z); cam.lookAt(c.look.x, c.look.y, c.look.z); cam.aspect = W / H; cam.fov = c.fov; cam.updateProjectionMatrix(); return { scene: d.scene, camera: cam };
  };
  function stop() { if (over) return; over = true; if (had) play.draw = had; else delete play.draw; sim.robots.forEach((r, i) => { Object.assign(r.pos, pose[i].p); Object.assign(r.quat, pose[i].q); if (r.telemetry && pose[i].mech) r.telemetry.mech = pose[i].mech; }); try { play.snap(); } catch {} play.hud.root.hidden = hud; bar.remove(); removeEventListener('keydown', key, true); if (app.el) app.el.style.visibility = ''; onDone?.(); }
  return stop;
}
const xyz = v => ({ x: v.x, y: v.y, z: v.z });
