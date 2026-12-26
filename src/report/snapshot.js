// The film of a match as it stands now, at any moment, without stopping the filming or the analysis: a report can be made from the pause menu.
import { headOf } from '../replay/code.js';

/** The log of a recorder that goes on recording: finish() closes things, so they are opened again. */
export function logNow(rec) {
  const fly = [...rec.fly], shots = fly.map(f => [f.shot, f.shot.res, f.shot.end]), over = rec.over, log = structuredClone(rec.finish());
  for (const [shot, res, end] of shots) { shot.res = res; if (end === undefined) delete shot.end; else shot.end = end; }
  rec.fly.length = 0; rec.fly.push(...fly); rec.over = over; return log;
}
/** cam: the film's camera, log: the finished log of the analysis, or rec: the recorder that is still at work. */
export function snapshot(sim, { cam, log = null, rec = null }, head = {}) {
  if (!cam || cam.broken) return null; const L = log || rec && logNow(rec); if (!L) return null;
  const over = cam.over, film = cam.finish(); cam.over = over;
  return Object.assign(film, { log: L, head: headOf(sim, { ...head, names: sim.robots.map(r => r.spec.name) }) });
}
/** The same film without a plate on any robot: a number there can be a team number. */
export const bare = film => ({ ...film, hands: undefined, head: { ...film.head, id: '', at: 0, robots: film.head.robots.map(r => ({ ...r, plate: '', name: r.id })) } });
/** Seconds into the film for the moment the match is at. */
export const momentOf = (sim, cam) => Math.max(0, sim.time - (cam?.t0 ?? sim.time));
