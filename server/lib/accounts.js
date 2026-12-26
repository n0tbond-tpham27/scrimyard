// Usernames and passwords, only on a public server (PUBLIC_MULTIPLAYER=1). A device stays logged in through its random key (hub.js, keys in store.js); the password is for the first time on a device.
// Every function runs with the hub as `this` and c = the connection, which has no person yet.
import { createHash, randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { userProblem, passProblem } from '../../src/shared/names.js';

const no = t => { throw Object.assign(new Error(t), { say: true }); }, WRONG = 'That username and password do not match.';
// Hashing takes a core for about 50 ms. Off the main thread and at most two at once, so that logins never slow a match down.
let running = 0; const waiting = [];
export async function hashPass(pass, salt) {
  if (waiting.length >= 40) no('Many people are logging in right now. Try again in a moment.');
  if (running >= 2) await new Promise(r => waiting.push(r)); else running++;
  try { return await new Promise((ok, bad) => scrypt(pass, salt, 32, (e, b) => e ? bad(e) : ok(b))); } finally { const next = waiting.shift(); if (next) next(); else running--; }
}
const secret = async pass => { const salt = randomBytes(16).toString('hex'); return { salt, pass: (await hashPass(pass, salt)).toString('hex') }; };
const fits = async (a, pass) => { const got = await hashPass(pass, a?.salt || 'none'); return !!a?.pass && timingSafeEqual(got, Buffer.from(a.pass, 'hex')); };

/** For admin.mjs: a password that is easy to read out; the player has to choose a new one with it. */
export function resetPassword(store, a) {
  const word = () => Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join(''), pass = `${word()}-${word()}-${word()}`, salt = randomBytes(16).toString('hex');
  store.setAccount(a.id, { salt, pass: scryptSync(pass, salt, 32).toString('hex'), temp: 1 }); store.dropKeys(a.id); return pass;
}

/** one thing at a time per connection, and nothing after it is gone */
const once = f => async function (c, d) { if (c.busy) return; c.busy = true; try { return await f.call(this, c, d); } finally { c.busy = false; } };
/** Counts failures only: a class behind one address may log in all at once. The try is written down first, so many at the same moment do not slip through. */
const guard = (hub, keys) => { const at = [], undo = () => { for (const k of at) hub.tries.get(k)?.pop(); }; try { for (const [k, n] of keys) { hub.limit(k, n, 900, 'Too many wrong passwords. Try again in a quarter of an hour.'); at.push(k); } } catch (e) { undo(); throw e; } return undo; };
/** The device gets a new key with every login, made by the page. The one from before may have been copied on a shared computer. */
const newKey = (c, d) => { const h = typeof d.key === 'string' && /^[\w-]{32,64}$/.test(d.key) && createHash('sha256').update(d.key).digest('hex'); if (!h || h === c.key) no('Reload the page and try again.'); return h; };

export const AUTH = {
  signup: once(async function (c, d) {
    const bad = userProblem(d.name) || passProblem(d.pass); if (bad) no(bad); if (d.old !== true) no('Ask a parent or teacher first, then tick the box.');
    if (c.auth.must) no('Choose a new password first.');
    const taken = () => this.store.accountByUser(d.name) && no('That username is taken. Choose another.'); taken(); this.limit('new:' + c.ip, this.opts.accountsPerHour, 3600, 'Too many new accounts from this network. Try again later.');
    const s = await secret(d.pass); if (c.dead) return; taken(); // somebody may have been faster
    if (this.crowded(c, c.auth.guest)) return; const key = newKey(c, d); let a = c.auth.guest && this.store.account(c.auth.guest); // a driver from before there were accounts keeps ranks and matches
    if (a && !a.username) { let tag = a.tag; for (let i = 0, x; (x = this.store.accountByTag(d.name, tag)) && x.id !== a.id; i++) { if (i > 30) no('That username is taken. Choose another.'); tag = String(randomInt(1000, 10000)); } this.store.setAccount(a.id, { name: d.name, tag }); this.store.dropKeys(a.id); this.store.addKey(key, a.id); }
    else a = this.create(d.name, key);
    this.store.setAccount(a.id, { username: d.name.toLowerCase(), ...s, temp: 0, seen: this.now() }); this.log(`${d.name} signed up`); c.key = key; this.attach(c, this.store.account(a.id));
  }),
  login: once(async function (c, d) {
    if (typeof d.name !== 'string' || typeof d.pass !== 'string' || d.name.length > 40 || d.pass.length > 200) no(WRONG); const name = d.name.trim(), ok = guard(this, [['in:' + c.ip, 60], [`in:${c.ip}/${name.toLowerCase()}`, 8], ['in:' + name.toLowerCase(), 200]]); // a whole school may share one address; usernames are public, so a few wrong tries from elsewhere must not lock the owner out
    const a = this.store.accountByUser(name), fine = await fits(a, d.pass).catch(e => { ok(); throw e; }); if (fine && !a.banned) ok(); if (c.dead) return; if (!fine) no(WRONG);
    if (a.banned) no(a.note || 'This account is banned from this server.'); const now = this.store.account(a.id); if (!now || now.pass !== a.pass) no(WRONG); // changed or deleted while hashing
    if (a.temp) { c.auth = { must: a.id, was: a.pass }; return this.tell(c, { k: 'auth', guest: null, must: true }); }
    if (this.crowded(c, a.id)) return; const key = newKey(c, d); this.store.addKey(c.key = key, a.id); this.store.setAccount(a.id, { seen: this.now() }); this.attach(c, now);
  }),
  /** after a password from the admin */
  newpass: once(async function (c, d) {
    const id = c.auth.must; if (!id) return; const bad = passProblem(d.pass); if (bad) no(bad); const s = await secret(d.pass); if (c.dead) return;
    const a = this.store.account(id); if (!a || a.pass !== c.auth.was) no('Log in again.'); if (a.banned) no('This account is banned from this server.'); if (this.crowded(c, id)) return; const key = newKey(c, d); this.store.setAccount(id, { ...s, temp: 0, seen: this.now() }); this.store.addKey(c.key = key, id); this.attach(c, this.store.account(id));
  }),
};
/** with a person: change the password, log out */
export const ACCOUNT = {
  async passwd(p, d, c) {
    if (c.busy) return; c.busy = true; try {
      const bad = passProblem(d.pass); if (bad) no(bad); if (typeof d.old !== 'string' || d.old.length > 200) no('The old password is not right.'); this.limit('pass:' + p.id, 10, 3600, 'Try again later.'); const a = this.store.account(p.id);
      if (!await fits(a, d.old)) no('The old password is not right.'); const s = await secret(d.pass); if (c.person !== p || this.store.account(p.id)?.pass !== a.pass) return;
      this.store.setAccount(p.id, { ...s, temp: 0 }); this.store.dropKeys(p.id); this.store.addKey(c.key, p.id); this.to(p, { k: 'me', me: this.self(p), text: 'Password changed. Other devices are logged out.' });
    } finally { c.busy = false; }
  },
  logout(p, d, c) { this.exit(p); this.lobbyLeave(p, { fresh: false }); this.store.dropKey(c.key); this.people.delete(p.id); this.watchers.delete(p); p.conn = null; c.person = null; c.close(4006, 'logout'); },
};
