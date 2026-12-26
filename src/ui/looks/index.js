// The Looks page: your robot on the turntable, the four choices beside it (below on a phone), trail and TIP effect shown live.
import * as THREE from 'three';
import { h, btn, icon } from '../dom.js';
import { prefs, reducedMotion } from '../store.js';
import { plateNumber } from '../specs.js';
import { PLAIN } from '../quality.js';
import { SLOTS, LOOKS, wearing, wear, reset, random } from '../../progress/looks.js';
import { Effects, paintPlate, dressPlates } from './effects.js';

let css;
const styles = () => css ||= new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./looks.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); });

/** The pictures on the turntable. The robot stays put; for the trail it "drives" a circle and the marks slide away behind it. */
function preview(app, root) {
  const still = reducedMotion(), R = .8, SPEED = .7, at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), drive = new THREE.Matrix4();
  let view = null, fx = null, tip = null, worn = '', a = 0, wait = .4, added = false, last = 0;
  const clear = () => { fx?.dispose(); tip?.dispose(); fx = tip = null; };
  const dressUp = () => {
    clear(); const look = wearing(), spec = view.spec, num = prefs.number || plateNumber(spec, 'R1'), alliance = prefs.setup.alliance;
    if (!view.group.children.some(m => m.userData.plate)) { view.plate = num; view.alliance = alliance; view.addPlates(); added = true; }
    dressPlates(view, { text: num, alliance, style: look.plate });
    fx = new Effects(app.stage.scene, view, spec, { ...look, tip: 'none' }, { still }); fx.root.matrixAutoUpdate = false;
    tip = new Effects(app.stage.scene, view, spec, { accent: 'none', trail: 'none', tip: look.tip }, { still });
  };
  const frame = now => {
    if (app.el !== root) { clear(); if (added) view.dropPlates(); return; }
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
    const v = app.stage.view; if (!v || v.busy) return;
    const key = JSON.stringify(wearing()); if (v !== view || key !== worn) { if (v !== view) added = false; view = v; if (key !== worn) wait = .4; worn = key; dressUp(); }
    const on = !(app.ql >= PLAIN); fx.show(on); tip.show(on); if (!on) return;
    a += dt * SPEED / R; const yaw = a; at.set(R * Math.sin(a), 0, R * Math.cos(a) - R); // heading (cos yaw, -sin yaw) is the way it moves
    fx.update(dt, at, yaw, SPEED);
    drive.compose(at, q.setFromAxisAngle(UP, yaw), one).invert(); view.group.updateWorldMatrix(true, false); fx.root.matrix.multiplyMatrices(view.group.matrixWorld, drive); fx.root.matrixWorldNeedsUpdate = true;
    if ((wait -= dt) < 0) { wait = 3.2; tip.burst({ x: 0, y: (view.spec.dims?.h || .35) + .06, z: 0 }); }
    tip.update(dt, at, yaw, 0);
  };
  requestAnimationFrame(frame);
}

export async function open(app) {
  const back = app.el?.classList.contains('garage') ? 'garage' : 'you';
  await styles(); app.leave(); app.screen = 'mode'; app.input.active = false;
  const spec = app.mySpec(), panel = h('section', { class: 'lkpanel scroll' });
  const art = (slot, l) => {
    if (slot === 'plate') return paintPlate(h('canvas', { class: 'plate' }), { text: prefs.number || plateNumber(spec, 'R1'), alliance: prefs.setup.alliance, style: l.id });
    if (slot === 'accent') return h('span', { class: 'sw', style: l.color ? { '--c': '#' + l.color.toString(16).padStart(6, '0') } : {} });
    return null;
  };
  const sets = SLOTS.map(([slot, name]) => h('div', { class: 'lkset ' + slot, role: 'group', 'aria-label': name }, LOOKS[slot].map(l =>
    h('button', { type: 'button', 'data-slot': slot, 'data-id': l.id, onclick: () => { wear(slot, l.id); mark(); } }, art(slot, l), h('b', {}, l.name)))));
  const mark = () => { const w = wearing(); for (const b of panel.querySelectorAll('button[data-slot]')) b.setAttribute('aria-pressed', String(w[b.dataset.slot] === b.dataset.id)); };
  const quiet = reducedMotion() ? 'Your device asks for less motion, so trails and TIP effects stay off.' : app.ql >= PLAIN ? 'Trails and effects are off in the plain picture.' : null;
  panel.append(h('p', { class: 'lkhint' }, 'Only for show: looks never change how a robot drives.'), ...(quiet ? [h('p', { class: 'lkhint' }, quiet)] : []), ...SLOTS.flatMap(([, name], i) => [h('h3', {}, name), sets[i]]));
  const root = h('main', { class: 'screen pass looksp' },
    h('header', { class: 'topbar' }, btn('Back', () => app.go(back), { ic: 'back', cls: 'flat' }), h('h2', {}, 'Looks'), h('span', { class: 'sp' }), btn('Random', () => { random(); mark(); }, { cls: 'flat' }), btn('Reset', () => { reset(); mark(); }, { cls: 'flat' })),
    h('div', { 'data-stage': '', class: 'stage' }), panel);
  root.padBack = () => app.go(back); root.picked = () => prefs.robot; root.select = () => {}; // a swipe turns the robot, it does not change it
  mark(); app.mount(root); app.showRobot(spec).then(() => app.layout()); preview(app, root);
}
