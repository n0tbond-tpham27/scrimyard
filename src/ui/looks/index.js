// The Looks page: your robot on the turntable, the choices beside it (below on a phone) in two tabs, hats and the rest; trail, TIP effect and hat shown live.
import * as THREE from 'three';
import { h, btn, icon } from '../dom.js';
import { prefs, reducedMotion } from '../store.js';
import { plateNumber } from '../specs.js';
import { PLAIN } from '../quality.js';
import { SLOTS, LOOKS, wearing, wear, reset, random } from '../../progress/looks.js';
import { Effects, paintPlate, dressPlates } from './effects.js';
import { hatGrid, hatOnTable } from './hats.js';

let css;
const styles = () => css ||= new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./looks.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); });

/** The pictures on the turntable. The robot stays put; for the trail it "drives" a circle and the marks slide away behind it. */
function preview(app, root, hats) {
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
    if (app.el !== root) { clear(); hats.off(); if (added) view.dropPlates(); return; }
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
    const v = app.stage.view; if (!v || v.busy) return; hats.frame(v, now / 1000);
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
  const hats = hatOnTable(app.stage), mark = () => { const w = wearing(); for (const b of panel.querySelectorAll('button[data-slot]')) b.setAttribute('aria-pressed', String((w[b.dataset.slot] || 'none') === b.dataset.id)); };
  const quiet = reducedMotion() ? 'Your device asks for less motion, so trails and TIP effects stay off.' : app.ql >= PLAIN ? 'Trails and effects are off in the plain picture.' : null;
  const grid = hatGrid(id => { wear('hat', id); mark(); hats.show(); }, () => grid.isConnected);
  const note = t => h('p', { class: 'lkhint' }, t), pages = {
    hats: h('div', { class: 'lkpage' }, ...(app.ql >= PLAIN ? [note('In matches, hats are off in the plain picture.')] : []), grid),
    rest: h('div', { class: 'lkpage' }, ...(quiet ? [note(quiet)] : []), ...SLOTS.flatMap(([, name], i) => [h('h3', {}, name), sets[i]])),
  };
  const tabs = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Looks' }, [['hats', 'Hats'], ['rest', 'Colours and effects']].map(([id, name]) => h('button', { type: 'button', role: 'radio', 'data-tab': id, onclick: () => show(id) }, name)));
  const show = tab => { for (const id in pages) pages[id].hidden = id !== tab; for (const b of tabs.children) b.setAttribute('aria-checked', String(b.dataset.tab === tab)); panel.scrollTop = 0; };
  panel.append(note('Only for show: looks never change how a robot drives.'), tabs, pages.hats, pages.rest); show('hats');
  const root = h('main', { class: 'screen pass looksp' },
    h('header', { class: 'topbar' }, btn('Back', () => app.go(back), { ic: 'back', cls: 'flat' }), h('h2', {}, 'Looks'), h('span', { class: 'sp' }), btn('Random', () => { random(); mark(); hats.show(); }, { cls: 'flat' }), btn('Reset', () => { reset(); mark(); }, { cls: 'flat' })),
    h('div', { 'data-stage': '', class: 'stage' }), panel);
  root.padBack = () => app.go(back); root.picked = () => prefs.robot; root.select = () => {}; // a swipe turns the robot, it does not change it
  mark(); app.mount(root); app.showRobot(spec).then(() => { app.layout(); hats.show(); }); preview(app, root, hats);
}
