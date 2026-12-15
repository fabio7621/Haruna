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
