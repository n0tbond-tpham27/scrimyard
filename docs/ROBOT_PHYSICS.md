# Robot physics

Files: `src/sim/robot.js` (class Robot), `src/sim/robot/{motor,drivetrain,intake,arm,shooter,spec,mathx}.js`, `src/sim/aim.js`, `src/sim/placeholderSpec.js`.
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
- Match loader as a solid flap (`flower.arm`, `src/sim/robot/arm.js`; Chilicola v2, VESPA, WXYZ Ri3D). All fields are explained at the top of that file.
  - How it works on all three: the flap swings down in front of the intake and lies just above the tile as a ramp towards the robot. Pushed over the 9 mm bottom ring of a FLOWER it gets under the lowest POLLEN, which rolls down to the intake; the next one drops onto the flap and stays there until there is room on board. The ramp is a real shape for the balls.
  - Angles from folded to down: Chilicola 105 deg (side plates on the tile, from the team), VESPA 102 deg and Ri3D 108 deg (chosen: lowest position in which the edge clears the ring and the sides clear the tile). VESPA stood at 79 deg before; a POLLEN does not fit under the plate there. With NECTAR on board VESPA still opens to 79 deg only, so that the NECTAR rolls out over the flap.
  - It takes 0.31 to 0.33 s (330 deg/s, estimate). Before every bit of the swing, down or up, the new position is checked against the field and other robots (`hits`): the flap never turns on into a thing, it only turns away from one. So it cannot move, lift or throw a robot, whichever way it swings. If something is there, it stays where it is and `robot.loaderStop` says what: `flower`, `wall` (also the HIVE frame) or `robot`. In front of a FLOWER it needs the robot 0.40 to 0.41 m from the FLOWER's axis (`armRoom`), 0.10 m further back than for taking balls.
  - In front of a FLOWER and low enough to fit under the middle ring (`low`, about three quarters of the way), it goes on down and stays there until the robot has backed off, also when the button is let go half way. Until 23 December 2026 this was only so from the lowest position on: let go a moment earlier, the flap swung back up under the ring while the stick still pushed, and lifted the robot by up to 68 degrees.
  - Half way down with the stick pushing on, the robot would climb up on its flap (full speed: 5 degrees). Then the flap gives way, as servos do (`LEAN`).
  - It does not feel the 9 mm bottom ring (`GROUP.SILL`): it rides 2 to 9 mm above it, and as one stiff piece with the robot it threw the front up by 3 cm at full speed. What is left is a bump of up to 6 degrees when the ramp meets the lowest ball at more than 1 m/s.
  - The balls it comes down on are left alone (`sweep`). The TILES do not stop it.
  - Estimates: friction 0.15 and that the push lifts the first ball. Tried with nothing but the solid shapes: a push at the stick lifts it as long as the flap is smooth (friction below 0.15 to 0.2). In the game the lift is helped along, so that it works every time.
  - A robot that hangs on a FLOWER with its front in the air all the same is put back on its wheels after 3 s of pushing both ways, as at the HIVE frame (`wedged`).
  - `test/loader-stress.mjs`: thousands of stubborn drivers (stick held, button let go half way, random sticks, pushed by a robot, at the wall, during a TIP); a small piece of it is `test/loader-stress.test.mjs`. `test/loader-arm.test.mjs`; pictures from the side: `src/front/loaderpics.mjs`; success rates as a player: `src/front/loader.mjs`.
- FLOWER button for people: `src/ui/flower.js` (Settings, Game: FLOWER assist) turns the held button into the driver's command: line up, back up if the match loader has no room, lower it, drive in, take or place, stop at 4 in CONTROL, back out, raise it. A stick wins on its axis; only a push towards the FLOWER does not count for the moment in which the match loader needs room. NECTAR on board that has no room to roll out: a little back first. Shoot does not end the job: the robot launches while it takes. With four on board it stays in the FLOWER as long as its HIVE is in reach from there and POLLEN is left, waits for Shoot, and every ball that leaves makes room for the next; with no shot from there it backs out as before. A robot whose turret does not reach round stands up to 0.5 rad turned in the FLOWER. The sim and the network only see the command.
- A NECTAR channel (`path.nectar`) fills independently of the POLLEN path. Only where it leads to a second launcher (one tray for both) the total stays at `path.capacity`. `path.nectar.out` is the way from its gate over the front edge; the ball is let go at its end, clear of the robot, once there is room.

- NECTAR with a launcher of its own (`path.nectar.shooter` with `lift`, Hailstorm): NECTAR waits at the gate of its channel (`stops`: where each one lies in a wide tray), a powered lift takes it up when the POLLEN is gone, or with `together` at the same time: the robot then aims halfway between the headings of the two launchers (`Robot.midline`) and each wheel gets its own speed. `drive.visc` replaces the speed-dependent loss of the drivetrain, `drive.crr` and `drive.roller` its rolling and sideways drag, `drive.boost` multiplies the motor torque: a way to tune a robot for feel, and `prov` has to say so. `shooter.idle`: share of the last wheel speed while no shot is possible (closer than 1 m without a solution, or behind the HIVE). The FLOWER button leaves it alone; the reversed intake brings it back out of the mouth.

