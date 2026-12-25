// The screen as the game sees it. On a phone the game always lies on its side: held upright (or with rotation locked), the whole page is turned a
// quarter instead, so nothing changes when the phone follows. Everything that needs sizes, positions or pointers asks here, never the window.
import { prefs, isTouch } from './store.js';

export const view = { W: innerWidth, H: innerHeight, turned: false };
export const isPhone = () => (isTouch() || location.hash.includes('test-touch')) && Math.min(innerWidth, innerHeight) < 560;
/** A pointer event in the game's own pixels. */
export const pt = e => view.turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
/** An element's box in the game's own pixels. */
export function rect(el) { const r = el.getBoundingClientRect(); if (!view.turned) return { x: r.x, y: r.y, width: r.width, height: r.height }; return { x: r.top, y: innerWidth - r.right, width: r.height, height: r.width }; }

// Media queries still see the upright window. Swapping the words in them lets the browser answer for the turned page.
const SWAP = { width: 'height', height: 'width', landscape: 'portrait', portrait: 'landscape' }, turnQuery = q => q.replace(/\b(width|height|landscape|portrait)\b/g, w => SWAP[w]), asked = new WeakMap();
function queries(rules, on) { for (const r of rules) { if (r.media && r.cssRules) { if (!asked.has(r)) asked.set(r, r.media.mediaText); const q = asked.get(r), want = on ? turnQuery(q) : q; if (want !== q || r.media.mediaText !== q) r.media.mediaText = want; } if (r.cssRules) queries(r.cssRules, on); } }
function sheets(on) { for (const s of document.styleSheets) try { queries(s.cssRules, on); } catch {} } // a stylesheet of another site cannot be read and needs no change

export function refresh() {
  const w = innerWidth, h = innerHeight, on = prefs.screen !== 'auto' && !location.hash.includes('upright') && isPhone() && h > w, root = document.documentElement, b = document.body.style;
  if (on !== view.turned || on) { root.classList.toggle('turned', on); b.width = on ? h + 'px' : ''; b.height = on ? w + 'px' : ''; b.transform = on ? `translateX(${w}px) rotate(90deg)` : ''; }
  if (on !== view.turned) { view.turned = on; sheets(on); }
  view.W = on ? h : w; view.H = on ? w : h; return view;
}
document.addEventListener('load', e => { if (view.turned && e.target.rel === 'stylesheet') sheets(true); }, true); // screens bring their own styles later

// ---- full screen ------------------------------------------------------------------------------------------------------------
const root = document.documentElement, ask = root.requestFullscreen || root.webkitRequestFullscreen;
export const canFull = () => !!ask && !!(document.fullscreenEnabled ?? document.webkitFullscreenEnabled);
export const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement) || matchMedia('(display-mode: fullscreen),(display-mode: standalone)').matches || navigator.standalone === true;
/** iPhones give no full screen to pages, but do to a page opened from the home screen. Inside another site's frame that does not work either. */
export const viaHome = () => !canFull() && !isFull() && /iPhone|iPod/.test(navigator.userAgent) && window.top === window;
let wanted = false;
/** Did full screen end without the game's own button: Back or a swipe on a phone, Esc on a computer? Says so once. */
export const fellOut = () => { if (!wanted || document.fullscreenElement || document.webkitFullscreenElement) return false; wanted = false; return true; };
/** Call from a tap. Also holds the screen sideways where the phone allows it. */
export async function goFull() { if (!canFull() || isFull()) return; try { await ask.call(root, { navigationUI: 'hide' }); wanted = true; await screen.orientation?.lock?.(prefs.screen === 'auto' ? 'any' : 'landscape'); } catch {} }
export async function leaveFull() { wanted = false; try { screen.orientation?.unlock?.(); await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch {} }
export const toggleFull = () => document.fullscreenElement || document.webkitFullscreenElement ? leaveFull() : goFull();
