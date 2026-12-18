// Runs every suite in order. Imports are awaited one at a time so suites with
// top-level await finish before the next starts; any failed assertion exits 1.
const suites = [
  "players",
  "keyboard",
  "share",
  "track",
  "rival",
  "physics",
  "race-sim",
  "cars",
  "weather",
  "hud",
  "audio",
  "steering",
  "collision",
  "gamepad",
];
for (const name of suites) await import(`./${name}.test.js`);
