// Robot lab: a robot as numbers, what each change is worth, and what thousands of simulated matches say about the game. Opened from the Garage, and by a link that ends in #lab=<code>.
import { h, btn, icon, segmented, select } from '../dom.js';
import { page, show as showPage, sheet, robotName, getSpec } from '../modes/common.js';
import { prefs } from '../store.js';
import { view, isPhone } from '../view.js';
import { FIELDS, FIELD, BODIES, tidy, nameOf, encode, decode, MIDDLE } from '../../lab/design.js';
import * as S from '../../lab/store.js';
import { DATA, level, gain, harm, upgrades, curve, counted, time, MATES, PLAY } from '../../lab/model.js';
import * as W from '../../lab/words.js';
import { run, sum } from '../../lab/duel.js';
import { gainBar, curveChart, plainBars, gainRows, lineChart, timeBar } from './charts.js';

let css; const styles = () => css ||= new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./lab.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); });
const CURVE = { speed: 'speed', turn: 'half', accel: 'accel', hold: 'hold', pick: 'pick', width: 'width', aim: 'aim', shot: 'shot', hit: 'mid' }; // step -> the number whose curve belongs to it
const NUM = FIELDS.filter(f => !f.yes && !f.of), sc = (t, cls, ...k) => h('section', { class: 'lbpanel ' + (cls || '') }, t && h('h3', {}, t), ...k), hint = t => h('p', { class: 'hint' }, t);

