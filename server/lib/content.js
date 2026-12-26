// Robots, field and the version fingerprint, read from the game's own files.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const json = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')), isObj = v => v && typeof v === 'object' && !Array.isArray(v), merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
/** Players get Chilicola v2's data without working notes; the server uses the same cut, so both compute with the same numbers. */
export function forPlayers(rel, buf) {
  if (!/(^|\/)robots\/lambdabot\.json$/.test(path.posix.normalize(rel.replaceAll('\\', '/')))) return buf; const s = JSON.parse(buf); s.notes = ['Simplified body. Drive, ball path and launcher behaviour are modelled on the real robot.']; s.prov = {}; delete s.variants; s.source = { published: 'Built with the team, FTC 36789' }; s.blurb = 'Lambda Robotics\' own robot: quick mecanum drive, fast POLLEN intake, turret shooter, and a loader that also empties FLOWERS.'; if (s.path) { delete s.path.jams; for (const g of s.path.gates || []) g.kind = 'stopper'; }
  const strip = o => { if (!o || typeof o !== 'object') return; if (!Array.isArray(o)) for (const k of ['how', 'why', 'squeezeMm']) delete o[k]; Object.values(o).forEach(strip); }; strip(s); return Buffer.from(JSON.stringify(s));
}
export function loadContent() {
  const specs = new Map(); for (const id of json('assets/robots/index.json')) { try { const f = `assets/robots/${id}.json`, s = JSON.parse(forPlayers(f, fs.readFileSync(path.join(ROOT, f)))); s.id ??= id; specs.set(id, s); } catch (e) { console.warn('robot', id, e.message); } }
  const built = new Map(); /* same rule as withVariant() in src/render/assets.js */
  const resolve = (id, variant) => { const s = specs.get(id); if (!s) return null; const v = s.variants?.find(x => x.id === variant); if (!v?.patch) return s; const k = id + '/' + variant; if (!built.has(k)) built.set(k, { ...merge(s, v.patch), id: s.id, variants: s.variants, variant: v.id }); return built.get(k); };
  return { specs, resolve, ids: [...specs.keys()], starters: [...specs.values()].filter(s => s.category !== 'team').map(s => s.id), fieldData: json('assets/field/field.json') };
}
/** Changes only when a match would go differently: physics, rules, AI drivers, robots, field, wire format. The page gets the same number when it is published (tools/publish.mjs), so both can say whether they agree. */
export function simId() { const h = createHash('sha1'), add = p => h.update(p).update(forPlayers(p, fs.readFileSync(path.join(ROOT, p)))), walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).forEach(e => { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(js|json)$/.test(e.name) && !/\.(glb|path)\.json$/.test(e.name)) add(p); }); for (const d of ['src/sim', 'src/game', 'src/shared', 'assets/robots']) walk(d); for (const f of ['src/net/codec.js', 'src/net/hostLink.js', 'assets/field/field.json']) add(f); return h.digest('hex').slice(0, 8); }
/** changes whenever any file of the game changes; replays are only compared within one of these */
export function buildId() { const h = createHash('sha1'), walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).forEach(e => { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(js|json)$/.test(e.name) && !e.name.endsWith('.glb.json')) h.update(p).update(fs.readFileSync(path.join(ROOT, p))); }); for (const d of ['src', 'assets']) walk(d); return h.digest('hex').slice(0, 10); }
