// A bug report as text: BR1.<deflated JSON, base64url>.<checksum>. The film of the match is inside as its own text (SV1). Read by the page, the server and `npm run admin -- bugs`.
// Everything that comes in is checked and copied field by field: a report is a stranger's text.
import { print, to64, from64, pipe } from '../ranked/replay.js';
import { decode as readFilm } from '../replay/code.js';

export const WHAT = [['stuck', 'Robot stuck'], ['through', 'A ball went through something'], ['score', 'Wrong score or foul'], ['controls', 'Controls'], ['picture', 'Picture'], ['online', 'Online or lag'], ['other', 'Other']];
export const MAX_TEXT = 500000 /* characters of a report */, MAX_BYTES = 1 << 20 /* unpacked */, NOTE = 300, MARKS = 20;
export const ISSUE_MAX = 65536, ISSUE_ROOM = 1500; // what GitHub takes in one issue, and what the rest of the form needs of it

const txt = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n) : '';
const num = (v, max = 1e9) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max ? v : null;
/** Addresses, mail addresses and the query of a link say who or where somebody is: they are left out of error texts. */
export const scrub = s => txt(s, 300).replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '[address]').replace(/\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\b/gi, '[address]').replace(/[^\s@()]+@[\w-]+(\.[\w-]+)+/g, '[mail]').replace(/([a-z]+:\/\/)[^/\s)]+/gi, '$1').replace(/[?#][^\s:)]*/g, '');

/** The report, only what we know and only in the form we know. Throws when it is not a report. */
export function clean(o) {
  if (!o || typeof o !== 'object' || o.v !== 1) throw new Error('version');
  const list = (v, n) => Array.isArray(v) ? v.slice(0, n) : [];
  const r = {
    v: 1, at: num(o.at, 1e14) ?? 0, what: WHAT.some(w => w[0] === o.what) ? o.what : 'other', note: txt(o.note, NOTE),
    marks: list(o.marks, MARKS).map(t => num(t, 1e5)).filter(t => t !== null).map(t => Math.max(0, Math.round(t * 10) / 10)).sort((a, b) => a - b),
    mode: txt(o.mode, 40), alliance: txt(o.alliance, 8), seed: num(o.seed, 1e12), me: num(o.me, 8),
    robots: list(o.robots, 8).map(x => ({ id: txt(x?.id, 48), variant: txt(x?.variant, 48), a: x?.a ? 1 : 0, slot: x?.slot === 2 ? 2 : 1, by: txt(x?.by, 12) })),
    sim: txt(o.sim, 64), build: txt(o.build, 64), screen: txt(o.screen, 40), browser: txt(o.browser, 300), lang: txt(o.lang, 16), quality: txt(o.quality, 24), physics: o.physics === 'worker' ? 'worker' : o.physics === 'main' ? 'main' : '',
    ping: num(o.ping, 1e6), fps: num(o.fps, 1e4), errors: list(o.errors, 10).map(scrub).filter(Boolean),
    match: typeof o.match === 'string' && /^[\w-]{6,40}$/.test(o.match) ? o.match : '',
    inputs: typeof o.inputs === 'string' && /^S[RB]1\.[\w.-]{1,200000}$/.test(o.inputs) ? o.inputs : '',
    film: typeof o.film === 'string' && /^SV1\.[\w.-]+$/.test(o.film) ? o.film : '',
  };
  return r;
}
export async function pack(report) {
  const s = to64(await pipe(new TextEncoder().encode(JSON.stringify(clean(report))), new CompressionStream('deflate-raw'), MAX_BYTES)), out = `BR1.${s}.${print(s)}.`;
  if (out.length > MAX_TEXT) throw new Error('This report is too long.');
  return out;
}
/** text -> {report, film (null without one)}. Text around it (a whole GitHub issue) does not matter. */
export async function unpack(text) {
  text = String(text); if (text.length > MAX_TEXT * 1.2) throw new Error('This report is too long.');
  const m = /BR(\d+)\.([\w-]+)(?:\.(\w+)\.)?/.exec(text.replace(/\s+/g, ''));
  if (!m) throw new Error('No bug report found in this text.');
  if (m[1] !== '1') throw new Error('This bug report comes from another version of the game.');
  if (print(m[2]) !== m[3]) throw new Error('The report is damaged: a part is missing or changed.');
  let report, film = null;
  try { report = clean(JSON.parse(new TextDecoder().decode(await pipe(from64(m[2]), new DecompressionStream('deflate-raw'), MAX_BYTES)))); if (report.film) film = await readFilm(report.film); }
  catch { throw new Error('The report is damaged and cannot be read.'); }
  return { report, film };
}
/** How a report goes into a GitHub issue: 'paste' into the box, or saved as a file and attached. */
export const issueWay = text => text.length <= ISSUE_MAX - ISSUE_ROOM ? 'paste' : 'attach';
export function issueLink(repo, report, way) {
  const q = new URLSearchParams({ template: 'bug-report.yml', what: WHAT.find(w => w[0] === report.what)[1], when: report.marks.length ? `${report.marks.map(clockOf).join(', ')} after the start` : 'no moment marked', note: report.note });
  if (way === 'attach') q.set('report', 'The report is too long for this box. Drag the saved file into this box.');
  return `https://github.com/${repo}/issues/new?${q}`;
}
/** Seconds from the start of the film as m:ss. */
export const clockOf = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
