// Menu, garage, match setup, settings, pause and results. Each function returns an element; navigation goes through `app`.
import { h, btn, icon, segmented, select, toggle, slider } from './dom.js';
import { creditCard, openAdd } from './teams.js';
import { SOON } from './soon.js';
import { prefs, save, KB_DEFAULT, GP_DEFAULT, PAD_DEFAULT, ACTIONS, isTouch } from './store.js';
import { keyName } from './input.js';
import { showClock } from './clock.js';
import { redCard, RED_TEXT } from './stats.js';
import { refuse, bound } from './saved.js';
import { padTab } from './pad/panel.js';
import { ratings, numbers, plainKey, plainNotes, facts, teamLine, provenance, isOurs, OUR_NAME } from './specs.js';
import { tabs } from './home.js';
import { mountMark, line, VOICE } from './brand.js';
import { allSpecs, getSpec, withVariant } from '../render/assets.js';

const bar = (title, back, ...extra) => h('header', { class: 'topbar' }, back && btn('Back', back, { ic: 'back', cls: 'flat' }), h('h2', {}, title), h('span', { class: 'sp' }), ...extra);

const comb = v => h('span', { class: 'ten', 'aria-hidden': 'true' }, [...Array(10)].map((_, i) => h('i', { class: i < Math.round(v * 10) ? 'on' : '' })));
export function garage(app) {
  const wall = h('div', { class: 'wall scroll', role: 'group', 'aria-label': 'Robots' }), panel = h('section', { class: 'spec scroll', 'aria-live': 'polite' }), meter = h('div', { class: 'meter' }, h('i'));
  const show = base => {
    const s = withVariant(base, prefs.variant[base.id]); prefs.robot = s.id; save(); for (const c of wall.children) c.setAttribute('aria-pressed', c.dataset.id === s.id);
    const prov = provenance(s), est = prov.get('Estimated') || [], items = [...prov].filter(([k]) => k !== 'Estimated'), plain = s.variants?.find(v => !v.patch || !Object.keys(v.patch).length);
    panel.replaceChildren(...[h('div', {}, h('h3', {}, s.name)), creditCard(s), meter,
      (s.simplifiedBody || s.placeholderBody) && h('p', { class: 'note' }, 'Simplified body. Drive, ball path and launcher are the real numbers.'), s.reconstructed && h('p', { class: 'note' }, 'Rebuilt from the published build guide.'),
      h('dl', { class: 'bars' }, ratings(s).map(([k, v, t]) => h('div', {}, h('dt', {}, k), h('dd', {}, comb(v), t)))),
      s.measured && h('dl', { class: 'nums' }, numbers(s).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))), s.measured && h('p', { class: 'hint' }, 'Measured in this simulator with a full battery. Range is from the middle of the HIVE.'),
      s.blurb && h('p', { class: 'blurb' }, s.blurb), h('p', { class: 'facts' }, facts(s).join(', ')),
      s.variants?.length && segmented('Version', [...(plain ? [] : [['', 'Standard']]), ...s.variants.map(v => [v.id, v.name])], prefs.variant[s.id] || (plain?.id ?? ''), v => { prefs.variant[s.id] = v; save(); show(base); }),
      h('details', { class: 'prov' }, h('summary', {}, 'Where these numbers come from'), h('div', { class: 'in scroll' }, h('ul', {}, items.map(([k, v]) => h('li', {}, h('b', {}, k + ': '), v.map(x => plainKey(x[0])).join(', '))), est.map(([k, why]) => h('li', {}, h('b', {}, `Estimated, ${plainKey(k)}: `), why)), plainNotes(s).map(n => h('li', {}, n)))))].filter(Boolean));
    meter.hidden = false; const i = meter.firstChild; i.style.width = '4%'; app.showRobot(s, p => { i.style.width = p * 100 + '%'; if (p >= 1) meter.hidden = true; }).then(() => { if (prefs.robot === s.id) meter.hidden = true; }); app.layout();
  };
  const fill = v => { prefs.garageFilter = v; save(); wall.replaceChildren(...allSpecs().filter(s => v === 'all' || (s.category === 'team') === (v === 'team')).map(s => {
    const img = h('img', { alt: '', src: `./assets/ui/${s.id}.jpg`, onerror: () => { if (img.dataset.f) return img.replaceWith(h('span', { class: 'noimg' }, icon('wrench', 34))); img.dataset.f = 1; img.src = `./assets/robots/${s.id}.jpg`; } });
    return h('button', { type: 'button', class: 'bot', 'data-id': s.id, 'aria-pressed': String(s.id === prefs.robot), onclick: () => { show(s); panel.scrollTop = 0; } }, h('span', { class: 'pic' }, img), h('b', {}, s.name), isOurs(s) && h('em', {}, OUR_NAME)); }), ...SOON.filter(([, c]) => v === 'all' || c === v).map(([n]) => h('div', { class: 'bot soon', role: 'img', 'aria-label': 'Another robot, coming soon', onclick: () => app.notice('This robot is not in the game yet.') }, h('span', { class: 'pic' }, h('img', { alt: '', src: `./assets/ui/soon-${n}.jpg` })), h('b', {}, 'Soon'))), h('button', { type: 'button', class: 'bot addbot', onclick: () => openAdd(app, () => app.go('garage')) }, h('span', { class: 'pic' }, h('span', { class: 'noimg' }, '+')), h('b', {}, 'Add your robot'))); };
  const root = h('main', { class: 'screen pass garage' }, bar('Garage', null, btn('Drive it', () => app.drive(), { cls: 'go', ic: 'play' })), h('div', { class: 'rail' }, segmented('Show', [['all', 'All'], ['team', 'Teams'], ['starter', 'Starter bots']], prefs.garageFilter, fill), wall), h('div', { 'data-stage': '', class: 'stage' }), panel, tabs(app, 'garage')); fill(prefs.garageFilter); root.select = id => { const s = getSpec(id); if (s) show(s); wall.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); };
  const s = getSpec(prefs.robot) || allSpecs()[0]; if (s) root.addEventListener('scroll', () => app.layout(), { passive: true }); /* upright phones scroll the whole page, the robot goes along */ queueMicrotask(() => { show(s); wall.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }); return root;
}

