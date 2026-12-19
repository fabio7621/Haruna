// Model detail and wheel mounting for the AE86 and EVO IV.
import assert from "node:assert/strict";
import * as T from "three";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { prepareTrueno } from "../src/scene/cars/trueno.js";
import { hubs, paintEvolution } from "../src/scene/cars/evo.js";
import { rollWheels } from "../src/scene/cars/wheels.js";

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

// Both cars must steer without lifting the tires, and the handbrake must only
// lock the rear wheels. Measure the actual vertices after each movement.
function checkRolling(root, wheels, diameter) {
  assert.equal(wheels.length, 4);
  const rearRight = wheels.find(({ front, hub }) => !front && hub.position.x > 0);
  assert.equal(root.rearRight, rearRight.hub.position);
  for (const steer of [-1, 0, 0.8]) {
    for (const handbrake of [false, true]) {
      const before = wheels.map((w) => w.spin.rotation.x);
      rollWheels(wheels, { s: 50, v: 20, steer, handbrake }, 1 / 60);
      root.updateMatrixWorld(true);
      wheels.forEach(({ hub, spin, front }, i) => {
        assert.equal(Math.abs(hub.rotation.y) > 0, front && steer !== 0);
        if (front && steer !== 0) assert.ok(hub.rotation.y * steer < 0);
        assert.equal(spin.rotation.x !== before[i], front || !handbrake);
        const bounds = new T.Box3().setFromObject(spin, true);
        assert.ok(
          Math.abs(bounds.min.y) < 0.003 && Math.abs(bounds.max.y - diameter) < 0.003,
          "wheel left ground",
        );
        assert.ok(bounds.max.x - bounds.min.x < diameter * 2 / 3, "wrong axle");
      });
    }
  }
  rollWheels(wheels, { s: 0, v: 0, steer: 0, handbrake: false }, 0);
  assert.ok(wheels.every((w) => w.spin.rotation.x === 0 && w.hub.rotation.y === 0));
}

function geometryStats(object) {
  let meshes = 0, vertices = 0, triangles = 0;
  const byMaterial = new Map();
  object.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    vertices += o.geometry.attributes.position.count;
    const count = (o.geometry.index ?? o.geometry.attributes.position).count / 3;
    const name = o.material.name;
    byMaterial.set(name, (byMaterial.get(name) ?? 0) + count);
    triangles += count;
  });
  return { meshes, vertices, triangles, byMaterial };
}

// The AE86 shares its original windscreen material with the front doors.
// Compare each pane individually so the film cannot spill onto other glass.
function originalGlass(group) {
  return group.children.filter((part) => part.material.transparent)
    .map(({ name, material }) => ({
      name, opacity: material.opacity, color: material.color.clone(),
    }));
}

function checkTint(model, panes, windscreen) {
  assert.ok(panes.some(({ name }) => name === windscreen));
  for (const { name, opacity, color } of panes) {
    const { material } = model.getObjectByName(name);
    assert.ok(material.transparent && !material.depthWrite, name);
    if (name === windscreen) {
      assert.ok(material.opacity > opacity && material.opacity < 1, name);
      assert.ok(material.color.getHSL({}).l < color.getHSL({}).l, name);
    } else {
      assert.equal(material.opacity, opacity, name);
      assert.ok(material.color.equals(color), name);
    }
  }
}

// Batch the fixed parts of the v4 export without losing any geometry.
const { scene: model } = await readModel("AE86_Trueno_v4.glb");
const original = geometryStats(model);
const panes = originalGlass(model.getObjectByName("Glass_•_heat_traces"));
const root = new T.Group();
root.add(model);
const wheels = prepareTrueno(root, model, null, null, { value: 0 });
root.updateMatrixWorld(true);
const prepared = geometryStats(root);
assert.equal(prepared.vertices, original.vertices);
assert.equal(prepared.triangles, original.triangles);
assert.deepEqual(prepared.byMaterial, original.byMaterial);
assert.ok(prepared.meshes < 350, "AE86 static parts should be batched");
assert.equal(panes.length, 6);
checkTint(model, panes, "Windscreen");
for (const name of ["06_|_Interior", "08_|_4A-GE"])
  assert.ok(model.getObjectByName(name).getObjectByProperty("isMesh", true), name);
const hood = model.getObjectByName("HOOD_•_rotate_Y__0–55°");
assert.ok(hood.getObjectByProperty("isMesh", true));
assert.ok(new T.Box3().setFromObject(hood, true).max.z < 0);
for (const id of ["FL", "FR", "RL", "RR"]) {
  const { hub, front } = wheels.find(({ spin }) =>
    spin.children.some((wheel) => wheel.name.includes("_" + id + "_")),
  );
  assert.equal(front, id[0] === "F");
  const center = new T.Vector3(id[1] === "L" ? -0.677 : 0.677, 0.2888, front ? -1.3425 : 1.0575);
  assert.ok(hub.getWorldPosition(new T.Vector3()).distanceTo(center) < 0.001, id);
  for (const name of ["Brake_caliper", "Hub_carrier"]) {
    assert.ok(hub.children.some((child) => child.name.startsWith(id + "__" + name)),
      id + " " + name + " must steer without spinning");
  }
}
checkRolling(root, wheels, 0.5776);
console.log("AE86 geometry, glazing, wheel alignment, steering and handbrake OK");

// The full v2 export includes the high stop lamp, engine and textured cabin.
const { scene, animations } = await readModel("Evolution-IV.glb");
const evo = scene.clone();
const wing = evo.getObjectByName("Rear_Wing");
assert.ok(wing.children.some((part) => part.material.name.includes("stop lamp")));
assert.ok(evo.getObjectByName("4G63").getObjectByProperty("isMesh", true));
assert.ok(evo.getObjectByName("Interior").children.some((part) => part.material.map));
assert.ok(animations.some((clip) => clip.name === "Hood_Open" && clip.tracks.length));
const evoPanes = originalGlass(scene.getObjectByName("Glazing"));
assert.equal(evoPanes.length, 4);
for (const rival of [false, true]) {
  const car = rival ? scene.clone() : evo;
  paintEvolution(car, rival, null, null, { value: 0 });
  checkTint(car, evoPanes, "Glass_3");
}

// The EVO's steering pivot and rolling axle are separate.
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
for (const { id, tread, caliper } of axles) {
  const { hub, spin, front } = evoWheels.find(({ spin }) => spin.getObjectById(tread.id));
  assert.equal(front, id[0] === "F");
  const center = new T.Vector3(id[1] === "L" ? -0.735 : 0.735, 0.306, front ? -1.255 : 1.255);
  assert.ok(hub.getWorldPosition(new T.Vector3()).distanceTo(center) < 0.001, id);
  assert.ok(hub.getObjectById(caliper.id) && !spin.getObjectById(caliper.id),
    id + " caliper must steer without spinning");
}
checkRolling(evoRoot, evoWheels, 0.613);
console.log("EVO wheel alignment, steering, handbrake and reset OK");
