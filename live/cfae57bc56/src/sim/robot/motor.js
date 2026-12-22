// Brushed DC gearmotor + battery models. All values at the gearbox OUTPUT shaft unless noted.
import { MOTORS } from '../../shared/constants.js';

export const ROTOR_J = 7e-6;        // kg m^2, estimate: 37 mm RS-555-class rotor (makers do not publish it)
const RPM = Math.PI / 30;

export class Motor {
  /** @param key key of MOTORS; @param n identical motors on the same shaft */
  constructor(key, n = 1) {
    const m = MOTORS[key] || MOTORS['gobilda-19.2'];
    this.key = key; this.n = n; this.gear = m.gear; this.servo = !!m.servo;
    this.R = 12 / m.stallA;                              // ohm, winding + leads
    this.wFree = m.freeRPM * RPM;
    this.ke = (12 - m.freeA * this.R) / this.wFree;      // V per rad/s
    this.kt = m.stallNm / (m.stallA - m.freeA);          // Nm per A (gearbox losses included, as the stall rating is at the output)
    this.friction = this.kt * m.freeA * n;               // Nm, constant-current no-load loss
    this.J = (m.servo ? 2e-8 * 300 * 300 : ROTOR_J * m.gear * m.gear) * n; // reflected rotor inertia
    this.cpr = 28 * m.gear;                              // encoder counts per output turn (all these motors: 28 counts per rotor turn)
  }
  current(volts, w) { return (volts - this.ke * w) / this.R; }              // per motor
  torqueStall(volts) { return this.n * this.kt * volts / this.R; }          // torque at w = 0
  get damping() { return this.n * this.kt * this.ke / this.R; }             // Nm per rad/s (back-EMF)
}

/** One motor-driven shaft (intake roller, belt, flywheel). `gear` = motor turns per shaft turn. */
export class Shaft {
  constructor(motor, gear = 1, J = 1e-5, extraFriction = 0) {
    this.m = motor; this.g = gear || 1; this.J = J + motor.J * this.g * this.g; this.fr = motor.friction * this.g + extraFriction;
    this.w = 0; this.angle = 0; this.duty = 0; this.amps = 0; this.brake = false;
  }
  get freeSpeed() { return this.m.wFree / this.g; }
  /** advance one step; `load` = opposing torque magnitude (Nm, acts like friction) */
  step(dt, duty, vbat, load = 0) {
    const { m, g } = this; this.duty = duty = Math.max(-1, Math.min(1, duty));
    const on = duty !== 0 || this.brake;
    if (on) this.w = (this.w + dt / this.J * g * m.torqueStall(duty * vbat)) / (1 + dt / this.J * m.damping * g * g);
    const f = (this.fr + load) * dt / this.J;
    this.w = Math.abs(this.w) <= f ? 0 : this.w - Math.sign(this.w) * f;
    this.angle += this.w * dt;
    const i = on ? m.current(duty * vbat, this.w * g) * m.n : 0;
    this.amps = Math.max(0, duty * i);                   // battery side current (PWM: duty x winding current; no useful regen)
    return this.w;
  }
}

/** 12 V 3000 mAh NiMH FTC pack. */
export class Battery {
  constructor(charge = 1) {
    this.capacityAh = 3; this.used = (1 - charge) * 3;
    this.R = 0.115;                                      // ohm, estimate: 10 cells + 20 A fuse + switch + XT30 leads
    this.i = 0; this.v = this.voc; this.min = this.v; this.brownout = false; this.fuse = 0;
  }
  get voc() { const u = this.used / this.capacityAh; return 13.1 - 0.9 * u - 3 * Math.max(0, u - 0.8); }
  step(dt, amps) {
    this.i += 0.5 * (amps - this.i);                     // half-step relaxation keeps the algebraic loop stable
    this.used += this.i * dt / 3600;
    this.v = Math.max(4, this.voc - this.R * this.i);
    this.min = Math.min(this.min, this.v);
    this.brownout = this.v < 7;                          // REV hub under-voltage region: reported, not enforced
    this.fuse = Math.max(0, this.fuse + ((this.i / 20) * (this.i / 20) - 1) * dt); // I^2t beyond the 20 A main fuse rating, seconds; reported only
  }
}
