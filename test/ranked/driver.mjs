// A stand-in for a person: an AI driver that sees the match but has no hands in it. It draws its own random numbers and leaves no trace in the simulation,
// it only says which command it would give. So a match driven by it is recorded and played again exactly like a match driven by a person.
import { BotDriver } from '../../src/game/bots.js';
export function driverFor(sim, me, strength = 3, seed = 1) {
  let a = seed | 0; const rng = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const self = Object.create(me, { pilot: { value: null, writable: true }, bot: { value: { strength }, writable: true }, cmd: { value: {}, writable: true } }), world = Object.create(sim, { rng: { value: rng }, robots: { value: sim.robots.map(r => r === me ? self : r) } });
  const d = new BotDriver(world, self, { strength }, sim.match); let out = {};
  /** call about 60 times a second; returns a command like the input layer does */
  return dt => { if (sim.match.phase === 'teleop' || sim.match.phase === 'auto' && !sim.match.autos[me.index] /* he drives in AUTO */) { self.cmd = {}; d.update(dt); out = { ...self.cmd }; } else out = {}; return out; };
}
