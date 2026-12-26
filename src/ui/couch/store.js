// What the page "On this device" remembers: the last choices, the two key sets, best times of the races. Everything read is checked.
import { GAMES } from '../../couch/games.js';
import { SEATS } from '../../couch/crew.js';
import { SHOWN } from './keys.js';
export const KEY = 'biobuzz-drive.together.v1', BOTS = ['none', 'rookie', 'regional', 'worlds'];
const list = (v, ok) => Array.isArray(v) ? v.slice(0, 4).map(x => ok(x) ? x : null) : [], isO = v => v && typeof v === 'object' && !Array.isArray(v);
export function check(v) {
  v = isO(v) ? v : {}; const keys = {}, best = {}; for (const h of ['left', 'right']) { keys[h] = {}; for (const a of SHOWN) if (typeof v.keys?.[h]?.[a] === 'string') keys[h][a] = v.keys[h][a].slice(0, 32); } // keys.js checks the codes
  if (isO(v.best)) for (const k of Object.keys(v.best).slice(0, 40)) { const b = v.best[k]; if (/^(tips|flowers):[1-4]$/.test(k) && isO(b) && b.t > 0 && b.t < 1000) best[k] = { t: +b.t, at: +b.at || 0 }; }
  return { game: Object.hasOwn(GAMES, v.game) ? v.game : 'match', split: v.split === true, bots: BOTS.includes(v.bots) ? v.bots : 'rookie', intake: v.intake === 'drive' ? 'drive' : 'score', robots: list(v.robots, x => typeof x === 'string' && x.length < 49), seats: list(v.seats, x => SEATS.includes(x)), autos: list(v.autos, x => typeof x === 'string' && /^[\w-]{1,32}$/.test(x)), numbers: list(v.numbers, x => typeof x === 'string' && /^\d{0,5}$/.test(x)), keys, best };
}
let mem = null;
export function load() { if (mem) return mem; let v = null; try { v = JSON.parse(localStorage.getItem(KEY)); } catch {} return mem = check(v); }
export function store(more = {}) { Object.assign(load(), more); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} return mem; }
/** A finished run against the clock. Returns the best before it, and whether this one is better. */
export function best(game, crews, t) { const m = load(), k = `${game}:${crews}`, was = m.best[k]?.t || null, better = !was || t < was; if (better) { m.best[k] = { t, at: Date.now() }; store(); } return { was, better }; }
