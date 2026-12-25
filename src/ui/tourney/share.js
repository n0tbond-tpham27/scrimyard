// The result of a tournament as a picture, as text and as a table (CSV). Made here, sent by nobody but the person who presses the button. The names are on it: the sheet says so.
import { btn } from '../dom.js';
import { blank, logo, shareSheet } from '../shareCard.js';
import { saveFile } from '../progress/kit.js';
import { say } from '../lang.js';
import * as S from '../../tourney/state.js';
import { text, csv, names, placeText, nameOfWhat, awardText } from '../../tourney/text.js';
import { robotName } from './words.js';

export async function card(T, day) {
  const { c, g, text: put, D, B, N, INK } = await blank(), L = S.places(T), rows = S.ranking(T), A = S.awards(T).filter(a => names(T, a.who, ', ').length < 60).slice(0, 3) /* longer ones could not be read */, firsts = L.filter(p => p.place === 1), first = L[0], rest = L.slice(firsts.length, firsts.length + 6), sub = `${say(nameOfWhat(T))}${T.opts.robot ? ', ' + robotName(T.opts.robot) : ''}, ${T.teams.length} ${say('people')}`;
  put('Tournament', 56, 100, D, 58, 700); put(sub, 58, 146, B, 30, 800, INK, true); put(day(T.made, true), 1140 - 330, 100, B, 28, 330, INK, true);
  g.fillStyle = INK; g.beginPath(); for (const [x, y] of [[56, 176], [1144, 176], [1144, 322], [56, 322]]) g.lineTo(x, y); g.fill(); put(!T.done || T.end ? 'In front' : firsts.length > 1 ? 'Shared first place' : first?.ids.length > 1 ? 'The winners' : 'The winner', 84, 216, B, 28, 400, '#F7B718'); if (first) { const v = say(placeText(T, first.ids[0], rows)), w = 280; put(firsts.slice(0, 4).map(p => names(T, p.ids)).join(', ') + (firsts.length > 4 ? ` +${firsts.length - 4}` : ''), 82, 296, N, 80, 740, '#FFF3CF', true); g.textAlign = 'right'; put(v, 1116, 290, N, 52, w, '#F7B718', true); g.textAlign = 'left'; }
  rest.forEach((p, i) => { const y = 372 + i * 42, w = A.length ? 330 : 560; put(String(p.place), 58, y, D, 26, 40, INK, true); put(names(T, p.ids), 104, y, N, 32, w, INK, true); put(placeText(T, p.ids[0], rows), 104 + w + 14, y, B, 28, 170); });
  A.forEach((a, i) => { const [t, v] = awardText(T, a), y = 368 + i * 66; put(t, 690, y, B, 24, 450); put(`${names(T, a.who, ', ')}: ${say(v)}`, 690, y + 31, N, 30, 450, INK, true); }); await logo(g); return c;
}
export function share(app, T, day) {
  const o = { robot: robotName }, d = day(T.made, true), file = `scrimyard-tournament-${new Date(T.made).toISOString().slice(0, 10)}`;
  shareSheet({ title: 'Share the result', text: text(T, { ...o, day: d, say }), name: file + '.png', hint: 'The names are on it. Nothing is sent before you send it: ask the others first.', draw: () => card(T, day), more: [btn('Table (CSV)', () => saveFile(file + '.csv', csv(T, o), 'text/csv;charset=utf-8'), { cls: 'flat' })] });
}
