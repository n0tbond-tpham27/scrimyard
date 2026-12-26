// The Vietnamese of the game. Loaded only when somebody plays in Vietnamese (lang.js). The sentences stand in vi/, one file per part of the game.
import home from './vi/home.js';
import modes from './vi/modes.js';
import watch from './vi/watch.js';
import analysis from './vi/analysis.js';
import driving from './vi/driving.js';
import together from './vi/together.js';
import lab from './vi/lab.js';
import online from './vi/online.js';
import tourney from './vi/tourney.js';
import report from './vi/report.js';
export default { ...home, ...modes, ...watch, ...analysis, ...driving, ...together, ...lab, ...online, ...tourney, ...report };
/** Styles that only Vietnamese needs. The headline font of the game knows no Vietnamese letters: another heavy one takes its place. Lines of capitals with marks above and below (Ế, Ộ) need a little more height. */
export const css = `html[lang=vi]{--disp:"Dela Gothic One","Barlow Semi Condensed","Arial Black",sans-serif}
html[lang=vi] :is(h1,h2,h3,.disp){line-height:1.22}
html[lang=vi] :is(h1,h2,h3,.disp,.banner,.foulcard b,.who b){word-spacing:.12em}
html[lang=vi] :is(.side.me>span)::after{content:"Bạn"}
@media (max-height:520px) and (orientation:landscape){html[lang=vi] .bdmine>:not(.bdrow){grid-column:1/-1}html[lang=vi] .bdmine:has(>.bdrow)>:not(.bdrow){grid-column:1}html[lang=vi] .bdmine>b.none{font-size:19px}}`;
