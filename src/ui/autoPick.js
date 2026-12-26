// What your robot does in AUTO: one setting for every kind of match (prefs.setup.auto), and one control for it on every page that starts one. 'drive', the default: you drive in AUTO too. docs/MODES.md
import { select } from './dom.js';
import { prefs, save } from './store.js';

/** The choice of this player. Whatever the list does not know means that they drive. */
export const autoOf = app => app.autos?.some(a => a.id === prefs.setup.auto) ? prefs.setup.auto : 'drive';
/** then(id): after it was saved. value: when something else than the setting is shown (the server's profile). */
export const autoSelect = (app, then = null, value = autoOf(app)) => app.autos?.length ? select('Your AUTO', app.autos.map(a => [a.id, a.name]), value, v => { prefs.setup.auto = v; save(); then?.(v); }) : null;
