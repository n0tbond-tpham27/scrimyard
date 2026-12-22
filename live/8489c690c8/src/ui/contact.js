/** True when a Scrimyard server sent this page. */
export const SERVED = !!globalThis.document?.querySelector('meta[name=scrimyard-server]');
/** The project on GitHub when this copy is hosted there: <meta name="scrimyard-host" content="github:owner/repo"> in index.html. Single-player only: a static page has no rooms. */
const REPO = !SERVED && /^github:([\w.-]+\/[\w.-]+)$/.exec(globalThis.document?.querySelector('meta[name=scrimyard-host]')?.content || '')?.[1] || '';
export const STATIC = !!REPO, ISSUES = REPO && `https://github.com/${REPO}/issues`;
/** Public contact: an email address or an https:// link. Leave '' until the team has chosen one. Used by the legal pages and by "Add your robot". */
export const CONTACT = ISSUES || '';
