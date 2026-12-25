// Sign up and log in, before the lobby of a public server. A real form, so that password managers and the phone's keyboard know what they see.
import { h, btn, segmented, toggle } from '../dom.js';
import { userProblem, passProblem, PASS_MIN } from '../../shared/names.js';
import { mem, remember } from './common.js';

let typed = null; // what stood in the form when Privacy was opened. Only in memory, and only until the form is back
/** ctx: {app, invited: came with a link to a lobby, note}; returns a function that takes the screen down */
export function authScreen(root, S, { app, header, reopen, back, invited = false, note = '' }) {
  const { guest, must } = S.auth, off = []; let mode = must ? 'new' : mem.user && !guest ? 'in' : 'up', busy = null; const val = typed?.val || {}; if (typed && !must) mode = typed.mode; typed = null;
  const say = h('p', { class: 'on-err', role: 'alert' }, note), box = h('div', { class: 'on-plain au scroll' }), idle = () => { clearTimeout(busy); busy = null; const b = box.querySelector('[type=submit]'); if (b) b.disabled = false; };
  const field = (label, name, props, hint) => { const i = h('input', { name, required: true, value: val[name] || '', autocapitalize: 'none', spellcheck: 'false', oninput: () => { val[name] = i.value; }, ...props }); for (const k of ['keydown', 'keyup']) i.addEventListener(k, e => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); }); return h('label', { class: 'field' }, h('span', { class: 'lab' }, label), i, hint && h('small', {}, hint)); };
  const submit = e => {
    e.preventDefault(); if (busy) return; const wrong = t => { say.textContent = t; }, name = (val.username || '').trim(), pass = val.password || ''; say.textContent = '';
    if (mode !== 'new' && !name) return wrong('Type your username.'); if (mode !== 'in') { const bad = mode === 'up' && userProblem(name) || passProblem(pass); if (bad) return wrong(bad); if (val.again !== pass) return wrong('The two passwords are different.'); } if (mode === 'up' && !val.old) return wrong('Ask a parent or teacher first, then tick the box.');
    if (!(mode === 'up' ? S.signup(name, pass, true) : mode === 'in' ? S.login(name, pass) : S.newPassword(pass))) return; if (mode !== 'new') val.user = name; box.querySelector('[type=submit]').disabled = true; busy = setTimeout(idle, 8000);
  };
  const go = label => h('button', { type: 'submit', class: 'btn go big' }, h('span', {}, label)), again = () => field('Password again', 'again', { type: 'password', autocomplete: 'new-password', maxlength: '200' });
  const draw = () => {
    const old = mode === 'up' && toggle('I am 13 or older, or a parent or teacher said yes', !!val.old, v => { val.old = v; });
    box.replaceChildren(h('h3', {}, mode === 'new' ? 'Choose a new password' : invited ? 'You are invited. Log in to join.' : 'Play online'), guest && mode === 'up' && h('p', { class: 'hint' }, `Your ranks and matches as ${guest} move to the new account.`) || '',
      mode === 'new' ? '' : segmented('Account', [['up', 'Create account'], ['in', 'Log in']], mode, v => { mode = v; say.textContent = ''; draw(); }),
      h('form', { class: 'au-form', onsubmit: submit, novalidate: true }, mode !== 'new' && field('Username', 'username', { type: 'text', autocomplete: 'username', maxlength: mode === 'up' ? '16' : '40' }, mode === 'up' && 'Others see it. 3 to 16 letters, digits or _. Not your real full name.'),
        field(mode === 'new' ? 'New password' : 'Password', 'password', { type: 'password', autocomplete: mode === 'in' ? 'current-password' : 'new-password', maxlength: '200' }, mode !== 'in' && `At least ${PASS_MIN} characters. We never ask for an email, so write it down: only the people who run this server can reset it.`), mode !== 'in' && again(), old, h('div', { class: 'on-row' }, go(mode === 'up' ? 'Create account' : mode === 'in' ? 'Log in' : 'Save and play'), h('button', { type: 'button', class: 'lk', onclick: () => { typed = { val, mode }; app.legal('privacy', { onBack: reopen }); } }, 'Privacy'))));
    if (matchMedia('(hover:hover)').matches) box.querySelector('input')?.focus({ preventScroll: true });
  };
  off.push(S.on('error', t => { idle(); say.textContent = t; }), S.on('auth', a => { idle(); if (a.must && mode !== 'new') { mode = 'new'; val.password = val.again = ''; say.textContent = ''; draw(); } else if (!a.must && mode === 'new') { mode = 'in'; val.password = val.again = ''; draw(); say.textContent = 'The connection broke. Log in again with the password you were given.'; } else say.textContent = ''; /* the server is back */ }), S.on('welcome', () => remember({ user: S.self.name })));
  root.padBack = back;
  root.replaceChildren(header, say, box); draw(); return () => { clearTimeout(busy); off.forEach(f => f()); delete root.padBack; };
}
