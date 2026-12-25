// The online half of "Play together" (ui/together.js): rooms with friends. On the public page the browsers connect directly (net/p2p/, lobby.js); on a Scrimyard server its own rooms are used.
import { STATIC } from '../contact.js';
import { friendsOn } from '../../net/p2p/services.js';
import { PUBLIC_MULTIPLAYER } from '../../net/where.js';
export const id = 'online', name = 'Online', ic = 'link2', line = PUBLIC_MULTIPLAYER ? 'A lobby with your friends: Ranked, Quick Play or a private match' : 'Everybody on their own device, in one room';
export const ready = () => !STATIC || friendsOn(), why = () => 'Not possible on this page yet';
export const open = async app => (await import('../online.js')).open(app);
