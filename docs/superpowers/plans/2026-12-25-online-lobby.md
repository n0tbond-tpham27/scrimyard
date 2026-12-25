# Online lobby Implementation Plan

**Goal:** Fortnite-style lobby with accounts, friends and three modes on the existing Scrimyard server.
**Architecture:** Accounts and lobbies are two new server modules used by `Hub`; matches, queues and ratings stay as they are. The browser session gains the new messages; new screens replace the public tabs.
**Spec:** docs/superpowers/specs/2026-12-25-online-lobby-design.md. Executed inline, in this order.

## Global constraints
- Only with `PUBLIC_MULTIPLAYER=1`; without it nothing changes. No new dependency. Both stores (SQLite, JSON).
- Username 3-16 of `A-Za-z0-9_`, unique in any case. Password 8-200. Lobby 1-4. Invitation 60 s. Lost connection 30 s. Friends 100, open requests 50, 20 requests an hour.

## Messages
Client: `signup {name,pass,old}`, `login {name,pass}`, `newpass {pass}`, `logout`, `passwd {old,pass}`,
`lobby {do: join|friend|leave|mode|ready|play|cancel|kick|lead|closed|newcode|set|seat|bot, ...}`, `friend {do: add|yes|no|remove}`, `invite {p}`.
Server: `auth {guest,must}`, `lobby {...}`, `friends {list,inn,out}`, `invited {from,n,code,secs}`.

## Tasks (each: failing test, code, passing test)
- [x] 1 Store: `accountByUser(name)`, `dropKey(hash)`, `friend(a,b,ok)`, `unfriend(a,b)`, `friends(id)`; fields `username`, `temp`. Test: unit.test.mjs, both stores.
- [x] 2 `server/lib/accounts.js`: sign up, claim, log in, out, change, reset; nothing else before login. Test: lobby.test.mjs.
- [x] 3 `server/lib/lobby.js`: lobbies, modes, ready, private teams, start, return. Test: lobby.test.mjs.
- [x] 4 Friends, requests, presence, invitations, blocking. Test: lobby.test.mjs.
- [x] 5 `src/net/wsSession.js`, WIRE 3.
- [x] 6 Login screen; 7 lobby screen and `src/render/lobbyStage.js`; 8 friends panel; 9 results, driver page, privacy, docs, admin reset.
- [x] 10 Four real browsers, screenshots on desktop and phone, whole test suites.

## Review focus
- Typing in a field while others change the lobby must not lose the text.
- A friend joining while the match offer is on screen must not cost anybody a penalty.
- Closing the page during password hashing must not create a half account.
- A member still on the results screen must not be pulled into the next match.
- An invite link must survive sign-up.
