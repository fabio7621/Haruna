// Arcade HUD: driver names, split deltas, corner guide colours, countdown
// plate, launch zoom and the speed ramp shared by camera and wind.
import assert from "node:assert/strict";
import { limit, nextTurn } from "../src/game/model.js";
import {
  driverName, flash, launchZoom, speedEffect, splitDelta, turnGrade,
} from "../src/ui/arcade.js";
import { haruna, iroha } from "./helpers.js";

assert.equal(driverName("  "), "PLAYER");
assert.equal(driverName("  夜行車手  "), "夜行車手");
assert.equal(driverName("123456789"), "12345678");
assert.equal(splitDelta([], [55]), null);
assert.equal(splitDelta([55], undefined), null);
assert.equal(splitDelta([53.5, 109.25], [54, 110]), -750);
assert.equal(splitDelta([56.02], [55]), 1020);
console.log("Driver name and checkpoint comparisons OK");

// The route starts with a gentle bend and includes five consecutive hairpins.
for (const [s, grade] of [
  [145, "blue"],
  [335, "green"],
  [895, "yellow"],
  [2680, "red"],
  [2900, "red"],
  [3120, "red"],
  [3350, "red"],
  [3570, "red"],
]) {
  assert.equal(turnGrade(limit(nextTurn(s))), grade, "corner at " + s);
}
console.log("Corner guide colours and hairpins OK");

{
  const plate = {
    dataset: {},
    hasChildNodes() {
      return !!this.innerHTML;
    },
    replaceChildren() {
      this.innerHTML = "";
    },
  };
  for (const [value, lit] of [
    [3, 1],
    [2, 2],
    [1, 3],
    ["GO!", 3],
  ]) {
    flash(plate, value);
    assert.equal(plate.innerHTML.match(/class="lit"/g).length, lit);
    assert.ok(plate.innerHTML.includes(`<strong>${value}</strong>`));
    assert.equal(plate.innerHTML.includes("launch"), value === "GO!");
  }
  flash(plate, "");
  assert.equal(plate.innerHTML, "");
  flash(plate, "FINISH");
  assert.ok(!plate.innerHTML.includes("lamps"));
  for (const { id, bonus } of [haruna, iroha]) {
    plate.replaceChildren();
    flash(plate, "CP1", "01", { track: id });
    assert.ok(plate.innerHTML.includes(`+${bonus} SEC`));
  }
  assert.equal(launchZoom(0), 1);
  assert.ok(launchZoom(0.1) < launchZoom(0.3));
  assert.equal(launchZoom(0.6), 1);
  assert.equal(launchZoom(60), 1);
}
console.log("Countdown lights, launch zoom, checkpoint bonuses and finish plate OK");

{
  assert.equal(speedEffect(0, 45, 1), 0);
  assert.equal(speedEffect(1, 180, 1), 1);
  assert.ok(Math.abs(speedEffect(0, 87.5, 3) - 0.5) < 1e-6);
  const accelerating = speedEffect(0, 130, 0.21);
  assert.ok(accelerating > 0.63 && accelerating < 0.64);
  const braking = speedEffect(accelerating, 0, 0.21);
  assert.ok(braking > 0 && braking < accelerating);
  for (const fps of [30, 60, 120]) {
    let rush = 0;
    for (let i = 0; i < fps; i++) rush = speedEffect(rush, 100, 1 / fps);
    assert.ok(Math.abs(rush - speedEffect(0, 100, 1)) < 1e-12);
  }
}
console.log("Camera and wind speed ramp OK");
