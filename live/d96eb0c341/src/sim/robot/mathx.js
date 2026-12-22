// Tiny allocation-light vector helpers. Vectors are [x,y,z] arrays; R is a row-major 3x3 in a Float64Array(9).
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const wrap = a => { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; };
export const DEG = Math.PI / 180;
export const finite = (v, d = 0) => Number.isFinite(v) ? v : d;
export function quatToR(q, R) {
  const { x, y, z, w } = q;
  R[0]=1-2*(y*y+z*z); R[1]=2*(x*y-z*w);   R[2]=2*(x*z+y*w);
  R[3]=2*(x*y+z*w);   R[4]=1-2*(x*x+z*z); R[5]=2*(y*z-x*w);
  R[6]=2*(x*z-y*w);   R[7]=2*(y*z+x*w);   R[8]=1-2*(x*x+y*y);
  return R;
}
export const rot = (R, v, o = [0,0,0]) => { const a=v[0],b=v[1],c=v[2]; o[0]=R[0]*a+R[1]*b+R[2]*c; o[1]=R[3]*a+R[4]*b+R[5]*c; o[2]=R[6]*a+R[7]*b+R[8]*c; return o; };
export const rotT = (R, v, o = [0,0,0]) => { const a=v[0],b=v[1],c=v[2]; o[0]=R[0]*a+R[3]*b+R[6]*c; o[1]=R[1]*a+R[4]*b+R[7]*c; o[2]=R[2]*a+R[5]*b+R[8]*c; return o; };
export const yawQuat = a => ({ x:0, y:Math.sin(a/2), z:0, w:Math.cos(a/2) });
/** heading of the robot's +x axis; + = CCW seen from above. forward = (cos yaw, 0, -sin yaw) */
export const yawOf = R => Math.atan2(-R[6], R[0]);
/** standard normal from a seeded uniform source */
export const gauss = rng => Math.sqrt(-2 * Math.log(1 - rng() * 0.999999)) * Math.cos(2 * Math.PI * rng());
/** deterministic per-ball constant in [-1,1] */
export const hash1 = (n, k) => { let t = Math.imul((n|0) + 1, 0x9E3779B1) ^ Math.imul(k, 0x85EBCA6B); t ^= t >>> 15; t = Math.imul(t, 0x2C1B3C6D); t ^= t >>> 12; t = Math.imul(t, 0x297A2D39); t ^= t >>> 15; return (t >>> 0) / 2147483648 - 1; };
