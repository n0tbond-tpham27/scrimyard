// A picture of a result, drawn here, and the sheet to save or send it. For the leaderboard and for tournaments. Nothing is sent anywhere by itself.
import { h, btn } from './dom.js';
import { sheet } from './modes/common.js';
import { wordmarkSVG, NAME } from './brand.js';
import { copy } from './progress/kit.js';
import { say, headline } from './lang.js';
export const W = 1200, H = 675, INK = '#23160B';
export const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const svg = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.includes('xmlns=') ? s : s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'));
/** An empty card, 1200 x 675, the shape that chats show without cutting. text(words, x, y, font, px, width, colour, as): as it stands when `as` is set (names), otherwise in the language of the page; smaller when it does not fit. */
export async function blank() {
  await Promise.all([`400 40px ${headline()}`, '700 40px "Barlow Semi Condensed"', '600 40px "Barlow Semi Condensed"'].map(f => document.fonts?.load?.(f, 'Ađạăơư').catch(() => {}))); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#F7B718'; g.fillRect(0, 0, W, H);
  const text = (s, x, y, font, px, w, fill = INK, as = false) => { if (!as) s = say(s); do g.font = font.replace('$', px); while (g.measureText(s).width > w && (px -= 2) > 14); g.fillStyle = fill; g.fillText(s, x, y, w); return g.measureText(s).width; };
  return { c, g, text, INK, D: `400 $px ${headline()},"Arial Black",sans-serif`, B: '600 $px "Barlow Semi Condensed","Arial Narrow",sans-serif', N: '700 $px "Barlow Semi Condensed","Arial Narrow",sans-serif' };
}
/** The word mark, bottom right */
export async function logo(g) { const l = await image(svg(wordmarkSVG({ height: 60, ball: '#fff', title: NAME }))).catch(() => null); if (l) { const w = 60 * (l.naturalWidth / l.naturalHeight || 5); g.drawImage(l, 1140 - w, 566, w, 60); } }
/** o: { title, text, name (of the file), hint, draw() → canvas, more: [buttons] } */
export function shareSheet({ title, text, name, hint, draw, more = [] }) {
  const box = h('div', { class: 'bdcard' }, h('p', { class: 'hint' }, 'Drawing the picture')); let blob = null, file = null; const foot = [...more, btn('Copy text', e => copy(text, e.currentTarget, 'Copy text'), { cls: 'flat' }), btn('Save picture', () => { if (!blob) return; const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); })];
  if (navigator.canShare) foot.push(btn('Share', async () => { try { await navigator.share(file && navigator.canShare({ files: [file] }) ? { files: [file], text } : { text }); } catch {} }, { cls: 'go', ic: 'link' })); const done = sheet(title, [box, h('p', { class: 'hint' }, hint)], foot);
  draw().then(c => new Promise(ok => c.toBlob(b => ok([c, b]), 'image/png'))).then(([c, b]) => { blob = b; try { file = new File([b], name, { type: 'image/png' }); } catch {} c.setAttribute('role', 'img'); c.setAttribute('aria-label', text); c.setAttribute('translate', 'no'); box.replaceChildren(c); }).catch(e => { console.warn(e); box.replaceChildren(h('p', { class: 'hint' }, 'The picture could not be drawn. The text works.')); }); return done;
}
