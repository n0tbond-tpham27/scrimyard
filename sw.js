// Keeps a copy of the game on the device, so that the next visit starts at once, also without a connection. It holds whole versions, never a mixture:
// - index.html is always asked for first. It lists every file of its version with a check sum (<script id="files">). A version counts only when all its files are here and their sums are right.
// - A new version is started when it is complete within a moment. Otherwise the last complete one starts, and the new one is ready next time.
// - Kept are only files whose address or check sum names their content. They lie here under their sum, so an update downloads only what has changed.
// - It removes itself and its copies when index.html says so (data-keep="off"), when index.html has no list any more, and when the game did not start three times in a row.
// This file knows no version and hardly ever changes. Made by src/stamp.py from src/worker/sw.js, tested by src/front/update.mjs.
const FORM = '1', NAME = 'scrimyard-', FILES = NAME + 'files-' + FORM, STATE = NAME + 'state-' + FORM, HOME = new URL('./', self.registration.scope), ROOT = HOME.pathname;
const QUICK = 1200, /* ms index.html may take before the kept version starts */ PATIENT = 3000, /* the same, when a new version is on its way */
  STEADY = 15 * 60e3, /* so long an older index.html is not believed: servers disagree for up to 10 minutes after an update */ TIRED = 60 * 60e3, /* after that a new version that never gets complete is started straight from the server */ DAY = 24 * 60 * 60e3;
const late = (ms, v) => new Promise(r => setTimeout(r, ms, v)), hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');

// ---- what is here: { good: [version, ...], seen: { v, at }, tries, checked }, newest first, two at most. A version is the list of index.html plus the page itself and `since`.
let mem = null, line = Promise.resolve();
const state = () => mem ||= (async () => { try { const r = await (await caches.open(STATE)).match(new URL('state', HOME)), s = r && await r.json(); if (Array.isArray(s?.good)) return s; } catch {} return { good: [], tries: 0 }; })();
const save = () => line = line.then(async () => { try { await (await caches.open(STATE)).put(new URL('state', HOME), new Response(JSON.stringify(await state()))); } catch {} });
const spot = sum => new URL('kept/' + sum, HOME), box = () => caches.open(FILES);
const coming = new Map(); // versions being fetched right now: their files are handed out as well
const sumOf = async path => { for (const v of [...(await state()).good, ...coming.values()]) { const s = (v.need[path] || v.more[path]); if (s) return s; } };

/** Gives up: no copies, no worker. The page then loads like any other. */
async function goodbye() { mem = Promise.resolve({ good: [], tries: 0 }); coming.clear(); await line.catch(() => {}); for (const k of await caches.keys()) if (k.startsWith(NAME)) await caches.delete(k); await self.registration.unregister(); }

/** The list in a page, or null. */
function listOf(text) { const m = /<script type="application\/json" id="files"( data-keep="off")?>(.*?)<\/script>/s.exec(text); if (!m) return null; if (m[1]) return { off: true }; try { const v = JSON.parse(m[2]); return v.v && v.need ? { more: {}, ...v, page: text } : null; } catch { return null; } }

/** One file into the box. 'full' when the device has no room; throws when the server has it not, or not the right one. */
async function keep(path, sum) {
  const c = await box(); if (await c.match(spot(sum))) return;
  for (const cache of ['default', 'reload']) { // the second time past the browser's own store
    const r = await fetch(new URL(path, HOME), { cache, credentials: 'same-origin' }); if (!r.ok) { if (cache === 'default') continue; throw new Error(path + ' ' + r.status); }
    const b = await r.arrayBuffer(); if (await hex(b) !== sum) continue;
    try { await c.put(spot(sum), new Response(b, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'content-length': String(b.byteLength) } })); return; } catch (e) { throw Object.assign(new Error('full'), { full: true, why: e.name }); }
  }
  throw new Error(path + ' is not what index.html says');
}
/** Everything a version needs is here. Models: those of robots that were here before. */
async function wanted(v) { const c = await box(), old = (await state()).good[0], need = { ...v.need }; for (const p in v.more) { const was = v.kind?.[p] && old && Object.keys(old.more).find(q => old.kind?.[q] === v.kind[p]); if (was && await c.match(spot(old.more[was]))) need[p] = v.more[p]; } return need; }
/** The device was full: try again in a week, not at every visit. */
const noRoom = S => S.full && Date.now() - S.full < 7 * DAY;
async function whole(v) { const c = await box(); return (await Promise.all(Object.values(v.need).map(s => c.match(spot(s))))).every(Boolean); }

const jobs = new Map();
/** Brings a version here. → 'good', 'full' or 'missing'. */
const bring = v => { if (!jobs.has(v.v)) jobs.set(v.v, work(v).finally(() => jobs.delete(v.v))); return jobs.get(v.v); };
async function work(v) {
  coming.set(v.v, v); try {
    const need = Object.entries(await wanted(v)); let i = 0, full = false, bad = null; const next = async () => { while (i < need.length && !full && !bad) { const [p, s] = need[i++]; try { await keep(p, s); } catch (e) { if (e.full) full = true; else bad = e; } } }; await Promise.all([1, 2, 3, 4, 5, 6].map(next));
    const S = await state(); if (full) { /* room for one version at most, and not for an old one */ S.good = []; S.full = Date.now(); await save(); await caches.delete(FILES); return 'full'; } if (bad) return 'missing';
    S.good = [{ ...v, since: Date.now() }, ...S.good.filter(g => g.v !== v.v)].slice(0, 2); S.seen = null; await save(); await tidy(); return 'good';
  } finally { coming.delete(v.v); }
}
/** Files that no kept version names go. */
async function tidy() { const c = await box(), S = await state(), ok = new Set([...S.good, ...coming.values()].flatMap(v => [...Object.values(v.need), ...Object.values(v.more)]).map(s => spot(s).href)); for (const k of await c.keys()) if (!ok.has(k.url)) await c.delete(k); }

