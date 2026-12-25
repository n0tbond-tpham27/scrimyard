// The four tabs (Play, Robots, Compete, You) and the match settings sheet.
import { h, btn, icon, segmented, select, toggle } from './dom.js';
import { prefs, save } from './store.js';
import { teamLine, isOurs, OUR_NAME } from './specs.js';
import { creditOf } from './teams.js';
import { startMap } from './startMap.js';
import { NAME, TAGLINE, wordmarkSVG, symbolSVG } from './brand.js';
import { MODULES } from './modules.js';
import { STATIC } from './contact.js';
import { sheet } from './screens.js';
import { isPhone, canFull, isFull, viaHome, toggleFull } from './view.js';
import { allSpecs, getSpec } from '../render/assets.js';
import { LANGS, lang } from './lang.js';

export const NOTE = (STATIC ? 'Open beta, so expect bugs. ' : '') + 'Unofficial fan-made simulator of the 2026-27 FTC game BIOBUZZ. Not affiliated with or endorsed by FIRST.';

const TABS = [['play', 'Play', 'play'], ['garage', 'Robots', 'wrench'], ['compete', 'Compete', 'cup'], ['you', 'You', 'person']];
export const tabs = (app, on) => h('nav', { class: 'tabs', 'aria-label': 'Main' }, TABS.map(([id, name, ic]) => h('button', { type: 'button', 'aria-current': id === on ? 'page' : null, onclick: () => app.go(id) }, icon(ic, 24), h('span', {}, name))));

const LEVEL = { rookie: 'Easy', regional: 'Medium', worlds: 'Hard' }, station = S => `${S.alliance === 'red' ? 'Red' : 'Blue'} ${S.slot}`;
const foes = S => (S.opp1 !== 'none') + (S.opp2 !== 'none');
/** One line that says what Play will start. */
export function summary(S) {
  if (S.mode === 'practice') return `${station(S)}, ${S.practiceBots ? 'other robots on the field' : 'field to yourself'}`;
  const n = foes(S); return `${station(S)}, ${n ? `against ${n === 1 ? 'one' : 'two'} ${{ rookie: 'easy', regional: 'medium', worlds: 'hard' }[S.oppLevel]} robot${n === 1 ? '' : 's'}` : 'no opponents'}${S.partner === 'none' ? ', no partner' : ''}`;
}

