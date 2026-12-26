// The language that page and server speak: every message, the snapshots (codec.js) and what they mean. Not the version of the game: the server plays the match, so a page that is a little older or newer can take part.
// Change something that an older page or server would misunderstand? Count WIRE up. Can this server still talk to pages of the version before? Then leave WIRE_MIN, otherwise raise it too.
// server/test/version.test.mjs notices when the snapshots change and nobody counted. docs/SERVER.md, "Versions".
export const WIRE = 4, WIRE_MIN = 3; // 3: accounts and the lobby, ranks from Bronze to Royal. 4: the AUTO choice 'drive': a server from before would let such a robot stand still for 30 s. Pages with 3 send a routine and get it, so they may stay
