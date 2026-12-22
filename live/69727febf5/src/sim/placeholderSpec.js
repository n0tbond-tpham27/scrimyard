// A plausible generic mecanum + hooded-flywheel bot. Every number here is an estimate (no CAD behind it);
// it exists so the sim can run before / without the real CAD-derived specs in assets/robots/*.json.
const W = 0.048, X = 0.168, Z = 0.19;
const wheel = (node, x, z, motor) => ({ node, pos:[x, W, z], r:W, width:0.038, kind:'mecanum', roller:x*z<0?1:-1, side:z<0?'L':'R', motor });
export const PLACEHOLDER_MECANUM = {
  id:'placeholder-mecanum', name:'Generic mecanum', team:null, builder:'Scrimyard', category:'starter',
  blurb:'Stand-in robot: 4 x 312 rpm mecanum, full-width roller intake, hooded single flywheel.',
  source:{ url:null, file:null, published:null }, glb:null, glbLo:null,
  mass:10.5, com:[-0.01, 0.105, 0], inertia:[0.19, 0.30, 0.21], dims:{ l:0.43, w:0.43, h:0.36 },
  colliders:[
    { c:[0, 0.075, -0.2],  h:[0.205, 0.055, 0.012] }, { c:[0, 0.075, 0.2], h:[0.205, 0.055, 0.012] }, // side plates
    { c:[-0.12, 0.11, 0],  h:[0.085, 0.085, 0.185] },                                                  // rear body
    { c:[-0.10, 0.27, 0],  h:[0.085, 0.075, 0.09] },                                                   // shooter
    { c:[0.02, 0.22, 0],   h:[0.05, 0.04, 0.15] },
  ],
  drive:{ type:'mecanum', gear:1, mu:{ long:0.95, lat:0.95 },
    wheels:[ wheel('wheel_fl', X, -Z, 0), wheel('wheel_fr', X, Z, 1), wheel('wheel_bl', -X, -Z, 2), wheel('wheel_br', -X, Z, 3) ],
    motors:[ { model:'gobilda-19.2' }, { model:'gobilda-19.2' }, { model:'gobilda-19.2' }, { model:'gobilda-19.2' } ] },
  intake:{ motor:'gobilda-5.2', gear:1, rollerR:0.024, roller:{ x:0.2, y:0.088, z0:-0.165, z1:0.165 }, mouth:{ c:[0.185, 0.055, 0], h:[0.055, 0.055, 0.165] }, side:'front', accepts:['pollen','nectar'], nodes:['intake_roller'] },
  path:{ capacity:4, points:[[0.11, 0.06, 0], [0.03, 0.075, 0], [-0.05, 0.12, 0], [-0.10, 0.20, 0], [-0.10, 0.30, 0]], speed:1.2, motor:'gobilda-13.7', gear:1 },
  shooter:{ type:'flywheel', motor:'gobilda-1', gear:1, motors:1, wheelR:0.048, inertia:0.00045, dual:false, exit:[-0.07, 0.34, 0],
    elevDeg:{ min:40, max:68, default:55 }, azimuthDeg:0, turret:null, slip:0.47, spin:'back', maxRPM:5400, feedInterval:0.25 },
  flower:{ extract:false, how:'drive the intake against the retrieval opening' },
  nodes:[
    { node:'wheel_fl', axis:[0,0,-1], source:'wheel:0', ratio:1 }, { node:'wheel_fr', axis:[0,0,-1], source:'wheel:1', ratio:1 },
    { node:'wheel_bl', axis:[0,0,-1], source:'wheel:2', ratio:1 }, { node:'wheel_br', axis:[0,0,-1], source:'wheel:3', ratio:1 },
    { node:'intake_roller', axis:[0,0,-1], source:'intake', ratio:1 }, { node:'flywheel', axis:[0,0,-1], source:'flywheel', ratio:1 },
  ],
  prov:{ '*':'estimate: generic FTC robot, not a real design' }, notes:['placeholder, no CAD'],
};
