// Extra screens live in their own files and load only when opened. tab: which tab lists it. line: what it is, in a driver's words.
import { STATIC } from './contact.js';
export const MODULES = [
  { id: 'live', tab: 'compete', name: 'Ranked', ic: 'bolt', line: 'Against real people near your level: ranks, seasons, a leaderboard', load: () => import('./live.js') },
  { id: 'ranked', tab: 'compete', name: 'Climb', ic: 'chart', line: 'Against AI drivers, whenever you like: a rating of your own', load: () => import('./ranked/index.js') },
  { id: 'board', tab: 'compete', name: 'Solo leaderboard', ic: 'podium', line: 'One for each robot: full match alone, or the race to 3 TIPS', load: () => import('./board/index.js') },
  { id: 'together', tab: 'compete', name: 'Play together', ic: 'link2', line: 'With and against friends: on this device or online', load: () => import('./together.js') },
  { id: 'tourney', tab: 'compete', name: 'Tournament', ic: 'bracket', line: 'For your team at one device: who drives best?', load: () => import('./tourney/index.js') },
  { id: 'online', tab: '' /* reached through Play together */, name: 'Online', ic: 'link2', line: 'Drive with and against people in a room', load: () => import('./online.js') },
  { id: 'event', tab: 'compete', name: 'Event', ic: 'cup', line: 'Qualification matches, alliance selection, playoffs', load: () => import('./modes/event.js') },
  { id: 'draft', tab: 'compete', name: 'Draft', ic: 'draft', line: 'Pick the robots, then play the match', load: () => import('./modes/draft.js') },
  { id: 'lab', tab: 'garage', name: 'Robot lab', ic: 'chart', line: 'Find the best upgrade', load: () => import('./lab/index.js') },
  { id: 'teams', tab: 'you', name: 'Teams and their CAD', ic: 'link', line: 'Who designed each robot, with links to their pages', load: () => import('./teams.js').then(m => ({ open: m.openTeams })) },
  { id: 'looks', tab: 'you', name: 'Looks', ic: 'star', line: 'Hat, number plate, accent light, trail and TIP effect for your robot', load: () => import('./looks/index.js') },
  { id: 'addrobot', tab: 'you', name: 'Add your robot', ic: 'wrench', line: 'A short form to send in your own team’s robot', load: () => import('./teams.js').then(m => ({ open: app => m.openAdd(app, () => app.go('you')) })) },
  { id: 'driving', tab: 'you', name: 'Your driving', ic: 'wheel', line: 'Your habits over your last matches', load: () => import('./driving/index.js') },
  { id: 'replays', tab: 'you', name: 'Replays', ic: 'film', line: 'Watch your last matches again, from every side', load: () => import('./replay/index.js') },
  { id: 'records', tab: 'you', name: 'Records', ic: 'chart', line: 'Your best matches, by robot', load: () => import('./modes/records.js') },
].filter(m => !(STATIC && m.id === 'online')); // a static page has no rooms
