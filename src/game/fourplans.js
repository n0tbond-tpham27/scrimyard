// Plans of the AUTO routine "4 TIPS", one per robot. Red's side, metres and radians. Found with scratch search; see docs/GAME.md
const P = Math.PI;
export const PLANS = {
  lambdabot: { start: { x: -1.28, z: 1.8, slot: 1, turn: 2 }, K: { flyV: 1.6, flyM: 0.025 }, slide: 1.6, acc: 1.9, fill: [1.12], stages: [
    [['shoot', -1.4, 1.36, -P / 2]],
    [['run', [-1.59, 1.36, -P / 2], [-1.59, 1.62, -P / 2, 0.5, 0.15]], ['shoot', -0.9, -1.1, P / 2, 0.6, [-1.15, 0.4], [-1.1, -0.7]], ['flower', 'F_rear'], ['shoot', -0.7, -1.3, P / 2]],
    [['run', [-1.25, -0.9, P], [-1.62, -0.9, P, 0.5, 0.15]], ['shoot', -1.15, 0.95, P, 0.3, [-1.2, -0.4]], ['flower', 'F_red'], ['shoot', -1.2, 0.95, P]],
    [['loads']]] },
};
PLANS.vespa = PLANS['wxyz-ri3d'] = PLANS.lambdabot;
