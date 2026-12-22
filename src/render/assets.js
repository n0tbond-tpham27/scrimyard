// Asset loading: one place that knows how models are packaged.
// Published pages serve models as `<path>.glb.json` = {"glb":"<base64>"}; local development falls back to the raw .glb.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { STATIC } from '../ui/contact.js';

const PACKED_SUFFIX = '.json';
// Robot data can lie beside the scripts of a version, so that new code never meets an old robot.
const DATA = globalThis.__robots || 'assets/robots/', real = path => globalThis.__files?.[path] || path; // the same for the field: the page says where this version's file is
export const assetURL = (path, packed = true) => './' + real(path).replace(/^\.?\//, '') + (packed ? PACKED_SUFFIX : '');

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // models are packed by src/lean-models.mjs; unpacked ones load as well
const cache = new Map();
let packedKnown = STATIC ? false : null; // null = not tried yet, then true/false for the rest of the session

/** ms without a single byte after which a request counts as dead. A slow connection that still delivers is never cut off. */
export const limits = { wait: 20000 };
/** Fetch with byte progress. onProgress(0..1). A request that hangs is made once more, then it fails with `slow` set. */
export async function fetchBytes(url, onProgress, expected = 3e6) { try { return await getBytes(url, onProgress, expected); } catch (e) { if (!e.slow) throw e; return getBytes(url, onProgress, expected); } }
async function getBytes(url, onProgress, expected) {
  const stop = new AbortController(); let t = 0, late; const dead = new Promise((_, no) => { late = () => { no(Object.assign(new Error(`${url} did not answer`), { slow: true })); stop.abort(); }; }), soon = p => { clearTimeout(t); t = setTimeout(late, limits.wait); return Promise.race([p, dead]); }; dead.catch(() => {});
  try { return await readBytes(await soon(fetch(url, { signal: stop.signal })), url, onProgress, expected, soon); } finally { clearTimeout(t); }
}
async function readBytes(res, url, onProgress, expected, soon) {
  if (!res.ok) throw new Error(`${url} (${res.status})`);
  const encoded = res.headers.get('content-encoding');
  const total = (!encoded && +res.headers.get('content-length')) || 0;
  if (!res.body?.getReader) { const b = new Uint8Array(await soon(res.arrayBuffer())); onProgress?.(1); return b; }
  const reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) {
    const { done, value } = await soon(reader.read()); if (done) break;
    parts.push(value); got += value.length;
    onProgress?.(total ? Math.min(1, got / total) : 1 - Math.exp(-2 * got / expected));
  }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  onProgress?.(1); return out;
}
export async function fetchJSON(path, onProgress) { return JSON.parse(new TextDecoder().decode(await fetchBytes('./' + real(path), onProgress, 2e5))); }

function fromBase64(s) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
  const step = 1 << 18, out = new Uint8Array(Math.floor(s.length * 3 / 4)); let n = 0; // step is a multiple of 4
  for (let i = 0; i < s.length; i += step) { const b = atob(s.slice(i, i + step)); for (let k = 0; k < b.length; k++) out[n++] = b.charCodeAt(k); }
  return out.subarray(0, n);
}
async function modelBytes(path, onProgress) {
  if (packedKnown !== false) {
    try {
      const raw = await fetchBytes(assetURL(path), onProgress, 4e6);
      const { glb } = JSON.parse(new TextDecoder().decode(raw)); packedKnown = true;
      return fromBase64(glb);
    } catch (e) { if (packedKnown === true || e.slow) throw e; }
  }
  const b = await fetchBytes(assetURL(path, false), onProgress, 3e6); packedKnown = false; return b;
}

/** Load a GLB once; every caller shares the parsed result (clone gltf.scene before adding it to a scene). */
export function loadGLB(path, onProgress) {
  path = path.replace(/^\.?\//, '');
  if (cache.has(path)) { const p = cache.get(path); p.then(() => onProgress?.(1), () => {}); return p; }
  const p = modelBytes(path, onProgress).then(b => loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''));
  cache.set(path, p); p.catch(() => cache.delete(path));
  return p;
}

// Robot catalogue -----------------------------------------------------------
const specs = new Map();
export async function loadCatalogue() {
  const ids = await fetchJSON(DATA + 'index.json');
  const got = await Promise.all(ids.map(id => fetchJSON(`${DATA}${id}.json`).catch(() => null)));
  got.forEach((s, i) => { if (s) { s.id ??= ids[i]; specs.set(ids[i], s); } });
  return specs;
}
export const getSpec = id => specs.get(id);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v), merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
const built = new Map();
/** Spec with one of its `variants` applied (deep merge; arrays and scalars replaced). Same object every time for the same choice. */
export function withVariant(spec, variantId) {
  const v = spec?.variants?.find(x => x.id === variantId); if (!v?.patch) return spec;
  const k = spec.id + '/' + v.id; if (!built.has(k)) built.set(k, { ...merge(spec, v.patch), id: spec.id, variants: spec.variants, variant: v.id }); return built.get(k);
}
export const setSpec = s => specs.set(s.id, s);
export const allSpecs = () => [...specs.values()];
export const robotModelPath = (spec, lo) => {
  const f = lo ? spec.glbLo || spec.glb : spec.glb || spec.glbLo;
  if (!f) return null; return f.includes('/') ? f.replace(/^\.?\//, '') : 'assets/robots/' + f;
};
