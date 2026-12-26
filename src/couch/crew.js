// Who sits at this device, and what each of them has: device, robot, seat on the FIELD, job. No page needed: tested in test/couch.test.mjs.
// A player is { id, dev, robot, seat, number, job, turns }. dev: { kind: 'pad', index, id } or { kind: 'keys' }. job: 'own' a robot alone, or { with: id, as: 'drive' | 'score' }: two people on one robot.
export const SEATS = ['red1', 'red2', 'blue1', 'blue2'], MAX = 4;
/** Not red, blue or yellow: those are ALLIANCES and balls. The number is always written beside the colour. */
export const COLOURS = ['#3FE0A0', '#FF8F3A', '#D59BFF', '#FFFFFF'];
export const sideOfSeat = s => s.slice(0, -1), slotOf = s => +s.at(-1), seatName = s => `${s.startsWith('red') ? 'Red' : 'Blue'} ${s.at(-1)}`;

// ---- two people on one robot: who has which button ----------------------------------------------------------------------
const DRIVES = ['up', 'down', 'left', 'right', 'turnL', 'turnR', 'slow', 'centric', 'camera', 'bugmark'], INTAKE = ['intake', 'intakeHold', 'reverse'], SCORES = ['shoot', 'aim', 'spin', 'flower', 'nectar', 'hoodUp', 'hoodDown', 'turretL', 'turretR', 'rpmUp', 'rpmDown'];
/** May this half of a crew use action `a`? What is in neither list (pause, reset, skip AUTO) belongs to both. who: 'drive' or 'score' has the intake. */
export const mayUse = (as, a, who = 'score') => as === 'own' || (DRIVES.includes(a) ? as === 'drive' : INTAKE.includes(a) ? as === who : SCORES.includes(a) ? as === 'score' : true);

export class Crew {
  /** robots: ids to choose from, `keep`: what was set last time ({robots, seats, numbers, autos} in order of joining). autos: ids to choose from, the usual one first */
  constructor({ robots, autos = ['drive'], keep = {} }) { this.robots = robots; this.autos = autos; this.keep = keep; this.list = []; this.next = 1; }
  get(id) { return this.list.find(p => p.id === id) || null; }
  no(p) { return this.list.indexOf(p); }
  pad(index) { return this.list.find(p => p.dev.kind === 'pad' && p.dev.index === index) || null; }
  get typists() { return this.list.filter(p => p.dev.kind === 'keys'); }
  /** Which keys a player on the keyboard has: 'all' alone, else 'left' or 'right'. */
  half(p) { return p.dev.kind !== 'keys' ? null : this.typists.length > 1 ? p.dev.half : 'all'; }
  join(dev) {
    if (this.list.length >= MAX) return null; if (dev.kind === 'pad' ? this.pad(dev.index) : this.typists.some(p => p.dev.half === dev.half)) return null;
    const n = this.list.length, k = this.keep, robot = this.robots.includes(k.robots?.[n]) ? k.robots[n] : this.robots[n % this.robots.length], want = SEATS.includes(k.seats?.[n]) && this.free(k.seats[n]) ? k.seats[n] : SEATS.find(s => this.free(s));
    const p = { id: this.next++, dev, robot, seat: want, number: k.numbers?.[n] || '', auto: this.autos.includes(k.autos?.[n]) ? k.autos[n] : this.autos[0], job: 'own', turns: dev.kind === 'keys' }; this.list.push(p); return p;
  }
  leave(p) { this.list = this.list.filter(x => x !== p); for (const q of this.list) if (q.job.with === p.id) { q.job = 'own'; if (!q.seat || !this.free(q.seat, q)) q.seat = SEATS.find(s => this.free(s, q)); } }
  /** The one who has robot and seat of a crew of two: the driver. */
  captain(p) { return p.job === 'own' || p.job.as === 'drive' ? p : this.get(p.job.with); }
  mate(p) { return p.job === 'own' ? null : this.get(p.job.with); }
  /** Crews in order: [{robot owner, players: driver first}] */
  get crews() { return this.list.filter(p => this.captain(p) === p).map(p => ({ cap: p, players: [p, this.mate(p)].filter(Boolean) })); }
  free(seat, but = null) { return !this.list.some(q => q !== but && this.captain(q) === q && q.seat === seat); }

  // ---- choices, one step to the left or right
  stepRobot(p, d) { const c = this.captain(p), l = this.robots; c.robot = l[(l.indexOf(c.robot) + d + l.length) % l.length]; }
  /** What the robot does in AUTO: driven by hand, or a routine. */
  stepAuto(p, d) { const c = this.captain(p), l = this.autos; c.auto = l[(l.indexOf(c.auto) + d + l.length) % l.length]; }
  stepSeat(p, d) { const c = this.captain(p); let i = SEATS.indexOf(c.seat); for (let k = 0; k < 4; k++) { i = (i + d + 4) % 4; if (this.free(SEATS[i], c)) break; } c.seat = SEATS[i]; }
  /** Everything this player could do: a robot alone, or half of one with anybody who is still alone. */
  jobs(p) { const l = ['own']; for (const q of this.list) if (q !== p && (q.job === 'own' || q.job.with === p.id)) l.push({ with: q.id, as: 'score' }, { with: q.id, as: 'drive' }); return l; }
  setJob(p, job) {
    const old = this.mate(p), cap = this.captain(p); if (old) { const lone = cap === p ? old : p; p.job = old.job = 'own'; lone.robot = cap.robot; lone.number = ''; lone.seat = ''; lone.seat = SEATS.find(s => this.free(s, lone)); }
    if (job === 'own') return; const q = this.get(job.with); if (!q || q.job !== 'own') return; const seat = q.seat, robot = q.robot, number = q.number; p.job = { with: q.id, as: job.as }; q.job = { with: p.id, as: job.as === 'drive' ? 'score' : 'drive' }; const c = this.captain(p); Object.assign(c, { seat, robot, number }); const o = c === p ? q : p; o.seat = '';
  }
  stepJob(p, d) { const l = this.jobs(p), same = j => j === p.job || j.with && j.with === p.job.with && j.as === p.job.as, i = l.findIndex(same); this.setJob(p, l[(i + d + l.length) % l.length]); }

  // ---- what a session needs
  get sides() { return new Set(this.crews.map(c => sideOfSeat(c.cap.seat))); }
  /** Everybody on one ALLIANCE, or against each other? */
  get rivals() { return this.sides.size > 1; }
  /** Every robot goes to the seat opposite its own; bots change along with them. */
  static swap(seat) { return (seat.startsWith('red') ? 'blue' : 'red') + seat.at(-1); }
  /** For the next time. */
  memory() { const c = this.list.map(p => this.captain(p)); return { robots: c.map(p => p.robot), seats: this.list.map(p => p.seat), numbers: this.list.map(p => p.number), autos: c.map(p => p.auto) }; }
}

/** One controller shown twice (Steam, DS4Windows): both copies do the same at the same moment. The second one never counts while that is so. */
export class Twins {
  constructor(ms = 60) { this.ms = ms; this.last = []; }
  /** A button went down on pad `i`. True when another pad did just the same a moment ago. */
  copy(i, k, t) { const twin = this.last.some((l, j) => l && j !== i && l.k === k && t - l.t <= this.ms && !l.copy); this.last[i] = { k, t, copy: twin }; return twin; }
}
