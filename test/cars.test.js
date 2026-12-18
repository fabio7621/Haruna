// Wheel mounting for the AE86 and EVO IV models.
import assert from "node:assert/strict";
import * as T from "three";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mountWheels } from "../src/scene/cars/trueno.js";
import { hubs, rollWheels } from "../src/scene/cars/evo.js";

async function readModel(file) {
  const raw = readFileSync(new URL("../src/assets/models/" + file, import.meta.url));
  // Keep the real mesh and material bindings without a browser image decoder.
  const loader = new GLTFLoader().register(() => ({
    name: "node-test-texture",
    loadTexture: async () => new T.Texture(),
  }));
  return loader.parseAsync(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    "",
  );
}

// Check the real wheel transforms at rest, halfway through a roll and at full steering lock.
const { scene: model } = await readModel("pre10_web.glb");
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

// The full v2 export includes the high stop lamp, engine and textured cabin.
const { scene, animations } = await readModel("Evolution-IV.glb");
const evo = scene.clone();
const wing = evo.getObjectByName("Rear_Wing");
assert.ok(wing.children.some((part) => part.material.name.includes("stop lamp")));
assert.ok(evo.getObjectByName("4G63").getObjectByProperty("isMesh", true));
assert.ok(evo.getObjectByName("Interior").children.some((part) => part.material.map));
assert.ok(animations.some((clip) => clip.name === "Hood_Open" && clip.tracks.length));

// The EVO's steering pivot and rolling axle are separate. With the handbrake
// applied only the rear axle should lock; steering must not lift the tire.
const evoRoot = new T.Group();
evo.rotation.y = Math.PI;
evoRoot.add(evo);
const axles = ["FL", "FR", "RL", "RR"].map((id) => {
  const wheel = evo.getObjectByName("Wheel_" + id);
  const tread = wheel.children.find((part) => part.name.includes("Tread"));
  const caliper = wheel.children.find((part) => part.name.endsWith("caliper"));
  return { id, tread, caliper };
});
const evoWheels = hubs(evoRoot, evo);
evoRoot.updateMatrixWorld(true);
assert.ok(new T.Box3().setFromObject(evo.getObjectByName("Hood"), true).max.z < 0);
assert.equal(evoWheels.length, 4);
for (const { id, tread, caliper } of axles) {
  const { hub, spin, front } = evoWheels.find(({ spin }) => spin.getObjectById(tread.id));
  assert.equal(front, id[0] === "F");
  const center = new T.Vector3(id[1] === "L" ? -0.735 : 0.735, 0.306, front ? -1.255 : 1.255);
  assert.ok(hub.getWorldPosition(new T.Vector3()).distanceTo(center) < 0.001, id);
  assert.ok(hub.getObjectById(caliper.id) && !spin.getObjectById(caliper.id),
    id + " caliper must steer without spinning");
}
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
          Math.abs(bounds.max.y - 0.613) < 0.003,
        "EVO wheel left ground",
      );
    });
  }
}
rollWheels(evoWheels, { s: 0, v: 0, steer: 0, handbrake: false }, 0);
assert.ok(evoWheels.every((w) => w.spin.rotation.x === 0));
console.log("EVO wheel alignment, steering, handbrake and reset OK");
