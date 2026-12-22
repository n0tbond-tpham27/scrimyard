# Robot physics

Files: `src/sim/robot.js` (class Robot), `src/sim/robot/{motor,drivetrain,intake,shooter,spec,mathx}.js`, `src/sim/aim.js`, `src/sim/placeholderSpec.js`.
Run `node --import ./test/loader.mjs test/robot.test.mjs [quick]` for the checks and `test/robot.bench.mjs [drive|shoot|all] [id|all] [seeds]` for the tables.
"Estimate" below means: chosen by hand to be plausible, not taken from CAD or a data sheet.

## Body and wheels
- One 6-DoF Rapier body per robot, origin on the tile plane. Mass, COM and inertia come from the spec; held balls are added as point masses.
- Chassis boxes collide with walls, robots, balls, hives. Wheels are cylinders for balls and robots, plus a slightly raised box for frame, walls and FLOWERS, so they bump into the foot bar.
- Safety net: a free ball stuck inside a body part for 0.25 s, or in a hollow of the robot for 2 s, is pushed out.
- The floor is felt through one spring/damper per wheel (15 kN/m, damping ratio 0.55, estimates: about 2 mm sink). Load transfer, rocking and tipping follow from that; nothing is scripted.
- Tyre forces: every step a small solver (7 Gauss-Seidel passes) finds the friction impulses of all wheels together with the body and drive shafts, limited by mu x wheel load. Real stiction, so parked robots don't creep. Sliding friction is 85 % of static (estimate).
  - mecanum: grip only along the 45 deg roller axis; the rollers themselves drag with 0.115 x load.
  - traction: friction ellipse, so tanks scrub when turning. Omni: 0.07 x load sideways (estimate). `driven:false` wheels roll freely.
  - swerve (`drive.type:'swerve'`, kind `traction`): modules steer at `drive.steerRateDps` (default 600, estimate), flip instead of turning over 90 deg.
- Losses: rolling resistance 0.07 x load plus 0.3 N per m/s per kg in gears and belts. Set so the simulated Mona Shores robot matches measured top speeds and coast-downs from the public code of FTC 19429/20245 (`test/audit-physics.test.mjs drive`). The robot mass in that comparison is an estimate.
- Default mu 0.95 for mecanum/40A rollers and 1.0 for traction tyres is an estimate in each spec.

## Motors and battery
- Linear torque-speed curve with back-EMF from `MOTORS`; rotor inertia 7e-6 kg m2 at the motor (estimate) times gear squared.
- Battery 13.1 V open circuit falling with charge used, 0.115 ohm in total (estimates). All motors share the sag.
- `telemetry.brownout` = under 7 V. `battery.fuse` counts I2t above 20 A. Both are reported, not enforced.
- Commands are sampled at 48 Hz and act one loop later (21-42 ms), like an OpMode.

## Intake and ball path
- A free ball is only pulled if it is inside the mouth box. The roller pushes it at up to 85 % of surface speed with at most mu x N = 4.8 N (estimates), so it has to be reached. Reverse pushes out.
- Held balls move along `path.points` in one dimension with contact between balls. At most `capacity` (4) in total; a fifth stays in the mouth.
- Optional spec fields: `path.zones` (own motor, speed, grip; undriven stretches coast on gravity and pushing), `path.width` (balls stagger or sit two abreast), `path.gates` (stop position, `openS`), `path.rest`, `path.jams`, `intake.reachesWall`, `path.nectar` (separate channel, emptied by `cmd.flower`, or a second launcher `path.nectar.shooter`). Without them the path is one belt.
- Wide mouths: with `path.width` a ball is taken where it meets the roller and has to slide along the funnel walls until it fits the narrower channel.
- Jams: two balls meeting at the throat from both sides (30 % per encounter), or a listed tight spot (0.6 % x `risk` per ball, doubled with a ball close behind, doubled under 10.5 V; causes that need a second ball, NECTAR or a 4th ball only count then). All estimates. Reverse for 0.2 s clears it; it may also shake loose. `telemetry.jam`, `telemetry.jamCause`.
- FLOWER: `flower.extract` + `cmd.flower` pulls the bottom POLLEN when the mechanism is at the opening. Any robot whose real geometry reaches in can also do it with just the intake. `flower.score {height,cycleS,tip?}` + `cmd.flower` with the intake off lifts a ball over the FLOWER top and drops it (event `place`). Balls come one after another, every `flower.cycleS` (0.5 s where the spec says nothing, estimate). `flower.tips` lists more than one contact point.
- FLOWER button for people: `src/ui/flower.js` (Settings, Game: FLOWER assist) turns the held button into the driver's command: line up, drive in, take or place, stop at 4 in CONTROL. The sim and the network only see the command.
- A NECTAR channel (`path.nectar`) fills independently of the POLLEN path. Only where it leads to a second launcher (one tray for both) the total stays at `path.capacity`. `path.nectar.out` is the way from its gate over the front edge; the ball is let go at its end, clear of the robot, once there is room.

