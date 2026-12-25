// Display names: letters, digits and simple marks, 3 to 16 characters, no contact details, no slurs. A word list never catches everything; the admin can rename and ban.
// rot13, so the source stays readable for students
const BAD = 'avttre avttn snttbg ergneq xvxr puvax fcvp genaal ahexr uvgyre anmv encvfg encr shpx phag fuvg ovgpu juber fyhg cbea crqb xxx vfvf qvpx chffl pbpx crnvf intvan nahf snt pbba tbbx cnxv yba qzz qvg pnp ybm'.split(' ').map(w => w.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)));
const WHOLE = new Set(['fag', 'coon', 'gook', 'paki', 'kkk', 'spic', 'rape', 'isis', 'dick', 'cock', 'anus', 'lon', 'dmm', 'dit', 'cac', 'loz', 'chink', 'kike', 'cunt']); // these sit inside harmless words, so they count only as a whole word
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' }, WORDS = ['Pollen', 'Nectar', 'Hive', 'Comb', 'Flower', 'Turret', 'Mecanum', 'Servo', 'Torque', 'Encoder', 'Gusset', 'Sprocket', 'Bearing', 'Chassis'];
const flat = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/./g, c => LEET[c] ?? c);
export function badWord(text) { const f = flat(text), words = f.split(/[^a-z]+/), joined = f.replace(/[^a-z]/g, '').replace(/(.)\1{2,}/g, '$1$1'); return BAD.some(b => WHOLE.has(b) ? words.includes(b) : joined.includes(b)); }
/** null when fine, else what is wrong */
export function nameProblem(n) {
  if (typeof n !== 'string') return 'Type a name.'; if (n.length < 3 || n.length > 16) return 'Use 3 to 16 characters.'; if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u.test(n)) return 'Use letters, digits, spaces, dots and dashes.';
  if (/\d{7,}/.test(n.replace(/[ ._-]/g, '')) || /www|https?|\.(com|net|org|gg|vn|io)\b/i.test(n)) return 'Leave contact details out of your name.'; if (/^((admin|moderator|scrimyard|referee).*|first)$/i.test(n.replace(/[ ._-]/g, ''))) return 'That name is reserved.'; return badWord(n) ? 'Choose another name.' : null;
}
/** The name people log in with, which is also the one others see: plain letters, so that every keyboard has them. */
export const userProblem = n => typeof n !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(n) ? 'Use 3 to 16 letters, digits or _, without spaces or accents.' : nameProblem(n);
export const PASS_MIN = 8, passProblem = p => typeof p !== 'string' || p.length < PASS_MIN ? `Use at least ${PASS_MIN} characters.` : p.length > 200 ? 'That password is too long.' : null;
export const cleanName = n => typeof n === 'string' ? n.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
/** int(a, b): a random whole number from a up to b, without b; int(n) from 0 */
export const randomName = int => WORDS[int(WORDS.length)] + ' ' + int(10, 100);
/** A name from another person's page: itself when it is fine, otherwise a plain one. */
export const safeName = (n, plain = 'Driver') => { n = cleanName(n).slice(0, 16).trim(); return nameProblem(n) ? plain : n; };
