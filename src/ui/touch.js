// On-screen driving controls. Left thumb: move, the robot turns to where it goes. Right thumb: tap Shoot to fire the whole load, hold to keep firing,
// Spin up: tap once, and the flywheel is at speed on arrival. Flower: tap once, and the robot does the whole job.
// drag to aim by hand and let go to fire, drag back to the middle to cancel. A stick appears where the thumb lands. Every control follows its own pointer.
import { h, icon } from './dom.js';
import { prefs, save } from './store.js';
import { pt, rect, view } from './view.js';
import { buttonName } from './flower.js';
import { hasWheel } from './spin.js';
import { put as write, say } from './lang.js';

const LABEL = { ready: 'Shoot', wait: 'Shoot', empty: 'Empty', wrong: 'Wrong side', far: 'Too far', angle: 'Bad angle', tipping: 'Tipping', jam: 'Jammed', over: 'Shoot', nectar: 'No POLLEN', close: 'Too close', blocked: 'Blocked', moving: 'Shoot', turning: 'Shoot' }, FIRES = ['ready', 'wait', 'over', 'moving', 'turning'];
const SPIN = { rest: 'Spin up', up: 'Spinning', ready: 'At speed' }; // what the button says about the flywheel
const TAP = 260, DRAG = 20, CANCEL = 15; // ms, px, px
/** me: { spec, own: false when the player's own places of the buttons do not apply, on a part of the screen } */
export function buildTouch(input, me = null) {
  const T = input.touch; Object.assign(T, { lx: 0, ly: 0, rx: 0, ry: 0, fx: 0, fy: 0, hold: {}, burst: 0, aim: null });
  const free = (el, down, move, up) => { let id = null; const end = e => { if (e.pointerId === id) { id = null; up(e, e.type === 'pointerup'); } };
    el.addEventListener('pointerdown', e => { if (id != null) return; e.preventDefault(); id = e.pointerId; input.device = 'touch'; try { el.setPointerCapture(id); } catch {} down(e); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) move?.(e); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end); return el; };
  const zone = (side, label, set) => {
    const nub = h('i'), base = h('div', { class: 'stick ' + side, 'data-key': 'stick' + side }, nub), z = h('div', { class: 'tzone ' + side, role: 'img', 'aria-label': label }, base); let cx = 0, cy = 0, R = 50;
    z.addEventListener('touchstart', e => { const x = e.changedTouches[0].clientX; if (x < 36 || x > innerWidth - 36) e.preventDefault(); }, { passive: false }); // a thumb on the edge of an iPhone steers, it does not swipe back
    const at = r => { base.style.left = cx - r.x + 'px'; base.style.top = cy - r.y + 'px'; };
    return free(z, e => { const p = pt(e); R = base.offsetWidth * .36; cx = p.x; cy = p.y; base.classList.add('live'); at(rect(z)); nub.style.transform = ''; input.rumble(.25, 60); }, e => {
      const p = pt(e); let x = p.x - cx, y = p.y - cy; const m = Math.hypot(x, y); if (m > R * 1.25) { const k = 1 - R * 1.25 / m; cx += x * k; cy += y * k; at(rect(z)); x -= x * k; y -= y * k; } // the base follows a thumb that runs past the rim
      const q = Math.min(1, R / Math.max(1, Math.hypot(x, y))); x *= q; y *= q; nub.style.transform = `translate(${x}px,${y}px)`; const k = Math.hypot(x, y) < R * .12 ? 0 : 1 / R; set(x * k, -y * k);
    }, () => { base.classList.remove('live'); base.style.left = base.style.top = nub.style.transform = ''; set(0, 0); });
  };
  const face = (cls, ic, label, size = 26) => h('button', { type: 'button', class: 'tb ' + cls, 'aria-label': label, 'data-key': cls }, icon(ic, size), h('span', {}, label));
  const hold = (cls, ic, label, act) => { const b = face(cls, ic, label); b.dataset.act = act; return free(b, () => { T.hold[act] = true; input.press(act); b.classList.add('down'); input.rumble(.35, 60); }, null, () => { T.hold[act] = false; b.classList.remove('down'); }); };
  const tap = (cls, ic, label, act) => { const b = face(cls, ic, label); b.dataset.act = act; const off = () => b.classList.remove('down'); b.addEventListener('pointerdown', e => { e.preventDefault(); input.device = 'touch'; b.classList.add('down'); input.rumble(.35, 60); input.press(act); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, off); b.addEventListener('click', e => { if (!e.detail) input.press(act); }); return b; };

  const shoot = face('shoot', 'shoot', 'Shoot', 38), knob = h('i', { class: 'knob' }), ring = h('div', { class: 'ring', 'aria-hidden': 'true' }); let sx = 0, sy = 0, t0 = 0, state = 'wait', far = false;
  shoot.prepend(ring); shoot.append(knob);
  const drop = () => { T.aim = null; far = false; shoot.classList.remove('aiming', 'cancel'); knob.style.transform = ''; };
  free(shoot, e => { const p = pt(e); sx = p.x; sy = p.y; t0 = performance.now(); T.burst = 0; T.hold.shoot = true; shoot.classList.add('down'); input.rumble(.5, 60); if (!FIRES.includes(state)) input.fire('refused', state); },
    e => { const p = pt(e), x = p.x - sx, y = p.y - sy, m = Math.hypot(x, y); if (!far && m < DRAG) return; if (!far) { far = true; T.hold.shoot = false; shoot.classList.add('aiming'); input.rumble(.3, 50); }
      const R = shoot.offsetWidth * .5, q = Math.min(1, R / m); knob.style.transform = `translate(${x * q}px,${y * q}px)`; const off = m < CANCEL; shoot.classList.toggle('cancel', off); T.aim = off ? { x: 0, y: 0, r: 0 } : { x: x / m, y: -y / m, r: Math.min(1, m / (R * 1.5)) }; },
    (e, clean) => { T.hold.shoot = false; shoot.classList.remove('down'); const quick = performance.now() - t0 < TAP, go = clean && (far ? T.aim?.r > 0 : quick); if (go) { T.shot = far ? T.aim : null; T.burst = performance.now(); } drop(); });
  shoot.addEventListener('click', e => { if (!e.detail) { T.shot = null; T.burst = performance.now(); } }); // keyboard or switch access

  const spec = me?.spec, spin = !me || hasWheel(spec) ? hold('e6', 'spin', 'Spin up', 'spin') : null, all = prefs.allButtons, does = !me ? 'FLOWER' : buttonName(spec), flower = does ? hold('e4', 'flower', 'Flower', 'flower') : null, nectar = tap('e5', 'nectar', 'Nectar', 'nectar'), badge = h('em', { 'aria-hidden': 'true' }); nectar.append(badge);
  const drive = (x, y) => { T.lx = x; T.ly = y; }, turn = (x, y) => { T.fx = x; T.fy = y; };
  const root = h('div', { class: 'touch' + (prefs.swapSticks ? ' swap' : '') + (prefs.oldPlaces && me?.own !== false ? ' old' : '') + (spin ? '' : ' nospin') }, zone('L', 'Move: drag here', drive), zone('R', 'Turn: drag here', turn),
    all && tap('e1', 'intake', 'Intake', 'intake'), all && tap('e3', 'aim', 'Aim', 'aim'), hold('e2', 'reverse', 'Reverse', 'reverse'), flower, nectar, spin, shoot); spin?.prepend(h('div', { class: 'ring', 'aria-hidden': 'true' }));
  flower?.setAttribute('aria-label', does); root.addEventListener('contextmenu', e => e.preventDefault()); for (const t of ['touchstart', 'touchmove']) root.addEventListener(t, e => { if (e.cancelable && !e.target.closest('.padbar')) e.preventDefault(); }, { passive: false });
  const q = a => root.querySelector(`[data-act=${a}]`), I = q('intake'), A = q('aim'), flag = (b, c, v) => { if (b && b.classList.contains(c) !== !!v) b.classList.toggle(c, !!v); };

  // ---- your own layout: every control can be dragged where your thumbs are
  const items = [...root.querySelectorAll('[data-key]')], where = k => me?.own === false ? null : prefs.layout[k] || aside[k] || null, put = b => { const p = where(b.dataset.key); b.style.translate = p ? `${p[0] * view.W}px ${p[1] * view.H}px` : ''; };
  const top = root.querySelectorAll('.e1,.e3'), old = root.classList.contains('old') && spin, news = [old, ...top].filter(Boolean);
  const place = () => {
    root.style.setProperty('--k', prefs.stickSize); root.parentNode?.style.setProperty('--k', prefs.stickSize); // the display around it reckons with the stick too
    for (const b of top) b.classList.toggle('was', me?.own !== false && prefs.oldTop.includes(b.dataset.key) && !!prefs.layout[b.dataset.key]); root.classList.toggle('moved', top.length > 0 && [...top].every(b => prefs.layout[b.dataset.key]));
    if (!root.classList.contains('editing')) aside = {}; items.forEach(put); if (root.isConnected && me?.own !== false && Object.keys(prefs.layout).length) for (const b of news) { const k = b.dataset.key; if (!aside[k] && !prefs.layout[k] && (k !== 'e6' || root.classList.contains('old')) && (aside[k] = room(b))) put(b); }
  };
  /** Whoever moved buttons may have put one where a newer one stands now (Spin up; Intake and Aim, which stood at the top left before). Then the newer one goes to the nearest place that is free, on its own half and not up at the scoreboard. null: it can stay. */
  let aside = {}, seen = false; function room(spin) {
    const s = rect(spin), r = s.width / 2, x0 = s.x + r, y0 = s.y + r, strip = root.parentNode?.querySelector('.own'), o = strip && rect(strip), L = items.filter(b => b !== spin && b.classList.contains('tb')).map(b => rect(b)).filter(q => q.width).map(q => [q.x + q.width / 2, q.y + q.height / 2, q.width / 2]); if (!r) return null;
    const ok = (x, y) => L.every(q => Math.hypot(q[0] - x, q[1] - y) > q[2] + r) && !(o?.width && x + r > o.x && x - r < o.x + o.width && y + r > o.y && y - r < o.y + o.height); if (ok(x0, y0)) return null; const top = Math.min(y0 - r, view.H * .3);
    for (let d = 6; d < 320; d += 6) for (let k = 0; k < 24; k++) { const a = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 12, x = x0 - Math.cos(a) * d * (prefs.swapSticks ? -1 : 1), y = y0 - Math.sin(a) * d; if (x - r < 6 || x + r > view.W - 6 || y - r < top || y + r > view.H - 6 || (x > view.W / 2) === !!prefs.swapSticks) continue; if (ok(x, y)) return [(x - x0) / view.W, (y - y0) / view.H]; }
    return null;
  }
  let grab = null; const inside = (b, dx, dy) => { const r = b._r; return [Math.max(4 - r.x, Math.min(view.W - 4 - r.x - r.width, dx)), Math.max(4 - r.y, Math.min(view.H - 4 - r.y - r.height, dy))]; };
  root.addEventListener('pointerdown', e => { if (!root.classList.contains('editing') || e.target.closest('.padbar')) return; e.stopPropagation(); e.preventDefault(); const p = pt(e); let b = e.target.closest('[data-key]'); if (!b) b = items.find(x => { const r = rect(x); return r.width && p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height; }); if (!b) return;
    const old = where(b.dataset.key) || [0, 0], r = rect(b); b._r = { ...r, x: r.x - old[0] * view.W, y: r.y - old[1] * view.H }; grab = { b, id: e.pointerId, p, old }; b.classList.add('grab'); }, true);
  root.addEventListener('pointermove', e => { if (!grab || e.pointerId !== grab.id) return; e.stopPropagation(); const p = pt(e), { b, old } = grab, [x, y] = inside(b, old[0] * view.W + p.x - grab.p.x, old[1] * view.H + p.y - grab.p.y); prefs.layout[b.dataset.key] = [x / view.W, y / view.H]; place(); }, true);
  for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, e => { if (!grab || e.pointerId !== grab.id) return; e.stopPropagation(); grab.b.classList.remove('grab'); grab = null; save(); }, true);
  const edit = done => { if (root.classList.contains('editing')) return; root.classList.add('editing'); const close = () => { grab?.b.classList.remove('grab'); grab = null; root.classList.remove('editing'); bar.remove(); save(); done?.(); }, bar = h('div', { class: 'padbar' }, h('p', {}, 'Drag each control where your thumb wants it.'), h('button', { type: 'button', onclick: () => { prefs.layout = {}; prefs.oldPlaces = false; prefs.oldTop = []; aside = {}; root.classList.remove('old'); place(); save(); } }, 'Reset'), h('button', { type: 'button', class: 'yes', onclick: close }, 'Done')); root.append(bar); return close; };
  place();

  return { root, edit, place, update(why, ctx = {}) {
    if (!seen && root.isConnected) { seen = true; place(); } // only now it has a size
    if (why !== state) { const was = state; state = why; shoot.querySelector('span').textContent = LABEL[why] || 'Shoot'; shoot.dataset.state = why; if (why === 'ready' && was === 'wait' && (T.hold.shoot || T.burst)) input.rumble(.3, 50); }
    if (T.burst && !FIRES.includes(why) && why !== 'empty' && !T.shot) { T.burst = 0; if (ctx.held) input.fire('refused', why); }
    flag(shoot, 'ready', why === 'ready'); flag(shoot, 'armed', FIRES.includes(why)); flag(shoot, 'burst', T.burst); const p = Math.max(0, Math.min(1, ctx.spin || 0)).toFixed(2); if (p !== shoot._p) shoot.style.setProperty('--p', shoot._p = p);
    flag(I, 'on', input.toggles.intake); flag(A, 'on', input.toggles.aim); for (const [b, v] of all ? [[I, input.toggles.intake], [A, input.toggles.aim]] : []) if (b._on !== !!v) b.setAttribute('aria-pressed', b._on = !!v);
    if (spin) { const w = ctx.wheel || 'rest', n = SPIN[w]; flag(spin, 'on', w === 'up'); flag(spin, 'ready', w === 'ready'); flag(spin, 'none', w === 'rest' && !ctx.held); const t = spin._t ||= spin.querySelector('span'), now = say(n); if (t.textContent !== now) { if (w === 'ready' && t.textContent === say(SPIN.up)) input.rumble(.3, 40); t.textContent = now; } if (p !== spin._p) spin.style.setProperty('--p', spin._p = p); }
    flag(flower, 'hot', ctx.flower); flag(flower, 'busy', ctx.job); if (flower && ctx.drop !== undefined) { const n = ctx.drop || does === 'Drop NECTAR' ? 'Drop NECTAR' : 'Flower', t = flower._t ||= flower.querySelector('span'); write(t, n); } flag(nectar, 'hot', ctx.nectar); flag(nectar, 'none', !ctx.nectar); const n = String(ctx.nectarLeft ?? ''); write(badge, n);
  } };
}
