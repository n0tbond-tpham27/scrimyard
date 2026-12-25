// Written by test/modes-calibrate.mjs from 48 full bot matches in the real simulation. Mass in kg launched into the own CELL.
export const CAL = {
 "matches": 48,
 "robot": {
  "lambdabot": 1.229,
  "wxyz-ri3d": 1.208,
  "vespa": 1.127
 },
 "level": {
  "rookie": { "tele": 0.114, "auto": 0.018, "leave": 0.98, "autoPark": 0.138, "park": 0.893, "major": 0.016, "minor": 0 },
  "regional": { "tele": 0.664, "auto": 0.103, "leave": 0.908, "autoPark": 0.896, "park": 0.98, "major": 0.016, "minor": 0 },
  "worlds": { "tele": 0.811, "auto": 0.217, "leave": 0.908, "autoPark": 0.653, "park": 0.953, "major": 0.016, "minor": 0 }
 },
 "noise": {
  "tele": 0.392,
  "auto": 0.8
 },
 "tip": {
  "base": 0.256,
  "perKg": 4.79,
  "sd": 0.382
 },
 "tipAuto": {
  "base": 0.431,
  "perKg": 4.053,
  "sd": 0.286
 },
 "cell": {
  "mean": 2.875,
  "sd": 2.249
 },
 "garden": {
  "mean": 2.094,
  "sd": 1.206
 }
};
