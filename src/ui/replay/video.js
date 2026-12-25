// Saves what the replay shows as a short video (or a picture), with the score, the clock and a small Scrimyard mark. Made on this device; nothing is sent anywhere.
import { wordmarkSVG } from '../brand.js';
import { showClock } from '../clock.js';
import { say } from '../lang.js';
const TYPES = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'], FPS = 30, FACE = '"Barlow Semi Condensed","Arial Narrow",sans-serif';
/** The kind of video this browser can make, or null. */
export const kind = () => typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? null : TYPES.find(t => MediaRecorder.isTypeSupported?.(t)) || null;
const image = svg => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')); });
let logo; const mark = () => logo ||= image(wordmarkSVG({ height: 60, ball: '#fff', title: 'Scrimyard', ink: '#fff', color: '#fff' }));

/** Draws the picture of the game and the lines over it on a canvas of its own. */
export class Painter {
  constructor(v, max = 1280) { this.v = v; this.max = max; this.c = document.createElement('canvas'); this.g = this.c.getContext('2d', { alpha: false }); }
  async ready() { this.logo = await mark(); return this; }
  size(src) { const a = src.width / src.height, k = Math.min(1, this.max / Math.max(src.width, src.height)); this.c.width = Math.round(src.width * k / 2) * 2; this.c.height = Math.round(this.c.width / a / 2) * 2; }
  paint(src) {
    const { g, c, v } = this; if (!this.sized) { this.sized = true; this.size(src); } const W = c.width, H = c.height, u = Math.min(W, H * 1.6) / 1280, m = v.stage.match; g.drawImage(src, 0, 0, W, H); const w = 170 * u, h = 62 * u, cw = 150 * u, x = W / 2 - cw / 2 - w, y = 18 * u, text = (t, X, Y, px, al = 'center', col = '#fff', wt = 700) => { g.font = `${wt} ${Math.round(px * u)}px ${FACE}`; g.textAlign = al; g.fillStyle = col; g.fillText(t, X, Y); }; g.textBaseline = 'middle';
    g.fillStyle = '#D3222A'; g.fillRect(x, y, w, h); g.fillStyle = '#1F4FD1'; g.fillRect(x + w + cw, y, w, h); g.fillStyle = '#F7B718'; g.fillRect(x + w, y, cw, h); text(String(m.score.red.total), x + w / 2, y + h / 2 + 2 * u, 50); text(String(m.score.blue.total), x + w * 1.5 + cw, y + h / 2 + 2 * u, 50); text(showClock(m.phase, m.clock), x + w + cw / 2, y + h / 2 + 2 * u, 42, 'center', '#23160B');
    const S = v.show, k = S ? say(S.list[S.i].text) : v.panel.say.textContent; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 8 * u; let px = S ? 40 : 28; g.font = `700 ${px * u}px ${FACE}`; const room = W - 330 * u; while (px > 16 && g.measureText(k).width > room) { px -= 2; g.font = `700 ${px * u}px ${FACE}`; } text(k, 28 * u, H - 40 * u, px, 'left'); if (this.logo) { const lh = 40 * u, lw = lh * (this.logo.naturalWidth / this.logo.naturalHeight || 5); g.drawImage(this.logo, W - lw - 24 * u, H - lh - 20 * u, lw, lh); } else text('Scrimyard', W - 24 * u, H - 40 * u, 34, 'right'); g.shadowBlur = 0;
  }
}
/** A picture of now. Promise of a PNG. */
export async function still(v) { const p = await new Painter(v, 1600).ready(); return new Promise((ok, no) => { v.video = { frame(src) { v.video = null; try { p.paint(src); p.c.toBlob(b => b ? ok(b) : no(new Error('no picture')), 'image/png'); } catch (e) { no(e); } }, stop() { v.video = null; } }; setTimeout(() => { if (v.video) { v.video = null; no(new Error('no picture')); } }, 5000); }); }
/** Films the replay from now on. {end: promise of a Blob (null when thrown away), stop(discard)}. Runs in real time. */
export async function record(v, { seconds = 60, onTime = null } = {}) {
  const type = kind(); if (!type) throw new Error('This browser cannot make videos.'); const p = await new Painter(v, v.app.mobile ? 960 : 1280).ready(); p.sized = true; p.size(v.app.renderer.domElement); const stream = p.c.captureStream(FPS), R = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: v.app.mobile ? 4e6 : 7e6 }), parts = []; let last = 0, t0 = 0, over = false, drop = false, ok; const end = new Promise(r => { ok = r; });
  R.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; R.onstop = () => { for (const t of stream.getTracks()) t.stop(); ok(drop || !parts.length ? null : new Blob(parts, { type: type.split(';')[0] })); }; const stop = d => { if (over) return; over = true; drop = !!d; if (v.video === me) v.video = null; if (R.state === 'inactive') { ok(null); return; } R.stop(); };
  const me = v.video = { frame(src) { const now = performance.now(); if (over || now - last < 1000 / FPS - 4) return; last = now; try { p.paint(src); } catch (e) { console.warn('video', e); return stop(true); } if (!t0) { t0 = now; R.start(1000); } onTime?.((now - t0) / 1000); if ((now - t0) / 1000 >= seconds) stop(); }, stop }; return { end, stop, type, get size() { return [p.c.width, p.c.height]; } };
}
