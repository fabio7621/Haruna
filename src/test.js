import assert from "node:assert/strict";
import { at, ends, initial, tick, nextTurn, limit } from "./model.js";
for (let ae86 of [false, true])
  for (let mode of ["normal", "drift", "low", "mt", "duel", "coast", "wall"]) {
    let p = initial(ae86),
      hits = 0,
      last = 0,
      axis = 0,
      cp = 0,
      times = [],
      angle = 0,
      drifts = 0,
      hitlist = [],
      diff = 0;
    for (let i = 1; i < 120 * 300; i++) {
      let t = nextTurn(p.s),
        goal = t
          ? Math.min(
              40,
              Math.sqrt(
                ((limit(t) / 3.6) * 0.88) ** 2 +
                  15 * Math.max(0, t[0] - p.s - 6),
              ),
            )
          : 46;
      let error =
        at(p.s + Math.max(6, p.v * 0.46)).a - at(p.s).a - p.dir - 0.03 * p.w;
      let drift =
        t &&
        Math.abs(t[2]) > 110 &&
        p.s > t[0] + 2 &&
        p.s < t[0] + 10 &&
        mode !== "normal";
      if (!(i % 12))
        axis =
          mode === "wall" ? 0 : Math.abs(error) > 0.04 ? Math.sign(error) : 0;
      let hit = p.hit;
      if (mode === "mt" && !p.shift) {
        if (p.rpm > 7200 && p.gear < 5) {
          p.gear++;
          p.shift = 0.13;
        } else if (p.rpm < 4200 && p.gear > 1) {
          p.gear--;
          p.shift = 0.13;
        }
      }
      tick(
        p,
        {
          axis,
          gas: (mode === "wall" || p.v < goal) && mode !== "coast",
          brake: mode !== "wall" && p.v > goal + 0.5,
          hand: mode !== "wall" && !!drift,
        },
        1 / 120,
        mode !== "low",
        mode === "mt",
        mode === "duel",
      );
      if (mode === "duel") checkClearance(p);
      if (!hit && p.hit) {
        hits++;
        hitlist.push(Math.floor(p.s));
      }
      if (Math.abs(p.slip) > 0.18) drifts++;
      angle = Math.max(angle, Math.abs(p.slip) * 57.3);
      if (i / 120 > 76 + 65 * cp) {
        console.log(mode, "timeout", p.s);
        break;
      }
      if (p.s >= ends[cp]) {
        times.push((i / 120 - last).toFixed(1));
        last = i / 120;
        cp++;
        if (cp === 4) break;
      }
    }
    assert.ok(Number.isFinite(p.s) && Math.abs(p.w) <= 4.53);
    if (["wall", "coast"].includes(mode)) assert.ok(cp < 4);
    else assert.equal(cp, 4);
    if (mode === "duel") assert.ok(p.s > p.op);
    if (mode === "drift") assert.ok(angle > 20 && p.dist > 100);
    console.log(
      ae86 ? "AE86" : "EVO",
      mode,
      times,
      "time",
      last,
      "hits",
      hits,
      hitlist.slice(0, 6),
      "drift",
      Math.round(p.dist),
      "peak",
      angle,
      "opp",
      p.op,
    );
  }

// Check the real wheel transforms at rest, halfway through a roll and at full steering lock.
import * as T from "three";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mountWheels } from "./trueno.js";
const raw = readFileSync(new URL("./pre10_web.glb", import.meta.url));
const { scene: model } = await new GLTFLoader().parseAsync(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
  "",
);
const root = new T.Group();
model.rotation.y = Math.PI / 2;
root.add(model);
const wheels = mountWheels(root, model);
assert.equal(wheels.length, 4);
for (const { steer, roll, front } of wheels) {
  for (let a of [0, 0.62, Math.PI / 2, Math.PI, 4.12]) {
    roll.rotation.x = a;
    steer.rotation.y = front ? 0.29 : 0;
    root.updateMatrixWorld(true);
    const tire = roll
      .getObjectByProperty("isMesh", true)
      .parent.children.find((o) => o.name.startsWith("Tire_Rubber2"));
    const b = new T.Box3().setFromObject(tire, true);
    assert.ok(
      Math.abs(b.min.y) < 0.001 && Math.abs(b.max.y - 0.58) < 0.001,
      "wheel left ground",
    );
    assert.ok(b.max.x - b.min.x < 0.34, "wrong axle");
  }
}
console.log("Wheel alignment OK");