export const sheet = (title, body, foot, close, cls = '') => {
  const s = h('div', { class: 'sheet ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', {}, h('h2', {}, title), close && btn('Close', close, { cls: 'flat' })), h('div', { class: 'body scroll' }, body), foot && h('footer', {}, foot));
  const v = h('div', { class: 'veil' }, s); v.addEventListener('keydown', e => { if (e.key !== 'Tab') return; const f = [...s.querySelectorAll('button,select,input,a,summary')].filter(x => !x.disabled && x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } });
  queueMicrotask(() => (s.querySelector('.go') || s.querySelector('button'))?.focus({ preventScroll: true })); return v;
};
export function settings(app, close, tab = isTouch() ? 'touch' : 'keys') {
  const body = h('div', { class: 'grp tabbed1' }), S = prefs, ch = (f) => v => { f(v); save(); app.applyPrefs(); };
  const restore = () => btn('Restore default controls', () => { S.kb = structuredClone(KB_DEFAULT); S.gp = structuredClone(GP_DEFAULT); S.pad = { ...structuredClone(PAD_DEFAULT), maps: S.pad.maps, zero: S.pad.zero }; save(); draw(); }, { cls: 'flat' });
  const bindRow = a => {
    const b = h('button', { type: 'button', 'data-id': 'kb:' + a, onclick: () => { b.classList.add('wait'); b.textContent = 'Press a key';
      app.input.capture = { kind: 'kb', refuse: (c, key) => { const why = refuse(S.kb, a, c, key); if (why) app.notice(why); return !!why; }, done: c => { if (c !== 'Escape' || a === 'pause') Object.assign(S.kb, bound(S.kb, a, c)); save(); draw(); } }; } }, (S.kb[a] || []).map(keyName).join(' or ') || 'None'); return h('div', { class: 'bind' }, h('span', {}, ACTIONS[a]), b);
  };
  const draw = () => { app.input.capture = null; body.replaceChildren(
    segmented('Show', isTouch() ? [['touch', 'Touch'], ['game', 'Game'], ['pad', 'Controller'], ['keys', 'Keyboard']] : [['game', 'Game'], ['keys', 'Keyboard'], ['pad', 'Controller'], ['touch', 'Touch']], tab, v => { tab = v; draw(); }),
    ...(tab === 'game' ? [
      segmented('Drive direction', [['field', 'Field centric'], ['robot', 'Robot centric']], S.view.centric, ch(v => S.view.centric = v)), h('p', { class: 'hint' }, 'Field centric: pushing the stick up always drives away from your driver station.'),
      segmented('Where you stand', [['auto', 'By station'], ['audience', 'Audience end'], ['middle', 'Middle'], ['far', 'Far end']], S.view.seat, ch(v => S.view.seat = v)),
      segmented('Graphics', [['auto', 'Automatic'], ['low', 'Fast'], ['high', 'Best']], S.quality, ch(v => S.quality = v)),
      segmented('Frame rate limit', app.mobile ? [[30, '30, saves battery'], [60, '60'], [0, 'None']] : [[30, '30'], [60, '60'], [120, '120'], [0, 'None']], app.mobile && S.fpsCap === 120 ? 0 : S.fpsCap, ch(v => S.fpsCap = +v)), segmented('Physics beside the picture', [['auto', 'Automatic'], ['on', 'On'], ['off', 'Off']], S.aside, ch(v => S.aside = v)), h('p', { class: 'hint' }, 'On: smoother on slow devices, but what you press shows one frame later. Counts from the next match on.'), toggle('Show frame rate and physics time', S.view.fps, ch(v => S.view.fps = v)), toggle('Chance to win when you watch', S.view.odds, ch(v => S.view.odds = v), 'A small bar under the score, only in matches in which you do not drive.'),
      slider('Turn speed', .3, 1, .05, S.turnRate, ch(v => S.turnRate = v), v => Math.round(v * 100) + '%'), slider('Field of view', 45, 85, 1, S.view.fov, ch(v => S.view.fov = v), v => v + '°'),
      slider('Sound volume', 0, 1, .05, S.audio.volume, ch(v => S.audio.volume = v), v => Math.round(v * 100) + '%'), toggle('Mute', S.audio.mute, ch(v => S.audio.mute = v)), toggle('Background music', S.audio.music, ch(v => S.audio.music = v)), slider('Music volume', 0, 1, .05, S.audio.musicVolume, ch(v => S.audio.musicVolume = v), v => Math.round(v * 100) + '%'), toggle('Show the shot preview', S.view.path, ch(v => S.view.path = v)), toggle('Stop the intake at 4 balls', S.stopFull, ch(v => { S.stopFull = v; if (!v) S.allButtons = true; }), 'For the intake that is switched on. Holding the intake button keeps it running, and a fifth ball it grabs is a penalty.'), toggle('FLOWER assist', S.flowerAssist, ch(v => S.flowerAssist = v), 'Hold the FLOWER button near a FLOWER: the robot lines up, drives in and takes the POLLEN by itself. The sticks still work. Off: the button only moves the arm.'),
      h('label', { class: 'field' }, h('span', { class: 'lab' }, 'Team number on your robot'), h('input', { type: 'text', value: S.number, inputmode: 'numeric', maxlength: '5', placeholder: 'Use the robot’s own', oninput: e => { S.number = e.target.value.replace(/\D/g, ''); e.target.value = S.number; save(); } }))]
      : tab === 'keys' ? [h('p', { class: 'hint' }, 'Select a binding, then press the new key.' + (app.input.guarded ? ' This browser hides Shift, Ctrl and Alt from pages, so those keys do nothing here.' : '')), h('div', { class: 'binds' }, Object.keys(KB_DEFAULT).map(bindRow)), restore()]
        : tab === 'pad' ? padTab(app, draw)
          : [h('p', { class: 'hint' }, 'Left thumb drives, right thumb turns; the sticks appear where you touch. Tap Shoot to fire the whole load, hold it to keep firing. Drag it to aim by hand and let go to fire; drag back to the middle to cancel.'), segmented('Screen', [['landscape', 'Always sideways'], ['auto', 'Follow the phone']], S.screen, ch(v => { S.screen = v; app.resize(); })), toggle('Full screen when you play', S.autoFull, ch(v => S.autoFull = v)), toggle('Robot turns to where it drives', S.autoFace, ch(v => S.autoFace = v), 'Push the stick gently to slide without turning.'),
            app.session?.touch ? btn('Move the buttons', () => app.editPad(), { ic: 'draft' }) : h('p', { class: 'hint' }, 'To move the buttons, open these settings from the pause screen.'), toggle('Show Intake and Aim buttons', S.allButtons, ch(v => S.allButtons = v), 'For driving by hand. Starts with the next match.'), slider('Stick size', .8, 1.3, .05, S.stickSize, ch(v => S.stickSize = v), v => Math.round(v * 100) + '%'), toggle('Swap the sticks', S.swapSticks, ch(v => S.swapSticks = v)), toggle('Vibrate on hits and tips', S.rumble, ch(v => S.rumble = v))]));
    };
  draw();
  return sheet('Settings', body, [btn('Done', close, { cls: 'go' })], null);
}
export function pause(app, { practice, cfg = null }) {
  const net = cfg?.online;
  return sheet(net ? 'Match still running' : 'Paused', [btn(net ? 'Back to driving' : 'Resume', () => app.resume(), { cls: 'go', ic: 'play' }), btn('Next camera', () => app.nextCamera(), { ic: 'camera' }), ...(cfg?.more?.(app) || []) /* buttons of the mode */, btn(app.session?.bare ? 'Show the display' : 'Hide the display', () => { app.resume(); app.hideHud(); }, { ic: 'full' }), app.input.device === 'gamepad' && app.hudButtons().length > 0 && btn('On-screen buttons', () => app.walkHud(), { ic: 'pad' }), practice && btn('Reset the field', () => { app.resetField(); app.resume(); }, { ic: 'reset' }), !cfg?.watch && !net && !cfg?.noRestart && btn(practice ? 'Start over' : 'Restart match', () => practice && !cfg ? app.drive() : app.play(cfg), { ic: 'play' }), btn('Settings and controls', () => app.settings(), { ic: 'gear' }), isTouch() && h('div', { class: 'three' }, toggle('Minimap', prefs.view.map, () => app.session?.flip('map')), toggle('Telemetry', prefs.view.telemetry, () => app.session?.flip('telemetry')), toggle('Sound', !prefs.audio.mute, () => app.mute())), document.fullscreenEnabled && btn('Full screen', () => app.fullscreen(), { ic: 'full' }), btn(cfg?.leaveLabel || (net ? 'Leave the match' : 'Leave the field'), () => cfg?.onLeave ? cfg.onLeave() : app.go('menu'), { cls: 'flat' })], null, null, 'small');
}

