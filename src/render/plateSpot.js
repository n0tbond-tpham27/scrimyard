// Where the two number plates of a robot without a sign of its own go (robotView.js). Data only, so that tools can ask it too.
/** Where a 14 x 6 cm sign fits on the robot's sides. */
export function plateSpot(spec) {
  let z = 0, top = 0; for (const c of spec.colliders || []) { z = Math.max(z, Math.abs(c.c[2]) + c.h[2]); top = Math.max(top, c.c[1] + c.h[1]); }
  for (const w of spec.drive?.wheels || []) z = Math.max(z, Math.abs(w.pos[2]) + w.width / 2);
  z ||= (spec.dims?.w || .4) / 2; top ||= spec.dims?.h || .3; return { z: z + .006, y: Math.min(.17, Math.max(.09, top * .55)) };
}

