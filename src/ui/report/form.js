// The screens of a bug report: marking moments in the replay viewer, the short form, sending it, and opening somebody's report.
import { h, btn } from '../dom.js';
import { sheet, styles } from '../modes/common.js';
import { watch } from '../replay/index.js';
import { over } from '../replay/sheets.js';
import { copy, saveFile, styles as kitStyles } from '../progress/kit.js';
import { encode } from '../../replay/code.js';
import { bare } from '../../report/snapshot.js';
import { WHAT, NOTE, MARKS, pack, unpack, issueWay, issueLink, clockOf } from '../../report/code.js';
import { clockAt } from '../../analysis/analyse.js';
import { STATIC } from '../contact.js';
import { SERVED } from '../../net/where.js';
import { device, VERSION } from './index.js';

const REPO = () => /^github:([\w.-]+\/[\w.-]+)$/.exec(document.querySelector('meta[name=scrimyard-host]')?.content || '')?.[1];
let css; const look = () => css ||= new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./report.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); });

export async function start(app, d) {
  await look();
  if (!d?.film) return ask(app, d, null);
  const v = await watch(app, d.film, { t: d.now ?? d.marks[0] ?? 0 }); if (!v) return;
  v.play(false); v.seek(d.now ?? d.marks[0] ?? 0); /* play() at the very end would have started again */ inViewer(app, v, d);
}
/** The flags on the timeline and the list of moments. */
function moments(v, box, marks, remove) {
  const flags = v.panel.bar.inn.querySelector('.rpflags') || v.panel.bar.inn.appendChild(h('div', { class: 'rpflags', 'aria-hidden': 'true' }));
  const draw = () => {
    flags.replaceChildren(...marks.map(t => h('i', { style: { left: v.panel.bar.x(t) + '%' } })));
    box.replaceChildren(...marks.map((t, i) => h('span', { class: 'rpmk' }, h('button', { type: 'button', 'aria-label': `Go to ${clockAt(v.log, t)}`, onclick: () => { v.play(false); v.seek(t); } }, clockAt(v.log, t)), remove && h('button', { type: 'button', 'aria-label': 'Remove this moment', onclick: () => { marks.splice(i, 1); draw(); } }, '×'))));
  };
  draw(); return draw;
}
function panelBox(v, ...kids) { v.panel.root.querySelector('.rprep')?.remove(); const el = h('section', { class: 'rprep', 'aria-label': 'Bug report' }, kids); v.panel.root.querySelector('.rpbot').prepend(el); return el; }
export async function inViewer(app, v, d) {
  await look(); const list = h('div', { class: 'rpmks' }), marks = d.marks; let draw;
  const add = t => { if (marks.length >= MARKS || marks.some(m => Math.abs(m - t) < .5)) return; marks.push(t); marks.sort((a, b) => a - b); draw(); };
  panelBox(v, h('p', {}, 'Move the timeline to where it went wrong.'), h('div', { class: 'rprepb' }, list,
    btn('Add this moment', () => add(v.t), { cls: 'flat', ic: 'flag' }), btn('Next', () => { v.play(false); if (!marks.length) add(v.t); ask(app, d, v); }, { cls: 'go' })));
  draw = moments(v, list, marks, true); if (d.now != null) add(d.now);
}
async function make(app, d, what, text) {
  const f = d?.film, R = f?.head.robots, me = f && f.head.me >= 0 ? f.head.me : null;
  let inputs = ''; try { inputs = await d?.make?.() || ''; } catch {}
  return { v: 1, at: Date.now(), what, note: text, marks: f ? d.marks : [], ...d?.info, me, alliance: me === null ? '' : R[me].a ? 'blue' : 'red',
    robots: R?.map(r => ({ id: r.id, variant: r.variant, a: r.a, slot: r.slot, by: r.by })) || [], inputs: typeof inputs === 'string' ? inputs : '', ...device(app), film: f ? await encode(bare(f)) : '' };
}
/** The form: what went wrong, a few words, and where it goes. */
async function ask(app, d, v) {
  await Promise.all([styles(), kitStyles(), look()]);
  let what = '', done; const status = h('div', { class: 'rpstatus', role: 'status' }), say = t => status.replaceChildren(h('p', {}, t));
  const picks = h('div', { class: 'rpwhat', role: 'group', 'aria-label': 'What went wrong' }, WHAT.map(([id, label]) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: e => { what = id; for (const b of picks.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); status.replaceChildren(); } }, label)));
  const words = h('input', { type: 'text', maxlength: String(NOTE), 'aria-label': 'In a few words (if you like)', placeholder: 'In a few words (if you like)' });
  const build = async () => { if (!what) { say('First choose what went wrong.'); return null; } say('Making the report'); const report = await make(app, d, what, words.value); return { report, text: await pack(report) }; };
  const file = text => saveFile(`scrimyard-bug-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`, text);
  const guard = f => async e => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true; try { await f(); } catch (x) { console.warn('report', x); say('That did not work. Save the file instead.'); } finally { b.disabled = false; } };
  const save = btn('Save file', guard(async () => { const x = await build(); if (!x) return; file(x.text); say('The file is saved.'); }), { cls: 'flat' });
  const send = SERVED ? btn('Send report', guard(async () => {
    const x = await build(); if (!x) return; const r = await fetch('./api/bugs', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: x.text, credentials: 'omit' }).catch(() => null);
    if (r?.ok) { done(); app.notice('Thank you. The report is sent.'); return; }
    say(r?.status === 429 ? 'Too many reports from here. Try again later, or save the file.' : 'The report was not sent. Save the file instead.');
  }), { cls: 'go' }) : STATIC && REPO() ? btn('Copy report for GitHub', guard(async () => {
    const x = await build(); if (!x) return; let way = issueWay(x.text); if (way === 'paste' && !await copy(x.text)) way = 'attach'; if (way === 'attach') file(x.text);
    status.replaceChildren(h('p', {}, way === 'paste' ? 'Copied. Open GitHub, paste it into the report box and press Submit.' : 'The file is saved. Open GitHub, drag the file into the report box and press Submit.'),
      h('a', { class: 'btn go', href: issueLink(REPO(), x.report, way), target: '_blank', rel: 'noopener' }, h('span', {}, 'Open GitHub')));
  }), { cls: 'go' }) : null;
  const body = [picks, words, h('p', { class: 'hint' }, 'Do not write personal information.'),
    h('p', { class: 'hint' }, d?.film ? 'The report holds the match, your moments and words, and facts about this device and browser. No names.' : 'The report holds your words and facts about this device and browser. No names.'),
    !SERVED && STATIC && h('p', { class: 'hint' }, 'A report on GitHub is public and shows your GitHub name.'), status];
  done = (v ? over : sheet)('Report a bug', body, [save, send].filter(Boolean));
}
/** Somebody's report: the match plays from a few seconds before the first moment. */
export async function openReport(app, text, back) {
  const { report: r, film } = await unpack(text); await Promise.all([styles(), look()]);
  const label = WHAT.find(w => w[0] === r.what)[1], old = r.inputs && r.sim !== VERSION;
  const facts = () => h('dl', { class: 'rpfacts2' }, [['Mode', r.mode], ['Game version', r.build], ['Simulation', r.sim], ['Online match', r.match], ['Screen', r.screen], ['Browser', r.browser], ['Language', r.lang], ['Quality', r.quality], ['Physics', r.physics], ['Ping', r.ping], ['FPS', r.fps], ['Errors', r.errors.join(' | ')]].filter(x => x[1] != null && x[1] !== '').map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', { translate: 'no' }, String(v)))));
  const info = () => [old && h('p', { class: 'hint' }, 'The exact inputs are from another version of the game. The film plays as it was.'), facts(), r.inputs && btn('Save the exact inputs', () => saveFile('scrimyard-inputs.txt', r.inputs), { cls: 'flat' })];
  const head = () => [h('b', {}, label), r.note && h('span', { translate: 'no' }, ` ${r.note}`)];
  if (!film) { const done = sheet('Bug report', [h('p', {}, head()), r.marks.length > 0 && h('p', {}, r.marks.map(clockOf).join(', ')), info()], [btn('Close', () => done(), { cls: 'go' })]); return; }
  const v = await watch(app, film, { t: Math.max(0, (r.marks[0] ?? 0) - 4), back }); if (!v) return;
  const list = h('div', { class: 'rpmks' });
  panelBox(v, h('p', {}, head()), h('div', { class: 'rprepb' }, list, btn('Details', () => { v.play(false); const done = over('Bug report', [h('p', {}, head()), info()], [btn('Watch', () => { done(); v.play(true); }, { cls: 'go', ic: 'play' })]); }, { cls: 'flat' })));
  moments(v, list, r.marks, false);
}
