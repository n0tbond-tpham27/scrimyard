// Two tabs save the same document: put together what each of them changed since they last agreed.
export const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), own = Object.hasOwn;
/** base: what this tab saved or read last, mine: what it has now, theirs: what lies in storage. Changed here wins, everything else is theirs. Lists count as one value. */
export function merge3(base, mine, theirs) {
  if (!isObj(mine) || !isObj(theirs)) return same(mine, base) ? theirs : mine; const B = isObj(base) ? base : {}, o = { ...theirs };
  for (const k of Object.keys(mine)) if (k !== '__proto__') { if (own(theirs, k)) o[k] = merge3(B[k], mine[k], theirs[k]); else if (!same(mine[k], B[k])) o[k] = mine[k]; }
  for (const k of Object.keys(B)) if (!own(mine, k)) delete o[k]; return o;
}
