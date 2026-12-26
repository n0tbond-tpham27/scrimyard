// The Hats tab of the Looks page: a small picture of every hat, and the hat on the robot on the turntable. The hats themselves are loaded here, with import().
import * as THREE from 'three';
import { h } from '../dom.js';
import { viet } from '../lang.js';
import { HATS } from '../../cosmetics/list.js';
import { wearing } from '../../progress/looks.js';

const PICTURES = new Map(), SIDE = 128; // drawn once, kept as long as the page is open
let lib = null;
const load = () => lib ||= Promise.all([import('../../cosmetics/wear.js'), import('../../cosmetics/kit.js')]).then(([wear, kit]) => ({ ...wear, ...kit })).catch(e => { lib = null; throw e; });

/** One renderer of its own for the small pictures, one hat per frame, and only those that are on the screen or near it. */
function painter(alive) {
  const queue = []; let R = null, S, cam, busy = false;
  const draw = (m, id) => {
    if (!R) { R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(SIDE, SIDE, false); S = new THREE.Scene(); S.add(new THREE.HemisphereLight(0xffffff, 0x8a7a60, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(1, 2, .8); S.add(sun); cam = new THREE.PerspectiveCamera(28, 1, .01, 3); }
    const p = m.make(m.BY_ID.get(id)), c = p.box.getCenter(new THREE.Vector3()), r = p.box.getSize(new THREE.Vector3()).length() / 2; p.update(.4); S.add(p.root);
    cam.position.set(1, .5, .55).normalize().multiplyScalar(r / Math.sin(14 * Math.PI / 180) * .95).add(c); cam.lookAt(c); R.render(S, cam); const url = R.domElement.toDataURL(); p.dispose(); return url;
  };
  const next = async () => {
    busy = true; const m = await load().catch(() => null);
    const step = () => {
      if (!alive()) { R?.dispose(); R?.forceContextLoss(); R = null; queue.length = 0; busy = false; return; }
      const job = m && queue.shift(); if (!job) { busy = false; return; }
      let url = PICTURES.get(job.id); if (!url) try { PICTURES.set(job.id, url = draw(m, job.id)); } catch (e) { console.warn('hat picture', job.id, e); }
      if (url) job.img.src = url; requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  return (img, id) => { const url = PICTURES.get(id); if (url) return void (img.src = url); queue.push({ img, id }); if (!busy) next(); };
}
/** The grid: None first, then every hat. pick(id) is called on a tap. */
export function hatGrid(pick, alive) {
  const paint = painter(alive), seen = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); paint(e.target, e.target.dataset.hat); } }, { rootMargin: '200px' });
  const button = (id, name, img) => h('button', { type: 'button', 'data-slot': 'hat', 'data-id': id, onclick: () => pick(id) }, img, name);
  return h('div', { class: 'lkset hats', role: 'group', 'aria-label': 'Hats' }, button('none', h('b', {}, 'None'), h('span', { class: 'nohat' })),
    HATS.map(([id, name, vi]) => { const img = h('img', { alt: '', width: SIDE, height: SIDE, 'data-hat': id }); seen.observe(img); return button(id, h('b', { translate: 'no' }, viet() ? vi : name), img); }));
}
/** The chosen hat on the robot of the turntable. frame(view, t) every frame; off() before the page is left. */
export function hatOnTable(stage) {
  let worn = null, key = '', view = null, asked = 0;
  const off = () => { worn?.dispose(); worn = null; key = ''; asked++; };
  return {
    off,
    frame(v, t) {
      const hat = wearing().hat || '', now = hat + (v.isBox ? ' box' : '');
      if (v !== view || now !== key) {
        off(); view = v; key = now; if (!hat || v.isBox) return; const mine = asked;
        load().then(m => { if (mine !== asked) return; worn = m.dress(v, { hat }); }).catch(e => console.warn('hat', e));
      }
      worn?.frame(t, null, '', true);
    },
    /** Turn the robot so that the hat is seen: hats sit at the front of some robots and at the back of others. */
    show() { load().then(async () => { const at = (await import('../../cosmetics/mounts.js')).MOUNTS[stage.view?.spec.id]; if (!at) return; const [x, z] = at.at[0] > 0 ? [1, .6] : [-.6, 1], want = Math.atan2(-x, z); stage.angle = want + Math.round((stage.angle - want) / (Math.PI * 2)) * Math.PI * 2; stage.grab = 4; }).catch(() => {}); },
  };
}
