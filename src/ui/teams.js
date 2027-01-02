// Who designed each robot, with links to them (on the Robots page and on their own page), and the form for sending in your own robot.
import { h, btn, icon } from './dom.js';
import { teamLine } from './specs.js';
import { allSpecs } from '../render/assets.js';
import { prefs, save } from './store.js';
import { CONTACT, SERVED, STATIC, ISSUES } from './contact.js';

const WXYZ = 'https://wxyz19705.xyz/';
/** by robot id: who designed it, links [label, url] (the first one is their own site or page), and the credit they asked for. ok: they gave permission, with the date. */
export const CREDITS = {
  vespa: { who: 'FTC Team 19705 WXYZ', ok: '22 December 2026', links: [['Team website', WXYZ], ['Original CAD', WXYZ + 'seasons/2027-en.html'], ['STEP files', WXYZ + 'downloads/2027-cad.zip'], ['Onshape', 'https://cad.onshape.com/documents/66b4766ed85cf02a76237542/w/646bde103caf8651794ac380/e/4813c7bedbb1ddda5360f24a']] },
  'wxyz-ri3d': { who: 'FTC Team 19705 WXYZ', ok: '22 December 2026', links: [['Team website', WXYZ], ['Original CAD', WXYZ + 'seasons/2027-en.html'], ['STEP files', WXYZ + 'downloads/2027-ri3d.zip'], ['Onshape', 'https://cad.onshape.com/documents/4247920abb66e691adf15ee0/w/2ab93e2f57ea6fcc18249fd4/e/bf14b7e5bb84765824be77c2']] },
  carvoeiros: { who: 'FTC Team 19194 Carvoeiros Robotech', ok: '27 December 2026', links: [['Instagram', 'https://www.instagram.com/carvoeirosrobotech/'], ['Team page', 'https://ftc-events.firstinspires.org/team/19194']] },
  hailstorm: { who: 'FTC Team 26969 SESI-SENAI Zenith', ok: '28 December 2026', links: [['Team page', 'https://ftc-events.firstinspires.org/team/26969']] },
  'flaming-tacos': { who: 'FTC Team 11506 Flaming Tacos', ok: '31 December 2026', links: [['Team page', 'https://ftc-events.firstinspires.org/team/11506']] },
  'night-light': { who: 'FTC Team 26456 Alphire', ok: '2 January 2027', links: [['Team page', 'https://ftc-events.firstinspires.org/team/26456'], ['Onshape', 'https://cad.onshape.com/documents/121ace8789d2a0cc8819d748/w/3cf1efc174ccb031b4171bb5/e/8cf3840d80ce6c536ddb61c1']] },
  lambdabot: { who: 'FTC Team 36789 Lambda Robotics', links: [['Team website', 'https://lambda-robotics.vercel.app/']] },
};
export const creditOf = s => CREDITS[s.id] || { who: s.builder || teamLine(s) || 'the maker', links: /^https:\/\//.test(s.source?.url || '') ? [['Source', s.source.url]] : [] };
const ext = (label, href, cls = 'tlink', who = '') => h('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': who ? `${label}, ${who} (opens a new tab)` : null }, h('span', {}, label), icon('link', 18));
/** The credit card shown with a robot in the garage. */
export const creditCard = s => { const c = creditOf(s); return h('div', { class: 'credit' }, h('p', {}, 'Original design by ', h('b', {}, c.who)), h('div', { class: 'tlinks' }, c.links.map(([l, u]) => ext(l, u, 'tlink', c.who)))); };

const page = (app, title, body, back = () => app.go('you')) => h('main', { class: 'screen opaque teams' }, h('header', { class: 'topbar' }, btn('Back', back, { ic: 'back', cls: 'flat' }), h('h2', { tabindex: '-1' }, title)), body);