// ---- the page
const answer = text => new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
async function page(e) {
  const t0 = Date.now(), S = await state(); if ((S.tries = (S.tries || 0) + 1) > 3) { await goodbye(); return fetch(e.request); } e.waitUntil(save());
  const best = S.good[0], net = fetch(e.request.url.split('#')[0], { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' }).then(async r => { if (r.type === 'opaqueredirect') return { r }; /* moved: the browser follows by itself */ if (!r.ok) return { r, no: true }; const text = await r.text(); return { text, v: listOf(text) }; }); net.catch(() => {});
  /** What to start, once the server has spoken. */
  const decide = async n => {
    if (n.no) { if (!best) return n.r; if (n.r.status === 404 || n.r.status === 410) { if (S.gone && Date.now() - S.gone > DAY) { await goodbye(); return n.r; } S.gone ||= Date.now(); await save(); } return null; }
    S.gone = 0; if (n.r) return n.r; if (!n.v || n.v.off) { await goodbye(); return answer(n.text); }
    const at = S.good.findIndex(g => g.v === n.v.v); if (at === 0) { if (best.page !== n.text) { Object.assign(best, n.v); await save(); } return answer(n.text); }
    if (best && n.v.n < best.n && Date.now() - best.since < STEADY) return null;
    if (at > 0 && await whole(S.good[at])) { S.good = [{ ...n.v, since: Date.now() }, ...S.good.filter((_, i) => i !== at)]; await save(); return answer(n.text); } // back to the version before
    if (S.seen?.v !== n.v.v) { S.seen = { v: n.v.v, at: Date.now() }; await save(); }
    if (!best && noRoom(S)) return answer(n.text); const job = bring(n.v); e.waitUntil(job); if (!best) return answer(n.text); // nothing here yet: like a first visit
    const got = await Promise.race([job, late(Math.max(0, PATIENT - (Date.now() - t0)), 'late')]); return got === 'good' || got === 'full' || Date.now() - S.seen.at > TIRED ? answer(n.text) : null;
  };
  const said = net.then(decide).catch(() => null); e.waitUntil(said); if (!best) return await said || fetch(e.request);
  const spoke = await Promise.race([net.then(() => true, () => false), late(QUICK, false)]);
  return spoke && await said || (await whole(best) ? answer(best.page) : null) /* all of it, or nothing */ || await said || fetch(e.request);
}
async function file(e, path) { const s = await sumOf(path), r = s && await (await box()).match(spot(s)); if (r) return r; const n = await fetch(e.request); if (s && n.ok) e.waitUntil(keep(path, s).catch(() => {})); return n; }

addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== HOME.origin || !u.pathname.startsWith(ROOT) || q.headers.has('range')) return; const p = decodeURI(u.pathname.slice(ROOT.length));
  if (q.mode === 'navigate') { if (p === '' || p === 'index.html') e.respondWith(page(e).catch(() => fetch(q))); return; }
  if (/^(live|assets)\//.test(p)) e.respondWith(file(e, p).catch(() => fetch(q)));
});
addEventListener('install', () => skipWaiting()); // it only hands out files by content, so it may take over from an older one at any time
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith(NAME) && k !== FILES && k !== STATE) await caches.delete(k); })()));
/** The game says that it is up, and which models it uses. Now is the time to bring the rest, and to look once a day whether everything is still in order. */
addEventListener('message', e => { if (e.data?.started) return e.waitUntil(state().then(S => { S.tries = 0; return save(); })); if (!e.data?.up) return; e.waitUntil((async () => {
  const S = await state(); S.tries = 0; await save();
  if (!S.good.some(g => g.v === e.data.up)) { if (!S.good.length && noRoom(S)) return; const r = await fetch(HOME, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => null), v = r?.ok && listOf(await r.text()); if (!v) return; if (v.off) return goodbye(); if (!S.good.length || v.n > S.good[0].n) await bring(v); }
  if (S.good[0] && !await whole(S.good[0])) await bring(S.good[0]); // something is missing
  const best = S.good[0]; if (!best) return; for (const p of [...e.data.used || [], ...Object.keys(best.more).filter(p => p.startsWith('assets/'))]) if (best.more[p]) await keep(p, best.more[p]).catch(() => {});
  if (Date.now() - (S.checked || 0) > DAY) { S.checked = Date.now(); await save(); const c = await box(); for (const k of await c.keys()) { const r = await c.match(k); if (!r || await hex(await r.arrayBuffer().catch(() => new ArrayBuffer(0))) !== k.url.split('/').pop()) await c.delete(k); } for (const g of S.good) for (const p in g.need) await keep(p, g.need[p]).catch(() => {}); }
  e.source?.postMessage({ kept: best.v, whole: await whole(best) });
})()); });
