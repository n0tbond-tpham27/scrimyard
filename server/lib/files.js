// From the address somebody asks for to a file on the disk: only files that truly lie in the listed folders. Used by lib/web.js and ../play.mjs.
import fs from 'node:fs';
import path from 'node:path';

/** No sign that means something else on some system (\ and : on Windows, ~ in its short names), no hidden name, no name that Windows would shorten (dot or space at the end), no empty name. */
const plain = rel => !/[\\:~\0-\x1f\x7f]/.test(rel) && rel.split('/').every(s => s && s[0] !== '.' && !/[. ]$/.test(s));

/** The path alone, without looking at the disk. p: the rules of a system (path.win32, path.posix). folders: 'src', 'server/fonts', or '' for all of root. files: single files in root.
 *  Gives {base, file}, or null when it is not allowed. */
export function inside(p, root, folders, files, rel) {
  if (typeof rel !== 'string' || !plain(rel)) return null;
  const d = files.includes(rel) ? '' : folders.find(d => !d || rel.startsWith(d + '/')); if (d === undefined) return null;
  const rest = d ? rel.slice(d.length + 1) : rel, base = p.resolve(root, d), file = p.resolve(base, rest);
  return p.relative(base, file) === rest.split('/').join(p.sep) ? { base, file } : null;
}

/** The same for this computer, and the file must be there under exactly this name. Links inside a folder are not followed, and "A.js" is not a second name for "a.js" (Windows, Mac). The folder itself may be a link. */
export function find(root, folders, files, rel) {
  const f = inside(path, root, folders, files, rel); if (!f) return null;
  try { return path.relative(fs.realpathSync.native(f.base), fs.realpathSync.native(f.file)) === path.relative(f.base, f.file) ? f.file : null; } catch { return null; }
}
