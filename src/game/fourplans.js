// Plans of the AUTO routine "4 TIPS (alone)" (fourtips.js), one per robot. Places on Red's side in metres (x to the blue side, z to the audience), headings in radians. Found by a search in the simulation: docs/GAME.md
const P = Math.PI, H = P / 2;
export const PLANS = {
  'lambdabot': { start: { x: -1.274, z: 1.8, slot: 1, turn: 2 }, K: { flyV: 1.885, flyM: 0.025 }, slide: 2.893, acc: 1.187, under: 1.005, fill: [1.12], accRun: 2.2, trip: { ACC: 1.9, THINK: 0.15 }, stages: [
    [['shoot', -1.474, 1.389, -H]],
    [['run', [-1.607, 1.474, -H], [-1.59, 1.62, -H, 0.835, 0.15]], ['shoot', -0.677, -1.053, H, 0.066, [-1.244, 0.787], [-1.143, -0.37]], ['flower', 'F_rear'], ['shoot', -0.7, -1.3, H]],
    [['run', [-1.175, -0.97, P], [-1.656, -0.91, P, 0.859, 0.15]], ['shoot', -0.904, 1.088, P, 0.056, [-1.159, 0.008]], ['flower', 'F_red'], ['shoot', -1.107, 0.841, P, 0.056]],
    [['loads']]] },
  'vespa': { start: { x: -1.184, z: 1.8, slot: 1, turn: 2 }, K: { flyV: 0.886, flyM: 0.019 }, slide: 3.167, acc: 1.276, accRun: 1.985, under: 0.995, fill: [1.12], stages: [
    [['shoot', -1.328, 1.332, -H, 0.3]],
    [['run', [-1.6, 1.289, -H], [-1.6, 1.62, -H, 0.845, 0.15]], ['shoot', -1.073, -1.508, 0.871, 0.183, [-1.179, 0.712], [-1.282, -0.693]], ['flower', 'F_rear'], ['shoot', -0.878, -1.512, 2.745, 0.421]],
    [['run', [-1.29, -0.918, P], [-1.647, -0.9, P, 0.804, 0.15]], ['shoot', -1.262, 1.489, 3.145, 0.616, [-1.136, -0.26]], ['flower', 'F_red'], ['shoot', -1.127, 1.328, 3.715, 0.295]],
    [['loads']]] },
  'wxyz-ri3d': { start: { x: -1.142, z: 1.8, slot: 1, turn: 0 }, K: { flyV: 0.904, flyM: 0.019 }, slide: 3.608, acc: 1.55, accRun: 2.334, under: 1.002, fill: [1.12], stages: [
    [['shoot', -1.001, 1.377, H, 0.2]],
    [['run', [-1.6, 1.363, -H], [-1.61, 1.62, -H, 0.836, 0.15]], ['shoot', -1.069, -1.512, 0.567, 0.177, [-1.125, 0.474], [-1.365, -0.883]], ['flower', 'F_rear'], ['shoot', -1.072, -1.523, 0.714, 0.005]],
    [['run', [-1.353, -0.963, P], [-1.641, -0.9, P, 0.916, 0.15]], ['shoot', -1.327, 1.236, 2.45, 0.605, [-1.1, -0.093]], ['flower', 'F_red'], ['shoot', -1.133, 1.394, 2.624, 0.324]],
    [['loads']]] },
};
