// The language of the page. English is what the code says; Vietnamese is laid over it here, in one place, when somebody plays in Vietnamese.
// - The dictionary (vi.js) is loaded only then. It is keyed by the English sentence. What is not in it stays English.
// - h() in dom.js and put() ask say() for every text. An observer catches all that reaches the page another way (textContent, append, attributes).
// - With English on, say() gives back what it got, and there is no observer: nothing is different from before.
// - Not translated: whatever stands in an element with translate="no" (names, chat, codes), and what is typed.
// Placeholders in the dictionary: {n} {m} (and {n1} ...) match numbers only, {k} the name of a key or button, all others ({a} {b} ...) anything, also nothing. What they match is looked up as well.
// One word with two meanings: say('Load', 'wheel') looks for 'Load%wheel' first.
// How to add sentences: docs/VIETNAMESE.md. This file knows neither the settings nor the game, so that tests and src/viet-list.mjs can use it alone.
export const LANGS = [['en', 'English'], ['vi', 'Tiếng Việt']], ATTRS = ['aria-label', 'title', 'placeholder', 'alt'];
let now = 'en', D = null, P = [], css = '', watching = null, sheet = null; const memo = new Map(), back = new Map(), nodes = new WeakMap(), attrs = new WeakMap();
/** Sentences that were shown without a translation; only filled when collect(true) was called (tests). */
export const missed = new Set(); let collecting = false; export const collect = on => { collecting = on; };
export const lang = () => now, viet = () => now === 'vi', /** for dates */ locale = () => now === 'vi' ? 'vi' : undefined;
const STOP = /(?<=[.!?][”"’)]?)\s+(?=\S)/;
const own = k => Object.prototype.hasOwnProperty.call(D, k) ? D[k] : undefined, esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), letters = s => (s.match(/[A-Za-z]/g) || []).length;
const NUM = '([+\\-\\u2212\\u00b1]?\\d[\\d.,:]*)', SLOT = /\{([a-z]\d*)\}/g, PAD = /^(Back|Start|Select|Share|Create|Options|Home|Menu|View|Guide|Capture|Plus|Minus)\b/; // names printed on controllers

/** Takes a dictionary: { default: { English: Vietnamese }, css }. */
export function use(d) {
  D = d?.default || null; css = d?.css || ''; memo.clear(); P = []; if (!D) return;
  // an entry of several sentences also serves for each of them alone, when both languages have the same number
  D = { ...D }; for (const [k, v] of Object.entries(D)) { const a = k.split(STOP), b = v.split(STOP); if (a.length > 1 && a.length === b.length) a.forEach((t, i) => { if (own(t) == null && /[A-Za-z]{3}/.test(t)) D[t] = b[i]; }); }
  const both = new Set(Object.values(D).join(' ').toLowerCase().match(/(?<![\p{L}\p{M}])[a-z]{2,}(?![\p{L}\p{M}])/gu)); // words that Vietnamese sentences have too: online, camera, AI, trong
  for (const [k, v] of Object.entries(D)) { if (!k.includes('{')) continue; const names = [], bits = k.split(SLOT); let re = ''; bits.forEach((b, i) => { if (i % 2) { names.push(b); re += /^[nm]/.test(b) ? NUM : '(.*?)'; } else re += esc(b); });
    const lit = bits.filter((_, i) => i % 2 === 0); P.push({ re: new RegExp(`^${re}$`, 's'), names, v, w: letters(lit.join('')), en: (lit.join(' ').toLowerCase().match(/[a-z]{2,}/g) || []).some(x => !both.has(x)), list: k.includes(', '), has: lit.reduce((a, b) => b.length > a.length ? b : a, '') }); }
  P.sort((a, b) => b.w - a.w); // the one that says most comes first
}
const date = s => s.replace(/tháng|lúc/g, '') /* in a date made by the browser */, bare = s => date(s).replace(/(?<![A-Za-z])(k?g|thg|[mck]m|ms|rpm|fps|deg|kB|MB|[NVAsm])(?![A-Za-z])/g, '') /* units */, words = s => (bare(s).match(/[A-Za-z]{2,}/g) || []).length, small = s => (bare(s).match(/(?<![A-Za-z])[a-z]{2,}(?![A-Za-z])/g) || []).length, up = s => s[0].toUpperCase() + s.slice(1), low = s => s[0].toLowerCase() + s.slice(1);
/** Letters that only Vietnamese has here: such a text has been translated already, or a name with such letters stands in an English sentence. */
const DONE = /[àáâãèéêìíòóôõùúýăđĩũơưÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯ\u1ea0-\u1ef9]/;
/** Something that stood in a placeholder, or one of several pieces. → [text, how many words stay English] */
function part(s, deep) {
  const t = s.trim(); if (!/[A-Za-z]/.test(t) || back.has(t)) return [s, 0]; const v = find(t, deep); if (v && !v[1]) return [s.replace(t, () => v[0]), 0];
  const c = t[0], w = c === c.toUpperCase() ? own(low(t)) : own(up(t)); if (w) return [s.replace(t, () => c === c.toUpperCase() ? up(w) : low(w)), 0];
  if (!v && c !== c.toUpperCase()) { const x = find(up(t), deep + 1); if (x && !x[1]) return [s.replace(t, () => low(x[0])), 0]; }
  const e = /^(.+)([.:;,!?])$/s.exec(t); if (e) { const [x, l] = part(e[1], deep + 1); if ((x !== e[1] || !l) && !(v && v[1] <= l)) return [s.replace(t, () => x + e[2]), l]; } return v ? [s.replace(t, () => v[0]), v[1]] : [s, words(t)];
}
/** The Vietnamese for a trimmed text: [text, words that stay English], or null. Of several ways the one that leaves least English. */
function find(s, deep = 0) {
  const x = own(s); if (x != null) return [x, 0]; if (deep > 4) return null; let best = null; const better = (v, left) => { if (!best || left < best[1]) best = [v, left]; return !left; };
  // a sentence with placeholders. The less it says itself, the less English may stay in what it took
  for (const p of P) { if (!s.includes(p.has)) continue; const m = p.re.exec(s); if (!m) continue; const got = {}, most = p.w > 20 ? 5 : p.w > 11 ? 2 : 0; let left = 0, bad = false; p.names.forEach((k, i) => { const g = m[i + 1], [v, l] = k[0] === 'k' && PAD.test(g) ? [g, 0] : part(g, deep + 1); got[k] = v; left += l; if (l && small(v) > most && !DONE.test(v) || l > 5) bad = true; if (p.w < 12 && !p.list && g.includes(', ')) left += .5; /* rather a list than a short pattern that swallows it */ }); if (bad) continue; let v = p.v.replace(SLOT, (_, k) => got[k] ?? ''); if (p.v[0] === '{' && v && s[0] !== s[0].toLowerCase()) v = up(v); if (better(v, left)) return best; }
  // several sentences: each by itself
  for (const by of [STOP, /(?<=[:;])\s+(?=\S)/]) { const l = s.split(by); if (l.length < 2) continue; let any = false, left = 0; const o = l.map(t => { const [v, n] = part(t, deep + 1); if (v !== t) any = true; left += n; return v; }); if (any && better(o.join(' '), left)) return best; }
  // a list, or something in brackets: only when nothing but names stays English
  const all = (l, by) => { let any = false, left = 0, bad = false; const o = l.map(t => { const [v, n] = part(t, deep + 1); if (v !== t || own(t.trim()) != null) any = true; if (n && small(t) && !/^\d/.test(t.trim())) bad = true; left += n; return v; }); return any && !bad && better(by(o), left); };
  const q = /^(.+?) \((.+)\)([.:]?)$/s.exec(s); if (q && all([q[1], q[2]], o => `${o[0]} (${o[1]})${q[3]}`)) return best;
  for (const by of [' · ', ' | ', ', ', ' / ']) { const c = s.split(by); if (c.length > 1 && all(c, o => o.join(by))) return best; }
  return best;
}
/** An English sentence with something in it that has Vietnamese letters, mostly a name: 'Paused by Đức'. Only patterns with a word that no Vietnamese sentence has. → the Vietnamese, or null */
function around(t) {
  const one = s => { for (const p of P) { if (!p.en || !s.includes(p.has)) continue; const m = p.re.exec(s); if (!m) continue; const got = {}; let bad = false; p.names.forEach((k, i) => { const g = m[i + 1], v = k[0] === 'k' && PAD.test(g) ? g : part(g, 1)[0]; got[k] = v; if (!DONE.test(v) && small(v) > 1) bad = true; }); if (bad) continue; const v = p.v.replace(SLOT, (_, k) => got[k] ?? ''); return p.v[0] === '{' && s[0] !== s[0].toLowerCase() ? up(v) : v; } return null; };
  const v = one(t); if (v) return v; for (const by of [STOP, /(?<=[:;])\s+(?=\S)/]) { const l = t.split(by); if (l.length < 2) continue; let any = false; const o = l.map(x => { const v = DONE.test(x) ? one(x) : null; if (v) any = true; return v ?? (DONE.test(x) ? x : null); }); if (any) return o.map((x, i) => x ?? part(l[i], 1)[0]).join(' '); } return null;
}
/** Runs f() with the translation off: for pages that stay in English. */
export const quiet = f => { hush++; try { return f(); } finally { hush--; } }; let hush = 0;
/** The text to show for an English text. Anything that is not text comes back as it is. */
export function say(s, which) {
  if (!D || now === 'en' || hush || typeof s !== 'string') return s; if (which && own(`${s}%${which}`)) { const v = own(`${s}%${which}`); back.set(v, s); return v; } const m = memo.get(s); if (m !== undefined) return m;
  const t = s.trim(); let out = s; if (/[A-Za-z]/.test(t) && !/^\d[\d.]* s$/.test(t) /* '7.5 s' alone, in small places: understood everywhere */ && !back.has(t) && !DONE.test(date(t))) { const [v, left] = part(t, 0); if (v !== t) { out = s.replace(t, () => v); back.set(v, t); } if (collecting && (left ? /[A-Za-z]{3}/.test(t) : false)) missed.add(v === t ? t : `${t}  →  ${v}`); }
  else if (t && !back.has(t) && DONE.test(date(t))) { const v = around(t); if (v && v !== t) { out = s.replace(t, () => v); back.set(v, t); } }
  if (memo.size > 4000) memo.clear(); memo.set(s, out); if (out !== s) memo.set(out, out); return out;
}
/** The English of a text on the page, for code that looks for a control by its name. */
export const english = s => now === 'en' ? s : back.get(s) ?? s;
/** Is there a translation of all of it? For the tools; {a} in the text may be anything. */
export function known(s) { if (!D) return false; const t = s.trim(), can = x => { const [v, left] = part(x, 0); return v !== x && !left; }; return own(t) != null || can(t.replace(SLOT, '7')) || can(t.replace(/\{\w+\}/g, '7')); }
/** textContent, but only written when it changes. For texts that are set again and again. */
export const put = (e, t) => { t = say(String(t)); if (e.textContent !== t) e.textContent = t; };

// ---- what is on the page already, or gets there without h()
const off = e => e?.closest?.('[translate=no]');
/** A text node or attribute that say() has just filled: remembered, so that the way back to English is exact. */
export const mark = (n, en) => { if (now !== 'en' && n.data !== en) nodes.set(n, [en, n.data]); return n; };
const other = (v, was) => now !== 'en' && was && was[0] === v && was[1] !== v ? was[1] /* as it was before: one word can have two meanings */ : now === 'en' ? was && was[1] === v ? was[0] : back.get(v.trim()) != null ? v.replace(v.trim(), () => back.get(v.trim())) : v : say(v);
function text(n) { const v = n.data; if (!v || !v.trim() || off(n.parentElement)) return; const p = n.parentNode?.nodeName; if (p === 'STYLE' || p === 'SCRIPT' || p === 'TEXTAREA') return; const t = other(v, nodes.get(n)); if (t !== v) { n.data = t; nodes.set(n, now !== 'en' ? [v, t] : [t, v]); } }
function attr(e, k) { const v = e.getAttribute(k); if (!v || off(e)) return; const a = attrs.get(e) || {}, t = other(v, a[k]); if (t !== v) { e.setAttribute(k, t); if (now !== 'en') attrs.set(e, { ...a, [k]: [v, t] }); } }
function walk(n) { if (n.nodeType === 3) return text(n); if (n.nodeType !== 1) return; const w = document.createTreeWalker(n, 5 /* elements and texts */); for (let x = n; x; x = w.nextNode()) if (x.nodeType === 3) text(x); else for (const k of ATTRS) if (x.hasAttribute(k)) attr(x, k); }
function watch() { if (watching || typeof MutationObserver === 'undefined') return; watching = new MutationObserver(l => { for (const r of l) if (r.type === 'childList') r.addedNodes.forEach(walk); else if (r.type === 'attributes') attr(r.target, r.attributeName); else text(r.target); }); watching.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }); }