/** code: a shared design to begin with. back(): where Back goes */
export async function open(app, { code = null, tab = null, back = () => app.go('garage') } = {}) {
  await styles(); const st = S.load(); let bad = false; if (code) { const D = decode(code); if (D) { const same = st.list.findIndex(x => encode(x) === encode(D)); if (same >= 0) st.at = same; else if (!S.add(D)) bad = 'full'; } else bad = 'code'; }
  const wide = () => view.W >= 1000 && view.H > 520; let cur = tab || (wide() ? 'up' : 'robot'), key = 'speed', other = null, mate = null, box = null, chk = null;
  const D = () => st.list[st.at], left = h('div', { class: 'lbleft scroll' }), main = h('div', { class: 'lbmain' }), top = h('div', { class: 'lbtop', role: 'status' }), body = h('div', { class: 'lbbody scroll' }, left, main), bar = h('div', { class: 'lbtabs' }), el = page('Robot lab', back, body, null, 'lb'); el.querySelector('.topbar').append(bar);
  const TABS = () => [...(wide() ? [] : [['robot', 'Robot']]), ['up', 'Upgrades'], ['curve', 'Curves'], ['team', 'Team'], ['vs', 'Compare'], ['game', 'The game']];
  const go = t => { cur = t; draw(); main.scrollTop = 0; el.querySelector('.lbbody').scrollTop = 0; };
  const change = (k, v) => { const d = D(); Object.assign(d, tidy({ ...d, [k]: v })); if (k === 'turret' && !v) d.fly = 0; S.save(); };
  // ---- the robot as numbers -------------------------------------------------------------------------------------------------
  function number(f) {
    const d = D(), dec = f.st >= 1 ? 0 : 1, i = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': `${f.name}${f.unit ? ', ' + f.unit : ''}`, value: d[f.k].toFixed(dec), onchange: () => set(parseFloat(i.value.replace(',', '.'))), onkeydown: e => { if (e.key === 'Enter') i.blur(); } });
    const set = v => { if (Number.isFinite(v)) { const was = v; change(f.k, v); if (was < f.lo - 1e-9 || was > f.hi + 1e-9) app.notice(`${f.name}: ${W.fmt(f.k, f.lo)} to ${W.fmt(f.k, f.hi)} is what the simulations cover.`); } i.value = D()[f.k].toFixed(dec); again(); }, big = f.unit === '%' ? 5 : f.k === 'width' ? 2 : f.st;
    const b = (t, k, label) => h('button', { type: 'button', class: 'st', 'aria-label': `${f.name}: ${label}`, onclick: () => set(+(D()[f.k] + k * big).toFixed(2)) }, t); return h('div', { class: 'num' }, b('\u2212', -1, 'less'), i, b('+', 1, 'more'), h('span', { class: 'u' }, f.unit === 'balls' ? '' : f.unit || ''));
  }
  function field(f) {
    const d = D(); if (f.k === 'each' && !d.flower || f.k === 'fly' && !d.turret) return null; const how = h('p', { class: 'how', hidden: box !== f.k }, f.how), q = h('button', { type: 'button', class: 'q', 'aria-expanded': String(box === f.k), 'aria-label': `How to measure: ${f.name}`, onclick: () => { box = how.hidden ? f.k : null; for (const x of left.querySelectorAll('.how:not(.cnt)')) x.hidden = true; for (const x of left.querySelectorAll('.q')) x.setAttribute('aria-expanded', 'false'); how.hidden = !box; q.setAttribute('aria-expanded', String(!!box)); } }, '?');
    const input = f.yes ? (() => { const i = h('input', { type: 'checkbox', 'aria-label': f.name, onchange: () => { change(f.k, i.checked); robot(); again(); left.querySelector(`[data-f=${f.k}] input`)?.focus({ preventScroll: true }); } }); i.checked = !!d[f.k]; return h('label', { class: 'toggle' }, i, h('span', { class: 'sw' })); })()
      : f.of ? (() => { const x = h('select', { 'aria-label': f.name, onchange: () => { change(f.k, +x.value); again(); } }, f.of.map((t, i) => h('option', { value: String(i) }, t))); x.value = String(d[f.k]); return x; })() : number(f);
    return h('div', { class: 'fd', 'data-f': f.k }, h('span', { class: 'nm' }, f.name), q, input, how, (f.k === 'accel' || f.k === 'half') && h('p', { class: 'how cnt', 'data-cnt': f.k, role: 'status', hidden: true }));
  }
  /** Under a start or a turn that no motor makes at this top speed: what the lab counts with. */
  const limits = () => { for (const p of left.querySelectorAll('[data-cnt]')) { const k = p.dataset.cnt, t = W.tooQuick(k, D(), counted(D(), k)); p.textContent = t; p.hidden = !t; } };
  function robot() {
    const d = D(), keep = left.scrollTop, groups = [...new Set(FIELDS.map(f => f.g))], nm = h('input', { type: 'text', maxlength: '24', value: d.name, 'aria-label': 'Name of this robot', onchange: () => { change('name', nameOf(nm.value).trim() || 'Robot'); robot(); again(); } });
    left.replaceChildren(h('div', { class: 'lbname' }, st.list.length > 1 ? select('Saved robots', st.list.map((x, i) => [i, x.name]), st.at, v => { st.at = +v; S.save(); robot(); again(); }) : null, h('label', { class: 'field' }, h('span', { class: 'lab' }, 'Name'), nm)),
      h('div', { class: 'lbacts' }, btn('Copy', () => { if (!S.add({ ...D() })) app.notice('There is room for 12 robots. Delete one first.'); robot(); again(); }, { cls: 'flat' }), btn('Share', share, { cls: 'flat', ic: 'link2' }), st.list.length > 1 && btn('Delete', () => ask(), { cls: 'flat' })),
      select('Start again from', [['', 'Choose a robot'], ...BODIES.map(b => [b, robotName(b)]), ['-', 'A plain robot']], '', v => { if (!v) return; const n = D().name; st.list[st.at] = S.fresh(v, n); S.save(); robot(); again(); app.notice(`${n} now has the numbers of ${v === '-' ? 'a plain robot' : robotName(v)}.`); }),
      ...groups.map(g => h('div', { class: 'gr' }, h('h3', {}, g), FIELDS.filter(f => f.g === g).map(field)))); limits(); left.scrollTop = keep;
  }
  function ask() { const done = sheet('Delete this robot?', h('p', {}, `"${D().name}" will be gone from this device.`), [btn('Delete', () => { S.drop(st.at); done(); robot(); again(); }, { cls: 'go' })]); }
  function share() {
    const c = encode(D()), url = location.href.split('#')[0] + '#lab=' + c, out = h('textarea', { rows: '3', readonly: true, 'aria-label': 'Link to this robot' }, url), inp = h('input', { type: 'text', placeholder: 'L1...', 'aria-label': 'Code or link of another robot', autocomplete: 'off', spellcheck: 'false' });
    const say = h('p', { class: 'hint', role: 'status' }, 'The link holds the numbers themselves. Nothing is sent to us.'), done = sheet('Share this robot', h('div', { class: 'lbshare' }, out, btn('Copy the link', async () => { try { await navigator.clipboard.writeText(url); say.textContent = 'Copied.'; } catch { out.select(); say.textContent = 'Select the text and copy it.'; } }, { cls: 'go' }), say,
      h('label', { class: 'field' }, h('span', { class: 'lab' }, 'Got a link or a code? Paste it here'), inp), btn('Open it', () => { const D2 = decode(inp.value.trim().replace(/^.*#lab=/, '')); if (!D2) { say.textContent = 'This code is not complete. Copy it again.'; return; } if (!S.add(D2)) { say.textContent = 'There is room for 12 robots. Delete one first.'; return; } done(); robot(); again(); })));
  }
  // ---- answers --------------------------------------------------------------------------------------------------------------
  const opt = () => mate ? { mate: mate.D, matePlay: mate.play } : {};
  function head() { const l = level(D(), opt()); top.replaceChildren(h('b', { class: 'big' }, String(W.r0(l.v))), h('div', {}, h('p', { class: 'a' }, `points per match for ${D().name} and its partner`), h('p', { class: 'b' }, `Simulated, with AI drivers. Average ${W.r0(l.lo)} to ${W.r0(l.hi)}, single matches about ${W.r0(l.one)} higher or lower. Partner and opponents: ${mate ? mate.name.toLowerCase().replace('nectar', 'NECTAR') + ' beside it, plain robots against it' : 'plain robots with a practised driver'}.`))); }
  const VIEW = {
    robot: () => [],
    up() {
      const d = D(), L = upgrades(d, opt()), lim = W.limit(L), lo = Math.min(0, ...L.map(u => u.lo)), hi = Math.max(4, ...L.map(u => u.hi));
      return [top, sc(lim.head, 'lim', h('p', {}, lim.text), ...timeBar(time(d)), hint('Where the 120 seconds of TELEOP go, estimated from simulated robots with numbers like these.')),
        sc('What one step brings', 'wide', h('ol', { class: 'lbup' }, L.map(u => h('li', { class: W.side(u) > 0 ? '' : 'weak' }, h(CURVE[u.id] ? 'button' : 'div', CURVE[u.id] ? { class: 't', type: 'button', title: 'Show the curve', onclick: () => { key = CURVE[u.id]; go('curve'); } } : { class: 't' }, h('b', {}, W.TITLE[u.id]), h('span', {}, W.what(u, d))), gainBar(u, lo, hi), h('b', { class: 'v' }, W.signed(u.v)), h('small', {}, W.side(u) ? W.range(u) : `too close to call, ${W.range(u)}`)))),
          hint('Points per match for your ALLIANCE. The thin line is the range: 9 times out of 10 the true average lies in it. Touch an underlined name to see its curve. Steps overlap, so do not add them up. How hard a step is to build, you know better.')), about()];
    },
    curve() {
      const d = D(); if (key === 'each' && !d.flower) key = 'speed'; /* its box went when the FLOWERS were switched off */ const L = curve(d, key, opt()), at = counted(d, key), note = W.tooQuick(key, d, at); return [top, sc(null, 'wide', select('Points against', NUM.filter(x => x.k !== 'each' || d.flower).map(x => [x.k, x.name]), key, v => { key = v; draw(); el.querySelector('.lbmain select')?.focus(); }), curveChart(L, at, { x: v => W.fmt(key, v), W: view.W < 700 ? 420 : 720, H: view.H < 520 ? 230 : 320 }), h('p', { class: 'say' }, W.knee(L, key, at)), note && h('p', { class: 'say' }, note), ['near', 'mid', 'far'].includes(key) && hint('If the robot hits less from here, it launches from where it hits more. That is why bad hit rates cost little here.'), hint('Points per match compared with your robot now (the hexagon). The band is the range. Everything else stays as it is.'))];
    },
    team() {
      const d = D(), base = level(d).v, M = MATES.map(m => ({ m, l: level(d, { mate: m.D, matePlay: m.play }), h: harm(d, {}, d, { mate: m.D, matePlay: m.play }) })), P = PLAY.filter(([p]) => p !== 'flowers' || d.flower).map(([p, t]) => ({ p, t, g: gain(d, { play: 'cells' }, d, { play: p }), h: harm(d, { play: 'cells' }, d, { play: p }) })), hi = Math.max(...M.map(x => x.l.v));
      return [top, sc('Which partner fits', '', h('ul', { class: 'lbmate' }, M.sort((a, b) => (b.l.v - b.h.v) - (a.l.v - a.h.v)).map(({ m, l, h: hm }) => h('li', {}, h('button', { type: 'button', 'aria-pressed': String(mate === m), onclick: () => { mate = mate === m ? null : m; draw(); } }, h('span', {}, h('b', {}, m.name), h('small', {}, `${W.r0(l.lo)} to ${W.r0(l.hi)}${W.side(hm) ? `, opponents ${W.signed(hm.v)}` : ''}`)), h('span', { class: 'tr' }, h('i', { style: { width: l.v / hi * 100 + '%' } })), h('b', { class: 'v' }, String(W.r0(l.v))))))), hint('Points together, against two plain robots. Best first, by the lead over the opponents. Tap one to use it on the other pages.')),
        sc('How to play this robot', '', h('ul', { class: 'lbplay' }, P.map(({ p, t, g, h: hm }) => { const net = { v: g.v - hm.v, lo: g.v - hm.v - 1.645 * Math.hypot(g.s, hm.s), hi: g.v - hm.v + 1.645 * Math.hypot(g.s, hm.s) }; return h('li', {}, h('b', {}, t), p === 'cells' ? h('span', {}, 'The others are compared with this.') : h('span', {}, `Own points ${W.signed(g.v)} (${W.range(g)}), opponents ${W.signed(hm.v)} (${W.range(hm)}). ${W.side(net) > 0 ? 'Better for the lead.' : W.side(net) < 0 ? 'Worse for the lead.' : 'For the lead it is too close to call.'}`)); })), !d.flower && hint('FLOWERS are not listed: this robot cannot take POLLEN out of them.'), hint('Defence here means standing in the way of loaded opponents, without contact that costs fouls.'))];
    },
    vs() {
      const L = st.list, d = D(); if (L.length < 2) return [top, sc('Compare two robots', 'wide', h('p', {}, 'You have one robot so far. Make a copy, change what you plan to build, and see both side by side.'), btn('Make a copy', () => { S.add({ ...d, name: 'Plan' }); robot(); again(); }, { cls: 'go' }))];
      if (other == null || other === st.at || !L[other]) other = L.findIndex((_, i) => i !== st.at); const b = L[other], g = gain(d, {}, b, {}), A = level(d), B = level(b), diff = FIELDS.filter(f => d[f.k] !== b[f.k] && !(f.k === 'each' && !d.flower && !b.flower)), val = (f, x) => f.k === 'each' && !x.flower ? '-' : f.yes ? x[f.k] ? 'Yes' : 'No' : f.of ? f.of[x[f.k]] : W.fmt(f.k, x[f.k]);
      return [sc(null, 'wide', h('div', { class: 'two lbpick' }, select('This robot', L.map((x, i) => [i, x.name]), st.at, v => { if (+v === other) other = st.at; st.at = +v; S.save(); robot(); draw(); }), select('Compared with', L.map((x, i) => [i, x.name]).filter(([i]) => i !== st.at), other, v => { other = +v; draw(); })),
        h('div', { class: 'lbduel' }, [[d, A], [b, B]].map(([x, l]) => h('div', {}, h('b', { class: 'big' }, String(W.r0(l.v))), h('span', {}, x.name)))), h('p', { class: 'say' }, W.versus(g, d.name, b.name)), h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['What differs', d.name, b.name].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, diff.length ? diff.map(f => h('tr', {}, h('th', { scope: 'row' }, f.name), h('td', {}, val(f, d)), h('td', {}, val(f, b)))) : h('tr', {}, h('th', { scope: 'row' }, 'Nothing'), h('td', {}, ''), h('td', {}, '')))), hint('Both with the same partner and the same opponents: plain robots with a practised driver.')), check(d, b, g)];
    },
    game() { return [h('p', { class: 'lead' }, 'What the simulations say about this game'), h('p', { class: 'wide' }, `AI drivers played ${DATA.n.toLocaleString('en')} full matches in this simulator, each with four robots drawn by lot. No person drove. With people at the controls some numbers will be different.`), h('div', { class: 'lbcards' }, W.cards(DATA).map(c => h('section', { class: 'lbpanel' }, h('h3', {}, c.title), h('p', { class: 'say' }, c.say), c.kind === 'line' ? lineChart(c.x, c.y) : c.kind === 'bars' ? c.cols ? columns(c) : plainBars(c.rows, c.dec) : gainRows(c.rows), hint(`${c.unit[0].toUpperCase() + c.unit.slice(1)}. From ${c.n.toLocaleString('en')} ${c.of}${c.kind === 'gain' ? '. Thin line: 9 times out of 10 the true average lies in it' : ''}.`)))), about()]; },
  };
  // ---- the same question to the full simulation, on this computer
  function check(a, b, g) {
    const k = encode(a) + encode(b); if (chk?.k === k) return chk.el; chk?.stop?.(); const cores = navigator.hardwareConcurrency || 2, n = 12, workers = Math.max(1, Math.min(6, cores - 2)), out = h('div', { class: 'out', role: 'status' }), box = sc('Check it with full matches', 'wide');
    const me = chk = { k, el: box, stop: null }, idle = () => { me.stop = null; go.hidden = false; end.hidden = true; }, say = (pairs, left) => { const q = sum(pairs), i = h('i', { style: { width: (1 - left / (2 * n)) * 100 + '%' } }); out.replaceChildren(h('div', { class: 'lbprog' }, i), h('p', { class: 'say' }, q ? W.checked(q, a.name, b.name, g) : `${2 * n - left} of ${2 * n} matches played.`)); if (!left) idle(); };
    const go = btn('Play ' + 2 * n + ' matches', () => { go.hidden = true; end.hidden = false; out.replaceChildren(h('p', {}, 'Starting')); const specs = Object.fromEntries(BODIES.map(i => [i, JSON.parse(JSON.stringify(getSpec(i)))]));
      me.stop = run({ A: a, B: b, n, workers, start: { specs, fieldData: app.fieldData, rapier: import.meta.resolve ? import.meta.resolve('rapier') : new URL('../../../vendor/rapier.mjs', import.meta.url).href }, make: () => new Worker(new URL('../../lab/worker.js', import.meta.url), { type: 'module' }), on: say, fail: e => { console.warn('lab', e); idle(); out.replaceChildren(h('p', {}, 'This browser could not play the matches in the background.')); } });
      const gone = setInterval(() => { if (!me.stop) return clearInterval(gone); if (!el.isConnected || chk !== me) { clearInterval(gone); me.stop(); } }, 1000); }, { cls: 'go' }), end = btn('Stop', () => { me.stop?.(); idle(); }, { cls: 'flat' }); end.hidden = true;
    box.append(h('p', {}, 'The numbers above come from a model. Here the real simulation plays both robots, match for match with the same partner, opponents and luck of the start, in the background of this page.'), isPhone() ? hint('This is work for a computer. On a phone it would take too long.') : h('div', { class: 'lbacts' }, go, end), out, hint(`${n} matches with each robot. They can only show differences of about 6 points or more.`)); return box;
  }
  const columns = c => { const m = Math.max(...c.rows.map(r => r[1])) || 1; return h('ul', { class: 'lbcols', style: { '--n': c.rows.length } }, c.rows.map(([t, v], i) => h('li', { title: `${t}: ${v.toFixed(2)}` }, h('i', { style: { height: v / m * 100 + '%' } }), h('span', {}, i % 3 === 0 ? t : '')))); };
  const about = () => h('details', { class: 'lbpanel wide lbabout' }, h('summary', {}, 'How far to trust this'), h('ul', {}, W.trust(DATA).map(t => h('li', {}, t))), h('h4', {}, 'What it does not know'), h('ul', {}, W.LIMITS.map(t => h('li', {}, t))));
  const again = () => { limits(); if (cur === 'robot') head(); else draw(); };
  function draw() {
    const w = wide(); if (w && cur === 'robot') cur = 'up'; const seg = segmented('Show', TABS(), cur, go); bar.replaceChildren(seg); el.dataset.tab = cur; left.hidden = cur === 'game' || !w && cur !== 'robot'; main.hidden = false; head();
    main.className = 'lbmain scroll t-' + cur; main.replaceChildren(...(cur === 'robot' ? [top] : VIEW[cur]().filter(Boolean))); const m = el.contains(document.activeElement); if (!m && cur !== 'robot') seg.querySelector('[aria-checked=true]')?.focus({ preventScroll: true });
  }
  robot(); draw(); el.refresh = () => { if (el.isConnected) draw(); }; await showPage(app, el); if (bad) app.notice(bad === 'full' ? 'There is room for 12 robots. Delete one, then open the link again.' : 'The link to that robot is not complete.'); return el;
}