// The EVO's steering pivot and rolling axle are separate. With the handbrake
// applied only the rear axle should lock; steering must not lift the tire.
import { hubs, rollWheels } from "./evo.js";
const evoRoot = new T.Group();
const alloys = Object.fromEntries(
  ["rubber", "gun", "alloy", "bronze", "bright", "caliper", "black"].map(
    (k) => [k, new T.MeshBasicMaterial()],
  ),
);
const evoWheels = hubs(evoRoot, alloys);
assert.equal(evoWheels.length, 4);
assert.equal(evoWheels.filter((w) => w.front).length, 2);
for (const steer of [-1, 0, 0.8]) {
  for (const handbrake of [false, true]) {
    const before = evoWheels.map((w) => w.spin.rotation.x);
    rollWheels(evoWheels, { s: 50, v: 20, steer, handbrake }, 1 / 60);
    evoRoot.updateMatrixWorld(true);
    evoWheels.forEach(({ hub, spin, front }, i) => {
      assert.equal(Math.abs(hub.rotation.y) > 0, front && steer !== 0);
      if (front && steer !== 0) assert.ok(hub.rotation.y * steer < 0);
      assert.equal(spin.rotation.x !== before[i], front || !handbrake);
      const bounds = new T.Box3().setFromObject(spin, true);
      assert.ok(
        Math.abs(bounds.min.y) < 0.003 &&
          Math.abs(bounds.max.y - 0.652) < 0.003,
        "EVO wheel left ground",
      );
    });
  }
}
rollWheels(evoWheels, { s: 0, v: 0, steer: 0, handbrake: false }, 0);
assert.ok(evoWheels.every((w) => w.spin.rotation.x === 0));
console.log("EVO wheel alignment, steering, handbrake and reset OK");

import { driverName, splitDelta, turnGrade } from "./arcade.js";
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

import { skidStrength } from "./skid.js";
assert.equal(skidStrength(0, 0.5), 0);
assert.equal(skidStrength(35, 0.09), 0);
assert.equal(skidStrength(25, -0.24), skidStrength(25, 0.24));
assert.ok(skidStrength(12, 0.24) < skidStrength(25, 0.24));
assert.ok(skidStrength(25, 0.12) < skidStrength(25, 0.24));
assert.equal(skidStrength(40, 0.7), 1);
console.log("Tyre sound speed, slip and maximum level OK");

import { createReactions, drivers, columns } from "./reactions.js";
for (const driver of drivers) {
  for (const kind of Object.keys(columns))
    assert.equal(new Set(driver[kind]).size, 3);
}
const react = createReactions(),
  race = initial();
race.s = 5;
assert.equal(react(race, true, 1), null);
race.op = 6;
assert.equal(react(race, true, 2), null); // briefly alongside
race.op = 8;
assert.equal(react(race, true, 3), "passed");
race.s = 12;
race.contact = true;
assert.equal(react(race, true, 4), "impact");
assert.equal(react(race, true, 4.4), null);
assert.equal(react(race, true, 5), "lead"); // queued behind the bump
assert.equal(react(race, true, 9), null); // sustained contact
race.contact = false;
race.op = 25;
assert.equal(react(race, false, 10), null);
race.hit = 0.54;
assert.equal(react(race, false, 11), "impact");
race.hit = 0;
react(race, false, 12);
race.hit = 0.54;
assert.equal(react(race, false, 13), null);
assert.equal(createReactions()(initial(), true, 0), null);