// ---- teams ----------------------------------------------------------------------------------------------------------
// On a public server a look does not take the robot: that is the Equip button's job.
const see = (app, id) => { if (app.lobbyHome) app.lookAt = id; else prefs.robot = id; prefs.garageFilter = 'all'; save(); app.go('garage'); };
export function openTeams(app) {
  const by = new Map(); for (const s of allSpecs()) { const w = creditOf(s).who; if (!by.has(w)) by.set(w, []); by.get(w).push(s); }
  const cards = [...by].map(([who, l]) => { const seen = new Set();
    return h('section', { class: 'tcard' }, h('h3', {}, who), CREDITS[l[0].id]?.ok && h('p', { class: 'okd' }, l.length > 1 ? 'Robots shown with the team’s permission' : 'Shown with the team’s permission'),
      l.map(s => h('div', { class: 'trow' }, h('img', { alt: '', src: `./assets/robots/${s.id}.jpg`, loading: 'lazy' }), h('div', {}, h('b', {}, s.name), h('div', { class: 'tlinks' }, creditOf(s).links.filter(([, u]) => !seen.has(u) && seen.add(u)).map(([a, u]) => ext(a, u, 'tlink', who)))), btn('See it', () => see(app, s.id), { 'aria-label': `See ${s.name} in the garage` })))); });
  app.leave(); app.screen = 'mode'; app.mount(page(app, 'Teams and their CAD', h('div', { class: 'tbody scroll' }, h('p', { class: 'lead' }, 'These teams shared their designs. Visit them, and ask them before you reuse their work.'), cards, h('section', { class: 'tcard add' }, h('h3', {}, 'Your robot could be here'), btn('Add your robot', () => openAdd(app, () => openTeams(app)), { cls: 'go', ic: 'wrench' })))));
}

