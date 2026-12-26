// The one call that turns a finished run into a line worth reading. Screens only read what it returns. See docs/PROGRESS.md.
import * as Store from './store.js';
import { pick, noteBests } from './nudge.js';

/** facts from Observer.facts(). Returns {nudge: {kind, text}, bests: [...]} and saves. */
export function finishRun(facts) {
  const { seen } = Store.get(), nudge = pick(facts, { avoid: seen.lastNudge }); if (nudge.id) seen.lastNudge = nudge.id;
  const out = { nudge, bests: facts.kind === 'match' && facts.done ? noteBests(facts) : [] }; Store.commit(); return out;
}
export { Store };
export * as Replay from './replay.js'; export * as Breaks from './breaks.js'; export * as Nudge from './nudge.js';
export { Observer } from './observer.js';
export * as Looks from './looks.js'; // loaded with the store, so an old choice is taken over before the old save is rewritten
export * as Ghost from './ghost.js'; export * as Ghosts from './ghostStore.js';
