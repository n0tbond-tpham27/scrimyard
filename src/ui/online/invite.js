// How friends get into a room between browsers: a link, a QR code, or two codes by hand when no meeting point works.
import { h, btn } from '../dom.js';
import { qrSvg } from '../../shared/qr.js';

export const linkTo = part => location.origin + location.pathname + '#' + part;
/** a button that copies, or shares where a phone can */
export function giver(label, text, title) {
  const b = btn(label, async () => { const t = await text(); if (!t) return; let ok = false; if (title && matchMedia('(pointer: coarse)').matches && navigator.share) try { await navigator.share({ title, url: t }); return; } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(t); ok = true; } catch { ok = old(t); } b.lastChild.textContent = ok ? 'Copied' : 'Copying is blocked here'; clearTimeout(b.t); b.t = setTimeout(() => { b.lastChild.textContent = label; }, 2500); }, { ic: 'link' }); return b;
}
function old(t) { const a = h('textarea', { readonly: true, style: { position: 'fixed', opacity: '0' } }); a.value = t; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); return ok; }
/** The part of the room screen that only the host sees. */
export function invite(S, app, off) {
  const url = linkTo('join=' + S.showCode), qr = h('div', { class: 'on-qr', role: 'img', 'aria-label': 'QR code that opens this room', html: qrSvg(url) }), sig = h('p', { class: 'hint', role: 'status' });
  const state = () => { const s = S.p2p.sig; sig.textContent = !s || !s.tried && !s.up ? 'Opening the room for others.' : s.up ? '' : 'None of the meeting points answers, so the code and the link do not work right now. Use “Without a meeting point”.'; sig.hidden = !sig.textContent; }, t = setInterval(state, 700); off.push(() => clearInterval(t)); state();
  // by hand
  const give = h('div', { class: 'on-row' }), box = h('textarea', { rows: 3, 'aria-label': 'The answer your friend sent', placeholder: 'Paste the answer here', spellcheck: 'false', autocomplete: 'off' }), say = h('p', { class: 'hint', role: 'status' }), pic = h('div', { class: 'on-qr', hidden: true }); for (const k of ['keydown', 'keyup']) box.addEventListener(k, e => e.stopPropagation());
  const make = btn('Make an invitation', async () => { make.disabled = true; try { const l = linkTo('friend=' + await S.p2p.invite()); give.replaceChildren(giver('Copy the invitation', () => l, 'Play with me'), make); make.lastChild.textContent = 'Make another'; try { pic.innerHTML = qrSvg(l); pic.hidden = false; } catch { pic.hidden = true; } say.textContent = 'Each invitation is for one person and works for about ten minutes.'; } catch (e) { say.textContent = e.message; } make.disabled = false; }, { cls: 'flat' }); give.append(make);
  const take = btn('Let them in', async () => { try { await S.p2p.welcome(box.value); box.value = ''; say.textContent = 'Connecting. They appear in the room in a moment.'; } catch (e) { say.textContent = e.message; } });
  const hand = h('details', { class: 'on-inv' }, h('summary', {}, 'Without a meeting point'), h('div', { class: 'grp' }, h('p', { class: 'hint' }, 'For networks where the code does not work. It needs a chat or a call with your friend, and one round for each person. An invitation holds your network address, so send it to that person only.'), h('ol', { class: 'on-steps' }, h('li', {}, 'Make an invitation and send it, or let a phone scan it.', give, pic), h('li', {}, 'Your friend opens it and sends an answer back.'), h('li', {}, 'Paste the answer.', box, take)), say));
  return h('section', { class: 'on-invite' }, h('div', { class: 'on-inv2' }, qr, h('div', { class: 'grp' }, h('h3', {}, 'Bring your friends in'), h('p', {}, 'Send the link, let a phone’s camera read the square, or read out the letters. It works while this room is open.'), h('div', { class: 'on-row' }, giver('Send the link', () => url, 'Drive a match with me'), giver('Copy the code', () => S.showCode)), sig)), hand);
}
