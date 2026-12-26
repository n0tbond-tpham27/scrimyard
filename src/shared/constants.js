// Shared constants. SI units. World: Y up, +x = right (blue side), -x = red side, +z = audience, y=0 = tile top. (Same frame as official field CAD, in metres.)
// Robot-local: origin on the tile plane under chassis centre, +x = robot FORWARD (intake side), +y up, +z = robot RIGHT. Yaw about +y; yaw 0 faces +x.
export const DT = 1/240, G = 9.81, IN = 0.0254;
export const RHO_AIR = 1.2;
export const BALL = {
  pollen:     { r: 0.0355, m: 0.0249, color: 0xf6c915, label: 'POLLEN' },
  nectarRed:  { r: 0.0457, m: 0.0413, color: 0xd3222a, label: 'NECTAR (red)' },
  nectarBlue: { r: 0.0457, m: 0.0413, color: 0x1f4fd1, label: 'NECTAR (blue)' },
};
// Collision groups: (membership<<16)|filter for Rapier
const S=1,B=2,R=4,H=8;
const SILL = 0x1000;           // bits 4 to 11 belong to the single robots (sim/robot.js)
export const GROUP = {
  STATIC:(S<<16)|(B|R), BALL:(B<<16)|(S|B|R|H), ROBOT:(R<<16)|(S|B|R|H|SILL), HIVE:(H<<16)|(B|R),
  SILL:(SILL<<16)|R,   // the 9 mm bottom ring of a FLOWER for robots: a match loader does not feel it (sim/robot/arm.js)
};
// Motors at 12 V, output-shaft values. gear = internal gearbox ratio (motor turns per output turn)
export const MOTORS = {
  'gobilda-1':    { freeRPM:6000, stallNm:0.144, stallA:9.2, freeA:0.25, gear:1 },
  'gobilda-3.7':  { freeRPM:1620, stallNm:0.53,  stallA:9.2, freeA:0.25, gear:3.7 },
  'gobilda-5.2':  { freeRPM:1150, stallNm:0.77,  stallA:9.2, freeA:0.25, gear:5.2 },
  'gobilda-13.7': { freeRPM:435,  stallNm:1.83,  stallA:9.2, freeA:0.25, gear:13.7 },
  'gobilda-19.2': { freeRPM:312,  stallNm:2.38,  stallA:9.2, freeA:0.25, gear:19.2 },
  'gobilda-26.9': { freeRPM:223,  stallNm:3.72,  stallA:9.2, freeA:0.25, gear:26.9 },
  'gobilda-50.9': { freeRPM:117,  stallNm:6.7,   stallA:9.2, freeA:0.25, gear:50.9 },
  'am-neverest':  { freeRPM:6000, stallNm:0.062, stallA:11.5, freeA:0.4, gear:1 },
  'rev-hd-hex':   { freeRPM:6000, stallNm:0.105, stallA:8.5, freeA:0.4, gear:1 },
  'servo-cr':     { freeRPM:90,   stallNm:1.8,   stallA:2.0, freeA:0.2, gear:1, servo:true },
};
export const MATCH = { AUTO:30, TRANSITION:8, TELEOP:120, FLOWER_OPEN:60 };
export const POINTS = { LEAVE:3, PARK:5, TIP:20, CELL:2, FLOWER_BOTTOM:5, FLOWER:2, GARDEN:1, MINOR:5, MAJOR:20 };
/** Most a driver's trim keys may change auto-aim: rpm, rad sideways, rad up */
export const TRIM = { rpm:60, az:0.02, el:0.02 };
export const RP = { SWARM:16, POLLINATOR1:4, POLLINATOR2:7, WIN:3, TIE:1 };
