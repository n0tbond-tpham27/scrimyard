// Puts what a player wears on a robot of the menus: number plate, accent light and hat. The same everywhere: main menu, garage, Looks page, lobby.
// Small, because the menu loads it at once; effects and hats come with import() when somebody wears something.
import { wearing, isPlainLook, hasHat, onChange } from '../../progress/looks.js';
import { plateNumber } from '../specs.js';

let mine = null; onChange(o => { mine = o; });
/** What you wear. Read once: the menu asks in every frame. */
export const myLook = () => mine ||= wearing();
let parts = null;
const load = () => parts ||= Promise.all([import('./effects.js'), import('../../cosmetics/wear.js')]).then(([a, b]) => ({ ...a, ...b })).catch(e => { parts = null; throw e; });

/** One robot at a time. frame(view, look, t, { text, alliance, plates }) in every frame, off() when it goes. plates: show the number plate also in its plain style; bare: no hat now, the camera is on the robot. */
export function dresser() {
  let view = null, key = '', undo = [], asked = 0, hat = null;
  const off = () => { asked++; for (const f of undo.splice(0)) f(); hat = view = null; key = ''; };
  return {
    off,
    frame(v, look, t, { text = '', alliance = 'red', plates = false, bare = false } = {}) {
      const now = v.isBox || v.disposed || isPlainLook(look) && !plates ? '' : [look.plate, look.accent, look.hat, text, alliance, plates].join();
      if (v !== view || now !== key) {
        off(); view = v; key = now; if (!now) return; const turn = asked;
        load().then(m => {
          if (turn !== asked || v.disposed) return;
          if (plates || look.plate !== 'plain') { const num = text || plateNumber(v.spec, 'R1'), own = v.group.children.some(o => o.userData.plate) /* its CAD has signs */, was = [v.plate, v.alliance]; if (!own) { v.plate = num; v.alliance = alliance; v.addPlates(); } m.dressPlates(v, { text: num, alliance, style: look.plate }); undo.push(() => { if (v.disposed) return; if (own) return void m.dressPlates(v, { text: v.plate || plateNumber(v.spec, ''), alliance: v.alliance || 'red', style: 'plain' }); v.dropPlates(); [v.plate, v.alliance] = was; }); }
          if (look.accent !== 'none') { const fx = new m.Effects(v.group, v, v.spec, { accent: look.accent, trail: 'none', tip: 'none' }); undo.push(() => fx.dispose()); }
          if (hasHat(look)) { const h = hat = m.dress(v, look); undo.push(() => h.dispose()); }
        }).catch(e => console.warn('looks', e));
      }
      hat?.frame(t, null, '', !bare);
    },
  };
}
