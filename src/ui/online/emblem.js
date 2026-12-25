// Emblems of the online ranks, drawn here: a honeycomb that grows. One cell, three, seven, a star, a gem, then bee wings and a crown; the lit cells below count the divisions.
// Shape and number of cells differ from rank to rank, so nobody has to tell colours apart. Every emblem stands on its own dark cell and works on honey and on dark ground.
import { RANKS, rankName } from '../../ranked/points.js';
const hex = (x, y, r, turn = 0) => 'M' + [...Array(6)].map((_, i) => { const a = (i * 60 + turn) * Math.PI / 180; return `${(x + r * Math.cos(a)).toFixed(2)} ${(y + r * Math.sin(a)).toFixed(2)}`; }).join('L') + 'Z';
const INK = '#23160B', WAX = '#FFF3CF';
//                 rim        ground     bright     deep
const SKIN = [['#B8713A', '#3E2210', '#E09A5E', '#8F4F22'], ['#B9C4CE', '#2B333B', '#EEF3F7', '#8796A4'], ['#F5B414', '#4F3300', '#FFDD6E', '#D08A00'], ['#37C3B2', '#06393A', '#9FF3E4', '#1D8F88'], ['#5C97FF', '#0D2355', '#B9D6FF', '#2F62D0'], ['#EE4C95', '#4A0B2B', '#FFB0D3', '#B81F63'], ['#E2402B', '#460B08', '#FFC24A', '#B02414'], ['#A874FF', '#230A4D', '#FFD45A', '#7A3FE0']];
const cell = (x, y, r, f, o = 1) => `<path d="${hex(x, y, r, 30)}" fill="${f}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const wing = f => `<path d="M42 50C34 30 20 24 15 31C12 42 24 54 42 57ZM41 59C30 57 22 60 23 65C27 70 36 68 43 62Z" fill="${f}"/>`, wings = f => wing(f) + `<g transform="matrix(-1 0 0 1 100 0)">${wing(f)}</g>`, gem = (b, d) => `<path d="M36 27H64L75 42L50 72L25 42Z" fill="${d}"/><path d="M36 27H64L60 42H40Z" fill="${WAX}"/><path d="M36 27L40 42H25ZM64 27L75 42H60ZM40 42H60L50 72Z" fill="${b}"/>`;
const ART = [
  ([, g, b, d]) => cell(50, 48, 22, d) + cell(50, 48, 17, b) + cell(50, 48, 8, g), // one cell
  ([, g, b, d]) => [[50, 34, b], [38, 55, d], [62, 55, d]].map(([x, y, f]) => cell(x, y, 12.5, f) + cell(x, y, 5, g)).join(''), // three cells
  ([, , b, d]) => [[50, 47, b], [50, 28.5, d], [66, 37.700, b], [66, 56.300, d], [50, 65.500, b], [34, 56.300, d], [34, 37.700, b]].map(([x, y, f]) => cell(x, y, 9.4, f)).join(''), // seven cells
  ([, g, b, d]) => `<path d="M50 19L58 40L79 48L58 56L50 77L42 56L21 48L42 40Z" fill="${b}"/><path d="M50 19V77L42 56L21 48H79L58 40Z" fill="${d}" opacity=".55"/>${cell(50, 48, 9, g)}`, // a star
  ([, , b, d]) => gem(b, d), // a gem
  ([, g, b, d]) => wings(b) + cell(50, 49, 17, d) + cell(50, 49, 12, WAX) + cell(50, 49, 6, g), // a cell with wings
  ([r, , b]) => wings(r) + `<path d="M36 33L43 38L50 25L57 38L64 33V52Q62 64 50 71Q38 64 36 52Z" fill="${b}"/>` + cell(50, 51, 8, r), // a shield with wings
  ([, , b, d]) => `<path d="M28 62L24 33L38 44L50 24L62 44L76 33L72 62Z" fill="${b}"/><path d="M28 62H72V69H28Z" fill="${d}"/>${cell(50, 52, 7, d)}${cell(35.500, 54, 4.500, d)}${cell(64.500, 54, 4.500, d)}<circle cx="24" cy="32" r="3.600" fill="${WAX}"/><circle cx="50" cy="22" r="4" fill="${WAX}"/><circle cx="76" cy="32" r="3.600" fill="${WAX}"/>`, // a crown
];
/** k = rankOf(...) from ranked/points.js (or {i, div}); not placed: an empty cell */
export function emblem(k, size = 64) {
  const wrap = (inner, name) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${name}">${inner}</svg>`, row = (n, on, y, bright) => [...Array(n)].map((_, i) => `<path d="${hex(50 + (i - (n - 1) / 2) * 13, y, 6.600, 30)}" fill="${i < on ? bright : 'none'}" stroke="${bright}" stroke-width="1.800"${i < on ? '' : ' opacity=".6"'}/>`).join('');
  if (k?.i == null) return wrap(`<path d="${hex(50, 48, 46)}" fill="${INK}"/><path d="${hex(50, 48, 39)}" fill="none" stroke="${WAX}" stroke-width="2.500" stroke-dasharray="7 5"/><path d="M42 41Q42 32 50 32T58 41Q58 46 50 50V55M50 62V63" stroke="${WAX}" stroke-width="5.500" fill="none" stroke-linecap="round"/>`, 'Unranked');
  const s = SKIN[k.i]; return wrap(`<path d="${hex(50, 48, 48)}" fill="${s[0]}"/><path d="${hex(50, 48, 43)}" fill="${INK}"/><path d="${hex(50, 48, 39.500)}" fill="${s[1]}"/>${ART[k.i](s)}${k.div ? `<path d="M26 80H74L68 97H32Z" fill="${INK}"/>${row(3, k.div, 88, s[0])}` : ''}`, `${rankName({ placed: true, ...k, name: RANKS[k.i] })}`);
}
