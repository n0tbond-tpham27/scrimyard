// The short way into the physics library. Its own calls (body.setLinvel({x, y, z}) and so on) make a vector on the library's side for every call and give it back afterwards, which costs
// ten times as much as the call itself and leaves work for the garbage collector. Here two vectors are made once and used again and again. The numbers that arrive are the same.
// Bodies that do not belong to a real library (the stand-ins of src/aside/mirror.js and of tests) are asked in the ordinary way.
let A = null, B = null, lib = null;
/** Called by createSim. */
export function useLib(RAPIER) { if (lib === RAPIER) return; lib = RAPIER; A = B = null; const V = RAPIER.VectorOps; if (V?.intoRaw) { A = V.intoRaw({ x: 0, y: 0, z: 0 }); B = V.intoRaw({ x: 0, y: 0, z: 0 }); } }
const real = b => A !== null && b.rawSet !== undefined;
export function setVel(b, x, y, z, wake) { if (real(b)) { A.x = x; A.y = y; A.z = z; b.rawSet.rbSetLinvel(b.handle, A, wake); } else b.setLinvel({ x, y, z }, wake); }
export function setSpin(b, x, y, z, wake) { if (real(b)) { A.x = x; A.y = y; A.z = z; b.rawSet.rbSetAngvel(b.handle, A, wake); } else b.setAngvel({ x, y, z }, wake); }
export function push(b, x, y, z) { if (real(b)) { A.x = x; A.y = y; A.z = z; b.rawSet.rbApplyImpulse(b.handle, A, true); } else b.applyImpulse({ x, y, z }, true); }
export function twist(b, x, y, z, wake = true) { if (real(b)) { A.x = x; A.y = y; A.z = z; b.rawSet.rbApplyTorqueImpulse(b.handle, A, wake); } else b.applyTorqueImpulse({ x, y, z }, wake); }
export function pushAt(b, x, y, z, px, py, pz) { if (real(b)) { A.x = x; A.y = y; A.z = z; B.x = px; B.y = py; B.z = pz; b.rawSet.rbApplyImpulseAtPoint(b.handle, A, B, true); } else b.applyImpulseAtPoint({ x, y, z }, { x: px, y: py, z: pz }, true); }
