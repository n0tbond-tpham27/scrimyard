// Written by test/modes-calibrate.mjs from 30 full bot matches in the real simulation. Mass in kg launched into the own CELL.
export const CAL = {
 "matches": 30,
 "robot": {
  "lambdabot": 1.105,
  "wxyz-ri3d": 1.153,
  "vespa": 1.267,
 },
 "level": {
  "rookie": { "tele": 0.097, "auto": 0.017, "leave": 0.98, "autoPark": 0.032, "park": 0.98, "major": 0.042, "minor": 0 },
  "regional": { "tele": 0.615, "auto": 0.096, "leave": 0.903, "autoPark": 0.98, "park": 0.98, "major": 0.042, "minor": 0 },
  "worlds": { "tele": 0.829, "auto": 0.206, "leave": 0.903, "autoPark": 0.98, "park": 0.903, "major": 0.042, "minor": 0 }
 },
 "noise": {
  "tele": 0.487,
  "auto": 0.8
 },
 "tip": {
  "base": 0.225,
  "perKg": 4.817,
  "sd": 0.379
 },
 "tipAuto": {
  "base": 0.563,
  "perKg": 3.53,
  "sd": 0.243
 },
 "cell": {
  "mean": 3,
  "sd": 2.491
 },
 "garden": {
  "mean": 2.15,
  "sd": 1.325
 }
};
