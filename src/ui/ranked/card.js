// A result to show around: as text, and as a picture drawn here. No account, nothing is sent anywhere.
import { robotName, signed, pct, station, day, outcome, how, tierText, h, btn, sheet } from './kit.js';
import { wordmarkSVG, tierBadge, NAME } from '../brand.js';
import { copy } from '../progress/kit.js';
import { say, headline } from '../lang.js';

/** x = {m (match), line (from the log) | null, T (standing afterwards)} */
export function cardText({ m, line, T }) {
  const t = T.tier, mine = m.side.slice(0, -1), foe = Math.round((m.opps[0].rating + m.opps[1].rating) / 2);
  return [`Scrimyard Climb, ${day(m.at)}`, `${outcome(m)} ${m.you}-${m.opp}${how(m) ? ` (${how(m)})` : ''} with ${robotName(m.robot)} (${mine})`, `Against ${m.opps.map(o => robotName(o.robot)).join(' and ')}, rated ${foe}`, line && `Expected to win ${pct(line.p)}${t.placed ? `, rating ${Math.round(line.after.r)} (${signed(line.d)})` : ''}`, t.placed ? tierText(t) : `Placement match ${line ? line.games + 1 : t.done} of 5`, 'Matches against AI drivers, counted on my own device.'].filter(Boolean).map(t => say(t)).join('\n');
}
const image = svg => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')); });
const fit = (g, t, font, px, w) => { do g.font = font.replace('$', px); while (g.measureText(t).width > w && (px -= 2) > 14); return t; };
/** 1200 x 675, the shape that chats show without cutting */
export async function cardCanvas({ m, line, T }) {
  await Promise.all([`400 40px ${headline()}`, '700 40px "Barlow Semi Condensed"', '600 40px "Barlow Semi Condensed"'].map(f => document.fonts?.load?.(f).catch(() => {}))); const W = 1200, H = 675, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), t = T.tier, INK = '#23160B', D = `400 $px ${headline()},"Arial Black",sans-serif`, N = '700 $px "Barlow Semi Condensed","Arial Narrow",sans-serif', B = '600 $px "Barlow Semi Condensed","Arial Narrow",sans-serif', mine = m.side.slice(0, -1), foe = mine === 'red' ? 'blue' : 'red', col = { red: '#D3222A', blue: '#1F4FD1' };
  g.fillStyle = '#F7B718'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(168,100,0,.16)'; const hex = (x, y, r) => { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + r * Math.cos(i * Math.PI / 3), y + r * Math.sin(i * Math.PI / 3)); g.closePath(); g.fill(); }; for (const [x, y] of [[1090, 60], [1168, 105], [1168, 195], [1090, 150], [1012, 105], [1090, 240]]) hex(x, y, 48);
  const text = (s, x, y, font, px, w, align = 'left', fill = INK) => { s = say(s); g.fillStyle = fill; g.textAlign = align; fit(g, s, font, px, w); g.fillText(s, x, y); };
  text(how(m) === 'RED CARD' ? 'RED CARD' : outcome(m), 56, 118, D, 84, 620); text(`Scrimyard Climb, ${day(m.at, { day: 'numeric', month: 'long', year: 'numeric' })}`, 58, 164, B, 30, 620);
  const side = (a, x, score, names, you) => { g.fillStyle = col[a]; g.fillRect(x, 200, 540, 190); text(String(score), a === 'red' ? x + 30 : x + 510, 345, N, 150, 260, a === 'red' ? 'left' : 'right', '#fff'); names.forEach((n, i) => text(n, a === 'red' ? x + 510 : x + 30, 262 + i * 44, i === 0 && you ? N : B, 32, 250, a === 'red' ? 'right' : 'left', '#fff')); };
  const us = [robotName(m.robot) + ' (me)', `${robotName(m.partner.robot)} ${m.partner.rating}`], them = m.opps.map(o => `${robotName(o.robot)} ${o.rating}`), R = mine === 'red'; side('red', 60, R ? m.you : m.opp, R ? us : them, R); side('blue', 600, R ? m.opp : m.you, R ? them : us, !R);
  const b = await image(tierBadge(t.placed ? t.index : 0, 200, 'biobuzz')).catch(() => null); if (b) g.drawImage(b, 56, 420, 200, 200);
  text(t.placed ? tierText(t) : 'In placement', 290, 492, D, 54, 560); text(t.placed && line ? `Rating ${Math.round(line.after.r)}  (${signed(line.d)})` : line ? `Match ${line.games + 1} of 5` : '', 292, 545, N, 40, 560); text(line ? `Was expected to win ${pct(line.p)}` : '', 292, 588, B, 30, 560); text('Against AI drivers. Counted on my own device.', 292, 626, B, 24, 620);
  const logo = await image(wordmarkSVG({ height: 60, ball: '#fff', title: NAME })).catch(() => null); if (logo) { const w = 60 * (logo.naturalWidth / logo.naturalHeight || 5); g.drawImage(logo, 1140 - w, 566, w, 60); } return c;
}
export function share(x) {
  const text = cardText(x), box = h('div', { class: 'rk-card' }, h('p', { class: 'hint' }, 'Drawing the picture')); let blob = null; const name = `scrimyard-climb-${x.m.id}.png`, foot = [btn('Copy text', e => copy(text, e.currentTarget, 'Copy text'), { cls: 'flat' }), btn('Save picture', () => { if (!blob) return; const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); })];
  let file = null; if (navigator.canShare) foot.push(btn('Share', async () => { try { await navigator.share(file && navigator.canShare({ files: [file] }) ? { files: [file], text } : { text }); } catch {} }, { cls: 'go', ic: 'link' }));
  sheet('Share this result', [box, h('p', { class: 'hint' }, 'It shows the robots, the score and your division. No name, no team number.')], foot);
  cardCanvas(x).then(c => new Promise(ok => c.toBlob(b => ok([c, b]), 'image/png'))).then(([c, b]) => { blob = b; try { file = new File([b], name, { type: 'image/png' }); } catch {} c.setAttribute('role', 'img'); c.setAttribute('aria-label', text); box.replaceChildren(c); }).catch(e => { console.warn(e); box.replaceChildren(h('p', { class: 'hint' }, 'The picture could not be drawn. The text works.')); });
}