// ---- choosing
/** Does a visitor whose browser is set to Vietnamese get Vietnamese without choosing it? true as soon as the owner has checked the sentences (docs/VIETNAMESE.md, "Please check"). Until then everybody starts in English, and the switch on the first page is there for all. */
export const AUTO = false;
/** The language for a visitor who has not chosen: with AUTO Vietnamese when that is the first language of the browser. */
export const guess = (auto = AUTO) => auto && /^vi\b/i.test((typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || '') ? 'vi' : 'en';
const FONT = 'https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap'; // the headline font of the game has no ă, ơ, ư and no tone marks
/** That font by name, for pictures drawn on a canvas. */
export const headline = () => now === 'vi' ? '"Dela Gothic One"' : '"Gasoek One"';
let asked = 0;
/** Changes the language of everything on the page. Stays English when the dictionary does not arrive. → the language now on */
export async function choose(l) {
  const me = ++asked; if (l === 'vi' && !D) { const d = await import('./vi.js').catch(e => { console.warn('vi', e); return null; }); if (me !== asked) return now; if (!d) return now; use(d); }
  l = l === 'vi' ? 'vi' : 'en'; if (l === now) return now; now = l; memo.clear(); if (typeof document === 'undefined') return now; document.documentElement.lang = l;
  if (l === 'vi') { if (!sheet) { sheet = document.createElement('style'); sheet.textContent = css; const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = FONT; document.body.append(sheet, f); } sheet.disabled = false; }
  walk(document.body); watch(); return now;
}
/** At the start: what was chosen before, otherwise guess(). */
export const begin = (chosen, auto = AUTO) => { const l = chosen === 'en' || chosen === 'vi' ? chosen : guess(auto); return l === 'en' ? Promise.resolve('en') : choose(l); };
