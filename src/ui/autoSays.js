// What the robot does in AUTO and why, in one short sentence for the bar at the top. The routines (game/autos.js, game/maxtips.js) leave a few words for whoever wants to read them; here they become plain English.
const WHY = {
  'closer than the FLOWER': 'It collects balls: closer than the FLOWER.',
  'no time for the FLOWER': 'It collects balls: no time for the FLOWER.',
  'the FLOWERS are empty': 'It collects balls: the FLOWERS are empty.',
  'partner at the FLOWER': 'It collects balls: partner at the FLOWER.',
  'partner in front of the FLOWER': 'It collects balls: partner at the FLOWER.',
  'robot at the FLOWER': 'It collects balls: robot at the FLOWER.',
  'FLOWER again soon': 'It collects balls, then the FLOWER again.',
  'on board for TELEOP': 'It collects balls for TELEOP.',
}; // all short enough for the bar on a small phone
const DOES = { Shoot: 'It launches its balls.', Launch: 'It launches its balls.', Leave: 'It drives away from the wall.', 'Wait for the TIP': 'It waits: the HIVE is tipping.', 'Wait for balls': 'It waits for balls.', Collect: 'It collects balls.', 'Empty FLOWER': 'It takes balls out of the FLOWER.', Park: 'It drives to the LOADING ZONE to PARK.', 'Park, no time for the FLOWER': 'It drives to PARK: no time for the FLOWER.', Done: 'Its routine is finished.' };
/** goal: AutoRoutine.goal, for example 'AUTO: Collect (2/4), closer than the FLOWER'. '' for what is not known here, and for the moment before the robot begins. */
export function autoSays(goal) {
  const g = String(goal || '').replace(/^AUTO: /, ''), m = /^(Launch|Collect|Empty FLOWER)(?: \d| \(\d+\/\d+\))(?:, (.*))?$/.exec(g); return m ? m[2] && WHY[m[2]] || DOES[m[1]] : Object.hasOwn(DOES, g) ? DOES[g] : '';
}
/** Each sentence stays long enough to be read: goals change from one moment to the next. */
export class AutoLine {
  constructor() { this.text = ''; this.t = -9; }
  /** t: seconds of the match */
  step(goal, t, stay = 1) { const n = autoSays(goal); if (n && n !== this.text && !(t - this.t < stay && t >= this.t)) { this.text = n; this.t = t; } return this.text; }
}
