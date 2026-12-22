// Written by test/modes-calibrate.mjs from 30 full bot matches in the real simulation. Mass in kg launched into the own CELL.
export const CAL = {
 "matches": 30,
 "robot": {
  "lambdabot": 1.355,
  "vespa": 1.245,
  "wxyz-ri3d": 1.151
 },
 "level": {
  "rookie": { "tele": 0.139, "auto": 0.026, "leave": 0.98, "autoPark": 0.02, "park": 0.899, "major": 0.025, "minor": 0 },
  "regional": { "tele": 0.373, "auto": 0.083, "leave": 0.975, "autoPark": 0.887, "park": 0.899, "major": 0.025, "minor": 0 },
  "worlds": { "tele": 0.43, "auto": 0.152, "leave": 0.927, "autoPark": 0.98, "park": 0.852, "major": 0.025, "minor": 0 }
 },
 "noise": {
  "tele": 0.631,
  "auto": 0.8
 },
 "tip": {
  "base": 0.219,
  "perKg": 4.947,
  "sd": 0.359
 },
 "tipAuto": {
  "base": 0.413,
  "perKg": 4.039,
  "sd": 0.275
 },
 "cell": {
  "mean": 3.483,
  "sd": 2.46
 },
 "garden": {
  "mean": 2.433,
  "sd": 1.11
 }
};
