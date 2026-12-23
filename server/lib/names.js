// The page checks names too (online with friends), so the filter lives with it.
import { randomInt } from 'node:crypto';
import { randomName as pick } from '../../src/shared/names.js';
export { badWord, nameProblem, cleanName } from '../../src/shared/names.js';
export const randomName = () => pick(randomInt);
