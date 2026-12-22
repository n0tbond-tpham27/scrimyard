// The one call that turns a finished run into progress. Screens only read what it returns. See docs/PROGRESS.md.
import * as Store from './store.js';
import { gradeMatch, gradeDrill } from './skills.js';
import { checkFeats, checkDrillFeats } from './feats.js';
import { checkGoals } from './mastery.js';
import { pick, noteBests } from './nudge.js';
import { openIds, newLooks } from './looks.js';

/** facts from Observer.facts(). Returns {nudge:{kind,text}, classes:[{id,name,from,to}], feats:[...], goals:[...], looks:[...], bests:[...]} and saves. */
export function finishRun(facts, spec, { robotName = spec?.name, save = true } = {}) {
  const avoid = Store.get().seen.lastNudge, before = openIds(), nudge = pick(facts, { robotName, avoid }); if (nudge.id) Store.get().seen.lastNudge = nudge.id.replace(/[^\w:.-]/g, '');
  const real = facts.kind === 'match' ? facts.done : facts.shots > 0, out = { nudge, classes: [], feats: [], goals: [], looks: [], bests: [] }; if (!real) return out;
  out.classes = gradeMatch(facts); out.feats = checkFeats(facts); out.goals = checkGoals(spec, facts); out.bests = facts.kind === 'match' ? noteBests(facts) : []; out.looks = newLooks(before); if (save) Store.commit('run'); return out;
}
/** result = DrillRun.result(), medals = best medal per drill including this one. */
export function finishDrill(id, result, spec, medals = []) {
  const before = openIds(), out = { classes: gradeDrill(id, result), feats: checkDrillFeats(result, medals), goals: checkGoals(spec, { drill: id, medal: result.medal }), looks: [] }; out.looks = newLooks(before); Store.commit('drill'); return out;
}
export { Store };
export * as Skills from './skills.js'; export * as Feats from './feats.js'; export * as Mastery from './mastery.js'; export * as Looks from './looks.js'; export * as Daily from './daily.js'; export * as Ghost from './ghost.js'; export * as Replay from './replay.js'; export * as Breaks from './breaks.js'; export * as Nudge from './nudge.js';
export { Observer } from './observer.js'; export { seededDrill } from './seeded.js';