## Launcher
- Exit speed = ratio x wheel surface speed. `exitRatio` wins; else `slip` if >= 0.35 is that ratio; smaller `slip` is a loss on 0.9 (dual) or 0.5 (single + hood).
- Each shot takes ball energy / 0.55 (estimate) out of the wheel, so rpm drops and has to recover. ~50 Hz velocity loop with kS+kF+kP on an encoder with real 28-count quantisation. `ready` is judged on that lagging reading, so it returns roughly 0.15 s or more after a dip, as in team logs (median 0.22 s).
- Robots with a stopper keep the gate open for the whole volley while wheel and aim are good; balls past the gate are committed. Shots are never closer than `feedInterval`. A windmill/indexer turns only while `shoot` is held and passes one ball at a time.
- Scatter comes from: rpm error, ball size (+-2 %) and mass (+-3 %), grip (0.9 % at 3 mm squeeze, up to 1.4 % when squeezed less), entry direction (0.8 deg sideways, 0.7 deg up/down), robot position error for auto-aim (2 cm, 0.7 deg slow drift). All estimates, all seeded.
- Catapult: fixed speed and angle, so it only scores from a band of distances; wind-up time `resetS`; `abreast`, `ballPitch` place the balls in the bucket, `powerByCount` means the team keeps speed constant for any load.
- Turret and hood have rate limits; `turret.continuous` turrets never unwind.

## Aim (`src/sim/aim.js`)
- `solveShot(sim, robot)` -> `{ok, reason, yaw, hood, rpm, speed, tof, margin, dist, yawTol, path}`. Uses the ball's own aerodynamics, aims up to 40 mm below the largest circle, less when the shot has little margin, inside the house-shaped CELL opening, allows for the 4.5 cm rib in front of it, leads for robot motion, and rejects shots blocked by the other HIVE. Refreshed at 20 Hz.
- Reasons: `wrong-side, angle, too-close, too-far, margin, moving, blocked, low, high, tipping, no-hive`.
- `shotEnvelope(sim, robot)` or `robot.envelope` -> `{min,max,best}` distance (robot centre to opening, straight on) or null. `predictPath(sim, robot)` -> preview points.
- Auto-aim turns the turret, or the chassis (fixed launcher, or turret at its limit) while `shoot` is held with balls on board; the driver keeps translation. `spin` alone steers only for `cmd.pilot`. It fires while the robot turns at up to half the turret's own speed (`shooter.turnMax`, 1.5 rad/s without a turret). A person's trims are limited by `TRIM` in shared/constants.js. With `autoAim:false` the wheel speed alone gates the feed.

## Useful extras on Robot
`shootable`, `itemCount`, `launcher`, `envelope`, `tipped`, `preload(balls)`, `reset(pose)` (also resets battery, launcher, arms, timers), `path.clear()`, `headingHold` (on for a robot with a person driving, off for AI drivers and AUTO routines, whose commands carry `cmd.pilot`). Node angles are positive for forward / inward / launching; the sign sits in `nodes[].axis`. Extra node sources: `steer:<i>`, `zone:<i>`, `nectar`, `elevator`.
