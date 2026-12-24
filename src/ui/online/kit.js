// Pieces of the screens for ranked against people: rank card, faces, driver card, countries, the comb that shows who searches.
import { h, btn, icon } from '../dom.js';
import { emblem } from './emblem.js';
import { rankName, rewardsFor } from '../../ranked/points.js';
import { sheet, robotPic, robotName } from '../modes/common.js';
import { sure } from './common.js';
import { locale } from '../lang.js';
export { emblem, rankName, sheet, robotPic, robotName };

export const REGION = { am: 'Americas', eu: 'Europe', as: 'Asia', oc: 'Oceania', af: 'Africa' };
const CC = 'AE AR AT AU AZ BA BD BE BG BH BO BR BY CA CH CL CN CO CR CY CZ DE DK DO DZ EC EE EG ES ET FI FR GB GE GH GR GT HK HN HR HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KR KW KZ LA LB LK LT LU LV LY MA MD MK MM MN MO MT MX MY NG NI NL NO NP NZ OM PA PE PH PK PL PR PS PT PY QA RO RS RU SA SE SG SI SK SN SV SY TH TN TR TW TZ UA UG US UY UZ VE VN YE ZA ZM ZW'.split(' ');
let names; export const countryName = c => { try { names ||= new Intl.DisplayNames([locale() || 'en'], { type: 'region' }); return names.of(c); } catch { return c; } };
export const countries = () => CC.map(c => [c, countryName(c)]).sort((a, b) => a[1] < b[1] ? -1 : 1);
export const place = x => x.country ? countryName(x.country) : x.region ? REGION[x.region] : '';
export const plus = n => n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0', mmss = s => `${s / 60 | 0}:${String(Math.floor(s % 60)).padStart(2, '0')}`, when = t => new Date(t).toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }), day = t => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
/** about: '40 s', '3 min' */
export const about = s => s < 55 ? `${Math.max(5, Math.round(s / 5) * 5)} s` : `${Math.round(s / 60)} min`;
export const badge = (k, size = 64) => h('span', { class: 'ro-em', html: emblem(k, size) });
export const form = f => f ? h('span', { class: 'ro-form', role: 'img', 'aria-label': 'Last matches, newest first: ' + [...f].map(c => ({ W: 'won', L: 'lost', T: 'tie' }[c])).join(', ') }, [...f].map(c => h('i', { class: c.toLowerCase() }, c))) : null;

/** Your rank with the way to the next one. L = a ladder from the server ({k, games, wins, losses, ties, rank}) */
export function rankCard(L, size = 96) {
  const k = L.k, p = k.placed; return h('div', { class: 'ro-rank' }, badge(k, size), h('div', {}, h('b', { class: 'ro-name' }, p ? rankName(k) : `Placement ${k.done + 1} of ${k.done + k.left}`),
    p ? h('span', {}, h('strong', {}, String(k.need ? k.in : k.in)), k.need ? ' of 100 points' : ' points above the start of Royal') : h('span', {}, 'Five matches, then you get your rank.'),
    h('div', { class: 'ro-bar', role: 'img', 'aria-label': p ? 'Way to the next division' : 'Placement matches played' }, h('i', { style: { width: `${p ? k.need ? k.in : 100 : 20 * k.done}%` } })),
    h('small', {}, [L.games ? `${L.wins} won, ${L.losses} lost${L.ties ? `, ${L.ties} tied` : ''}` : 'No ranked match yet', L.rank && `number ${L.rank}`, p && L.shield ? 'shield on' : null].filter(Boolean).join(', '))));
}
/** The comb: you, the others who search, and the empty cells that are still missing for a match. */
export const comb = (others, need) => { const n = Math.min(12, Math.max(need, others) + 1); return h('div', { class: 'ro-comb', 'aria-hidden': 'true' }, [...Array(n)].map((_, i) => h('i', { class: i === 0 ? 'me' : i <= others ? 'on' : '' }))); };

/** Card of one driver, with report and block. Opens a sheet at once and fills it when the server answers. */
export function driverCard(S, id) {
  const box = h('div', { class: 'ro-card' }, h('p', { class: 'hint' }, 'Loading')); let off = S.on('who', d => {
    if (d.p !== id) return; const L = ['r1', 'r2'].map(l => h('div', {}, h('h4', {}, l === 'r1' ? '1v1' : '2v2'), rankCard(d.ladders[l], 60))), facts = [d.team && `FTC ${d.team}`, place(d), d.robot && `mostly drives ${robotName(d.robot)}`, d.best && `best rank ever: ${rankName(d.best)}`, `here since ${new Date(d.since).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}`].filter(Boolean);
    const say = h('p', { class: 'hint', role: 'status' }), why = [['name', 'The name'], ['chat', 'Phrases, spam'], ['unfair', 'Cheating'], ['left', 'Leaves on purpose']];
    box.replaceChildren(...[h('h3', {}, d.name, h('small', {}, ` #${d.tag}`)), h('p', {}, facts.join(', ') + '.'), d.form && h('p', { class: 'ro-line' }, 'Last ranked matches ', form(d.form)), h('div', { class: 'ro-two' }, L), !d.me && d.against.w + d.against.l > 0 && h('p', {}, `You against ${d.name}: ${d.against.w} won, ${d.against.l} lost.`),
      ...(d.me ? [] : [h('div', { class: 'on-row' }, sure(d.blocked ? 'Free again' : 'Block', d.blocked ? 'Really free?' : 'Really block?', () => { S.block(id, !d.blocked); say.textContent = d.blocked ? 'Not blocked any more.' : 'Blocked: no phrases from this driver, and never on your side.'; }, { cls: 'flat' })), h('details', { class: 'more' }, h('summary', {}, 'Report'), h('p', { class: 'hint' }, 'What is wrong? A person reads it later. If it is urgent, tell an adult you trust.'), h('div', { class: 'on-row' }, why.map(([w, t]) => btn(t, () => { S.report(id, w); say.textContent = 'Sent. Thank you.'; }, { cls: 'flat' })))), say])].filter(Boolean));
  });
  const done = sheet('Driver', box, null, () => { off?.(); off = null; }); S.send('who', { p: id }) || (box.firstChild.textContent = 'No connection right now.'); return done;
}
/** A name that opens the card. */
export const driver = (S, p, name, more = {}) => p ? h('button', { type: 'button', class: 'ro-who', onclick: () => driverCard(S, p), ...more }, name) : h('span', {}, name);
/** Looks that a rank has opened go into the workshop; returns the names of new ones. */
export async function gifts(best) { if (best == null) return []; try { const { grant } = await import('../../progress/looks.js'); return grant(rewardsFor(best)); } catch (e) { console.warn('looks', e); return []; } }
