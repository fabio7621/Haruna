// Power bands, corner-exit boost, camera response, blur thresholds and
// the effect of rain and uphill grades on braking, launch and sliding.
import assert from "node:assert/strict";
import { exitBoostDuration, initial, powerFactor } from "../src/game/model.js";
import { blurStrength, cameraMotion } from "../src/scene/effects/speed.js";
import { climb, drive } from "./helpers.js";

for (const [kmh, factor] of [[30, 1.05], [80, 1.12], [120, 1.18], [160, 1.08]])
  assert.ok(Math.abs(powerFactor(kmh) - factor) < 1e-9);
for (const [kmh, blur] of [[0, 0], [70, 0], [90, 0.15], [120, 0.35], [150, 0.6], [220, 0.6]])
  assert.ok(Math.abs(blurStrength(kmh) - blur) < 1e-9);
{
  const motion = cameraMotion();
  const car = { ...initial(), load: -0.1, v: 29, s: 10 };
  const start = motion(car, 0.1, false);
  assert.ok(start.pull > 0 && start.shake === 0);
  car.gear++;
  assert.ok(motion(car, 1 / 60, false).pull < start.pull);
  Object.assign(car, { load: 0.2, yaw: 0.3, slip: 0.4, v: 42 });
  const bend = motion(car, 0.1, false);
  assert.ok(bend.pull < 0 && bend.roll > 0 && bend.lag < 0);
  assert.ok(Math.abs(bend.shake) > 0 && Math.abs(bend.shake) <= 0.006);
  assert.deepEqual(motion(car, 0.1, true), { pull: 0, roll: 0, lag: 0, shake: 0 });
}
// Seed an aligned slide in the first bend, then straighten at its exit.
function cornerExit(mode, battle = false) {
  const p = { ...initial(), s: 182, v: 20, gear: 2, slip: 0.5, w: 0 };
  drive(p, 22, { hand: true, axis: 1 }, battle);
  if (mode === "repeat") {
    drive(p, 1, {}, battle);
    drive(p, 1, { hand: true }, battle);
  }
  if (mode === "held") drive(p, 90, { hand: true }, battle);
  if (mode === "wall") {
    p.w = 4.54;
    drive(p, 1, {}, battle);
  }
  Object.assign(p, { s: 275, w: 0, v: 20, steer: 0, slip: 0, yaw: 0, dir: 0, hit: 0 });
  return drive(p, 1, { gas: 1 }, battle);
}
for (const mode of ["repeat", "held", "wall"]) assert.equal(cornerExit(mode).boost, 0);
assert.equal(exitBoostDuration, 0.4);
for (const battle of [false, true]) {
  const car = cornerExit("clean", battle);
  assert.equal(car.boost, exitBoostDuration);
  // From the same speed each step, all 48 ticks must deliver extra power.
  for (let i = 0; i < 48; i++) {
    const plain = structuredClone(car);
    plain.boost = 0;
    drive(plain, 1, { gas: 1 }, battle);
    drive(car, 1, { gas: 1 }, battle);
    assert.ok(car.v > plain.v);
  }
  assert.equal(car.boost, 0);
}
{
  for (const input of [{ brake: 1 }, { hand: true }, { gas: 0 }])
    assert.equal(drive(cornerExit("clean"), 1, input).boost, 0);
  const straight = { ...initial(), v: 22, gear: 2, slip: 0.5 };
  drive(straight, 24, { hand: true, axis: 1 });
  drive(straight, 100, { gas: 1 });
  assert.equal(straight.boost, 0);
}
console.log("Power bands, clean corner exits, camera response and blur thresholds OK");

for (const uphill of [false, true]) {
  const penalty = [];
  for (const ae86 of [false, true]) {
    const car = (rain, v = 0) => ({
      ...initial(ae86, { uphill, rain }), v, gear: v ? 3 : 1,
    });
    const stop = rain => drive(car(rain, 30), 480, { brake: 1 });
    const dry = stop(false), wet = stop(true);
    assert.equal(wet.v, 0);
    assert.equal(dry.v, 0);
    assert.ok(wet.s > dry.s * 1.2);
    const launch = rain => drive(car(rain), 120, { gas: 1 }).v;
    penalty.push(launch(false) - launch(true));
    const slide = rain => drive(car(rain, 22), 36, { axis: 1, hand: true });
    const a = slide(false), b = slide(true);
    assert.ok(b.slip > a.slip);
    drive(a, 30, { gas: 1 });
    drive(b, 30, { gas: 1 });
    assert.ok(b.slide > a.slide && b.slip > a.slip);
  }
  assert.ok(penalty[1] > penalty[0] && penalty[0] > 0);
}
assert.ok(drive(initial(false, climb), 120, { gas: 1 }).v <
  drive(initial(), 120, { gas: 1 }).v);
