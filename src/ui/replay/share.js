// Giving a match to a friend: as a file or as text, and as a short video or a picture. Everything is made here; nothing is sent by the page itself.
import { h, btn, icon } from '../dom.js';
import { copy, saveFile, pickFile } from '../progress/kit.js';
import { encode, decode } from '../../replay/code.js';
import { over } from './sheets.js';
import { kind, record, still } from './video.js';
import { watch } from './index.js';
import { put } from '../lang.js';

const save = (blob, name) => { const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); };
const give = async (file, text) => { try { await navigator.share({ files: [file], text }); return true; } catch (e) { return e.name === 'AbortError'; } }, can = f => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
export function share(v) {
  const s = v.log.score, name = `scrimyard-${s.red.total}-${s.blue.total}`, foot = h('div', { class: 'rpacts' }), note = h('p', { class: 'hint', role: 'status' }, 'Making the file'); let text = null, done;
  const big = (ic, t, small, go) => h('button', { type: 'button', onclick: go }, icon(ic, 26), h('span', {}, h('b', {}, t), h('small', {}, small)), icon('next', 22)), clip = (show) => () => { done(); film(v, name, show); }, video = !!kind();
  done = over('Share this match', [h('div', { class: 'rpmore' }, h('div', {}, h('h3', {}, 'The whole match, to watch in 3D'), h('p', {}, 'Your friend opens the file in Scrimyard, under You, Replays, and can look at it from every side.')), foot, note, h('h3', {}, video ? 'A short video or a picture' : 'A picture'), h('div', { class: 'rpopts' }, video && big('film', 'Video of the next 10 seconds', `From ${v.clock()} on, with the camera you use now`, clip(false)), video && big('bolt', 'Video of the highlights', 'The five biggest moments, under a minute', clip(true)), big('camera', 'Picture of this moment', 'With score and clock', async () => { done(); try { result(v, await still(v), name + '.png', 'image'); } catch (e) { v.app.notice('The picture could not be made.'); } })), !video && h('p', { class: 'hint' }, 'This browser cannot make videos. Your phone or computer can film the screen itself.'))]);
  encode(v.film).then(t => { text = t; const file = new File([t], name + '.txt', { type: 'text/plain' }); note.textContent = `${Math.round(t.length / 1000)} kB of text. It holds the robots, their paths${v.film.head.robots[v.film.head.me]?.plate ? ', the number on the robot' : ''} and the score. No name and no date.`; foot.replaceChildren(btn('Save the file', () => saveFile(name + '.txt', text), { cls: 'go' }), can(file) ? btn('Send', () => give(file, 'A Scrimyard match'), { ic: 'link' }) : btn('Copy as text', e => copy(text, e.currentTarget, 'Copy as text'), { cls: 'flat' })); }).catch(e => { console.warn(e); note.textContent = 'This browser cannot make the file.'; });
}
/** Films in real time, then shows the result. */
async function film(v, name, show) {
  const cam = v.rig.mode, t0 = v.t; let r; const time = h('span', {}, 'Recording'), pill = h('div', { class: 'rprec', role: 'status' }, time, h('button', { type: 'button', onclick: () => r?.stop() }, 'Stop')); v.panel.root.append(pill);
  try { if (show) v.startShow(); else if (v.t > v.T - 3) v.seek(v.T - 10); const total = show ? 60 : 10; r = await record(v, { seconds: total, onTime: s => { const t = `Recording ${Math.floor(s)} s`; put(time, t); } }); if (show) { v.clip(0); v.onShowEnd = () => { v.onShowEnd = null; r.stop(); }; } v.play(true); const b = await r.end; v.onShowEnd = null; if (v.closed) return; if (v.show) v.endShow(); v.play(false); if (!show) { v.setCamera(cam, true); v.seek(t0); } if (b) result(v, b, `${name}.${/mp4/.test(b.type) ? 'mp4' : 'webm'}`, 'video'); }
  catch (e) { console.warn(e); v.app.notice('The video could not be made. Try the picture.'); } finally { pill.remove(); }
}
function result(v, blob, name, what) {
  const u = URL.createObjectURL(blob), file = new File([blob], name, { type: blob.type }), el = what === 'video' ? h('video', { class: 'rpclip', src: u, controls: true, playsinline: true, loop: true, muted: true, autoplay: true }) : h('img', { class: 'rpclip', src: u, alt: 'Picture of the match' });
  over(what === 'video' ? 'Your video' : 'Your picture', [el, h('p', { class: 'hint' }, `${name}, ${(blob.size / 1e6).toFixed(1)} MB. ${what === 'video' ? 'It has no sound. ' : ''}It is only on this device until you send it.`)], [can(file) && btn('Send', () => give(file, 'Scrimyard'), { cls: 'flat', ic: 'link' }), btn('Save', () => save(blob, name), { cls: 'go' })].filter(Boolean), () => setTimeout(() => URL.revokeObjectURL(u), 30000)); return el;
}
/** Opening a friend's match, or the proof of a Climb match (SR1), from a file or from text. */
export function openText(app, back) {
  const t = h('textarea', { class: 'pgcode', rows: '4', 'aria-label': 'Replay text', placeholder: 'SV1.' }), res = h('div', { class: 'rpjob', role: 'status' }); let done, busy = false, run = null; const say = m => res.replaceChildren(h('p', {}, m));
  const go = async () => { if (busy) return; busy = true; try { const x = t.value.trim(); let f; if (/BR1\./.test(x.replace(/\s+/g, ''))) { await app.reports.openText(x, back); done(); return; } if (/SR1\./.test(x)) { say('Playing the Climb match again'); const r = await fromTape(app, x, res, j => { run = j; }); f = r; } else f = await decode(x); f.head.shared = true; if (!res.isConnected) return; done(); watch(app, f, { back }); } catch (e) { if (!e.stopped) say(e.message); } finally { busy = false; } };
  done = over('Open a replay', [h('p', {}, 'Choose the file that your friend sent you, or paste the text.'), t, res], [btn('Choose a file', () => pickFile('.txt,text/plain', x => { t.value = x; if (x) go(); else say('This file is too big or empty.'); }), { cls: 'flat' }), btn('Watch', go, { cls: 'go', ic: 'play' })], () => run?.stop());
}
/** The proof of a Climb match holds only inputs, so the match is played again here first. The same version of the game is needed. */
export async function fromTape(app, code, box, onjob) {
  const [{ decode: read }, { job }, { load }] = await Promise.all([import('../../ranked/replay.js'), import('./sheets.js'), import('../../replay/code.js')]), rep = await read(code), { getSpec } = await import('../../render/assets.js'); for (const r of rep.cfg.robots) if (!getSpec(r.robot)) throw new Error('This game does not have the robot of that match: ' + r.robot);
  const u = h('u'); box?.replaceChildren(h('p', {}, 'Playing the match again from the inputs'), h('i', {}, u)); const j = job(app, { job: 'tape', rep }, rep.cfg.robots.map(r => ({ id: r.robot, variant: r.variant })), x => { u.style.transform = `scaleX(${x})`; }); onjob?.(j); const r = await j.end; if (!r.ok) throw new Error('This match was played with another version of the game, so it would run differently now.'); const f = await load(r.bytes); if (rep.at) f.head.at = rep.at; return f;
}