// ---- add your robot ---------------------------------------------------------------------------------------------------
/** [key, label, hint, required, max length, extra input attributes]. The server checks the same keys (server/lib/requests.js). */
export const FIELDS = [
  ['team', 'Team number and name', 'For example 36789 Lambda Robotics', 1, 80], ['robot', 'Robot name', '', 1, 60],
  ['cad', 'Link to the CAD', 'STEP, GLB, Onshape or a shared folder. Check that the link opens without signing in.', 1, 300, { inputmode: 'url', placeholder: 'https://' }],
  ['site', 'Link to show with your robot', 'Your website or social page', 0, 300, { inputmode: 'url', placeholder: 'https://' }],
  ['credit', 'How should we credit you?', 'Leave it empty for your team number and name', 0, 120], ['reply', 'Where can we answer?', 'A team email or team account, not a personal one', 1, 120],
  ['notes', 'Numbers that help', 'Motors and gear ratios, wheel size, shooter speed, how many balls it holds, weight', 0, 1200],
].filter(([k]) => !(STATIC && k === 'reply')); // posted in public there: we answer under the post
const url = s => { try { const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !/\s/.test(s) ? u.href : null; } catch { return null; } };
export function check(v) { const bad = {}; for (const [k, , , need, max] of FIELDS) { const x = v[k] = String(v[k] ?? '').trim(); if (need && !x) bad[k] = 'Please fill this in.'; else if (x.length > max) bad[k] = `Keep it under ${max} characters.`; else if (x && (k === 'cad' || k === 'site')) { const u = url(x); if (u) v[k] = u; else bad[k] = 'This does not look like a link.'; } } if (!v.own) bad.own = 'We can only add robots with the team’s permission.'; return Object.keys(bad).length ? bad : null; }
export const asText = v => ['Add our robot to Scrimyard', '', ...FIELDS.filter(([k]) => v[k]).map(([k, l]) => `${l.replace(/\?$/, '')}: ${v[k]}`), '', 'The team made this robot and agrees that it is shown in Scrimyard, or has permission from whoever made it.', v.posts ? 'It may also be shown in posts and videos about Scrimyard.' : 'Please ask us before you show it in posts or videos.'].join('\n');
let draft = {}; // what was typed stays until the page is closed, also when somebody goes back by mistake
export function openAdd(app, back = () => app.go('you')) {
  const v = draft, err = {}, box = h('div', { class: 'tbody scroll' });
  const field = ([k, label, hint, need, max, x]) => { const id = 'add-' + k, e = err[k] = h('span', { class: 'ferr', id: id + '-e' }), at = { id, maxlength: String(max), 'aria-describedby': `${id}-h ${id}-e`, required: !!need, autocomplete: 'off', value: v[k] || '', oninput: i => { v[k] = i.target.value; e.textContent = ''; i.target.removeAttribute('aria-invalid'); }, ...x };
    return h('label', { class: 'field', for: id }, h('span', { class: 'lab' }, label, !need && h('i', {}, ' (optional)')), hint && h('span', { class: 'fh', id: id + '-h' }, hint), k === 'notes' ? h('textarea', { rows: '3', ...at }, v[k] || '') : h('input', { type: 'text', ...at }), e); };
  const tick = (k, label) => { const e = err[k] = h('span', { class: 'ferr' }); return h('div', {}, h('label', { class: 'tick' }, h('input', { type: 'checkbox', id: 'add-' + k, checked: !!v[k], onchange: i => { v[k] = i.target.checked; e.textContent = ''; } }), h('span', {}, label)), e); };
  const status = h('p', { class: 'ferr', role: 'alert' });
  const done = (title, ...k) => { box.replaceChildren(h('section', { class: 'tcard' }, h('h3', { tabindex: '-1' }, title), k)); box.scrollTop = 0; box.querySelector('h3').focus(); };
  const copyBox = t => { const a = h('textarea', { class: 'msg', readonly: true, rows: '9', 'aria-label': 'Your message' }); a.value = t; const b = btn('Copy the message', async () => { let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch { a.focus(); a.select(); try { ok = document.execCommand('copy'); } catch {} } b.querySelector('span').textContent = ok ? 'Copied' : 'Select the text and copy it'; }, { cls: 'go' }); return [a, h('div', { class: 'tlinks' }, b, mail(t))]; };
  const mail = t => STATIC ? h('a', { class: 'btn', target: '_blank', rel: 'noopener noreferrer', href: `${ISSUES}/new?title=${encodeURIComponent('Robot: ' + v.robot + ', ' + v.team)}&body=${encodeURIComponent(t)}` }, h('span', {}, 'Post it on GitHub')) : CONTACT && !/^https:/.test(CONTACT) ? h('a', { class: 'btn', target: '_blank', href: `mailto:${CONTACT}?subject=${encodeURIComponent('Robot for Scrimyard: ' + v.robot)}&body=${encodeURIComponent(t)}` }, h('span', {}, 'Open in email')) : CONTACT ? ext('Where to send it', CONTACT) : null;
  const send = async e => { e.preventDefault(); status.textContent = ''; const bad = check(v); for (const k in err) { err[k].textContent = bad?.[k] || ''; const i = box.querySelector('#add-' + k); if (bad?.[k]) i?.setAttribute('aria-invalid', 'true'); else i?.removeAttribute('aria-invalid'); }
    if (bad) { const i = box.querySelector('#add-' + Object.keys(err).find(k => bad[k])); i?.scrollIntoView({ block: 'center' }); i?.focus({ preventScroll: true }); return; }
    const t = asText(v); if (!SERVED) return done('Your message is ready', h('p', {}, STATIC ? 'Post it on our GitHub page and we will answer under it. You need a GitHub account, and everyone can read the post. Nothing has been sent yet.' : CONTACT ? 'Send it to us and we will answer you. Nothing has been sent yet.' : 'Copy it and send it to Lambda Robotics, for example as a reply to whoever gave you this link. Nothing has been sent yet.'), copyBox(t));
    go.disabled = true; try { const r = await fetch('./api/robots', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) }); if (!r.ok) throw new Error(r.status === 429 ? 'You have sent several robots already. Try again in an hour.' : 'It was not saved. Try again, or copy the message instead.'); draft = {}; done('Thank you, we have it', h('p', {}, 'We will check the CAD and write to ', h('b', {}, v.reply), ' before your robot goes in.'), btn('Back', back, { cls: 'go' })); }
    catch (x) { status.replaceChildren(/^(You|It)/.test(x.message) ? x.message : 'No connection. Try again, or copy the message instead.', ' ', h('button', { type: 'button', class: 'textlink', onclick: () => done('Your message', copyBox(t)) }, 'Copy the message')); } go.disabled = false; };
  const go = h('button', { type: 'submit', class: 'btn go' }, h('span', {}, SERVED ? 'Send' : 'Write the message'));
  box.append(h('p', { class: 'lead' }, 'Send us your robot and we will try to build it into the game. We check every design, show it to you first, and credit your team with a link.'),
    h('form', { class: 'addform', novalidate: true, onsubmit: send }, FIELDS.map(field), tick('own', 'Our team made this robot, or we have permission to share it. A coach or mentor knows about this.'), tick('posts', 'You may show it in posts and videos about Scrimyard (optional).'), h('p', { class: 'fh' }, SERVED ? 'We keep these answers to add your robot and to write to you. Ask us at any time to delete them or to take the robot out.' : 'The page does not store or send your answers. You can ask us to take the robot out at any time.'), status, h('div', {}, go)));
  app.leave(); app.screen = 'mode'; app.mount(page(app, 'Add your robot', box, back)); box.parentElement.querySelector('h2').focus({ preventScroll: true });
}