export function results(app, sim, stats, me) {
  const sc = sim.match.score, R = sc.red, B = sc.blue, mine = me.alliance, win = R.total === B.total ? null : R.total > B.total ? 'red' : 'blue';
  const row = (label, f) => h('tr', { class: f(R) || f(B) ? '' : 'zero' }, h('th', { scope: 'row' }, label), h('td', {}, String(f(R))), h('td', {}, String(f(B)))), sec = t => h('tr', { class: 'sec' }, h('th', { scope: 'col' }, t), h('td', {}, 'Red'), h('td', {}, 'Blue'));
  const rp = (label, k) => h('tr', {}, h('th', { scope: 'row' }, label), ...['red', 'blue'].map(a => { const v = sc[a].rp[k], n = k === 'win' ? v : v ? 1 : 0; return h('td', {}, h('span', { class: `rp ${a}${n ? ' on' : ''}` }, String(n))); }));
  const fouls = sim.match.log.filter(l => l.type === 'foul' || l.type === 'card'), clock = l => `${l.phase === 'auto' || l.phase === 'transition' ? 'AUTO' : 'TELEOP'} ${l.phase === 'transition' ? '2:00' : showClock(l.phase, l.clock || 0)}`, out = !app.session?.cfg?.watch && redCard(sim, me), who = f => { const r = sim.robots[f.robot]; return r ? `${r.alliance === 'red' ? 'Red' : 'Blue'} ${r.slot}` : f.alliance === 'red' ? 'Red' : 'Blue'; };
  const bot = h('span', { class: 'chomp' }), won = win === mine && !out, mk = mountMark(bot, { size: 90, variant: 'dark' }), gap = Math.abs(R.total - B.total); setTimeout(() => mk.play(!win ? 'chomp' : won ? 'win' : 'loss', win ? undefined : 1400).catch?.(() => {}), 350); if (!win) setTimeout(() => mk.stop(), 3200);
  const say = ['server', 'no-show'].includes(app.session?.aborted) ? '' : line(!win ? VOICE.tie : won ? VOICE.win : gap > 80 ? VOICE.lossBig : VOICE.loss).replace(/^You win\. /, '').replace(/^A tie\. /, '');
  return h('main', { class: 'screen results dark' }, h('div', { class: 'res' },
    h('div', { class: 'final' }, h('div', { class: 'r' }, h('b', {}, String(R.total)), h('span', {}, 'Red', mine === 'red' && ' (you)')), h('div', { class: 'v' }, bot, h('strong', {}, ['server', 'no-show'].includes(app.session?.aborted) ? 'Stopped' : out ? 'RED CARD' : win ? (won ? 'You win' : 'You lose') : 'Tie')), h('div', { class: 'b' }, h('b', {}, String(B.total)), h('span', {}, 'Blue', mine === 'blue' && ' (you)'))),
    out ? h('p', { class: 'say dq' }, RED_TEXT) : h('p', { class: 'say' }, say),
    h('div', { class: 'cols scroll' },
      h('div', { class: 'drivers' }, stats.cards().map(c => h('section', { class: `drv ${c.alliance}${c.me ? ' me' : ''}` }, h('header', {}, h('b', {}, c.me ? `You, ${c.station}` : c.station), h('span', {}, c.name)), h('dl', {}, c.rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))))))),
      h('table', { class: 'tbl' }, h('tbody', {}, sec('AUTO'), row('LEAVE', s => s.auto.leave), row('PARK', s => s.auto.park), row('HIVE TIPS', s => s.auto.tip), sec('TELEOP'), row('HIVE TIPS', s => s.tele.tip), row('Left in the CELL', s => s.tele.cell), row('FLOWER bottom NECTAR', s => s.tele.flowerBottom), row('FLOWERS owned', s => s.tele.flower), row('GARDEN', s => s.tele.garden), row('PARK', s => s.tele.park), row('From fouls', s => s.foulsFor),
        h('tr', { class: 'tot' }, h('th', { scope: 'row' }, 'Total'), h('td', {}, String(R.total)), h('td', {}, String(B.total))), sec('Ranking points'), rp('SWARM (16 LEAVE and PARK points)', 'swarm'), rp('POLLINATOR 1 (4 tips)', 'p1'), rp('POLLINATOR 2 (7 tips)', 'p2'), rp('Win or tie', 'win'), h('tr', { class: 'tot' }, h('th', { scope: 'row' }, 'Total'), h('td', {}, String(R.rp.total)), h('td', {}, String(B.rp.total))), out && ['red', 'blue'].includes(mine) && h('tr', { class: 'tot dq' }, h('th', { scope: 'row' }, 'Your team, RED CARD'), h('td', {}, mine === 'red' ? '0' : ''), h('td', {}, mine === 'blue' ? '0' : '')))),
      h('div', { class: 'foullog' }, h('h3', {}, 'Fouls'), fouls.length ? h('ul', { class: 'log' }, fouls.map(f => h('li', {}, h('time', {}, clock(f)), h('span', {}, `${who(f)}: ${f.text || ''} (${f.rule || ''}${f.type === 'card' ? `, ${f.color} card` : f.points ? `, ${f.points} points` : ''})`)))) : h('p', { class: 'hint' }, 'None. Clean match.'))),
    app.session?.aborted && h('p', { class: 'note' }, { 'host-left': 'The host left, so this score is not final.', 'host-silent': 'The host stopped answering, so this score is not final.', ended: 'The host ended the match early.', connection: 'The connection dropped, so this score is not final.', left: 'You left before the end.', 'no-show': 'A driver did not show up, so this match does not count.', server: 'The server had a problem and stopped this match. It does not count.' }[app.session.aborted] || 'The match ended early.'),
    app.session?.online ? h('div', { class: 'bar' }, btn('Menu', () => app.go('menu'), { cls: 'flat' }), btn('Back to the room', () => app.toRoom(), { cls: 'go', ic: 'link2' }))
      : h('div', { class: 'bar' }, btn('Menu', () => app.go('menu'), { cls: 'flat' }), btn('Change settings', () => app.go('setup')), btn('Rematch', () => app.play(), { cls: 'go', ic: 'reset' }))));
}
