// A scene as a short list: one hash for every 5 s, in which all marks up to then are rolled up. With the game's own maths it is the same in every browser and in Node.
import { play } from './play.mjs';
export const EVERY = 8, SPAN = 1200;
export async function roll(scene, env) {
  const out = []; let h = 2166136261 | 0, at = 0, next = SPAN; const put = () => { out.push((h >>> 0).toString(16).padStart(8, '0')); };
  const r = await play(scene, env, { every: EVERY, each: (m, steps) => { for (const x of m) h = Math.imul(h ^ parseInt(x, 16), 16777619); at = steps; if (steps >= next) { put(); next += SPAN; } } }); put(); return { name: scene.name, steps: r.steps, score: r.score, events: r.events, marks: out };
}
