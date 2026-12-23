// "Send to the leaderboard": says what becomes public, copies the run and opens GitHub's own form. The page itself sends nothing and never sees who somebody is on GitHub.
import { h, btn, sheet, robotName, out } from './kit.js';
import { boardOf, goodTeam, show } from '../../board/rules.js';
import * as Store from '../../board/store.js'; import * as Net from '../../board/net.js';
import { copy, saveFile } from '../progress/kit.js';

/** run: from board/store.js, with its proof. done(): it was opened on GitHub */
export async function send(app, run, done = () => {}) {
  const c = await Net.config(); if (!c.open) return app.notice(c.off ? 'There is no connection right now. Your run is kept on this device, so you can send it later.' : 'Sending is not open yet. Your run is kept on this device, so you can send it later.'); if (!run.code) return app.notice('The proof of this run is not on this device any more. Drive another one.');
  let team = Store.get().team, step2 = false, close; const body = h('div', { class: 'bdsend' }), foot = h('div', { class: 'bdfoot' });
  const field = h('input', { type: 'text', inputmode: 'numeric', maxlength: '5', value: team || '', placeholder: 'Leave empty if you like', oninput: () => { field.value = field.value.replace(/\D/g, ''); team = goodTeam(field.value); draw(); } }), go = h('a', { class: 'btn go', target: '_blank', rel: 'noopener noreferrer', onclick: () => opened() }, h('span', {}));
  const opened = () => { const L = Net.link(c, run.code, team); Store.change(d => { d.team = team; }); if (!L.whole) copy(run.code, null); setTimeout(() => { step2 = true; Store.sent(run.id); done(); draw(); }, 400); };
  const how = whole => h('ol', { class: 'bdsteps' }, h('li', {}, whole ? 'We open GitHub in a new tab, with your run filled in.' : 'We copy your run and open GitHub in a new tab.'), h('li', {}, 'Sign in there if you are not.'), !whole && h('li', {}, 'Paste your run into the box “Your run”.'), h('li', {}, 'Press the green button ', h('b', {}, 'Create'), '.'), h('li', {}, 'A program plays your run again and answers there in a minute or two.'));
  const draw = () => {
    const L = Net.link(c, run.code, team); go.href = L.url; go.firstChild.textContent = step2 ? 'Open GitHub again' : L.whole ? 'Open GitHub' : 'Copy and open GitHub';
    if (step2) { body.replaceChildren(h('p', { class: 'lead' }, 'Now finish it on GitHub.'), h('ol', { class: 'bdsteps' }, h('li', {}, 'Sign in there if you are not.'), !L.whole && h('li', {}, 'Paste your run into the box “Your run”.'), h('li', {}, 'Press the green button ', h('b', {}, 'Create'), '.')), h('p', {}, 'The answer comes there in a minute or two, and the list in the game shows it within 10 minutes. ', out(Net.answers(c), 'See the answers to your runs')), L.whole ? h('p', { class: 'hint' }, 'Is the box “Your run” empty there? Copy the run here and paste it.') : '', btn('Copy the run', e => copy(run.code, e.currentTarget, 'Copy the run'), { cls: 'flat' })); foot.replaceChildren(btn('Done', () => close(), { cls: 'go' }), go); go.className = 'btn flat'; return; }
    if (!body.firstChild) body.replaceChildren(h('p', { class: 'bdwhat' }, h('b', {}, show(run.board, run.v)), h('span', {}, `${robotName(run.robot)}, ${boardOf(run.board).name}`)), h('div', { class: 'bdhow' }), h('div', { class: 'bdpublic' }, h('b', {}, 'Everybody can see:'), ' your GitHub name and picture, the robot, your result, the date, what you pressed in this run, and your team number if you type one. Your real name is not needed: write nothing else about yourself.'), h('label', { class: 'field' }, h('span', { class: 'lab' }, 'FTC team number'), field), h('p', { class: 'hint' }, 'You need a GitHub account. GitHub allows accounts from 13 years on, in some countries later. No account? Your best runs stay in your game, and you can share a picture instead. You can take your runs off the list at any time.'));
    body.querySelector('.bdhow').replaceChildren(how(L.whole)); foot.replaceChildren(btn('Save as a file', () => saveFile(`scrimyard-run-${run.id}.txt`, run.code), { cls: 'flat' }), go);
  };
  draw(); close = sheet('Send to the leaderboard', body, foot);
}
