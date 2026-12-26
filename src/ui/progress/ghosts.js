// Ghosts: record a run in Practice and race it, race your own runs in the race to 3 TIPS, and pass them to friends as text.
import { h, btn, icon, sheet, styles, copy, saveFile, pickFile, robotName, getSpec, allSpecs, prefs } from './kit.js';
import { Ghost, Ghosts } from '../../progress/index.js';
import { ghostRobot } from '../replay/ghostRobot.js';
import { RobotView } from '../../render/robotView.js';
import { TIPS } from '../../board/rules.js';

const label = g => g.drill === 'race' ? `Race to ${TIPS} TIPS, ${g.value.toFixed(2)} s` : g.kind === 'practice' ? `Practice run, ${g.value.toFixed(0)} s` : `Older drill run, ${Ghost.runLength(g).toFixed(0)} s`;
let picked = null; // a ghost chosen for the race to 3 TIPS

/** The see-through robot of one session. show(g) picks whose; at(t) places it. */
function rivalOf(play) {
  let view = null, g = null, token = 0, over = false;
  const drop = () => { view?.dispose(); view = null; };
  return {
    show(next) { g = next; drop(); const mine = ++token; if (!g) return; ghostRobot(play.scene, getSpec(g.robot) || allSpecs()[0], RobotView, { alliance: play.me.alliance }).then(v => { if (over || mine !== token) return v.dispose(); view = v; }).catch(e => console.warn('ghost', e)); },
    at(t) { view?.set(g && t != null ? Ghost.fromSide(Ghost.poseOver(g, t), g.alliance !== play.me.alliance) : null); },
    dispose() { over = true; drop(); },
  };
}
const newRecorder = (play, info) => new Ghost.GhostRecorder({ drill: '', seed: 0, ...info, robot: play.me.spec.id, variant: play.me.spec.variant || '', alliance: play.me.alliance });

/** Practice: the button 'Record run', and the ghost that drives along. */
export function practiceGhost(play, tools) {
  const rival = rivalOf(play), b = h('button', { type: 'button', class: 'pgchip', onclick: () => rec ? stop() : start() }); let rec = null, t = 0;
  const draw = () => { b.setAttribute('aria-label', rec ? 'Save this run as a ghost' : 'Record a run as a ghost'); b.replaceChildren(h('i', { class: rec ? 'pgrec on' : 'pgrec' }), h('span', {}, rec ? 'Save run' : 'Record run')); };
  const start = () => { play.resetField(); rec = newRecorder(play, { kind: 'practice' }); draw(); play.hud.toast('Recording from the reset field. Two minutes at most.', '', 3000); };
  const stop = () => {
    const g = rec.done({ value: +t.toFixed(1), time: +t.toFixed(1), name: prefs.number || '' }); rec = null; draw(); if (g.value < 3) return play.hud.toast('Too short to keep.', '', 2000);
    const kept = Ghosts.save(g); play.resetField(); rival.show(g); play.hud.toast(kept ? 'Saved. Race it now, or share it: pause, then Ghosts.' : 'This browser does not let the game save anything.', '', 4200);
  };
  const reset = play.resetField.bind(play), step = play.step.bind(play), dispose = play.dispose.bind(play);
  play.resetField = () => { reset(); if (rec) { rec = null; draw(); } t = 0; };
  play.step = dt => { step(dt); t += dt; if (rec) { rec.add(t, play.me.pos, play.me.yaw); if (t > 120) stop(); } rival.at(rec ? null : t); };
  play.dispose = () => { rival.dispose(); dispose(); };
  play.raceGhost = g => { play.resetField(); rival.show(g); };
  draw(); tools.append(b); rival.show(Ghosts.mine('practice'));
}

/** The race to 3 TIPS: your fastest run on this field (or the chosen ghost) drives along, and this run is kept when it is faster. */
export function clockGhost(play, round) {
  const rival = rivalOf(play), m = play.sim.match, rec = newRecorder(play, { kind: 'drill', drill: 'race', seed: round });
  const own = () => Ghosts.mine(`race:${round}:${play.me.spec.id}`); let t = 0;
  const step = play.step.bind(play), dispose = play.dispose.bind(play);
  play.step = dt => { step(dt); if (m.phase === 'teleop') { t += dt; rec.add(t, play.me.pos, play.me.yaw); } rival.at(m.phase === 'post' ? null : t); };
  play.dispose = () => { rival.dispose(); dispose(); };
  rival.show(picked || own());
  /** secs: the time of the finished race, null when there is none. */
  return secs => { if (secs == null) return; const best = own(); if (!best || secs < best.value) Ghosts.save(rec.done({ value: +secs.toFixed(2), time: +secs.toFixed(2), name: prefs.number || '' })); };
}

