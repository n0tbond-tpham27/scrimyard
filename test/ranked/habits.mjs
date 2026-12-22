// What single habits are worth, from habits.csv: node test/ranked/habits.mjs
import fs from 'node:fs'; import { habitJob } from './plan.js'; const g = {}, m = a => a.reduce((x, y) => x + y, 0) / a.length;
for (const l of fs.readFileSync(new URL('./habits.csv', import.meta.url), 'utf8').trim().split('\n')) { const [k, r, b] = l.split(',').map(Number), j = habitJob(k); ((g[j.h] ||= {})[j.to] ||= []).push((r - b) * (j.flip ? -1 : 1)); }
for (const h in g) console.log('|', h, '|', [1, 3].map(t => { const a = g[h][t], M = m(a), s = Math.sqrt(a.reduce((x, y) => x + (y - M) ** 2, 0) / (a.length - 1)); return `${M > 0 ? '+' : ''}${M.toFixed(0)} ± ${(1.96 * s / Math.sqrt(a.length)).toFixed(0)} (${(100 * m(a.map(x => x > 0 ? 1 : x ? 0 : .5))).toFixed(0)} %)`; }).join(' | '), '|');
