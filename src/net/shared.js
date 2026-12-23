// Things the browser and the server agree on. No DOM, no simulation.
import { startPoseFor } from '../sim/field.js';
export const SEATS = [['red', 1], ['red', 2], ['blue', 1], ['blue', 2]], LEVELS = ['rookie', 'regional', 'worlds'];
export const PHRASES = ['Good luck!', 'Ready', 'Wait for me', 'I tip, you feed', 'Need NECTAR', 'Defending', 'Going for FLOWERS', 'Parking now', 'Nice shot!', 'Sorry!', 'Good game', 'Again?'];
/** Start pose with the robot's real rear bumper on the wall. Same rule as everywhere else: src/sim/field.js. */
export const startPose = (F, { alliance, slot, spec }) => startPoseFor(F, alliance, slot, spec);

/** Says in plain words how good the connection is. Takes {delay ms, loss %, jitter ms} (RemoteSim.link) a few times a second; a change has to last 2.5 s before it is said. */
export class LinkWords {
  constructor() { this.grade = 0; this.next = 0; this.since = 0; }
  say(l, now) {
    const g = l.delay > 230 || l.loss > 9 || l.jitter > 110 ? 2 : l.delay > 130 || l.loss > 3 || l.jitter > 50 ? 1 : 0; if (g !== this.next) { this.next = g; this.since = now; } if (now - this.since > 2500) this.grade = g;
    const why = l.loss > 3 && l.loss * 20 > l.delay ? `${l.loss} % of the messages get lost` : l.jitter > 50 && l.jitter * 2 > l.delay ? 'it comes in bursts' : `delay ${l.delay} ms`;
    return { grade: this.grade, text: this.grade === 0 ? `Good connection, ${l.delay} ms` : `${this.grade === 1 ? 'Fair' : 'Weak'} connection: ${why}` };
  }
}