/** Phones: full screen, or how to get it on an iPhone. */
function fullButton(app) {
  const b = h('button', { type: 'button', class: 'fullbtn', 'aria-label': 'Full screen', onclick: () => canFull() ? toggleFull() : app.notice('iPhone: tap Share, then Add to Home Screen. Opened from there, the game fills the screen.') }, icon('full', 24));
  b.sync = () => { b.hidden = !isPhone() || !(canFull() || viaHome()); b.setAttribute('aria-pressed', String(isFull())); }; b.sync(); return b;
}
/** English / Tiếng Việt. Each language is written in itself, and never translated. */
function langs(app) {
  const b = LANGS.map(([id, name]) => h('button', { type: 'button', lang: id, translate: 'no', onclick: () => app.language(id) }, name)), e = h('div', { class: 'langs', role: 'group', 'aria-label': 'Language' }, b);
  e.sync = () => b.forEach((x, i) => x.setAttribute('aria-pressed', String(LANGS[i][0] === lang()))); e.sync(); return e;
}
export function home(app) {
  const S = prefs.setup, s = app.mySpec(), line = h('span', {}), name = h('b', {}), team = h('span', {}), play = btn('Play', () => app.launch(), { ic: 'play', cls: 'go big' }), full = fullButton(app), tongue = langs(app);
  const mode = segmented('Mode', [['match', 'Match'], ['practice', 'Practice']], S.mode, v => { S.mode = v; save(); draw(); });
  const draw = () => { mode.set(S.mode); line.textContent = summary(S); play.lastChild.textContent = S.mode === 'match' ? 'Play' : 'Practice'; lesson.classList.toggle('done', prefs.coached); };
  const lesson = h('button', { type: 'button', class: 'lesson', onclick: () => app.lesson() }, icon('wheel', 18), h('b', {}, 'Driving lesson'), h('span', {}, '40 seconds'));
  const friends = h('button', { type: 'button', class: 'lesson friends', onclick: () => app.openModule({ name: 'Play together', load: () => import('./together.js') }) }, icon('link2', 20), h('b', {}, 'Play together'));
  const setRobot = sp => { name.textContent = sp.name; const c = creditOf(sp), l = c.links[0]; team.replaceChildren(!l ? teamLine(sp) : h('a', { href: l[1], target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${c.who}: ${l[0]} (opens a new tab)` }, c.who, icon('link', 16))); };
  const chev = (d, label) => h('button', { type: 'button', class: 'chev', 'aria-label': label, onclick: () => app.stepRobot(d) }, icon(d < 0 ? 'back' : 'next', 26));
  const root = h('main', { class: 'screen pass home' },
    h('header', { class: 'brand' }, h('span', { class: 'mark', html: symbolSVG({ size: 120, variant: 'yard' }) }), h('h1', { html: wordmarkSVG({ height: 40, ball: '#fff', title: NAME }) }), h('p', {}, TAGLINE), full), tongue,
    h('div', { class: 'stagebox' }, h('div', { 'data-stage': '' }), chev(-1, 'Previous robot'), chev(1, 'Next robot')),
    h('div', { class: 'who' }, name, team),
    h('div', { class: 'deck' }, h('div', { class: 'thin' }, lesson, friends), mode,
      h('button', { type: 'button', class: 'sumline', onclick: () => app.openSetup() }, h('span', { class: 'tx' }, line), h('b', {}, 'Change')), play),
    h('p', { class: 'note2' }, NOTE), tabs(app, 'play'));
  root.setRobot = setRobot; root.refresh = () => { draw(); full.sync(); tongue.sync(); }; if (s) setRobot(s); draw(); return root;
}

const rowBtn = (ic, name, line, onclick, status) => { const st = h('em', {}); if (status) st.textContent = status; const b = h('button', { type: 'button', class: 'row', onclick }, h('span', { class: 'hx' }, icon(ic, 26)), h('span', { class: 'tx' }, h('b', {}, name), h('span', {}, line)), st, icon('next', 20)); b.status = t => { st.textContent = t || ''; }; return b; };
/** Is there anything saved under this key? Asked before a part of the game is loaded only for its status. */
const kept = k => { try { return !!localStorage.getItem(k); } catch { return false; } };
const list = (app, tab, not = []) => MODULES.filter(m => m.tab === tab && m.load && !not.includes(m.id)).map(m => { const b = rowBtn(m.ic, m.name, m.line, () => app.openModule(m)); if (['live', 'ranked', 'event'].includes(m.id) || m.id === 'tourney' && kept('biobuzz-drive.tourney.v1')) m.load().then(x => x.status?.()).then(t => b.status(t)).catch(() => {}); return b; });
/** A page of rows. In the lobby of a public server (lobby = {root, header}) it has the lobby's bar on top instead of the tabs. */
const page = (app, lobby, id, title, ...rows) => {
  const kids = [h('header', { class: 'topbar' }, h('h2', {}, title)), h('div', { class: 'rows scroll' }, rows)];
  if (!lobby) return h('main', { class: 'screen opaque tabbed' }, kids, tabs(app, id));
  lobby.root.replaceChildren(lobby.header, ...kids); return lobby.root;
};
export const compete = (app, lobby) => page(app, lobby, 'compete', lobby ? 'More modes' : 'Compete', list(app, 'compete', lobby ? ['live'] : [])); // the lobby itself is Ranked
export const you = (app, lobby) => {
  const settings = rowBtn('gear', 'Settings', 'Controls, graphics, sound', () => app.settings());
  return page(app, lobby, 'you', lobby ? 'Extras' : 'You', list(app, 'you'), !lobby && [rowBtn('wheel', 'Driving lesson', '40 seconds: move, shoot, collect, tip', () => app.lesson()), settings],
    h('div', { class: 'legal2' }, h('p', {}, NOTE), h('p', { class: 'links' }, [['terms', 'Terms'], ['privacy', 'Privacy'], ['credits', 'Credits'], ['owners', 'Robot owners']].map(([id, t]) => h('button', { type: 'button', onclick: () => app.legal(id) }, t)))));
};

/** Match settings as a sheet: robot, side and opponents first; the rest folded away. */
export function setupSheet(app, close) {
  const S = prefs.setup, body = h('div', { class: 'setupbody' }); let more = false;
  const upd = (k, v) => { S[k] = v; save(); draw(); }, specs = allSpecs(), robots = specs.map(s => [s.id, isOurs(s) ? `${s.name} (${OUR_NAME})` : s.name]);
  const draw = () => {
    const match = S.mode === 'match', autos = app.autos, scroller = body.parentElement, keep = scroller?.scrollTop || 0, foe = S.alliance === 'red' ? 'blue' : 'red', bots = match || S.practiceBots;
    const others = !bots ? [] : [[S.partner, S.alliance, 3 - S.slot], [S.opp1, foe, 1], [S.opp2, foe, 2]].filter(o => o[0] !== 'none').map(([id, alliance, slot]) => ({ spec: getSpec(id) || { dims: { l: .45, w: .45 } }, alliance, slot }));
    const map = startMap(app.fieldData, { spec: app.mySpec(), alliance: S.alliance, slot: S.slot, start: S.start, turn: S.turn, others }, p => { S.start = p; save(); });
    const level = (label, k) => segmented(label, Object.entries(LEVEL), S[k], v => upd(k, v)), who = (label, k) => select(label, [['auto', 'Surprise me'], ['none', 'Nobody'], ...robots], S[k], v => upd(k, v));
    const routine = autos.some(a => a.id === S.auto) ? S.auto : 'preloads-leave'; /* what match.js runs when nothing was chosen */ const auto = select('AUTO routine', autos.map(a => [a.id, a.name]), routine, v => upd('auto', v)); auto.input.disabled = S.driveAuto;
    const det = h('details', { class: 'more', ontoggle: () => { more = det.open; } }, h('summary', {}, 'More options'), h('div', { class: 'grp' },
      match && [auto, h('p', { class: 'hint' }, S.driveAuto ? 'You keep the sticks during AUTO. Good for learning, not legal at an event.' : autos.find(a => a.id === routine)?.desc || ''), toggle('Drive AUTO yourself', S.driveAuto, v => upd('driveAuto', v))],
      bots && [h('div', { class: 'two' }, who('Partner', 'partner'), S.partner !== 'none' && level('Partner skill', 'partnerLevel')), foes(S) > 0 && [h('div', { class: 'two' }, who('First opponent', 'opp1'), who('Second opponent', 'opp2')), segmented('Defence on you', [['none', 'None'], ['light', 'One robot'], ['heavy', 'Both']], S.defence, v => upd('defence', v))]],
      segmented('HIVE balance', [['official', 'Official'], ['varied', 'Varied'], ['loose', 'Loose']], S.calibration, v => upd('calibration', v)), h('p', { class: 'hint' }, { official: 'Balanced to pass the official field check.', varied: 'A little different every match, as fields are at real events.' }[S.calibration] || 'Tips about one POLLEN early, and slower. Some event fields feel like this.'))); det.open = more;
    body.replaceChildren(h('div', { class: 'grp' }, !app.lobbyHome && segmented('Mode', [['match', 'Match'], ['practice', 'Practice']], S.mode, v => upd('mode', v)), select('Robot', robots, prefs.robot, v => { prefs.robot = v; save(); app.robotChanged(); draw(); }),
        segmented('Side', [['red1', 'Red 1', 'red'], ['red2', 'Red 2', 'red'], ['blue1', 'Blue 1', 'blue'], ['blue2', 'Blue 2', 'blue']], S.alliance + S.slot, v => { S.alliance = v.slice(0, -1); S.slot = +v.at(-1); S.start = null; S.turn = 0; save(); draw(); }),
        match ? segmented('Opponents', [['none', 'None'], ...Object.entries(LEVEL)], foes(S) ? S.oppLevel : 'none', v => { if (v === 'none') S.opp1 = S.opp2 = 'none'; else { S.oppLevel = v; if (!foes(S)) S.opp1 = S.opp2 = 'auto'; } save(); draw(); })
          : toggle('Other robots on the field', S.practiceBots, v => upd('practiceBots', v)), det),
      h('div', { class: 'mapbox' }, map, h('div', { class: 'maptools' }, h('p', { class: 'hint' }, 'Drag your robot along the shaded wall.'), btn('Turn', () => upd('turn', (S.turn + 1) % 4), { ic: 'turn', cls: 'flat', 'aria-label': 'Turn the robot a quarter' }), btn('Reset', () => { S.start = null; S.turn = 0; save(); draw(); }, { cls: 'flat', 'aria-label': 'Put the robot back at its usual spot' }))));
    title.textContent = match ? 'Match settings' : 'Practice settings'; title.closest('.sheet').setAttribute('aria-label', title.textContent); go.lastChild.textContent = match ? 'Play' : 'Practice'; /* the same words as on the Play tab */
    if (scroller) scroller.scrollTop = keep; app.el?.refresh?.();
  };
  const go = btn('Play', () => { close(); app.launch(); }, { cls: 'go', ic: 'play' }), root = sheet('Match settings', body, [btn('Done', close), go], null, 'low wide'), title = root.querySelector('h2'); draw(); return root;
}
