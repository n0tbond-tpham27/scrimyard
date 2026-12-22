/** Public contact: an email address or an https:// link. Leave '' until the team has chosen one. Used by the legal pages and by "Add your robot". */
export const CONTACT = '';
/** True when a Scrimyard server sent this page. */
export const SERVED = !!globalThis.document?.querySelector('meta[name=scrimyard-server]');