function share(g) {
  const code = Ghost.encode(g), text = `Scrimyard ghost: ${label(g)} with ${robotName(g.robot)}. Paste this under Practice, pause, Ghosts.\n${code}`, a = h('textarea', { class: 'pgcode', readonly: true, rows: '6', 'aria-label': 'Ghost code' }), b = btn('Copy', () => copy(text, b), { cls: 'go' }); a.value = code;
  sheet('Share this run', [h('p', {}, `${label(g)} with ${robotName(g.robot)}`), a, h('p', { class: 'hint' }, `${code.length} characters. Send the text or the file, both work. It holds where the robot drove and the team number on your plate, nothing else.`)], [btn('Save file', () => saveFile('scrimyard-ghost.txt', text), { cls: 'flat' }), b]);
}
/** The list. o.race(g) starts racing one here and now (Practice); o.again() drives the race to 3 TIPS once more. */
export async function openGhosts(app, o = {}) {
  await styles(); const body = h('div', { class: 'pglist' });
  const menu = (e, g) => {
    const done = sheet(e.src === 'me' ? 'Your run' : `Run by ${e.name}`, [h('p', {}, `${label(g)} with ${robotName(g.robot)}`)], [btn('Delete', () => { Ghosts.remove(e.id); if (picked?.id === e.id) picked = null; done(); draw(); }, { cls: 'flat' }), btn('Share', () => { done(); share(g); }),
      o.race && btn('Race', () => { done(); close(); o.race(g); }, { cls: 'go' }), o.again && g.drill === 'race' && btn('Race', () => { done(); close(); picked = { ...g, id: e.id }; o.again(); }, { cls: 'go' })].filter(Boolean));
  };
  const draw = () => {
    const all = Ghosts.list().map(e => [e, Ghosts.unpack(e)]).filter(x => x[1]);
    body.replaceChildren(...(all.length ? all.map(([e, g]) => h('button', { type: 'button', class: 'pgrow', onclick: () => menu(e, g) }, h('span', { class: 'tx' }, h('b', {}, e.src === 'me' ? 'You' : e.name), h('small', {}, label(g)), h('em', {}, robotName(g.robot))), icon('next', 22))) : [h('p', { class: 'hint' }, 'Press Record run in Practice and your run becomes a see-through robot to race. Send it to a friend as text and they can race it too.')]));
  };
  const add = text => { try { if (!Ghosts.save(Ghost.decode(text), 'friend')) throw Error('This browser does not let the game save anything.'); draw(); } catch (e) { app.notice(e.message); } };
  const paste = () => { const a = h('textarea', { class: 'pgcode', rows: '6', placeholder: 'SG1.', 'aria-label': 'Ghost code' }), done = sheet('Add a friend’s ghost', [h('p', { class: 'hint' }, 'Paste the text you were sent. Extra words around the code do not matter.'), a], [btn('Open a file', () => pickFile('.txt,text/plain', t => { done(); add(t); }), { cls: 'flat' }), btn('Add', () => { const t = a.value; done(); add(t); }, { cls: 'go' })]); a.focus(); };
  draw(); const close = sheet('Ghosts', body, [btn('Add a friend’s', paste)]);
}
export const ghostsButton = (app, o) => btn('Ghosts', () => openGhosts(app, o), { ic: 'wheel' });
/** The pause sheet of Practice gets the button, right under 'Next camera'. */
export function pauseGhosts(app, el) {
  const s = app.session; if (!s?.raceGhost) return el;
  const after = [...el.querySelectorAll('button')].find(x => x.textContent.trim() === 'Next camera' || x.textContent.trim() === 'Đổi camera');
  const b = ghostsButton(app, { race: g => { s.raceGhost(g); app.resume(); s.hud.say('Follow the ghost', 'Reset the field to start again', 1800); } });
  after ? after.after(b) : el.querySelector('.body')?.append(b); return el;
}
