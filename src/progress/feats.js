// Feats (achievements). Each one teaches a rule or a driving skill, can be done in a single run, and says how. None counts hours or matches.
// Rules: Competition Manual TU14 as implemented in docs/GAME.md. test(f): f = facts from observer.js; drill feats get {drill, result, medals}.
import * as Store from './store.js';

const M = f => f.kind === 'match' && f.done, W = f => M(f) && f.won && f.foes.length > 0, autoTip = f => f.tipLog.some(t => (t.phase === 'auto' || t.phase === 'transition') && t.mine > 0);
export const GROUPS = [['hive', 'HIVE'], ['auto', 'AUTO'], ['flower', 'FLOWERS and GARDEN'], ['drive', 'Driving'], ['end', 'Last seconds'], ['win', 'Winning']];
export const FEATS = [
  { id: 'tip', g: 'hive', name: 'Tipping point', how: 'TIP your HIVE.', learn: 'A TIP is worth 20 points, more than anything else in the game.', test: f => f.tipLog.some(t => t.mine > 0) },
  { id: 'eight', g: 'hive', name: 'Exactly eight', how: 'TIP your HIVE with exactly 8 POLLEN in the CELL and no NECTAR.', learn: 'On an officially balanced HIVE 7 POLLEN hold and the eighth tips it. Count before you shoot.', test: f => f.tipLog.some(t => t.pollen === 8 && !t.nectar && t.mine > 0) },
  { id: 'heavy', g: 'hive', name: 'Heavy cargo', how: 'TIP your HIVE with at least 3 NECTAR in the CELL.', learn: 'NECTAR weighs more. With 3 of them in the CELL, the third POLLEN tips it.', test: f => f.tipLog.some(t => t.nectar >= 3 && t.mine > 0) },
  { id: 'reload', g: 'hive', name: 'Other side up', how: 'Get a ball into the new upper CELL within 3 seconds of your TIP.', learn: 'The other CELL is open as soon as the HIVE swings. Wait on that side with balls on board.', test: f => f.reload > 0 },
  { id: 'p1', g: 'hive', name: 'Pollinator', how: 'Finish a match with 4 TIPS.', learn: '4 TIPS earn the first POLLINATOR ranking point, win or lose.', test: f => M(f) && f.tips >= 4 },
  { id: 'p2', g: 'hive', name: 'Swing state', how: 'Finish a match with 7 TIPS.', learn: '7 TIPS earn the second POLLINATOR ranking point.', test: f => M(f) && f.tips >= 7 },
  { id: 'leftover', g: 'hive', name: 'Leave some in', how: 'End a match with 5 or more balls resting in your upper CELL.', learn: 'Balls still in the upper CELL at the end are 2 points each. Late shots count even without a TIP.', test: f => M(f) && f.score.cell >= 10 },

  { id: 'autotip', g: 'auto', name: 'Early swing', how: 'Finish a TIP in AUTO with one of your balls in it.', learn: 'The 3 staged NECTAR plus your 4 preloads are enough. Pick a routine that launches the preloads.', test: f => M(f) && f.legal && autoTip(f) },
  { id: 'autofull', g: 'auto', name: 'Full AUTO', how: 'LEAVE, AUTO PARK and a TIP in one AUTO.', learn: 'That is 28 points before anybody touches a controller.', test: f => M(f) && f.legal && autoTip(f) && f.autoLeft && f.autoParked },
  { id: 'swarm', g: 'auto', name: 'Swarm', how: 'Collect 16 LEAVE and PARK points in a match.', learn: 'Both robots LEAVE and PARK in AUTO, or PARK again at the end. It is a ranking point.', test: f => M(f) && !!f.score.swarm },

  { id: 'pull4', g: 'flower', name: 'Emptied', how: 'Pull 4 POLLEN out of FLOWERS in one match.', learn: 'Press {flower} close to a FLOWER. The robot lines up and does the work.', test: f => M(f) && f.pulls >= 4 },
  { id: 'cap', g: 'flower', name: 'On top', how: 'End a match with your NECTAR on top of a FLOWER.', learn: 'The highest NECTAR owns the FLOWER, and every ball in it then scores 2 for that ALLIANCE.', test: f => M(f) && f.caps > 0 },
  { id: 'root', g: 'flower', name: 'Root and crown', how: 'End a match with your NECTAR lowest and highest in the same FLOWER.', learn: 'The lowest NECTAR is a separate 5 points, whoever owns the FLOWER. One NECTAR can be both.', test: f => M(f) && f.flowers.some(x => x.bottom === f.alliance && x.owner === f.alliance) },
  { id: 'garden', g: 'flower', name: 'Gardener', how: 'End a match with 6 balls in your GARDEN.', learn: 'Every ball that touches the GARDEN at the end is a point. Push loose ones in when you have nothing better.', test: f => M(f) && f.score.garden >= 6 },

  { id: 'volley', g: 'drive', name: 'Four for four', how: 'Put all 4 balls of a volley in the CELL.', learn: 'Stop, wait for the green light, then shoot.', test: f => f.perfect > 0 },
  { id: 'nomiss', g: 'drive', name: 'Not one wasted', how: 'Finish a match with 8 or more shots and no miss.', learn: 'A miss costs the ball, the shot and the drive to pick it up again.', test: f => M(f) && f.shots >= 8 && f.makes === f.shots },
  { id: 'moving', g: 'drive', name: 'On the move', how: 'Score a ball while driving faster than 0.5 m/s.', learn: 'Auto-aim leads the shot for you. Drive smoothly, not in a zigzag.', test: f => f.moving > 0 },
  { id: 'cycle10', g: 'drive', name: 'Ten-second cycle', how: 'Start two volleys less than 10 seconds apart in a match, with 3 or more volleys.', learn: 'Plan the next pickup before you shoot.', test: f => M(f) && f.volleys >= 3 && f.cycle != null && f.cycle < 10 },
  { id: 'limit', g: 'drive', name: 'Four is enough', how: 'Collect 12 balls in a match without a single warning.', learn: 'A robot may control 4 balls. Holding a fifth is a warning first and a MAJOR FOUL after that.', test: f => M(f) && f.got >= 12 && !f.warnings && !f.fouls },
  { id: 'defended', g: 'drive', name: 'Still scoring', how: 'Put 5 balls in within 4 seconds of having a defender on you.', learn: 'Turn, change direction and use the HIVE frame as a screen.', test: f => M(f) && f.under >= 5 },
  { id: 'pinned', g: 'drive', name: 'Slip the PIN', how: 'Get out of a PIN and score within 6 seconds.', learn: 'A PIN longer than 3 seconds is a MAJOR FOUL on them. Try to move while they count, or it is not a PIN.', test: f => f.afterPin > 0 },
  { id: 'gold', g: 'drive', name: 'First gold', how: 'Win a gold medal in any drill.', learn: 'Two minutes in a drill fix a weakness faster than ten matches.', drill: (r, medals) => r.medal === 'gold' },
  { id: 'allround', g: 'drive', name: 'All-rounder', how: 'Hold a medal in all six drills.', learn: 'Drivers get picked for having no weak spot.', drill: (r, medals) => medals.length >= 6 && medals.every(Boolean) },

  { id: 'latepark', g: 'end', name: 'Under the wire', how: 'Reach your LOADING ZONE for good in the last 3 seconds.', learn: 'PARK is read at 0:00. Any part of the robot over the tape counts.', test: f => M(f) && f.parkClock != null && f.parkClock <= 3 },
  { id: 'both', g: 'end', name: 'Have both', how: 'Score in the last 10 seconds and still PARK.', learn: 'Shoot from a spot near your LOADING ZONE and you never have to choose.', test: f => M(f) && f.parked && f.late != null && f.late <= 10 },
  { id: 'buzzertip', g: 'end', name: 'Still swinging', how: 'Finish a TIP in the last 5 seconds or after the buzzer.', learn: 'A TIP that ends while the field comes to rest still counts for TELEOP.', test: f => M(f) && f.tipLog.some(t => t.mine > 0 && (t.phase === 'settle' || t.phase === 'teleop' && t.clock <= 5)) },

  { id: 'clean', g: 'win', name: 'Clean sheet', how: 'Win without a foul on your ALLIANCE.', learn: 'A MAJOR FOUL gives them 20 points, a whole TIP.', test: f => W(f) && !f.teamFouls && !f.fouls },
  { id: 'comeback', g: 'win', name: 'Comeback', how: 'Win after being 20 or more behind with a minute to go.', learn: 'At 1:00 all NECTAR may enter and FLOWERS open. That minute is worth more than it looks.', test: f => W(f) && f.at60 != null && f.at60 <= -20 },
  { id: 'narrow', g: 'win', name: 'PARK decides', how: 'Win by 5 points or fewer while parked.', learn: 'Without that PARK it was a loss or a tie.', test: f => W(f) && f.parked && f.margin <= 5 },
  { id: 'six', g: 'win', name: 'Full comb', how: 'Take all 6 ranking points in one match.', learn: 'Win 3, SWARM 1, POLLINATOR 1 and 2. Ranking counts points per match, not wins alone.', test: f => W(f) && f.score.rp >= 6 },
  { id: 'solo', g: 'win', name: 'No partner, no problem', how: 'Win alone against two robots.', learn: 'Partners break down at events. Know what you can do on your own.', test: f => W(f) && !f.duo && f.foes.length === 2 && !f.foes.includes('idle') },
  { id: 'worlds', g: 'win', name: 'Giant killer', how: 'Beat two opponents on Hard.', learn: 'They drive the same robots. They just never wait.', test: f => W(f) && f.foes.length === 2 && f.foes.every(x => x === 'worlds') },
  { id: 'starter', g: 'win', needs: s => s.category === 'starter', name: 'Kit of parts', how: 'Win with a starter bot against two team robots.', learn: 'Cycles and clean driving beat a better launcher.', test: f => W(f) && f.starter && f.foeTeams === 2 },
];
/** The feats that can be done with these robots, and those already earned. */
export const openFeats = (specs, doc = Store.get()) => FEATS.filter(f => !f.needs || doc.feats[f.id] || specs.some(f.needs));
export const featById = id => FEATS.find(f => f.id === id);
export const hasFeat = (id, doc = Store.get()) => !!doc.feats[id];
const award = list => { const d = Store.get(), out = []; for (const x of list) if (!d.feats[x.id]) { d.feats[x.id] = Date.now(); out.push(x); } return out; };
/** New feats from a finished match or practice run. */
export const checkFeats = f => award(FEATS.filter(x => x.test && (f.kind !== 'practice' || f.balance !== 'loose') && x.test(f)));
/** New feats from a finished drill. medals = the best medal per drill (null when none), all six. */
export const checkDrillFeats = (result, medals = []) => award(FEATS.filter(x => x.drill?.(result, medals)));
