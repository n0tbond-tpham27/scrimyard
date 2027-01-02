// Terms, privacy, credits, robot owners and community rules. Plain text only: every statement here must stay true of the code.
// Load on demand:
//   const { mountLegal } = await import('./ui/legal.js'); const el = h('main'); mountLegal(el, app, 'privacy'); app.mount(el);
import { h, btn, icon } from './dom.js';
import { allSpecs } from '../render/assets.js';
import { isOurs } from './specs.js';
import { CONTACT, SERVED, STATIC } from './contact.js';
import { server, PUBLIC_MULTIPLAYER } from '../net/where.js';
import { friendsOn, services } from '../net/p2p/services.js';
import { creditOf, openAdd } from './teams.js';
import { quiet, viet } from './lang.js';

/** Change this whenever the wording of any page changes. */
export const UPDATED = '26 December 2026';

const FRIENDS = !SERVED && friendsOn(); // rooms between browsers, see net/p2p/services.js
const STORE = 'biobuzz-drive'; // every key the game saves starts with this
const FIRST = () => h('em', {}, 'FIRST');
const p = (...k) => h('p', {}, k), ul = (...items) => h('ul', {}, items.filter(Boolean).map(i => h('li', {}, i)));
const sec = (title, ...k) => h('section', {}, h('h3', {}, title), k);
const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
const contact = () => !CONTACT ? h('p', { class: 'lg-contact' }, 'Contact details will be added before public release.')
  : STATIC ? h('p', { class: 'lg-contact' }, 'Open an issue on ', out(CONTACT, 'our GitHub page'), '. Everyone can read issues, so leave private details out.')
  : h('p', { class: 'lg-contact' }, 'Write to ', /^https:\/\//.test(CONTACT) ? out(CONTACT, CONTACT) : h('a', { href: 'mailto:' + CONTACT }, CONTACT), '.');

// ---- pages ----------------------------------------------------------------------------------------------------------
const terms = go => [
  p('Scrimyard is a free driving simulator for practice and fun. Play fair, treat people well, and do not treat it as a referee. By using it you agree to these terms.'),
  sec('What this is', p('A browser game made by FTC team 36789 Lambda Robotics, students in Vietnam. It lets you drive FTC robots on a copy of the 2026-27 BIOBUZZ field. There is nothing to buy' + (SERVED ? '.' : ' and no account to make in the game.')),
    p('It is unofficial. ', FIRST(), ' did not make, check or approve it, and neither did the other teams and companies whose robots appear in it.')),
  sec('Who can use it', p('Anyone can play alone. If you are a minor, and the law where you live asks for it, get the OK of a parent, guardian or teacher first.'),
    SERVED ? p('Online play runs on the server that sent you this page. The person or team who runs it decides who may join, and their school or event rules apply too.')
      : FRIENDS ? p('Online rooms are for people who know each other. Your browsers connect directly, and the others in a room can find out your internet address. If you are under 18, ask a parent, guardian or teacher before you play online, and play only with people you know.')
      : STATIC ? p('Everything but Ranked is played alone, with friends on one device, or with and against AI drivers.')
      : p('Online rooms run on the site that hosts this page, so everyone in a room needs to meet that site’s age limit. If you are younger, play against the AI instead.')),
  STATIC && sec('Ranked against people', p('Ranked runs on a server of ours, when it is switched on. Before you use it you need to be 13 or older, or have the OK of a parent, guardian or teacher.'), ul('Choose a name that is not your real full name, and that does not pretend to be another person, team or official.', 'Drive yourself. No programs that drive or aim for you beyond the helpers in the game, no changed copies of the game, no arranged results.', 'Leaving a match is a loss, and ranked closes for you for a while.'), p('There is no typed chat. You can mute and report anybody. The messages of somebody you muted stay hidden until you tap them. We can take away a name, points or access when somebody breaks these rules, and we give back the points that others lost to a cheater where we can. The server can be switched off at any time, and ranks can be lost.')),
  (STATIC || PUBLIC_MULTIPLAYER) && sec('Solo leaderboard', p('Each robot has public leaderboards. You take part by sending a run on GitHub with your own GitHub account, so GitHub’s terms apply too: GitHub allows accounts from 13 years on, in some countries later.'), ul('Drive yourself. No programs that drive for you, no changed copies of the game, no runs of other people.', 'Write nothing private into a post. Everybody can read it.'), p('Every run is played again by a program before it is listed. That shows that a result is possible, not who drove. We can take entries off the lists and keep somebody from taking part when these rules are broken. Lists start again when an update changes how robots drive, or with a new season, and they can be switched off at any time.')),
  (FRIENDS || !STATIC) && sec('Fair play and chat', p('In online rooms you agree to:'), ul('be kind: no insults, threats, harassment, hate or sexual content', 'keep private details out of names and chat, both yours and other people’s', 'use a name that does not pretend to be another person, team or official', 'leave the software of other players and the service alone: no flooding, breaking in or modified clients'),
    SERVED ? [p('If someone behaves badly, mute them, leave the room, or report them. The messages of somebody you muted stay hidden until you tap them, and they are not told. Reports go to whoever runs this server. Nobody watches rooms live, so tell an adult or the organiser if something is urgent.'), p('In ranked matches, leaving early or not showing up can cost you the match, and leaving during a match counts as a loss.')]
      : FRIENDS ? p('Nobody moderates the rooms, and there is no typed chat, only fixed phrases. If someone behaves badly, the host can remove them, and everybody can leave and open a new room. The host’s computer decides the score, so a result from a room proves nothing.')
      : p('Nobody moderates the rooms. If someone behaves badly, leave the room and open a new one that is not listed. The person who shares this page can also withdraw access to it.')),
  sec('Robots and trademarks', p('Each robot design belongs to the team or company that made it. Names and trademarks belong to their owners. Playing the game gives you no rights to any of them, so ask the owner before you reuse a design. ', go('credits', 'See who made what'), '.'),
    p('Is one of these robots yours? ', go('owners', 'Ask for a correction or removal'), '.')),
  sec('Accuracy', p('We work to match the real field, robots and rules, and some numbers are still estimates. The Robots page lists which ones. The game’s scores and penalties are not rulings.'),
    ul('For rules, use the official Competition Manual, the official Q&A and the referees at your event.', 'Do not use the game to decide whether a real robot is safe, legal or strong enough. Test the real robot, with people around who know how.')),
  sec('No warranty', p('The game comes as it is. It may have bugs, change, lose saved results or go offline, and we do not promise that it will suit your purpose.')),
  sec('Our responsibility', p('This is a free student project. As far as the law allows, we are not responsible for losses that come from using the game or relying on its results. Nothing here removes rights that the law gives you or limits responsibility that the law does not let us limit.')),
  sec('Changes', p('We may change the game or these terms. The date at the top of this page shows the latest change. If you do not agree with a change, stop using the game.')),
  sec('Contact', contact()),
];

// What happens in rooms between browsers. The services come from the list in net/p2p/services.js, so this page always names the ones the game uses.
const list = l => l.map((s, i) => [i ? i === l.length - 1 ? ' and ' : ', ' : '', out(s.about, s.name), ` (${s.by})`]);
const friends = () => { const { meet, stun } = services(); return [
  sec('Playing online with friends', p('Only if you use it. Nothing in this part happens before you press a button to create or join a room on the Online page. After a reload of the page during a room, the game goes back into that room by itself.'),
    p('Your browser then connects directly to the browser of the person who opened the room. There is no server of ours in between, and we receive nothing. These go to the people in the room, encrypted on the way:'),
    ul('the nickname you typed', 'your robot, AUTO routine, seat, and whether you are ready', 'your driving inputs, and the match itself from the player who hosts it', 'the fixed phrases you pick', 'your internet address (IP). The host’s browser needs it to reach yours, and yours needs the host’s. A person with some technical knowledge can read it, and it shows roughly where you are, usually the town or region')),
  sec('Services that help browsers find each other', p('A few computers of other people pass on two or three short messages when somebody joins. Your browser connects to all of them at the same time, because one of them may be down: ', list(meet), '. Whoever opens a room stays connected to them while the room is open, the others only until they are in.'),
    ul('They see your internet address, your browser’s name and version, the address of this website, the time, and a random number that stands for the room.', 'The messages are locked with a key made from the room code. They cannot read them, and see no names, no robots, no driving and no room code.', 'They are run by other people under their own rules, in different countries, and may keep logs. We have no contract with them.', 'Somebody who has the room code could unlock those messages and read the internet addresses in them. Give the code only to people who should play.'),
    stun.length > 0 && p('Your browser also asks ', list(stun), ' for its own internet address. That service sees only the address and the time.'),
    p('You can play without the services that pass on messages: the host chooses “Without a meeting point” and you exchange two codes yourselves.' + (stun.length ? ' The question for your own address is still asked then.' : ''))),
]; };

// The lists of src/board. Must match docs/LEADERBOARD.md, "What is public".
const boards = () => sec('Solo leaderboard', p('When you open the solo leaderboard of a robot, your browser loads the list from GitHub (raw.githubusercontent.com), and the film of a run when you watch it. GitHub then sees your internet address and that you asked for this list. Before you open one, nothing is asked.'),
  p('Nothing is sent by the game. If you press “Send to the leaderboard”, GitHub opens in a new tab with your run in its form, and only you can post it there. What you post is public for everybody, also for people who do not play:'), ul('your GitHub name, number and picture', 'the robot, your result and the date', 'what you pressed during the run, step by step, and how fast your device was', 'your FTC team number, if you typed one'),
  p('The lists show the GitHub name, the team number, the result and the date. The best ten runs of every list can be watched and copied by everybody. A list of number codes of runs, with the GitHub number of who sent them, is kept so that nobody can send the run of somebody else.'),
  p('To be taken off, open the leaderboard, then Rules, then “take my runs off the lists”. A program does that in a few minutes, and it also deletes the older versions of the lists. Your posts on GitHub stay until you empty them or ask us to delete them, and other people may have copies. A parent can ask us too.'));

// What a Scrimyard server keeps. Must match docs/SERVER.md, "Moderation and privacy".
const served = () => PUBLIC_MULTIPLAYER ? [
  boards(),
  sec('Online play on this server', p('Online play needs an account. The server keeps:'), ul('a random ID, your username, and your team number, country and region if you set them', 'a scrambled copy of your password (scrypt) and of the key that keeps this device logged in. Nobody can read the password back', 'your friends, open friend requests and whom you muted', 'your ratings, matches and results, with the times you played', 'replays: the stick and button inputs of every driver in a match', 'reports that players send'),
    p('It does not ask for an email address, real name or birthday, and there is no typed chat. Lobbies are forgotten when everybody has left. It uses your network address while you are connected, to stop flooding, and does not write it down. The company that hosts the server may log it.')),
  sec('What others can see', p('Everybody can see your username, robot, rank and results, and your team, country and region if you set them. Only friends see whether you are online. They can join your lobby unless its leader switched on “Invite only”.')),
  sec('Add your robot form', p('If you send a robot, this server keeps your answers: the team, the links, the credit, where to write to you, and your notes. Only the people who run the server read them. They delete them when you ask.')),
  sec('Delete your account', p('Open Online, press your name, then “Delete my account”. Your username, password, friends and ranks are removed at once. A daily safety copy still holds them for up to 14 days. Matches you played stay in other people’s history without your name. An account nobody has used for 400 days is deleted. A parent can ask the people who run this server to delete one.')),
] : [
  sec('Online play on this server', p('Connecting to the Online lobby creates a driver for you on this server. It keeps:'), ul('a random ID, the driver name you chose, and your team number, country and region if you set them', 'a scrambled copy of the key that signs you in, and of your passphrase if you set one', 'your ratings, matches and results, with the times you played', 'replays: the stick and button inputs of every driver in a match', 'reports that players send about names, messages or play, and whom you muted'),
    p('It does not ask for an email address or real name, and it does not keep chat. It uses your network address while you are connected, to stop flooding, and does not write it down. A company that hosts the server may log it.')),
  sec('What others can see', p('Other drivers see your name, number, robot, rating and results. People in your room also see your messages and how you drive. Rankings are open to everyone on this server.')),
  sec('Add your robot form', p('If you send a robot, this server keeps your answers: the team, the links, the credit, where to write to you, and your notes. Only the people who run the server read them. They delete them when you ask.')),
  sec('Delete your driver', p('Open Online, then the Driver tab, and choose to delete your driver. Your name, ratings and key are removed. Matches you played stay in other people’s history without your name.')),
  sec('Who runs this server', p('Whoever started it: a team, a school or an event. Ask them about the data it holds. On an ordinary Wi-Fi address that starts with http, someone on the same network could read what is sent, so do not use a passphrase that you use anywhere else.')),
];

// The public page and its ranked server (net/where.js). Must match docs/RANKED_ONLINE.md, "What is kept".
const live = () => { const now = h('p', {}, ''); server().then(s => { now.textContent = s ? `The server in use now: ${new URL(s.base).hostname}` : 'No server is set right now, so nothing in this part happens.'; }); return sec('Ranked against people', now, p('When you open the Compete page, your browser asks this server how many people are there. The server then sees your internet address for that moment, as every website does. Nothing is stored about you until you choose a name and press “Go to Ranked”. From then on it keeps:'),
  ul('a random ID and the name you chose; an FTC team number, a country and a part of the world only if you set them', 'a scrambled copy of the key in your browser that signs you in, and of your passphrase if you set one', 'your ratings, ranks and matches, when you played, whom you muted', 'what every driver pressed in a match, so that a result can be checked', 'reports that players send'),
  p('Other players see your name, ID number, team number, country, robot, rank and results, and how long your connection takes. They never see your internet address. The ranking is open to everybody who plays.'), p('Not asked for and not kept: real name, email address, birthday, internet address, chat. The company that rents us the computer may keep technical logs of its own.'),
  ul('You can delete your driver on the Driver tab at once. A daily safety copy still holds it for up to 14 days.', 'A driver nobody has used for 400 days is deleted.', 'If you are under 13 and no adult has agreed, do not use Ranked. A parent can ask us to delete a driver: name and number are enough.')); };

const privacy = () => {
  const note = h('p', { class: 'lg-status', role: 'status' }), box = h('div', { class: 'lg-act' });
  const ask = () => { box.replaceChildren(btn('Yes, delete it all', wipe), btn('Keep it', idle)); note.textContent = 'This deletes your settings, controls, match history, Climb rating, best runs for the leaderboards, replays, driving numbers, current event and online name.' + (SERVED ? ' It also removes the key that signs you in to this server, so delete your driver on the Driver tab first if you want that gone too.' : STATIC ? ' If you have used Ranked, delete your driver on its Driver tab first: without the key you cannot do that any more, unless you set a passphrase.' : '') + ' It cannot be undone.'; box.lastChild.focus(); };
  const idle = e => { box.replaceChildren(btn('Delete saved data', ask)); note.textContent = ''; if (e) box.firstChild.focus(); };
  const wipe = async () => {
    await import('../replay/store.js').then(m => m.wipe()).catch(() => {});
    try { Object.keys(localStorage).filter(k => k.startsWith(STORE)).forEach(k => localStorage.removeItem(k)); } catch { idle(); note.textContent = 'This browser does not let the game save anything, so there is nothing to delete.'; return; }
    location.reload(); // the running page still holds the old settings in memory
  };
  idle();
  return [
    SERVED ? p('The game has no ads, analytics or cookies of its own. What you do alone stays in your browser. Online play keeps a driver, your ratings and your matches on the server that sent you this page.')
      : STATIC ? p('The game has no accounts, ads, analytics or cookies of its own. What it saves stays in your browser.' + (FRIENDS ? ' Playing online with friends sends some things to them and asks a few services for help; it is explained below.' : ''))
      : p('The game has no accounts, ads, analytics or cookies of its own. What it saves stays in your browser. Online rooms share what you do with the other people in the room.'),
    sec('Saved on your device', p('The game uses your browser’s local storage for:'), ul('settings, controls, your last match setup, chosen robot and the team number you typed', 'your ghosts: runs you recorded and runs friends sent you', 'the looks you chose for your robot (on a public server, the others in your match see them)', 'your last 50 matches, and best results', 'replays of your last 30 matches and of those you marked: where robots and balls were, the score, and how you moved the drive and turn sticks', 'for “Your driving”: about 40 numbers on how you drove in each of your last 60 matches, such as speed, stops and ways, and a rough map of where you were', 'for the match analysis: where all robots drove and shot in your last 8 matches, and a few numbers for each of your last 60', 'your Climb matches, ratings and seasons, and the inputs you gave in the last five of them', 'your best runs for the leaderboards with the inputs you gave, and the last lists that were shown', 'your best values with each robot, for the line after a match', 'for playing together on one device: the robots, sides, numbers and keys you chose last, and best times of the races', 'your tournaments: the names you typed, results, and what you set last time. You can delete each one under Compete, Tournament', 'how long you have been driving, so that it can suggest a break after about an hour', 'the event you are playing, if you started one', FRIENDS ? 'the nickname for online rooms, and in the open tab the code of the room you are in, so that you get your seat back after a reload' : !STATIC && 'the name you typed for online rooms, and whether you list your room', STATIC && 'for Ranked, once you have used it: your name there and a key that signs you in', SERVED && 'a key that signs you in to this server on this device'),
      p((SERVED ? 'Your settings and records are not sent to the server. ' : 'None of this is sent to us. ') + 'If your browser blocks storage, the game still works and forgets these when you close it.'), p('A ghost code, the proof of a Climb match, a run for a leaderboard, a replay or another saved file leaves your device only if you copy, save, send or share it. A ghost code holds the path, the robot, the side and the team number on your plate, nothing else. The proof of a Climb match holds the robots, the score and what you did with the sticks and buttons. A shared replay holds the robots, their paths, the score and the team number you typed, but no names, no date and nothing about your sticks. Videos and pictures of a replay are made on your device.'), STATIC && p('Your browser also keeps a copy of the game’s own files, so that the next visit starts faster, in most browsers even without a connection.')),
    sec('Bug reports', p('A report is made only when you press “Report a bug” and send or save it yourself. It holds the match (where robots and balls were, and the score, without names or team numbers on the robots), the moments you marked, what you chose and wrote, the mode, robots and version of the game, your screen size, browser, language and quality setting, recent script errors, and ping and picture speed if measured. Some also hold what you did with the controls, or the number of the online match.'),
      p(SERVED ? 'Sent reports are kept on this server until newer ones push them out (the newest 200, unless the server is set otherwise). Only the people who run the server read them.' : 'A report that you post on GitHub is public, with your GitHub name, until it is deleted there. Do not write personal information.')),
    sec('Delete it', p('You can delete everything the game saved here. The game then reloads with fresh settings. Clearing this site’s data in your browser does the same.'), box, note),
    ...(FRIENDS ? friends() : []),
    ...(SERVED ? served() : STATIC ? [boards(), live(), sec('The site that hosts this page', p('The game is hosted on GitHub Pages. GitHub, Inc. sees visits, and says it logs visitors’ IP addresses for security. It has its own privacy statement.'), p(out('https://docs.github.com/site-policy/privacy-policies/github-privacy-statement', 'GitHub privacy statement'))),
      sec('Add your robot', p('The form sends nothing by itself. If you choose to post your robot on GitHub, your post and your GitHub name are public there.'))] : [sec('Online rooms', p('Only if you use online play, these go through the host’s servers to the people in your room:'), ul('the name you typed', 'your robot, AUTO routine, seat, and whether you are ready', 'your driving inputs, and the match itself from the player who hosts it', 'your chat messages', 'an ID that the host makes for you, so that you can get your robot back if you reconnect. It is not your name or email address'),
      p('If you list your room, everyone who has this page open can see its code, your room name and how many people are driving. The game does not save chat or matches from rooms on a server, but people in the room can copy or record what they see. Do not share private details.')),
    sec('The site that hosts this page', p('Like any web host, the site that hosts this page sees visits, and it has its own terms and privacy policy.'))]),
    !SERVED && sec('Fonts', p('The page asks Google Fonts for its typefaces. If your browser loads them, Google receives your IP address and browser details. ', out('https://developers.google.com/fonts/faq/privacy', 'Google Fonts and privacy'))),
    sec('Children', p('The game never asks for a real name, age, email address, photo or location. ' + (PUBLIC_MULTIPLAYER ? 'To play online you choose a username and a password. A country and an FTC team number are optional. Please do not use a full name as username.' : FRIENDS ? 'The two things you can type about yourself are a team number and a nickname for online rooms. Please do not put a full name in either.' : STATIC ? 'The only thing it asks about you is a team number, and that is optional.' : 'The two things you can type about yourself are a team number and a room name, and both are optional. Please do not put a child’s full name in either.')), p((SERVED || FRIENDS ? 'If you are a minor, ask a parent, guardian or teacher before you play online' + (SERVED ? ' here' : '') + '. ' : STATIC ? '' : 'Online rooms are for people who meet the host’s age limit. ') + 'If you think a child has shared private details with us, contact us and we will delete anything we hold.')),
    sec('Selling data', p('We do not sell personal data, and we do not share it for advertising.')),
    sec('Questions', contact()),
  ];
};

// What each maker says about reuse, checked on 22 December 2026. A robot without an entry falls back to the licence in its own file.
const NOT_STATED = 'Published for anyone to download. We found no licence text with the files.';
const USE = {
  vespa: 'Shown with permission from FTC Team 19705 WXYZ, whose published CAD is the original source.', 'wxyz-ri3d': 'Shown with permission from FTC Team 19705 WXYZ, whose published CAD is the original source.',
  carvoeiros: 'Shown with permission from FTC Team 19194 Carvoeiros Robotech, who sent us their CAD.',
  hailstorm: 'Shown with permission from FTC Team 26969 SESI-SENAI Zenith, who sent us their CAD.',
  'flaming-tacos': 'Shown with permission from FTC Team 11506 Flaming Tacos, who sent us their CAD.',
  'night-light': 'Shown with permission from FTC Team 26456 Alphire, who sent us their CAD.',
  'swyft-itkan': 'SWYFT’s notice: “provided solely as a design reference and is not intended to be fully copied, built, or used in competition”.',
  'cameron-37081': NOT_STATED, 'gobilda-6wd': NOT_STATED, 'gobilda-mecanum': NOT_STATED, robits: NOT_STATED, 'robits-mecanum': NOT_STATED,
  'everybot-118': 'Rebuilt from the published build manual, not from the original CAD. We found no licence text in the manual.',
  'mona-shores': 'Published in a repository under the FTC SDK licence, copied below.',
};
const robotRow = s => h('li', {}, h('b', {}, s.name), h('span', {}, creditOf(s).who),
  h('span', {}, isOurs(s) ? 'Robot of Lambda Robotics. Its CAD is not published.' : USE[s.id] || s.source?.licence || 'Published by its maker. We have not recorded a licence for it.'),
  h('span', { class: 'lg-links' }, creditOf(s).links.map(([l, u]) => h('a', { class: 'lg-src', href: u, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${l} for ${s.name}` }, icon('link', 20), l))));
const licence = (name, text) => h('details', {}, h('summary', {}, name), h('div', { class: 'lg-lic' }, text.trim().split(/\n\s*\n/).map(t => h('p', {}, t.replace(/\s+/g, ' ').trim()))));

const credits = go => [
  p('This game exists because teams and companies share their work. Thank you to all of them.'),
  sec('Not affiliated', p('Scrimyard is not affiliated with or endorsed by ', FIRST(), ', its sponsors, AndyMark, goBILDA, SWYFT Robotics or any team shown here, apart from Lambda Robotics, which makes it.'),
    p(FIRST(), '®, ', FIRST(), '® Tech Challenge and BIOBUZZ™ are trademarks of For Inspiration and Recognition of Science and Technology (', FIRST(), '). Other names belong to their owners.')),
  sec('Robots', p('We made a lighter model of each robot for the browser, from its published files unless noted, and added our own estimates where the maker gives no number. Any mistakes in that are ours.'), h('ul', { class: 'lg-bots' }, allSpecs().map(robotRow)), p('Something wrong? ', go('owners', 'Tell us'), '.')),
  sec('Field', p('The field model is converted from the official BIOBUZZ field CAD (AndyMark am-5850), which ', FIRST(), ' publishes for teams. Rules and point values follow the Competition Manual.'), p(out('https://ftc-resources.firstinspires.org/ftc/field/field-cad-step', 'Official field CAD'))),
  sec('Software', h('ul', { class: 'lg-bots' },
    h('li', {}, h('b', {}, 'three.js'), h('span', {}, 'Draws the 3D view. MIT License, © 2010-2026 three.js authors.')),
    h('li', {}, h('b', {}, 'Rapier'), h('span', {}, 'Runs the physics. Apache License 2.0, © 2020 Dimforge EURL.')),
    h('li', {}, h('b', {}, 'meshoptimizer decoder'), h('span', {}, 'Comes with three.js. MIT License, © 2016-2026 Arseny Kapoulkine.')),
    h('li', {}, h('b', {}, 'SDL_GameControllerDB'), h('span', {}, 'Button layouts of controllers, shortened and changed for this game. zlib License, © 1997-2025 Sam Lantinga.'), out('https://github.com/mdqinc/SDL_GameControllerDB', 'Project page')))),
  sec('Sound', p('The game makes every sound and the background music itself; nothing is a recording. When each match signal sounds follows the Competition Manual, but the signals are our own versions, not the ones played at official events. The bugle call at the start is ours too, in the manner of the old cavalry calls.')),
  sec('Fonts', p('Served by Google Fonts under the SIL Open Font License 1.1.'), h('ul', { class: 'lg-bots' },
    h('li', {}, h('b', {}, 'Gasoek One'), h('span', {}, '© 2022 The Gasoek Project Authors'), out('https://github.com/JAMO-TYPEFACE/Gasoek', 'Project page')),
    h('li', {}, h('b', {}, 'Dela Gothic One'), h('span', {}, '© 2020 The Dela Gothic Project Authors, used in Vietnamese'), out('https://github.com/syakuzen/DelaGothic', 'Project page')),
    h('li', {}, h('b', {}, 'Barlow Semi Condensed'), h('span', {}, '© 2017 The Barlow Project Authors'), out('https://github.com/jpt/barlow', 'Project page'))), p(out('https://openfontlicense.org', 'Open Font License'))),
  sec('Full licence texts', licence('three.js: MIT License', LICENCES.three), licence('meshoptimizer: MIT License', LICENCES.meshopt), licence('Rapier: Apache License 2.0', LICENCES.rapier), licence('SDL_GameControllerDB: zlib License', LICENCES.sdl), allSpecs().some(s => s.id === 'mona-shores') && licence('Mona Shores repository: FTC SDK licence', LICENCES.ftcsdk)),
];

const owners = go => [
  p('If your team or company made a robot in this game, you decide whether it stays. Ask us to correct it, change the credit or take it out.'),
  sec('What to send', ul('the robot’s name as the Robots page shows it', 'your team number or company, and your role there', 'what you want: a correction, a different credit, a newer model, or removal', 'for a correction, the right number or a link to the right file', 'a way for us to check that you speak for the team, such as a message from the team’s public account or address'),
    p('You do not need to give a reason for a removal. If you are a student, a coach or mentor can write for you.')),
  sec('What we do', ul('Removal: once we know that the request comes from the owner, we take the robot out as soon as we can and publish the game without it. We do not argue about it.', 'Correction: we fix the credit or number, or tell you why we think it is right.', 'If a request takes time to check, we hide the robot while we do.'),
    p('A page that somebody already has open keeps the old version until it reloads.')),
  sec('Add your robot', p('You are welcome to send a robot that is not here yet. Fill in the form with a link to a STEP or GLB file, and tell us how you want to be credited. Only send work that your team may share.'), h('div', { class: 'lg-act' }, btn('Add your robot', () => openAdd(APP, () => APP.legal('owners')), { cls: 'go', ic: 'wrench' }))),
  sec('Other rights', p('The same way works for a trademark, a picture or any other work of yours in the game. ', go('credits', 'See the credits'), '.')),
  sec('Where to write', contact()),
];

const community = go => [
  h('p', { class: 'lg-draft' }, 'Draft. No tournament is planned yet, and these rules can change until one is announced.'),
  p('These rules are for tournaments and other organised matches in Scrimyard. The ', go('terms', 'terms of use'), ' apply too.'),
  sec('Conduct', ul('Show Gracious Professionalism: compete hard and treat everyone with respect.', 'No harassment, hate, threats or sexual content, in chat, names or streams.', 'Win and lose politely, and help newcomers.', 'Tell the organiser if somebody makes you or another player feel unsafe. They act on it first and sort out the match later.')),
  sec('Entering', ul('Each event says who can enter, by when, and on what devices.', 'Players must meet the age limit of the service that hosts the rooms.', 'Where that service allows minors, they take part only with the OK of a parent, guardian or teacher.', 'One person, one entry. Use the same name all event.')),
  sec('Fair matches', ul('Use the public version of the game with nothing changed in it.', 'No macros or scripts that drive for you. Remapped keys, any controller and accessibility tools are fine.', 'In AUTO, drive yourself or let a routine drive, unless the organiser asks everybody for a routine.', 'No deliberate disconnects, and no agreed results.', 'If you find a bug that gives an advantage, report it and do not use it.')),
  sec('Results', p('One player’s computer runs each online match, and the game cannot prove that a result is genuine. So for matches that count:'), ul('a neutral person hosts the room where possible', 'both sides take a screenshot of the results screen', 'the organiser’s record is the final one')),
  sec('Disputes', ul('Raise a problem before the next match starts, or within 15 minutes after the last one.', 'Say what happened and send your screenshot or recording.', 'An organiser who is not on either side decides, and gives a short reason.', 'If the connection fails before the end, replay the match unless both sides agree on a result.')),
  sec('Penalties', p('Depending on how serious it is: a warning, a replay, a lost match, or removal from the event. You hear why, and you can ask once for a second organiser to look at it.')),
  sec('Streaming and recording', ul('The organiser says before entry whether matches are streamed or recorded, and where.', 'Your room name and chat can appear on a stream. Voice and camera are always optional, and only used with your consent.', 'For a minor, a parent or guardian gives that consent in writing.', 'You can ask for your name or voice to be taken out later. The organiser does that where they control the video.')),
  sec('Prizes', p('Any prizes, and their conditions, are announced before entry opens. Entry is free unless the announcement says otherwise.')),
  sec('Contact', contact()),
];

/** id, short name for links, build(go) -> nodes. `go(id, text)` makes a link to another page. */
export const LEGAL_PAGES = [
  { id: 'terms', name: 'Terms', title: 'Terms of use', build: terms },
  { id: 'privacy', name: 'Privacy', title: 'Privacy', build: privacy },
  { id: 'credits', name: 'Credits', title: 'Credits and licences', build: credits },
  { id: 'owners', name: 'Robot owners', title: 'Robot owners', build: owners },
  { id: 'community', name: 'Community rules', title: 'Community rules', build: community },
].filter(p => !(STATIC && p.id === 'community')); // tournaments need online play

let APP; let css; const styles = () => css ||= new Promise(ok => { const l = h('link', { rel: 'stylesheet', href: new URL('./legal.css', import.meta.url).href }); l.onload = l.onerror = ok; document.body.append(l); });

/** Fill `root` with the pages, opened at `page` (an id from LEGAL_PAGES). onBack defaults to the menu. Returns {show(id), unmount()}. */
export function mountLegal(root, app, page = 'terms', { onBack = () => app.go('menu') } = {}) {
  APP = app; styles(); root.classList.add('screen', 'legal');
  const title = h('h2', { tabindex: '-1' }), date = h('p', { class: 'lg-date' }, 'Last changed ' + UPDATED), text = h('div', { class: 'lg-text', translate: 'no', lang: 'en' }), doc = h('div', { class: 'lg-doc scroll', tabindex: '0', role: 'region', 'aria-label': 'Page text' }, h('article', {}, date, viet() && h('p', { class: 'lg-date' }, 'These pages are in English only, and the English text is the one that counts. Ask a parent or teacher about anything you do not understand.'), text));
  const nav = h('nav', { class: 'lg-nav', 'aria-label': 'Terms and credits' }, LEGAL_PAGES.map(x => h('button', { type: 'button', 'data-id': x.id, onclick: () => show(x.id) }, x.title)));
  const pick = h('select', { class: 'lg-pick', 'aria-label': 'Page', onchange: () => show(pick.value, false) }, LEGAL_PAGES.map(x => h('option', { value: x.id }, x.title)));
  const link = (id, label) => h('button', { type: 'button', class: 'lg-link', onclick: () => show(id) }, label);
  function show(id, focus = true) {
    const x = LEGAL_PAGES.find(q => q.id === id) || LEGAL_PAGES[0]; title.textContent = x.title; pick.value = x.id; doc.setAttribute('aria-label', x.title);
    for (const b of nav.children) b.dataset.id === x.id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    text.replaceChildren(...quiet(() => x.build(link)).flat(3).filter(Boolean)); doc.scrollTop = 0; if (focus) title.focus({ preventScroll: true });
  }
  root.replaceChildren(h('header', { class: 'topbar' }, btn('Back', onBack, { ic: 'back', cls: 'flat' }), title), nav, pick, doc); show(page, false);
  return { show, unmount() { root.replaceChildren(); root.classList.remove('screen', 'legal'); } };
}

// ---- licence texts, word for word (line breaks are redrawn on screen) -------------------------------------------------
const LICENCES = {
sdl: `
Copyright (C) 1997-2025 Sam Lantinga <slouken@libsdl.org>
  
This software is provided 'as-is', without any express or implied
warranty.  In no event will the authors be held liable for any damages
arising from the use of this software.

Permission is granted to anyone to use this software for any purpose,
including commercial applications, and to alter it and redistribute it
freely, subject to the following restrictions:
  
1. The origin of this software must not be misrepresented; you must not
   claim that you wrote the original software. If you use this software
   in a product, an acknowledgment in the product documentation would be
   appreciated but is not required. 
2. Altered source versions must be plainly marked as such, and must not be
   misrepresented as being the original software.
3. This notice may not be removed or altered from any source distribution.
`,
three: `
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
`,
meshopt: `
MIT License

Copyright (c) 2016-2026 Arseny Kapoulkine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`,
rapier: `
Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright 2020 Dimforge EURL

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
`,
ftcsdk: `
Copyright (c) 2014-2022 FIRST.  All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted (subject to the limitations in the disclaimer below) provided that
the following conditions are met:

Redistributions of source code must retain the above copyright notice, this list
of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright notice, this
list of conditions and the following disclaimer in the documentation and/or
other materials provided with the distribution.

Neither the name of FIRST nor the names of its contributors
may be used to endorse or promote products derived from this software without
specific prior written permission.

NO EXPRESS OR IMPLIED LICENSES TO ANY PARTY'S PATENT RIGHTS ARE GRANTED BY THIS
LICENSE. THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS
IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
`,
};
