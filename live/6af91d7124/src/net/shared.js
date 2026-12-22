// Things the browser and the server agree on. No DOM, no simulation.
import { startPoseFor } from '../sim/field.js';
export const SEATS = [['red', 1], ['red', 2], ['blue', 1], ['blue', 2]], LEVELS = ['rookie', 'regional', 'worlds'];
export const PHRASES = ['Good luck!', 'Ready', 'Wait for me', 'I tip, you feed', 'Need NECTAR', 'Defending', 'Going for FLOWERS', 'Parking now', 'Nice shot!', 'Sorry!', 'Good game', 'Again?'];
/** Start pose with the robot's real rear bumper on the wall. Same rule as everywhere else: src/sim/field.js. */
export const startPose = (F, { alliance, slot, spec }) => startPoseFor(F, alliance, slot, spec);
