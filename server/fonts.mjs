// npm run fonts: copies the Google Fonts that index.html asks for into server/fonts, so the game looks right without internet. Run again when the page's fonts change.
import fs from 'node:fs';
const dir = new URL('./fonts/', import.meta.url), page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), urls = [...new Set([...page.matchAll(/https:\/\/fonts\.googleapis\.com\/css2?[^"']+/g)].map(m => m[0].replace(/&amp;/g, '&')))];
if (!urls.length) { console.log('index.html asks for no Google Fonts.'); process.exit(0); } fs.mkdirSync(dir, { recursive: true }); let out = '/* SIL Open Font License 1.1, see https://openfontlicense.org */\n', n = 0;
for (const u of urls) {
  const css = await (await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' } })).text();
  for (const [, set, face] of css.matchAll(/\/\* ([\w[\]-]+) \*\/\s*(@font-face \{[^}]+\})/g)) { if (!['latin', 'latin-ext', 'vietnamese'].includes(set)) continue; const src = face.match(/url\((https:[^)]+)\)/)[1], fam = face.match(/font-family: '([^']+)'/)[1], file = `${fam.replace(/\W+/g, '-')}-${face.match(/font-weight: ([\d ]+)/)[1].replace(' ', '-')}-${set}.woff2`.toLowerCase(); fs.writeFileSync(new URL(file, dir), Buffer.from(await (await fetch(src)).arrayBuffer())); out += face.replace(src, './' + file) + '\n'; n++; }
}
fs.writeFileSync(new URL('fonts.css', dir), out); console.log(n, 'font files saved');
