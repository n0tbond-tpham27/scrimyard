# FIELD (src/sim/field.js, src/sim/balls.js, src/render/fieldView.js, assets/field/*)
Metres, world frame of `src/shared/constants.js`. Geometry is measured from the official am-5850 field CAD; rules from Competition Manual TU14.
Tests: `node --import ./test/loader.mjs test/field.test.mjs`.

## API
**Field**: `hives.{red,blue}`, `flowers[4]`, `zones`, `allianceAreas`, `inZone(pos,r,zone)`, `startPose(alliance,slot,length)`, `stage()`, `reset()`.
**Hive**: `angle` rad (> 0 = audience-side CELL up; renderer uses `rotation.x = -angle`), `omega`, `upSide` ±1 (sign of z), `state` 'stable'|'tipping', `tips`, `lastTip`, `opening(side?)` -> `{center,normal,up,width,height,polygon,depth}`, `contents(side?)`, `inCell(pos,side?)`, `load()` (ball moment / tipping moment, 1 = tips), `toLocal`, `toWorld`, `reset()`.
**Flower**: `pos`, `wall`, `normal` (into the FIELD), `topOpening`, `column()` (all balls, bottom first), `scoringBalls()` (manual 10.5.2), `bottomBall()`.
**Balls**: contract API plus `park(ball,pos,state)`, `reintroduce(ball,pos,vel)`, `staged(kind)`, `count(kind,state)`, `returnOut(ball)`, exported `ballAccel(kind,v,w,out)` (shared with aim.js).
`spawn('nectarRed'|'nectarBlue', ...)` re-uses a parked ALLIANCE AREA ball of that colour, so there are never more than 8. Robot pre-loads (4 each) are not staged here.
`startPoseFor(fieldData, alliance, slot, spec)` (exported) gives the G304 start pose before a sim exists; pass the RobotSpec, not a length, because colliders are not centred.
Events: `hiveTip {alliance,upSide,duration,tips,speed}`, `ballOut {ball,kind,alliance,pos,launchedBy,lastTouched}`, `ballReturned`, `fieldReset`.
Options: `hiveCalibration:'official'|'loose'|'varied'`, `pollenReturnDelay` (s), `stage:false`.

## HIVE
A dynamic body on a revolute joint 1.1163 m up, hard stops at ±30°. It is bistable only because its centre of mass is above the pivot.
- `mass * comY * sin 30° = balance`, the ball moment at which it leaves the stop.
- Mass and inertia: CAD volumes x typical densities (**estimate**). That estimate puts the centre of mass 50 mm above the pivot. The height actually used follows from `balance` instead, which is **calibrated** so the simulation passes field-check 2.3-2.6.
- `official`: 3 NECTAR + 2 POLLEN and 7 POLLEN hold; one more POLLEN tips. This holds for hand-toss speeds (up to about 2.4 m/s). A harder hit near the limit can knock it over early, because the margin is only a few percent.
- `varied`: one seeded balance per FIELD between 0.042 and 0.048 kg m, shared by both HIVES (real FIELDS differ).
- Pivot drag 0.6 N m s is an effective value fitted to filmed TIP lags (Mona Shores team repo, `timing-terms.md`): about 3.5-4.5 s from the last ball at tipping weight. What causes the drag is unknown.
- `state` is 'tipping' only when the CELL is past the damper or leaving its stop; creeping back onto the stop reads 'stable'.
- `loose`: 7 POLLEN tips. This is a user assumption, **not** the official calibration. 3 NECTAR + 2 POLLEN tips too, because the two loads have almost the same moment.
- Dampers: viscous, one-way, only beyond 22° (**estimate**, from the CAD damper position and a ~12 mm stroke).
- `hiveTip` fires once per change of stable state, when the opposite damper touches (10.5.1).

## Estimates and simplifications
- Surface restitution/friction (`SURFACE`), spin damping, CELL rolling resistance. Ball restitution 0.64 comes from the pickleball bounce standard (30-34 in from 78 in), as an analogue. Cd 0.47 is a smooth-sphere value, but these balls have 26 holes, so the true drag is uncertain.
- Rolling resistance on tile comes from match film in the Mona Shores team repo: POLLEN 0.0095, NECTAR 0.004 (low confidence).
- A ball pinned between a robot and something solid pushes the robot back with an estimated shell stiffness of 45 N/mm (`Balls._squeeze`).
- FLOWER pipes are rigid. The middle ring uses a 43.2 mm radius instead of the 44.3 mm in the CAD, so solver slop cannot let NECTAR (45.7 mm) through.
- The manual gives the bottom ring as 2.79 in; the CAD hole measures 3.02 in. The CAD value is used.
- CELL skins are 0.5 mm in reality. The colliders keep the true inner faces but are thicker outwards, and thickest 40 mm behind the rim.
- POLLEN that leaves returns after 5 s just inside the wall where it left. The manual only says "earliest safe opportunity".
- Start poses are our choice, legal under G304 for an 18 in robot.

## Rapier notes
- The Field constructor sets contact prediction (2 mm), slop (0.5 mm), lengthUnit 0.3 and 60 Hz contacts for the whole world. With the default, contacts are predicted 20 mm ahead and kept as flat planes, so balls hit edges they should clear.
- FLOWER ring segments are one compound collider per FLOWER. Pipes are capsules.
- Push balls with dynamic bodies: a kinematic body that woke a sleeping ball did not move it.

## Visuals
`field.glb` nodes: `field`, `hive_red`, `hive_blue` (origin on the pivot, modelled level). CAD parts are decimated; tile seams are the real tooth outline as thin ribbons.
AprilTags are OpenCV's 36h11 patterns turned 180°. IDs 30-37 were detected in manual Figures 9-15/9-16; 38-45 come from the same dictionary but have no figure to check against. The banner is plain yellow with hexagons (no logos).
