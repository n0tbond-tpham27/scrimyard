// Sheets over the replay: more choices and keys, and racing a ghost (another match, or a Hard bot that is simulated in the background).
import { h, btn, icon, segmented, toggle, select } from '../dom.js';
import { sheet, robotName, getSpec } from '../modes/common.js';
import { withVariant } from '../../render/assets.js';
import { VIEWS } from './rig.js';
import { stored } from './index.js';
import { load } from '../../replay/code.js';
import * as Store from '../../replay/store.js';
import { clockAt } from '../../analysis/analyse.js';
import { prefs } from '../store.js';
import { keyName } from '../input.js';
import { glyph, stick } from '../pad/glyph.js';
import { locale } from '../lang.js';

/** A sheet of the viewer: it goes away together with it. */
export function over(title, body, foot, close) { const done = sheet(title, body, foot, close); const v = [...document.querySelectorAll('#ui>.veil')].at(-1); v?.classList.add('rpv'); return done; }
const day = t => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function more(v) {
  const P = v.panel, I = v.app.input, B = v.buttons(), K = v.keys(), kn = (...l) => l.map(keyName).join(', '), g = i => glyph(i, I), pad = I.device === 'gamepad'; let done; const go = f => () => { done(); f(); }, key = (a, b) => h('div', {}, h('dt', {}, a), h('dd', {}, b));
  const jump = segmented('Next and Previous stop at', [['main', 'Big moments'], ['tips', 'TIPs'], ['shots', 'Shots of this robot']], v.jump, x => { v.jump = x; v.remember(); }), who = select('Robot', v.stage.robots.map((r, i) => [i, `${v.name(i)}, ${v.film.head.robots[i].name}`]), v.who, x => v.select(+x)), cam = select('Camera', VIEWS, v.rig.mode === 'show' ? 'broadcast' : v.rig.mode, x => v.setCamera(x));
  done = over('Replay', [h('div', { class: 'rpmore' }, h('div', { class: 'rpacts' }, btn(v.show ? 'Stop the highlights' : 'Highlights', go(() => v.show ? v.endShow() : v.startShow()), { ic: 'bolt' }), btn('Compare', go(() => P.compare()), { ic: 'ghost' }), btn('Share', go(() => P.share()), { ic: 'link' })), h('div', { class: 'two' }, who, cam), jump, toggle('Slow motion at a TIP', v.slowTips, x => { v.slowTips = x; v.remember(); }, 'At normal speed and slower'),
    v.film.head.thin && h('p', { class: 'hint' }, 'There is no full replay of this match. So you see robots and HIVES, but no balls.'), v.ok === false && h('p', { class: 'hint' }, 'It was played again from the inputs.'),
    pad ? h('dl', { class: 'rpkeys' }, key(g(B.play), 'Play or pause'), key(g(B.back), 'Back'), key(g(B.show), 'Highlights'), key(g(B.camera), 'Next camera'), key(g(B.robot), 'Next robot'), key([g(4), g(5)], 'Previous, next event'), key([g(6), g(7), stick('L')], 'Wind through the match'), key(stick('R'), 'Turn the camera'), key([stick('L'), ' up, down'], 'Zoom'), key([g(14), g(15)], 'One step'), key([g(12), g(13)], 'Speed'))
      : v.app.mobile ? h('dl', { class: 'rpkeys' }, key('One finger', 'Turn the camera'), key('Two fingers', 'Zoom and move'), key('Tap a robot', 'Follow it'), key('Timeline', 'Drag anywhere, or tap a mark')) : h('dl', { class: 'rpkeys' }, key(kn(...K.play), 'Play or pause'), key(kn('ArrowLeft', 'ArrowRight'), '2 s, with Shift 10 s'), key(kn(...K.step), 'One step'), key(kn('ArrowUp', 'ArrowDown'), 'Speed'), key(kn(...K.event), 'Previous, next event'), key(`1 to ${v.stage.robots.length}`, 'Robot'), K.camera.length && key(kn(...K.camera), 'Next camera'), key(kn(K.show), 'Highlights'), key(kn(K.compare), 'Compare'), key('Mouse', 'Drag turns, right button moves, wheel zooms'), key('Esc', 'Back')))]);
}

