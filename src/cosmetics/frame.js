// The room of the hat on a robot. Numbers only, no THREE: the game, the tools and the test use the same.
/** [x, y, z] of ROOM.hat in kit.js, the test compares them. */
export const SIZE = [.15, .13, .15];
/** the room at origin `at` (middle of its underside), scaled by s: [min, max] */
export function room(at, s = 1) {
  const [x, y, z] = SIZE.map(v => v * s), [px, py, pz] = at; return [[px - x / 2, py, pz - z / 2], [px + x / 2, py + y, pz + z / 2]];
}
