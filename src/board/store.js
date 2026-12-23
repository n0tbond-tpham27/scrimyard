// Your own best runs for the leaderboards, on this device: per robot, board and round, each with its proof, so that it can be sent later. Storage may be missing or full, and another tab may write.
import { BOARDS, boardOf, sooner, goodTeam } from './rules.js';
export const KEY = 'biobuzz-drive.board.v1', LISTS = 'biobuzz-drive.board.lists.v1';
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), read = k => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const ID = /^[a-z0-9-]{6,24}$/, RID = /^[\w-]{1,40}$/, num = v => typeof v === 'number' && isFinite(v);
const goodRun = r => isObj(r) && ID.test(r.id) && RID.test(r.robot) && BOARDS.some(b => b.id === r.board) && Number.isInteger(r.round) && Number.isInteger(r.v) && r.v > 0 && num(r.at) ? { id: r.id, robot: r.robot, board: r.board, round: r.round, v: r.v, at: r.at, sent: num(r.sent) ? r.sent : 0, code: typeof r.code === 'string' && /^SB1\.[\w.-]+$/.test(r.code) ? r.code : '' } : null;
export const mend = d => { const o = { v: 1, runs: [], team: null, season: 1 }; if (!isObj(d)) return o; if (Array.isArray(d.runs)) o.runs = d.runs.slice(0, 200).map(goodRun).filter(Boolean); o.team = goodTeam(d.team); if (Number.isInteger(d.season) && d.season > 0) o.season = d.season; return o; };
let mem = null, saved = true;
globalThis.addEventListener?.('storage', e => { if (e.key === null || e.key === KEY) mem = null; });
export const get = () => { const d = read(KEY); return d ? mem = mend(d) : mem ||= mend(null); };
/** f changes it in place. When there is no room, the proofs of the oldest runs go first. */
export function change(f) { const d = structuredClone(get()); f(d); mem = d; saved = write(KEY, d); for (const r of [...d.runs].sort((a, b) => a.at - b.at)) { if (saved) break; if (!r.code) continue; r.code = ''; saved = write(KEY, d); } return saved; }
export const kept = () => saved, best = (robot, board, round) => get().runs.find(r => r.robot === robot && r.board === board && r.round === round) || null;
/** The best of an earlier round, newest first: what you once did stays yours. */
export const older = (robot, board, round) => get().runs.filter(r => r.robot === robot && r.board === board && r.round < round).sort((a, b) => b.round - a.round)[0] || null;
/** Keeps a run when it is your best one. Returns {best: true | false, before}. */
export function add(run) {
  const before = best(run.robot, run.board, run.round); if (before && sooner(run.board, before.v, run.v) <= 0) return { best: false, before };
  change(d => { d.runs = [run, ...d.runs.filter(r => !(r.robot === run.robot && r.board === run.board && r.round === run.round))]; for (const r of d.runs) if (r.robot === run.robot && r.board === run.board && r.round < run.round) r.code = ''; /* proofs of old rounds are worth nothing any more */ }); return { best: true, before };
}
export const sent = id => change(d => { const r = d.runs.find(r => r.id === id); if (r) r.sent = Date.now(); });
export const mine = () => new Set(get().runs.map(r => r.id));

// ---- the last lists that arrived, for when GitHub cannot be reached
export const lists = () => { const d = read(LISTS); return isObj(d) ? d : {}; };
export const keepList = (robot, text) => { const d = lists(); d[robot] = { at: Date.now(), text }; for (const k of Object.keys(d).sort((a, b) => d[b].at - d[a].at).slice(12)) delete d[k]; write(LISTS, d); };
export { boardOf };
