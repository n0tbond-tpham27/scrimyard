// The files on the branch "leaderboard" and the git commands around them. Commands get their arguments as a list, never through a shell.
//   lists/<robot>.json   what the page reads            films/<issue>.txt, runs/<issue>.txt   the best 10 of every list: to watch, and the proof
//   seen.json            fingerprints of the inputs of runs that were real, so that nobody sends another person's; and how many runs each person sent today
//   blocked.json         GitHub numbers of people who may not take part
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import * as Book from '../src/board/book.js'; import { BOARDS, LIMITS } from '../src/board/rules.js';
const KEEP_SEEN = 3000, KEEP_COMMITS = 200, json = (f, or) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return or; } }, isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), int = v => Number.isInteger(v) && v > 0;
const README = `# Leaderboards of Scrimyard
Written by a program (\`board/\` on the main branch) from the runs that players send. Every run was played again before it got on a list.
\`lists/\` is what the game shows, \`films/\` and \`runs/\` hold the best ${LIMITS.films} of every list. Please change nothing here by hand while a check is running; the owner's tools are under Actions, Leaderboard, Run workflow.
`;
export class Store {
  constructor(dir, { log = () => {} } = {}) { this.dir = dir; this.log = log; fs.mkdirSync(dir, { recursive: true }); for (const d of ['lists', 'films', 'runs']) fs.mkdirSync(path.join(dir, d), { recursive: true }); const s = json(this.at('seen.json'), {}); this.S = { runs: (Array.isArray(s.runs) ? s.runs : []).filter(r => isObj(r) && int(r.u) && int(r.i) && Array.isArray(r.k)), day: typeof s.day === 'string' ? s.day : '', n: isObj(s.n) ? s.n : {} }; const b = json(this.at('blocked.json'), []); this.B = Array.isArray(b) ? b.filter(int) : []; this.L = new Map(); this.dirty = false; this.hard = false; }
  at(...p) { return path.join(this.dir, ...p); }
  robots() { return fs.readdirSync(this.at('lists')).filter(f => /^[\w-]{1,40}\.json$/.test(f)).map(f => f.slice(0, -5)); }
  list(robot) { if (!/^[\w-]{1,40}$/.test(robot)) throw new Error('robot'); if (!this.L.has(robot)) this.L.set(robot, Book.mend(json(this.at('lists', robot + '.json'), null), robot)); return this.L.get(robot); }
  seen() { return this.S.runs; }
  remember(r) { this.S.runs = [...this.S.runs.filter(x => x.i !== r.i), r].slice(-KEEP_SEEN); this.dirty = true; }
  /** Counts one more run of this person today and says how many it are now. */
  count(day, u) { if (this.S.day !== day) { this.S.day = day; this.S.n = {}; } this.dirty = true; return this.S.n[u] = (this.S.n[u] || 0) + 1; }
  blocked(u) { return this.B.includes(u); }
  block(u) { if (!this.B.includes(u)) this.B.push(u); this.dirty = true; return this.forget(u); }
  unblock(u) { this.B = this.B.filter(x => x !== u); this.dirty = true; }
  add(robot, round, board, e, { code, film }) { const d = this.list(robot), p = Book.add(d, round, board, e); this.dirty = true; if (p.kept && p.place <= LIMITS.films) { fs.writeFileSync(this.at('runs', e.i + '.txt'), code + '\n'); if (film) { fs.writeFileSync(this.at('films', e.i + '.txt'), film + '\n'); e.f = 1; } } return p; }
  /** Everything of one person goes, also from the history of the branch. */
  forget(u) { let n = 0; for (const r of this.robots()) n += Book.drop(this.list(r), e => e.u === u); for (const [r, d] of this.L) if (!this.robots().includes(r)) n += Book.drop(d, e => e.u === u); const k = this.S.runs.length; this.S.runs = this.S.runs.filter(r => r.u !== u); if (n || k !== this.S.runs.length) this.dirty = this.hard = true; return n; }
  /** One entry goes. */
  remove(issue) { let n = 0; for (const r of this.robots()) n += Book.drop(this.list(r), e => e.i === issue); if (n) this.dirty = this.hard = true; return n; }
  who(name) { for (const r of this.robots()) for (const R of Object.values(this.list(r).rounds)) for (const b of BOARDS) for (const e of R[b.id]) if (e.n.toLowerCase() === name.toLowerCase()) return e.u; return null; }
  save() {
    const films = new Set(); for (const [robot, d] of this.L) { for (const R of Object.values(d.rounds)) for (const b of BOARDS) R[b.id].forEach((e, i) => { if (i >= LIMITS.films) delete e.f; }); fs.writeFileSync(this.at('lists', robot + '.json'), JSON.stringify(d).replace(/\{"n":/g, '\n{"n":') + '\n'); }
    for (const r of this.robots()) for (const R of Object.values(this.list(r).rounds)) for (const b of BOARDS) for (const e of R[b.id].slice(0, LIMITS.films)) films.add(e.i + '.txt');
    for (const d of ['films', 'runs']) for (const f of fs.readdirSync(this.at(d))) if (!films.has(f)) fs.rmSync(this.at(d, f)); fs.writeFileSync(this.at('seen.json'), JSON.stringify(this.S).replace(/\{"u":/g, '\n{"u":') + '\n'); fs.writeFileSync(this.at('blocked.json'), JSON.stringify(this.B) + '\n'); fs.writeFileSync(this.at('README.md'), README);
  }
}

/** The branch as a folder. auth: header for pushing; it goes in through the environment, so it stands in no command line and in no file. */
export class Branch {
  constructor({ remote, dir, branch = 'leaderboard', auth = '' }) { Object.assign(this, { remote, dir, branch }); this.env = { PATH: process.env.PATH, HOME: process.env.HOME, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_GLOBAL: '/dev/null', ...(auth && { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraheader', GIT_CONFIG_VALUE_0: auth }), ...Object.fromEntries(['https_proxy', 'HTTPS_PROXY', 'GIT_SSL_CAINFO'].filter(k => process.env[k]).map(k => [k, process.env[k]])) }; }
  git(...a) { return execFileSync('git', ['-c', 'user.name=Scrimyard leaderboard', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', ...a], { cwd: this.dir, env: this.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 180e3 }).trim(); }
  open() { fs.rmSync(this.dir, { recursive: true, force: true }); fs.mkdirSync(this.dir, { recursive: true }); this.git('init', '-q'); this.git('remote', 'add', 'origin', this.remote); this.fresh = !this.git('ls-remote', '--heads', 'origin', this.branch); if (this.fresh) return this.git('checkout', '-q', '--orphan', this.branch); this.git('fetch', '-q', 'origin', `+refs/heads/${this.branch}:refs/remotes/origin/${this.branch}`); this.git('checkout', '-q', '-B', this.branch, 'origin/' + this.branch); }
  /** One commit, sent off. hard: the history goes as well (somebody asked to be removed), otherwise it is kept to the last few hundred commits. Fails when somebody else has changed the branch in between: then the next run does it again. */
  send(text, hard = false) {
    this.git('add', '-A'); if (!hard && !this.git('status', '--porcelain')) return false; const was = this.fresh ? '' : this.git('rev-parse', 'origin/' + this.branch); if (!this.fresh && (hard || +this.git('rev-list', '--count', 'HEAD') >= KEEP_COMMITS)) { this.git('checkout', '-q', '--orphan', 'new'); this.git('add', '-A'); this.git('commit', '-q', '-m', text); this.git('branch', '-M', 'new', this.branch); this.git('push', '-q', `--force-with-lease=refs/heads/${this.branch}:${was}`, 'origin', this.branch); }
    else { this.git('commit', '-q', '-m', text); this.git('push', '-q', 'origin', this.branch); } this.fresh = false; this.git('update-ref', 'refs/remotes/origin/' + this.branch, 'HEAD'); return true;
  }
}
