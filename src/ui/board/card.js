// A result to show around without an account: as text and as a picture drawn here.
import { robotName, day } from './kit.js';
import { boardOf, show } from '../../board/rules.js';
import { blank, image, logo, shareSheet } from '../shareCard.js';
import { say } from '../lang.js';
export const cardText = x => [`Scrimyard, ${boardOf(x.board).name}: ${show(x.board, x.v)}${x.board === 'race' ? '' : ' points'} with ${robotName(x.robot)}`, `${day(x.at, { day: 'numeric', month: 'long', year: 'numeric' })}. Same field and same luck for everybody: can you beat it?`, location.protocol === 'https:' ? location.origin + location.pathname : ''].filter(Boolean).map(t => say(t)).join('\n');
/** 1200 x 675, the shape that chats show without cutting */
export async function cardCanvas(x) {
  const { c, g, text, D, B, N, INK } = await blank(), pic = await image(`./assets/ui/${x.robot}.jpg`).catch(() => null); g.save(); g.beginPath(); for (const [a, b] of [[770, 60], [1140, 60], [1140, 480], [770, 480], [650, 270]]) g.lineTo(a, b); g.closePath(); g.fillStyle = '#FFF3CF'; g.fill(); if (pic) { g.clip(); const k = Math.max(490 / pic.width, 420 / pic.height); g.drawImage(pic, 895 - pic.width * k / 2, 270 - pic.height * k / 2, pic.width * k, pic.height * k); } g.restore();
  text(boardOf(x.board).name, 56, 116, D, 60, 560); text(robotName(x.robot), 58, 170, B, 38, 540); text(show(x.board, x.v), 50, 400, N, 210, 570); if (x.board !== 'race') text('points', 58, 458, B, 40, 500); text('Same field and same luck for everybody.', 58, 540, B, 32, 640); text(day(x.at, { day: 'numeric', month: 'long', year: 'numeric' }), 58, 588, B, 30, 640);
  await logo(g); return c;
}
export const share = x => shareSheet({ title: 'Share this result', text: cardText(x), name: `scrimyard-${x.robot}-${x.board}.png`, hint: 'It shows the robot, the result and the date. No name, no team number.', draw: () => cardCanvas(x) });