const coast = { axis: 0, gas: false, brake: false, hand: false };
for (const side of [-1, 1]) {
  const car = Object.assign(initial(), {
    s: 22,
    w: side * 1.9,
    ow: side * 1.9,
    v: 17,
    ov: 26,
  });
  let contact = false;
  for (let i = 0; i < 300; i++) {
    tick(car, coast, 1 / 120, true, false, true);
    contact ||= car.contact;
    assert.ok(Math.abs(car.ow) < 4.53);
  }
  assert.ok(car.op > car.s && !contact, "rival should use open lane");
}
const bump = Object.assign(initial(), {
  s: 10,
  op: 5.55,
  w: 0,
  ow: 0,
  v: 10,
  ov: 20,
});
tick(bump, coast, 1 / 120, true, false, true);
assert.ok(bump.contact && bump.s - bump.op >= 4.39);
console.log("Rival passes, contact, dialogue timing and lead changes OK");

import { bindSteering, guardGameGestures } from "./steering.js";
{
  const wheel = { clientWidth: 52, style: {} };
  const rail = { clientWidth: 180, querySelector: () => wheel };
  let captured;
  const pad = {
    querySelector: () => rail,
    classList: { add() {}, remove() {} },
    setPointerCapture(id) {
      captured = id;
    },
    hasPointerCapture(id) {
      return captured === id;
    },
    releasePointerCapture() {
      captured = null;
    },
  };
  const drag = bindSteering(pad);
  const touch = (clientX, pointerId = 2) => ({
    pointerId,
    clientX,
    button: 0,
    isPrimary: false,
    preventDefault() {},
  });
  for (const end of [
    "onpointerup",
    "onpointercancel",
    "onlostpointercapture",
    "reset",
  ]) {
    pad.onpointerdown(touch(85));
    pad.onpointermove(touch(82));
    assert.equal(drag.axis, 0);
    pad.onpointermove(touch(119));
    assert.equal(drag.axis, 0.5);
    pad.onpointerdown(touch(150, 3));
    pad.onpointermove(touch(110, 3));
    pad.onpointerup(touch(110, 3));
    assert.equal(drag.axis, 0.5);
    pad.onpointermove(touch(0));
    assert.equal(drag.axis, -1);
    pad.onpointermove(touch(350));
    assert.equal(drag.axis, 1);
    if (end === "reset") drag.reset();
    else pad[end](touch(350));
    pad.onpointermove(touch(12));
    assert.equal(drag.axis, 0);
    assert.equal(wheel.style.transform, "");
    assert.equal(captured, null);
  }
}

import { flash, launchZoom } from "./arcade.js";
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
  assert.equal(launchZoom(0), 1);
  assert.ok(launchZoom(0.1) < launchZoom(0.3));
  assert.equal(launchZoom(0.6), 1);
  assert.equal(launchZoom(60), 1);
}
console.log("Countdown lights, launch zoom and finish plate OK");

