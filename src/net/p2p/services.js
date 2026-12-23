// Every outside service that playing online with friends uses, in one list. Nothing else in the game contacts anybody, and nothing here is contacted before a player presses
// "Create a room", "Join" or "Without a meeting point" (ui/online/friends.js). The Privacy page (ui/legal.js) and the text before the first room are made from this list.
//
// What they are for: two browsers cannot find each other by themselves. A meeting point passes on two short messages (locked with a key made from the room code), then the browsers talk
// directly. A STUN server tells a browser its own address on the internet. No driving, names, robots or scores ever go through any of them.
//
// LIVE is the switch for the public page. false: "Online" stays greyed out there and nobody is contacted. Turn it on only when the owner has agreed to the list.
export const LIVE = false;
export const SERVICES = {
  // kind: which language it speaks (signal.js). Two kinds on purpose: they are run by different people and fail independently. One that answers is enough.
  meet: [
    { kind: 'peerjs', url: 'wss://0.peerjs.com/peerjs', name: 'PeerJS Cloud', by: 'the PeerJS project', about: 'https://peerjs.com/server/cloud' },
    { kind: 'nostr', url: 'wss://nos.lol', name: 'nos.lol', by: 'a public Nostr relay', about: 'https://nos.lol' },
    { kind: 'nostr', url: 'wss://relay.damus.io', name: 'relay.damus.io', by: 'the Nostr relay of Damus', about: 'https://damus.io' },
    { kind: 'nostr', url: 'wss://relay.primal.net', name: 'relay.primal.net', by: 'the Nostr relay of Primal', about: 'https://primal.net' },
  ],
  stun: [{ url: 'stun:stun.cloudflare.com:3478', name: 'Cloudflare STUN', by: 'Cloudflare', about: 'https://www.cloudflare.com/privacypolicy/' }],
};
/** Tests put their own stand-ins into globalThis.__meet before the page starts, in the same shape. */
export const services = () => globalThis.__meet || SERVICES;
export const friendsOn = () => LIVE || !!globalThis.__meet;
