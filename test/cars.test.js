// Wheel mounting for the AE86 GLB and the procedurally built EVO VI.
import assert from "node:assert/strict";
import * as T from "three";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mountWheels } from "../src/scene/cars/trueno.js";
import { hubs, rollWheels } from "../src/scene/cars/evo.js";

// Check the real wheel transforms at rest, halfway through a roll and at full steering lock.
const raw = readFileSync(new URL("../src/assets/models/pre10_web.glb", import.meta.url));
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