// Cross-check against the measured mesh bounds using Three's 3D box test.
// Use the same pitch/yaw order as the renderer, independently of the solver.
import { OBB } from "three/addons/math/OBB.js";
import { point } from "./model.js";
function chassis(s, w, yaw, ae86) {
  const road = at(s);
  const pose = new T.Matrix4()
    .makeRotationFromEuler(
      new T.Euler(-Math.atan(road.slope), -road.a, 0, "YXZ"),
    )
    .multiply(new T.Matrix4().makeRotationY(-yaw));
  pose.setPosition(...point(s, w));
  return new OBB(
    new T.Vector3(0, 0.7, ae86 ? -0.075 : -0.013).applyMatrix4(pose),
    new T.Vector3(ae86 ? 0.967 : 1.024, 0.65, ae86 ? 2.149 : 2.222),
    new T.Matrix3().setFromMatrix4(pose),
  );
}
function checkClearance(p) {
  if (Math.abs(p.s - p.op) > 6) return;
  const player = chassis(p.s, p.w, p.dir + p.slip, p.ae86);
  const rival = chassis(p.op, p.ow, p.rivalYaw, false);
  assert.ok(!player.intersectsOBB(rival), "overlap at " + JSON.stringify(p));
  assert.ok(Math.abs(p.w) <= 4.53 && Math.abs(p.ow) <= 4.45);
}
for (const ae86 of [true, false]) {
  function run(start, onImpact) {
    const p = Object.assign(initial(ae86), start);
    let hit = false;
    for (let i = 0; i < 180; i++) {
      tick(p, coast, 1 / 120, true, false, true);
      checkClearance(p);
      if (!hit && p.contact) {
        hit = true;
        onImpact(p);
      }
    }
    assert.ok(hit, "missed collision " + JSON.stringify(start));
  }
  // Both directions of a rear-end impact at high closing speed.
  run({ s: 40, op: 45, w: 1.35, ow: 1.35, v: 62, ov: 0 }, (p) =>
    assert.ok(p.s < p.op && p.v < p.ov && p.ov > 0 && p.bump),
  );
  run({ s: 45, op: 40, w: 0, ow: 0, v: 0, ov: 40 }, (p) =>
    assert.ok(p.s > p.op && p.ov < p.v && p.v > 0 && p.bump),
  );
  run({ s: 40, op: 40, w: -0.82, ow: 1.35, dir: 0.14, v: 30, ov: 30 }, (p) =>
    assert.ok(p.push < 0 && p.rivalPush > 0 && p.ow - p.w > 2.17),
  );
  run({ s: 40, op: 40, w: 2.43, ow: 4.45, dir: 0.14, v: 30, ov: 30 }, (p) =>
    assert.ok(p.w < 2.43 && p.ow <= 4.45),
  );
  // Drifting wide and nose-to-tail on the compressed inside of the hairpin.
  run(
    { s: 2954, op: 2954, w: -1.25, ow: 1.35, slip: 0.53, v: 30, ov: 30 },
    (p) => assert.ok(p.ow - p.w > 2.6),
  );
  run({ s: 2954, op: 2958.7, w: -4.45, ow: -4.45, v: 18, ov: 18 }, (p) =>
    assert.ok(p.op - p.s > 4.7),
  );
}
console.log(
  "Both cars clear 3D bounds after rear, side, rail and drift impacts",
);

// Model the browser's default touch actions separately from the pointer
// events covered by the steering tests above.
{
  const viewport = new EventTarget(),
    hud = new EventTarget(),
    pedal = new EventTarget();
  let zoomed,
    pauses = 0;
  const doc = {
    documentElement: {
      classList: {
        toggle(name, active) {
          assert.equal(name, "zoomed");
          zoomed = active;
        },
      },
    },
    querySelectorAll: (selector) =>
      selector.includes("#hud") ? [hud] : [pedal],
  };
  viewport.scale = 1;
  guardGameGestures(doc, viewport, () => pauses++);
  function blocked(target, type, fingers = 1) {
    const event = new Event(type, { cancelable: true });
    event.touches = Array(fingers);
    return !target.dispatchEvent(event);
  }
  viewport.dispatchEvent(new Event("resize"));
  assert.ok(!zoomed && !pauses);
  assert.ok(blocked(hud, "gesturestart") && blocked(hud, "gesturechange"));
  assert.ok(blocked(hud, "dblclick") && !blocked(hud, "click"));
  assert.ok(blocked(hud, "touchmove", 2) && !blocked(hud, "touchmove"));
  assert.ok(blocked(pedal, "touchstart") && blocked(pedal, "touchend", 0));
  assert.ok(!blocked(pedal, "pointerdown") && !blocked(pedal, "pointerup"));
  viewport.scale = 1.8;
  viewport.dispatchEvent(new Event("resize"));
  assert.ok(zoomed && pauses === 1);
  assert.ok(!blocked(hud, "gesturestart") && !blocked(hud, "touchmove", 2));
  assert.ok(!blocked(pedal, "touchstart", 2));
  viewport.scale = 1;
  viewport.dispatchEvent(new Event("resize"));
  assert.ok(!zoomed && pauses === 1 && blocked(hud, "gesturestart"));
}
console.log("Multi-touch, double tap and zoom recovery OK");

import { createController } from "./gamepad.js";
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
