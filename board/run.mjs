// What the workflow "Leaderboard" starts (.github/workflows/leaderboard.yml): goes through all open runs, oldest first, plays each again, writes the lists and answers. docs/LEADERBOARD.md
// Everything it needs comes through the environment. Nothing that a player wrote is ever put into a command, an expression or a file name.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Checker } from './check.mjs'; import { Store, Branch } from './store.mjs'; import { judge, kindOf } from './judge.mjs'; import { loadContent, ROOT } from '../server/lib/content.js';
const E = process.env, REPO = E.GITHUB_REPOSITORY || '', API = E.GITHUB_API_URL || 'https://api.github.com', WEB = E.GITHUB_SERVER_URL || 'https://github.com', TOKEN = E.GITHUB_TOKEN || '', AT_ONCE = 25, TIME = +(E.BOARD_MINUTES || 40) * 60e3, t0 = Date.now(), LABEL = 'leaderboard';
if (!/^[\w.-]+\/[\w.-]+$/.test(REPO) || !TOKEN) { console.error('GITHUB_REPOSITORY and GITHUB_TOKEN are needed'); process.exit(1); }
const conf = JSON.parse(fs.readFileSync(path.join(ROOT, 'board.json'), 'utf8')), season = Number.isInteger(conf.season) && conf.season > 0 ? conf.season : 1, C = loadContent(), names = Object.fromEntries([...C.specs].map(([id, s]) => [id, s.name || id]));
const pause = ms => new Promise(r => setTimeout(r, ms)), say = t => console.log(String(t).replace(/[\r\n]+/g, ' ').replace(/::/g, ': :').slice(0, 300)); // a line that starts with :: would be an order to the runner
async function api(method, p, body) {
  for (let i = 0; ; i++) { const r = await fetch(API + p, { method, headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + TOKEN, 'user-agent': 'scrimyard-leaderboard', 'x-github-api-version': '2022-11-28', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30e3) }).catch(e => ({ ok: false, status: 0, headers: new Headers(), text: async () => e.message }));
    if (r.ok) return r.status === 204 ? null : r.json(); if (i < 3 && (r.status === 0 || r.status >= 500 || r.status === 429 || r.status === 403 && r.headers.has('retry-after'))) { await pause(Math.min(60, +r.headers.get('retry-after') || 2 ** i) * 1000); continue; } throw new Error(`${method} ${p.split('?')[0]}: ${r.status} ${(await r.text()).slice(0, 120)}`); }
}
const issues = `/repos/${REPO}/issues`;
async function answer(x, a) { // the words first: when something fails in between, the issue stays open and the next run answers again
  if (a.text) await api('POST', `${issues}/${x.number}/comments`, { body: a.text }); await api('PATCH', `${issues}/${x.number}`, { state: 'closed', state_reason: a.ok ? 'completed' : 'not_planned' }); await api('PUT', `${issues}/${x.number}/lock`, { lock_reason: 'resolved' }).catch(e => say(e.message)); // nobody can write below it
}
const dir = E.BOARD_DIR || path.join(E.RUNNER_TEMP || os.tmpdir(), 'leaderboard'), auth = 'AUTHORIZATION: basic ' + Buffer.from('x-access-token:' + TOKEN).toString('base64'), B = new Branch({ remote: E.BOARD_REMOTE || `${WEB}/${REPO}.git`, dir, auth }); B.open(); const S = new Store(dir, { log: say });

// ---- the owner's tools (Run workflow). WHAT comes from a fixed list, WHO is typed by somebody with write access and still only compared.
const what = E.WHAT || 'check', who = (E.WHO || '').trim().replace(/^[@#]/, '');
async function owner() {
  if (what === 'remove a run') { const n = /^\d{1,9}$/.test(who) ? S.remove(+who) : 0; return n ? `Run #${who} removed.` : 'Nothing removed. WHO has to be the number of the issue, for example 123.'; }
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(who)) return 'WHO has to be a GitHub name.'; const u = S.who(who) || (await api('GET', '/users/' + who).catch(() => null))?.id; if (!Number.isInteger(u)) return 'GitHub does not know this name.';
  if (what === 'remove a person') return `${S.forget(u)} entries removed.`; if (what === 'block a person') return `Blocked, ${S.block(u)} entries removed.`; if (what === 'unblock a person') { S.unblock(u); return 'Unblocked. Old entries do not come back.'; } return 'Unknown order.';
}
if (what !== 'check') { const t = await owner(); say(t); if (S.dirty) { S.save(); B.send('Owner: ' + what, S.hard); } if (E.GITHUB_STEP_SUMMARY) fs.appendFileSync(E.GITHUB_STEP_SUMMARY, t + '\n'); process.exit(0); }

// ---- runs
const closed = conf.open !== true; if (closed) say('board.json says open: false, so runs wait. Who wants to be taken off is taken off.');
const checker = new Checker({ season }), links = { off: `${WEB}/${REPO}/issues/new?template=leaderboard-remove.yml` }, done = new Set(); let count = 0, left = false;
await api('GET', `/repos/${REPO}/labels/${LABEL}`).catch(e => / 404 /.test(e.message) && api('POST', `/repos/${REPO}/labels`, { name: LABEL, color: 'F7B718', description: 'Runs sent from the game' })).catch(e => say(e.message)); // the forms add this label by themselves once it exists
let first = null; try { const ev = JSON.parse(fs.readFileSync(E.GITHUB_EVENT_PATH, 'utf8')); if (Number.isInteger(ev.issue?.number)) first = ev.issue.number; } catch {}
for (;;) {
  const open = await api('GET', `${issues}?state=open&labels=${LABEL}&sort=created&direction=asc&per_page=50`), list = open.filter(x => !done.has(x.number)); if (first && !done.has(first) && !list.some(x => x.number === first)) { const x = await api('GET', `${issues}/${first}`).catch(() => null); if (x) list.push(x); else done.add(first); }
  const todo = list.filter(x => { const k = kindOf(x); if (k && !(closed && k === 'run')) return true; done.add(x.number); return false; }).sort((a, b) => a.number - b.number); if (!todo.length) break; if (count >= AT_ONCE * 12 || Date.now() - t0 > TIME) { left = true; break; }
  const answers = []; for (const x of todo.slice(0, AT_ONCE)) { done.add(x.number); count++; let a; try { a = await judge(x, S, checker, { robots: C.ids, names, links }); } catch (e) { say(`#${x.number}: ${e.message}`); a = { ok: false, text: 'Something went wrong while checking this run. Please send it again later.' }; } answers.push([x, a]); say(`#${x.number}: ${a.listed ? 'on the list' : a.ok ? 'done' : 'does not count'}`); if (Date.now() - t0 > TIME) break; }
  if (S.dirty) { S.save(); B.send(`${answers.length} ${answers.length === 1 ? 'run' : 'runs'} checked`, S.hard); S.dirty = S.hard = false; } // written before anybody is told
  for (const [x, a] of answers) await answer(x, a).catch(e => say(`#${x.number} not answered: ${e.message}`));
}
await checker.close(); say(`${count} checked in ${Math.round((Date.now() - t0) / 1000)} s${left ? ', more are waiting for the next run' : ''}`); process.exit(0);
