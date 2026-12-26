// Notices a line that died without a word (Wi-Fi to mobile data, a sleeping laptop, a lift): no close event comes, so ServerSession would wait for ever while the server gives the seat away.
// A line is dropped only when a ping has waited for its answer while this page was awake. After a pause of the page (throttled tab, loading, sleep) the old silence proves nothing: ask again first.
const SILENT = 6000, ANSWER = 3000, PAUSED = 2500; // ms

export function ping(S, t) { S.pinged = t; S.unanswered ??= t; S.send('ping', { t: Math.round(t), l: S.lag }); }
const askAfresh = (S, t) => { S.unanswered = null; ping(S, t); };

/** Close the socket the way a closed one is handled, without waiting for a close event that a dead line never sends. */
export function dropLine(S, ws) { if (ws !== S.ws) return; ws.onclose?.({ code: 0 }); try { ws.close(); } catch {} }
const dialNow = S => { if (S.closed) return; clearTimeout(S.rt); S.dial(); };

/** from tick() */
export function checkLine(S, t) {
  const gap = t - (S.ticked ?? t); S.ticked = t; if (!S.up || !S.self) return;
  if (gap > PAUSED) askAfresh(S, t);
  else if (S.unanswered != null && t - S.unanswered >= ANSWER && t - S.heard >= SILENT) { dropLine(S, S.ws); dialNow(S); }
}

/** the page is back in front, or the network came back */
export function watchLine(S) {
  const win = S.env.window || (globalThis.addEventListener && globalThis), doc = S.env.document || globalThis.document; if (!win) return;
  const back = network => {
    if (S.closed || !S.self) return; const ws = S.ws; if (S.up) return askAfresh(S, S.now());
    if (network && ws?.readyState !== 3) { S.ws = null; try { ws?.close(); } catch {} dialNow(S); } // an attempt begun on the old network
    else if (!ws || ws.readyState === 3) dialNow(S); // waiting for the next try: now
  };
  const seen = () => { if (!doc?.hidden) back(false); }, online = () => back(true);
  const all = [[doc, 'visibilitychange', seen], [win, 'pageshow', seen], [win, 'online', online]];
  for (const [at, k, f] of all) at?.addEventListener(k, f);
  S.on('closed', () => { for (const [at, k, f] of all) at?.removeEventListener(k, f); });
}
