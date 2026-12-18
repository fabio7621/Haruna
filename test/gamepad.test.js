// Xbox and PlayStation standard-mapping input, button edges, analog
// pedals and disconnects.
import assert from "node:assert/strict";
import { initial, tick } from "../src/game/model.js";
import { createController } from "../src/input/gamepad.js";
import { coast } from "./helpers.js";

for (const [id, family] of [
  ["Xbox Wireless Controller", "Xbox"],
  [
    "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)",
    "PlayStation",
  ],
  ["DualSense Wireless Controller", "PlayStation"],
]) {
  const device = {
    index: 1,
    id,
    mapping: "standard",
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
  const pads = [null, device];
  const pad = createController({ getGamepads: () => pads });
  const sample = () => pad.poll(0.12);
  sample();
  assert.equal(pad.name, family);
  assert.equal(pad.status, "connected");
  device.axes[0] = -0.1;
  device.buttons[6].value = 0.02;
  sample();
  assert.deepEqual(pad.input, { axis: 0, gas: 0, brake: 0, hand: false });
  pad.poll(0.06);
  assert.ok(pad.input.axis < 0);
  device.axes[0] = 0.56;
  device.buttons[7].value = 0.52;
  sample();
  assert.ok(Math.abs(pad.input.axis - 0.5) < 0.001);
  assert.ok(pad.input.gas > 0.49 && pad.input.gas < 0.51);
  device.axes[0] = -1;
  device.buttons[6].value = 1;
  device.buttons[7].value = 0;
  device.buttons[0].pressed = true;
  sample();
  assert.deepEqual(pad.input, { axis: -1, gas: 0, brake: 1, hand: true });
  assert.ok(pad.pressed.confirm && pad.pressed.left);
  sample();
  assert.ok(!pad.pressed.confirm && !pad.pressed.left && pad.input.hand);
  device.axes[0] = 0;
  device.buttons[0].pressed = false;
  sample();
  for (const [index, key] of [
    [1, "back"],
    [2, "west"],
    [3, "north"],
    [4, "downshift"],
    [5, "upshift"],
    [9, "menu"],
    [12, "up"],
    [13, "down"],
    [14, "left"],
    [15, "right"],
  ]) {
    device.buttons[index].pressed = true;
    sample();
    assert.ok(pad.pressed[key]);
    sample();
    assert.ok(!pad.pressed[key], "holding " + key);
    device.buttons[index].pressed = false;
    sample();
  }
  device.axes[0] = 1;
  pad.poll(0.12, { testing: true });
  assert.ok(!pad.pressed.right && pad.input.axis === 1);
  device.buttons[0].pressed = true;
  pad.poll(0.12, { driving: false });
  assert.ok(pad.pressed.confirm);
  sample();
  assert.ok(!pad.input.hand, "resume must not pull the handbrake");
  device.buttons[0].pressed = false;
  sample();
  device.buttons[0].pressed = true;
  sample();
  assert.ok(pad.input.hand);
  pads[1] = null;
  sample();
  assert.ok(pad.disconnected && !pad.name);
  assert.deepEqual(pad.input, { axis: 0, gas: 0, brake: 0, hand: false });
  sample();
  assert.ok(!pad.disconnected);
  device.buttons[9].pressed = true;
  pads[1] = device;
  sample();
  assert.ok(!pad.pressed.menu && pad.name === family);
  device.mapping = "";
  sample();
  assert.equal(pad.status, "unmapped");
}
for (const browser of [
  {},
  {
    getGamepads() {
      throw new Error("Blocked");
    },
  },
]) {
  const pad = createController(browser);
  pad.poll(0.12);
  assert.equal(pad.status, "unavailable");
  assert.equal(pad.input.gas, 0);
}
function pedalSpeed(gas, brake) {
  const car = Object.assign(initial(), { v: 10 });
  tick(car, { ...coast, gas, brake }, 1 / 120);
  return car.v;
}
assert.ok(
  pedalSpeed(0, 0) < pedalSpeed(0.5, 0) &&
    pedalSpeed(0.5, 0) < pedalSpeed(1, 0),
);
assert.ok(
  pedalSpeed(0, 0) > pedalSpeed(0, 0.5) &&
    pedalSpeed(0, 0.5) > pedalSpeed(0, 1),
);
console.log(
  "Xbox and PS standard input, button edges, analog pedals and disconnect OK",
);
