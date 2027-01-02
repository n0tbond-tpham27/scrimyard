// Where the hat sits on each robot, chosen by eye; test/cosmetics.test.mjs proves that it touches, hides nothing and stays out of the way.
// Fixed to the chassis. at: middle of the underside of the hat, metres; s: scale; lean: degrees about x (to the side) and about z (to the back is positive), like a hat worn aslant.
// lower: open hats that go deeper over the post, until they rest on it.
export const MOUNTS = {
  'lambdabot': { at: [-0.168, 0.23, 0], s: 1.2, lean: [0, 14] },
  'vespa': { at: [0.108, 0.304, 0], s: 1.1, lean: [0, 14] },
  'carvoeiros': { at: [0.153, 0.21, 0], s: 1, lean: [0, -22] },
  'hailstorm': { at: [-0.215, 0.3, 0], s: 1, lean: [0, 18], lower: { 'h2-bunny': .008, 'h2-snail': .008 } },
  'flaming-tacos': { at: [0.128, 0.184, 0], s: 1, lean: [0, -8], lower: { 'h2-bunny': .006 } },
  'night-light': { at: [0.21, 0.18, 0], s: .85, lean: [0, -10], tight: true }, // tight: turret and match loader sweep everything else, so the hat is a little smaller and sits low
  'wxyz-ri3d': { at: [-0.14, 0.4, 0.09], s: 1, lean: [20, 20], lower: { 'h3-headphones': .055, 'h3-beekeeper': .045 } },
};