// ---- background work ----------------------------------------------------------------------------------------------------------
/** {end: promise of {bytes, ok}, stop()}. say(fraction) */
export function job(app, data, robots, say) {
  const specs = robots.map(r => [r.id + '/' + (r.variant || ''), JSON.parse(JSON.stringify(withVariant(getSpec(r.id), r.variant)))]); let w, no; const end = new Promise((ok, bad) => { no = bad; try { w = new Worker(new URL('../../replay/worker.js', import.meta.url), { type: 'module' }); } catch { return bad(new Error('This browser cannot do that in the background.')); } w.onerror = e => { e.preventDefault?.(); bad(new Error('This browser cannot do that in the background.')); }; w.onmessage = ({ data: d }) => { if (d.f != null) return say?.(d.f); w.terminate(); d.err ? bad(new Error(d.err)) : ok(d); }; w.postMessage({ ...data, fieldData: app.fieldData, specs, rapier: import.meta.resolve ? import.meta.resolve('rapier') : new URL('../../../vendor/rapier.mjs', import.meta.url).href }); }); end.catch(() => {}); return { end, stop() { w?.terminate(); no(Object.assign(new Error('stopped'), { stopped: true })); } };
}
const bots = new WeakMap(); // film -> the bot's film: worked out once
export function compare(v) {
  const F = v.film, mine = Math.max(0, F.head.me), G = v.ghost, who = v.name(mine), own = who === 'You', box = h('div', { class: 'rpmore' }); let done; const id = F.head.robots[mine].id, race = async g => { done(); await v.race(g); v.seek(0); v.play(true); };
  const list = h('div', { class: 'rpopts' }), work = h('div', { class: 'rpjob', role: 'status' }), hard = h('button', { type: 'button', onclick: () => bot() }, icon('bolt', 26), h('span', {}, h('b', {}, `Hard bot with ${robotName(id)}`), h('small', {}, `Same match, same start, but a Hard bot drives ${own ? 'your robot' : who}`)), icon('next', 22)); list.append(hard);
  async function bot() {
    if (v.job) return; let f = bots.get(F); if (!f) { const u = h('u'), t = h('span', {}, 'The Hard bot is playing this match'); work.replaceChildren(t, h('i', {}, u), h('p', { class: 'hint' }, 'You can close this and go on watching. The ghost appears when it is ready.')); const starts = F.robots.map(r => ({ x: r.pose.V[0][0] / 1000, z: r.pose.V[1][0] / 1000, yaw: r.pose.V[2][0] * .002 })), t0 = performance.now(); v.job = job(v.app, { job: 'bot', head: F.head, starts, who: mine, level: 'worlds' }, F.head.robots, x => { u.style.transform = `scaleX(${x})`; const left = (performance.now() - t0) / 1000 * (1 - x) / Math.max(.02, x); if (x > .04) t.textContent = `The Hard bot is playing this match, about ${Math.max(1, Math.round(left))} s left`; });
      try { f = await load((await v.job.end).bytes); bots.set(F, f); } catch (e) { if (!e.stopped) { work.replaceChildren(h('p', {}, e.message)); if (!work.isConnected) v.app.notice(e.message); } return; } finally { v.job = null; } }
    if (v.closed) return; const g = { film: f, i: mine, name: 'a Hard bot' }; if (work.isConnected) return race(g); await v.race(g); v.app.notice('The Hard bot is ready. Its ghost drives along now.');
  }
  if (v.job) work.replaceChildren(h('p', {}, 'The Hard bot is still playing. Its ghost appears when it is ready.'));
  Store.list().then(l => { l = l.filter(x => x.id !== F.head.id && x.me >= 0 && getSpec(x.robots[x.me]?.id)).sort((a, b) => (b.robots[b.me].id === id) - (a.robots[a.me].id === id) || b.at - a.at).slice(0, 12); for (const x of l) list.append(h('button', { type: 'button', onclick: async () => { const f = await stored(x.id); if (!f) return v.app.notice('This replay cannot be read any more.'); race({ film: f, i: x.me, name: `your ${x.you}-${x.opp}` }); } }, icon('ghost', 26), h('span', {}, h('b', {}, `Your match with ${robotName(x.robots[x.me].id)}`), h('small', {}, day(x.at))), h('span', { class: 'n' }, `${x.you}-${x.opp}`))); if (!l.length) list.append(h('p', { class: 'hint' }, 'Your other matches appear here, once you have played more than one.')); });
  if (G) { const q = v.versus(), f1 = x => x.toFixed(1), sum = k => G.rows.reduce((n, r) => n + (r[k]?.made || 0), 0), mean = k => { const l = G.rows.map(r => r[k]?.s).filter(x => x != null).sort((a, b) => a - b); return l.length ? f1(l[l.length >> 1]) : '-'; };
    box.append(h('table', { class: 'tbl rpcyc' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Load'), h('th', { scope: 'col' }, who), h('th', { scope: 'col' }, G.name[0].toUpperCase() + G.name.slice(1)), h('th', { scope: 'col' }, own ? 'You are' : `${who} is`))), h('tbody', {}, G.rows.map(r => { const c = x => x ? `${f1(x.s)} s, ${x.made} of ${x.n}` : '-'; return h('tr', {}, h('th', { scope: 'row' }, r.a ? h('button', { type: 'button', 'aria-label': `Watch load ${r.n}`, onclick: () => { done(); v.seek(r.a.from); v.play(true); } }, String(r.n)) : String(r.n)), h('td', {}, c(r.a)), h('td', {}, c(r.b)), h('td', { class: r.lead > 0 ? 'up' : r.lead < 0 ? 'dn' : '' }, r.lead == null ? '' : `${f1(Math.abs(r.lead))} s ${r.lead >= 0 ? 'ahead' : 'behind'}`)); }), h('tr', {}, h('th', { scope: 'row' }, 'Middle'), h('td', {}, mean('a') + ' s'), h('td', {}, mean('b') + ' s'), h('td', {})), h('tr', {}, h('th', { scope: 'row' }, 'In the CELL'), h('td', {}, String(sum('a'))), h('td', {}, String(sum('b'))), h('td', {})))), h('p', { class: 'hint' }, 'A load: from the last shot of the one before to its own last shot, in TELEOP. Ahead: how much earlier that load was finished.')); }
  box.append(h('h3', {}, G ? 'Race somebody else' : 'Whose ghost shall drive along?'), work, list); done = over('Compare', [box], G ? [btn('Take the ghost away', () => { done(); v.race(null); }, { cls: 'flat' }), btn('Watch', () => { done(); v.play(true); }, { cls: 'go', ic: 'play' })] : null);
}
export { clockAt, day };
