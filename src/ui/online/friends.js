// The online half of "Play together" (ui/together.js). This is the place for rooms with friends: keep these names, change what is behind them.
import { STATIC } from '../contact.js';
export const id = 'online', name = 'Online', ic = 'link2', line = 'Everybody on their own device, in one room';
export const ready = () => !STATIC, why = () => 'Not possible on this page yet';
export const open = async app => (await import('../online.js')).open(app);
