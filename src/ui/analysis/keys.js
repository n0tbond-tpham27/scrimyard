// The controls as this player has them, by name, for sentences like "hold Space". See controls() in analysis/story.js.
import { prefs, isTouch } from '../store.js';
import { keyName } from '../input.js';
import { hasWheel } from '../spin.js';
export function keysOf(app) {
  const spec = app.session?.me?.spec, wheel = !spec || hasWheel(spec), I = app.input, dev = I?.device; if (dev !== 'gamepad' && isTouch() || dev === 'touch') return { device: 'touch', drive: true, shoot: 'Shoot', spin: wheel ? 'Spin up' : null };
  const K = a => { const b = (I.kb || prefs.kb)[a]?.[0]; return b ? keyName(b) : null; }; if (dev !== 'gamepad') { const d = ['up', 'left', 'down', 'right'].map(K); return { device: 'keyboard', drive: d.every(Boolean) ? d.join(' ') : null, shoot: K('shoot'), spin: wheel ? K('spin') : null }; }
  const P = a => I.gp[a] ? I.name(I.gp[a]) : null, right = (+(I.gp.axY || 'a1').slice(1) > 1) !== (prefs.pad.swap && !I.pads.cur?.one); return { device: 'gamepad', drive: `the ${right ? 'right' : 'left'} stick`, shoot: P('shoot'), spin: wheel ? P('spin') : null };
}