## Launcher
- Exit speed = ratio x wheel surface speed. `exitRatio` wins; else `slip` if >= 0.35 is that ratio; smaller `slip` is a loss on 0.9 (dual) or 0.5 (single + hood).
- Backspin = share x flight speed / ball radius. `backspin` (0..1) wins; else 0.12 for two wheels, 0.8 for one wheel + fixed hood. A powered roller opposite the wheel takes spin away: (1 - q) / (1 + q) of full rolling, q = its surface speed / that of the wheel. Much backspin makes balls run back out of a CELL that already holds some.
- Each shot takes ball energy / 0.55 (estimate) out of the wheel, so rpm drops and has to recover. ~50 Hz velocity loop with kS+kF+kP on an encoder with real 28-count quantisation. `ready` is judged on that lagging reading, so it returns roughly 0.15 s or more after a dip, as in team logs (median 0.22 s).
- Robots with a stopper keep the gate open for the whole volley while wheel and aim are good; balls past the gate are committed. Shots are never closer than `feedInterval`. `shooter.paced`: the gate stays open between balls that come at that pace, although the wheel dips (Hailstorm); `shooter.gain` multiplies the gain of the velocity loop. A windmill/indexer turns only while `shoot` is held and passes one ball at a time.
- Scatter comes from: rpm error, ball size (+-2 %) and mass (+-3 %), grip (0.9 % at 3 mm squeeze, up to 1.4 % when squeezed less), entry direction (0.8 deg sideways, 0.7 deg up/down), robot position error for auto-aim (2 cm, 0.7 deg slow drift). All estimates, all seeded.
- Catapult: fixed speed and angle, so it only scores from a band of distances; wind-up time `resetS`; `abreast`, `ballPitch` place the balls in the bucket, `powerByCount` means the team keeps speed constant for any load.
- Turret and hood have rate limits; `turret.continuous` turrets never unwind.

## Aim (`src/sim/aim.js`)
- `solveShot(sim, robot)` -> `{ok, reason, yaw, hood, rpm, speed, tof, margin, dist, yawTol, path}`. Uses the ball's own aerodynamics, aims up to 40 mm below the largest circle, less when the shot has little margin, inside the house-shaped CELL opening, allows for the 4.5 cm rib in front of it, leads for robot motion, and rejects shots blocked by the other HIVE. The whole problem (which arc, is the way free) is solved 20 times a second. While the robot drives, `followShot` follows the chosen arc 48 times a second for the place and speed of that moment, which costs a tenth.
- Reasons: `wrong-side, angle, too-close, too-far, margin, moving, blocked, low, high, tipping, no-hive`.
- `lo`, `hi`: how much too slow or too fast (share of the speed) the ball may leave and still go in. At 1.1 m about 4.5 %.
- `shotEnvelope(sim, robot)` or `robot.envelope` -> `{min,max,best}` distance (robot centre to opening, straight on) or null. `predictPath(sim, robot)` -> preview points.
- Auto-aim turns the turret, or the chassis (fixed launcher, or turret at its limit) while `shoot` is held with balls on board; the driver keeps translation. `spin` alone steers only for `cmd.pilot`. It fires while the robot turns at up to half the turret's own speed (`shooter.turnMax`, 1.5 rad/s without a turret). A person's trims are limited by `TRIM` in shared/constants.js. With `autoAim:false` the wheel speed alone gates the feed.

### On the move
What was wrong until 23 December 2026: bots let go of the aim while a ball was already past the gate (it left with the turret standing and the wheel running down: 2 of 35 of those went in), and with a person driving the solution was up to 50 ms old, the turret did not know that the target angle was changing, the wheel followed a change of speed too late, and the gate only asked whether the wheel had its target speed within 8 %, although 4.5 % too slow is a miss. Full stick one way and then the other (`weave` below) changes the speed the ball needs by up to 10 % in a tenth of a second.
Now, in `robot.js`:
- `trace()`: the speed at which yaw and wheel speed of the solution change goes to the turret as feed-forward, and the wheel target looks 60 ms ahead (`WHEEL_LAG`, estimate).
- The gate and `ready` compare the wheel, as the next ball will find it, with the speed this very shot needs: at most 80 % (`SURE`) of what it forgives. So "Ready" on the display means that the shot fits now. Robots with heavy wheels may still fire their four balls in one go.
- A ball past the gate cannot be held back: launcher, turret and feed stay on the job until it has left, whatever the driver does.
- The wheel target sits 0.7 % high (`BIAS`): a slow ball misses sooner than a fast one.
Turning on the spot and driving at a steady speed cost almost nothing, hard changes of direction still cost some shots. That is the scatter of ball and grip plus what is left of the lag; a wheel cannot brake.

`node --import ./test/loader.mjs test/moving.mjs [volleys] [robots] [patterns] [--why]` is the firing range for this.

| shots that go in, before -> now | Chilicola v2 | VESPA | WXYZ Ri3D |
|---|---|---|---|
| stands still | 98 -> 99 % | 95 -> 92 % | 89 -> 90 % |
| steady speed in any direction | 92 -> 96 % | 93 -> 96 % | 91 -> 93 % |
| drives off while firing | 97 -> 99 % | 85 -> 90 % | 88 -> 91 % |
| brakes while firing | 94 -> 97 % | 94 -> 97 % | 91 -> 95 % |
| full stick one way, then the other, every 0.4 to 1 s | 94 -> 97 % | 70 -> 82 % | 70 -> 87 % |
| turns on the spot | 98 -> 98 % | 85 -> 84 % | 88 -> 89 % |
| drives in an arc and turns | 91 -> 94 % | 93 -> 93 % | 87 -> 93 % |

150 volleys each from random places (130 to 600 shots, so 2 to 3 points of uncertainty). A volley that never became ready is not in the numbers.

## Useful extras on Robot
`shootable`, `itemCount`, `launcher`, `envelope`, `tipped`, `preload(balls)`, `reset(pose)` (also resets battery, launcher, arms, timers), `path.clear()`, `headingHold` (on for a robot with a person driving, off for AI drivers and AUTO routines, whose commands carry `cmd.pilot`). Node angles are positive for forward / inward / launching; the sign sits in `nodes[].axis`. Extra node sources: `steer:<i>`, `zone:<i>`, `nectar`, `elevator`.
