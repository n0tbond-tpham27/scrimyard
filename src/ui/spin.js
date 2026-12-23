// The flywheel gets up to speed on the way, so that the first ball leaves on arrival. Two ways to it, one state:
//   by itself (Settings, "Spin up by itself"): full, or a ball on board and a shot possible from here; it stays up until the load is out, or until the robot has been away from every shot for a while;
//   by the driver: one press of Spin up, on every device. It stays up until the load is out; a second short press stops it. No need to hold anything, and holding does no harm.
// It only sets `spin` in the driver's command, so the simulation, replays and online play know nothing about it. AI drivers do the same (game/pilot.js, "spin up on the way").
export const TAP = .35, AWAY = 2.5;                      // s: a press shorter than this can stop the wheel again; out of reach of every shot this long, the wheel comes to rest
export const hasWheel = spec => !!spec?.shooter && spec.shooter.type !== 'catapult';
export class SpinUp {
  constructor(spec) { this.wheel = hasWheel(spec); this.reset(); }
  reset() { this.auto = this.mine = this.was = this.stop = false; this.t = this.away = 0; this.n = 0; }
  get on() { return this.auto || this.mine; }
  /** Once a frame. down: the button; held: balls that can be shot; cap: how many fit; inRange: a shot is possible from here; by: the automatic is switched on; idle: the driver does not drive (AUTO, before the start). Returns whether the wheel should run. */
  step(dt, { down = false, held = 0, cap = 4, inRange = false, by = true, idle = false }) {
    if (!this.wheel || idle) { this.reset(); this.was = down; return false; }
    if (down && !this.was) { this.stop = this.mine; this.mine = true; this.t = 0; } else if (down) this.t += dt; else if (this.was && this.stop && this.t < TAP) this.mine = false; // the second short press
    this.was = down; if (this.n > 0 && !held) { this.auto = false; if (!down) this.mine = false; } this.n = held;
    if (!by || !held) this.auto = false; else if (held >= cap || inRange) { this.auto = true; this.away = 0; } else if (this.auto && (this.away += dt) > AWAY) this.auto = false;
    return this.on;
  }
}
/** What the display shows: 'rest', 'up' (getting there), 'ready' (at speed). t: telemetry; run: the wheel is asked to run. Judged like the simulation does, but with room for the dip after each ball. */
export const wheelState = (t, run) => !run || !(t?.targetRPM > 0) ? 'rest' : t.flywheelRPM >= t.targetRPM * .965 ? 'ready' : 'up';
