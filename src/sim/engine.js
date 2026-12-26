// Simulation core: fixed-step loop tying field, balls, robots and match rules together. Headless-safe.
import { DT, G } from '../shared/constants.js';
import { Balls } from './balls.js';
import { useLib } from './lib.js';
import { Field } from './field.js';
import { Robot } from './robot.js';
import { Match } from '../game/match.js';

function mulberry32(a){ return () => { a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

export async function createSim({ RAPIER, fieldData, robots, mode='match', seed=1, options={} }) {
  if (RAPIER.init && !RAPIER.__ready) { await RAPIER.init(); try { RAPIER.__ready = true; } catch {} }
  useLib(RAPIER);
  const world = new RAPIER.World({ x:0, y:-G, z:0 });
  world.timestep = DT;
  // world.step() also walks through every collider and body afterwards, in case the step made new ones out of a torn soft body. We have none: straight to the physics.
  const P = world.physicsPipeline, stepWorld = P && world.multibodyJoints ? () => P.step(world.gravity, world.integrationParameters, world.islands, world.broadPhase, world.narrowPhase, world.bodies, world.colliders, world.softBodies, world.impulseJoints, world.multibodyJoints, world.ccdSolver) : () => world.step();
  const sim = {
    RAPIER, world, mode, options, time:0, steps:0, rng:mulberry32(seed), events:[], paused:false, _acc:0,
    emit(type, data={}) { this.events.push({ type, t:this.time, ...data }); if (this.events.length > 500) this.events.shift(); },
    drainEvents() { const e=this.events; this.events=[]; return e; },
    step() {
      const R = this.robots; this.match.preStep(DT);
      if (this.steps % 4 === 0) this.match.updateBots?.(DT*4);
      for (let i = 0; i < R.length; i++) R[i].preStep(DT);
      this.field.preStep(DT); this.balls.preStep(DT);
      stepWorld();
      for (let i = 0; i < R.length; i++) R[i].postStep(DT);
      this.balls.postStep(DT); this.field.postStep(DT); this.match.postStep(DT);
      this.time += DT; this.steps++;
    },
    advance(real) {
      if (this.paused || !(real > 0)) return 0;                 // also ignores NaN
      this._acc += Math.min(real, 1/15); let n=0;
      while (this._acc >= DT) { this.step(); this._acc -= DT; n++; }
      return n;
    },
    dispose() { if (this.disposed) return; this.disposed = true; this.paused = true; world.free(); },
  };
  sim.balls = new Balls(sim);
  sim.field = new Field(sim, fieldData);
  sim.robots = robots.map((r,i) => { const o = new Robot(sim, i, r.spec, r); o.controller = r.controller || 'idle'; o.bot = r.bot || null; o.auto = r.auto || ''; return o; });
  sim.match = new Match(sim, { mode, ...options });
  return sim;
}
