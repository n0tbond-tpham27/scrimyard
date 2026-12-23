// The entry "Ranked" on the Compete page. Small on purpose: the screens (online.js) load when somebody opens it.
import { status as ask } from '../net/where.js';
export const open = async app => (await import('./online.js')).openRanked(app);
/** What stands at the right of the entry. */
export async function status() { const s = await ask(); return s.state === 'none' ? 'Soon' : s.state === 'down' ? 'Offline' : s.state !== 'up' ? 'Updating' : s.searching ? `${s.searching} searching` : s.night && s.night.at <= Date.now() ? 'Ranked night' : s.online ? `${s.online} online` : null; }
