// The half "On this device" of Play together: two to four people, one screen. See docs/COUCH.md.
export const id = 'here', name = 'On this device', ic = 'pad', line = 'Two to four people at one screen, with controllers or on the keyboard';
export const ready = () => true;
export const open = async app => (await import('./join.js')).open(app);
