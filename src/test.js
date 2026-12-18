import assert from "node:assert/strict";
import "./share.test.js";
import "./players.test.js";
import "./keyboard.test.js";
import { at, exitBoostDuration, initial, limit, nextTurn, point, powerFactor, tick, trackFor } from "./model.js";
import { blurStrength, cameraMotion } from "./speed.js";
import { courseKey, routeMap } from "./course.js";

const haruna = trackFor({}), iroha = trackFor({ track: "iroha" });
assert.equal(haruna.id, "haruna");
assert.deepEqual(haruna.ends, [1300, 2600, 3900, 5200]);
assert.equal(haruna.startTime, 76);
assert.equal(haruna.bonus, 65);
assert.equal(iroha.id, "iroha");
assert.deepEqual(iroha.ends, [1600, 3200, 4800, 6400]);
assert.equal(iroha.startTime, 96);
assert.equal(iroha.bonus, 84);
assert.equal(iroha.turns.length, 28);
for (const { id, length, ends, turns } of [haruna, iroha]) {
  const dh = initial(false, { track: id }), hc = initial(false, { track: id, uphill: true });
  assert.equal(trackFor(dh).id, id);
  assert.equal(length, ends.at(-1));
  // The preview must fit the entire route and reverse all five markers.
  const markers = course => {
    const dots = [];
    const ctx = {
      clearRect() {}, beginPath() {}, fill() {}, stroke() {}, strokeText() {}, fillText() {},
      lineTo(x, y) { assert.ok(x > 0 && x < 540 && y > 0 && y < 540); },
      arc(x, y) { dots.push([Math.round(x), Math.round(y)]); },
    };
    routeMap({ width: 540, height: 540, getContext: () => ctx }, course);
    assert.equal(dots.length, ends.length + 1);
    return dots;
  };
  assert.deepEqual(markers(dh), markers(hc).reverse());
  for (let s = 0; s <= length; s += 25) {
    const up = at(s, hc), down = at(length - s, dh);
    assert.equal(up.slope, -down.slope);
    assert.equal(up.k, -down.k);
    assert.equal(up.a, down.a + Math.PI);
    const opposite = point(length - s, -2, 0, dh);
    point(s, 2, 0, hc).forEach((n, i) => assert.ok(Math.abs(n - opposite[i]) < 1e-9));
  }
  for (const [s, span, angle] of turns) {
    assert.deepEqual(nextTurn(s, dh), [s, span, angle]);
    assert.equal(Math.sign(at(s + span / 2, dh).k), Math.sign(angle));
    const start = length - s - span;
    const t = nextTurn(start, hc);
    assert.deepEqual(t, [start, span, -angle]);
    assert.ok(limit(t, { rain: true }) < limit(t));
  }
}
// Changing the preview cannot change the geometry of an existing run.
const harunaRun = initial(), preview = { track: "iroha" };
const original = point(2700, 0, 0, harunaRun);
assert.notDeepEqual(point(2700, 0, 0, preview), original);
assert.deepEqual(point(2700, 0, 0, harunaRun), original);
assert.ok(Math.abs(at(0, preview).y - at(iroha.length, preview).y - 440) < 1);
const climb = { uphill: true };
const courses = [{}, climb, { rain: true }, { uphill: true, rain: true }];
const old = { battle: false, manual: false, assist: true };
assert.equal(courseKey(old), "010");
assert.equal(courseKey({ ...old, battle: true }), "110");
assert.equal(courseKey({ ...old, ae86: true }), "ae86-010");
assert.equal(courseKey({ ...old, uphill: true, rain: true, ae86: true }), "hc-wet-ae86-010");
const difficulties = ["easy", "normal", "hard"];
const records = new Set(), difficultyRecords = new Set();
for (const course of courses) {
  for (const ae86 of [false, true]) for (const battle of [false, true]) {
    const opts = { ...old, ...course, ae86, battle };
    assert.equal(courseKey({ ...opts, track: "haruna" }), courseKey(opts));
    for (const track of ["haruna", "iroha"]) {
      const legacy = courseKey({ ...opts, track });
      records.add(legacy);
      for (const difficulty of [...difficulties, "invalid"]) {
        const key = courseKey({ ...opts, track, difficulty });
        if (!battle || difficulty === "normal" || difficulty === "invalid") assert.equal(key, legacy);
        difficultyRecords.add(key);
      }
    }
  }
}
assert.equal(records.size, 32);
assert.equal(difficultyRecords.size, 64);
console.log("Both tracks, turn directions and independent race records OK");

function drive(p, frames, input, battle = false) {
  const controls = { axis: 0, hand: false, gas: 0, brake: 0, ...input };
  for (let i = 0; i < frames; i++) {
    tick(p, controls, 1 / 120, true, false, battle);
    if (battle) checkClearance(p);
  }
  return p;
}
assert.equal(initial().difficulty, "normal");
assert.deepEqual(initial(false, { difficulty: "invalid" }), initial());
assert.equal(initial(false, { difficulty: "constructor" }).difficulty, "normal");
const duelOptions = { ...old, battle: true, difficulty: "easy" };
const currentDuel = initial(false, duelOptions);
duelOptions.difficulty = "hard";
assert.equal(currentDuel.difficulty, "easy");
assert.equal(courseKey(duelOptions), "hard-110");
for (const ae86 of [false, true]) {
  const solo = p => drive(p, 600, { gas: 1, axis: 0.02 });
  const baseline = solo(initial(ae86));
  for (const difficulty of difficulties)
    assert.deepEqual(solo(initial(ae86, { difficulty })), { ...baseline, difficulty });
}
// Time the rival through a full sector, both leading and chasing, without contact.
const parked = { axis: 0, hand: false, gas: 0, brake: 1 };
for (const { id, ends: [first] } of [haruna, iroha]) {
  for (const course of courses) for (const s of [0, first + 50]) {
    const [easy, normal, hard] = difficulties.map(difficulty => {
      const p = initial(false, { ...course, track: id, difficulty });
      p.s = s;
      let frames = 0;
      const boosted = new Set();
      while (p.op < first && frames < 180 * 120) {
        const boost = p.rivalBoost;
        tick(p, parked, 1 / 120, true, false, true);
        assert.equal(p.contact, false);
        if (p.rivalBoost > boost) {
          const { start, end, drift } = p.rivalExit;
          assert.ok(!boosted.has(start) && drift >= 0.15);
          assert.ok(p.op > end - 18 && p.op < end + 32 && Math.abs(p.rivalSlip) < 0.105);
          assert.equal(p.rivalBoost, difficulty === "hard" ? 0.8 : 0.4);
          boosted.add(start);
        }
        frames++;
      }
      if (s > first || difficulty !== "easy") assert.ok(boosted.size > 0);
      assert.equal(p.s, s);
      assert.ok(p.op >= first, `${id} ${difficulty} rival failed to reach CP1`);
      return frames / 120;
    });
    assert.ok(easy > normal + 1 && normal > hard + 1,
      JSON.stringify({ id, course, s, easy, normal, hard }));
  }
}
console.log("Rival difficulty, chase pace and unchanged time attack physics OK");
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

// Run through a real left-hander from entry to boost. Compare the drive
// against an identical car without the bonus on every powered step.
for (const difficulty of difficulties) {
  const makeRival = () => ({ ...initial(false, { difficulty }), op: 700, ov: 22 });
  const p = makeRival();
  let slid = false;
  for (let i = 0; i < 1200 && p.op < 830 && !p.rivalBoost; i++) {
    drive(p, 1, parked, true);
    slid ||= p.rivalSlip < -0.18;
  }
  const duration = difficulty === "hard" ? 0.8 : 0.4;
  assert.ok(slid && p.rivalExit.closed);
  assert.equal(p.rivalBoost, duration);
  assert.equal(p.boost, 0);
  const active = structuredClone(p);
  for (let i = 0; i < 120 * duration; i++) {
    const plain = structuredClone(p), speed = p.ov;
    plain.rivalBoost = 0;
    drive(plain, 1, parked, true);
    drive(p, 1, parked, true);
    assert.ok(plain.ov > speed);
    assert.ok(Math.abs((p.ov - speed) / (plain.ov - speed) - 1.15) < 1e-9);
  }
  assert.equal(p.rivalBoost, 0);
  for (const interruption of [
    { ov: 60 }, // brake for the next bend
    { ow: 4.45, rivalPush: 6 },
    { s: active.op - 4.3, w: active.ow, v: active.ov },
  ]) {
    const car = Object.assign(structuredClone(active), interruption);
    drive(car, 1, parked, true);
    assert.ok(car.rivalBraking || car.contact || car.impacts.some(e => e.type === "rivalRail"));
    assert.equal(car.rivalBoost, 0);
    assert.equal(drive(car, 60, parked, true).rivalBoost, 0);
  }
  // Even a contact well before the exit must invalidate the whole bend.
  for (const interruption of [{ ow: 4.45, rivalPush: 6 }, { s: 735.7, w: 1.9, v: 22 }]) {
    const car = Object.assign(makeRival(), { op: 740 }, interruption);
    drive(car, 1, parked, true);
    assert.ok(car.rivalExit.closed);
    car.s = 0;
    for (let i = 0; i < 1200 && car.op < 845; i++)
      assert.equal(drive(car, 1, parked, true).rivalBoost, 0);
    assert.ok(car.op >= 845);
  }
  const solo = drive(makeRival(), 120, parked);
  assert.equal(solo.rivalExit, null);
  assert.equal(solo.rivalBoost, 0);
}
console.log("Rival exit boosts, drive force, duration and cancellation OK");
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

for (const course of courses)
  for (const ae86 of [false, true]) {
    simulate(ae86, course);
    simulate(ae86, { ...course, track: "iroha" });
  }

function simulate(ae86, course) {
  const { id, ends, startTime, bonus } = trackFor(course);
  const maxFrames = Math.ceil(120 * (startTime + bonus * (ends.length - 1)));
  for (const mode of ["normal", "drift", "low", "mt", "duel", "coast", "wall"]) {
    let p = initial(ae86, course),
      hits = 0,
      last = 0,
      axis = 0,
      cp = 0,
      times = [],
      boosted = new Set(),
      angle = 0,
      hitlist = [];
    for (let i = 1; i <= maxFrames; i++) {
      let t = nextTurn(p.s, p),
        goal = t
          ? Math.min(
              40,
              Math.sqrt(
                ((limit(t, p) / 3.6) * 0.88) ** 2 +
                  (p.rain ? 11 : 15) * Math.max(0, t[0] - p.s - 6),
              ),
            )
          : 46;
      let error =
        at(p.s + Math.max(6, p.v * 0.46), p).a - at(p.s, p).a - p.dir - 0.03 * p.w;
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
      if (p.boost === exitBoostDuration) {
        assert.ok(!boosted.has(p.exit.start));
        boosted.add(p.exit.start);
      }
      if (!hit && p.hit) {
        hits++;
        hitlist.push(Math.floor(p.s));
      }
      angle = Math.max(angle, Math.abs(p.slip) * 57.3);
      if (i / 120 >= startTime + bonus * cp) {
        console.log(mode, "timeout", p.s);
        break;
      }
      if (p.s >= ends[cp]) {
        times.push((i / 120 - last).toFixed(1));
        last = i / 120;
        cp++;
        if (cp === ends.length) break;
      }
    }
    assert.ok(Number.isFinite(p.s) && Math.abs(p.w) <= 4.53);
    if (["wall", "coast"].includes(mode)) assert.ok(cp < ends.length);
    else assert.equal(cp, ends.length, `${id} ${mode} timed out at ${p.s}`);
    if (mode === "duel")
      assert.ok(p.op > ends.at(-2) && p.op < ends.at(-1), `${id} rival at ${p.op}`);
    if (mode === "normal") {
      assert.equal(boosted.size, 0);
      assert.equal(hits, 0, `${id} rail hits at ${hitlist}`);
    }
    if (mode === "drift") assert.ok(angle > 20 && p.dist > 100 && boosted.size > 0);
    console.log(
      id, ae86 ? "AE86" : "EVO",
      p.uphill ? id === "iroha" ? "REV" : "HC" : "DH", p.rain ? "wet" : "dry",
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

import { createSpray } from "./spray.js";
import { wetRoad } from "./wet-road.js";
{
  const scene = new T.Scene(), spray = createSpray(scene);
  const player = new T.Group(), rival = new T.Group();
  const p = { ...initial(false, { rain: true }), v: 30, ov: 26, rivalBraking: true };
  const batch = scene.children[0];
  spray(p, player, rival, 1 / 30, true, false);
  assert.ok(batch.visible);
  const dual = batch.geometry.instanceCount;
  rival.visible = false;
  spray(p, player, rival, 1 / 60, false, false);
  assert.equal(batch.geometry.instanceCount, dual / 2);
  player.visible = false;
  spray(p, player, rival, 1 / 60, false, false);
  assert.ok(!batch.visible, "bumper camera should have a clear view");
  player.visible = rival.visible = true;
  spray(p, player, rival, 1 / 30, false, false);
  assert.ok(batch.visible);
  spray(p, player, rival, 0, false, true);
  assert.ok(!batch.visible);
  spray(p, player, rival, 0, true, false);
  assert.ok(!batch.visible, "spray carried over into a new race");

  // Reflecting the camera must leave a point on the road under the same
  // pixel, after the vertical texture flip, in both directions of travel.
  let mirror, target;
  const renderer = {
    domElement: { width: 1280, height: 720 },
    setRenderTarget(t) { target = t; },
    render(_, camera) { mirror = camera; },
  };
  const wet = wetRoad(renderer, scene, true);
  const cam = new T.PerspectiveCamera(57, 16 / 9, .065, 475);
  const station = 2710;
  for (const { id, length } of [haruna, iroha]) for (const uphill of [false, true]) {
    p.track = id;
    p.uphill = uphill;
    p.s = uphill ? length - station : station;
    const r = at(p.s, p);
    player.position.set(...point(p.s, -1, 0, p));
    cam.position.set(...point(p.s - 6, -1, 2, p));
    cam.lookAt(player.position);
    const mark = new T.Vector3(...point(p.s, 2, 0, p));
    wet.reflect(cam, r, player, rival, p, station, 0);
    assert.equal(target, null);
    assert.ok(!mirror.layers.test(cam.layers), "road must not sample itself");
    mirror.updateMatrixWorld();
    const real = mark.clone().project(cam), reflected = mark.project(mirror);
    assert.ok(Math.abs(real.x - reflected.x) < 1e-6);
    assert.ok(Math.abs(real.y + reflected.y) < 1e-6);
    assert.ok(wet.uniforms.rivalLamp.value.w > 1);
    // Lamp positions are fixed to the downhill road, even in reverse.
    const [x, , z] = point(Math.round(station / 64) * 64, -3.61, 0, { track: id });
    const light = wet.uniforms.streetLights.value[0];
    assert.ok(Math.abs(cam.position.x + light.x - x) < 1e-6);
    assert.ok(Math.abs(cam.position.z + light.y - z) < 1e-6);
  }
  rival.visible = false;
  wet.reflect(cam, at(p.s, p), player, rival, p, station, 0);
  assert.equal(wet.uniforms.rivalLamp.value.w, 0);
  assert.equal(wet.uniforms.weatherTime.value, 0);
}
console.log("Wet road projection, rival lamps, spray and restart OK");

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
// On the opening straight the player closes a 13 m gap at 6 m/s.
function approach(difficulty, w, start = {}) {
  const p = { ...initial(false, { difficulty }), s: 40, op: 53, w, ow: 0, v: 30, ov: 24, gear: 3, ...start };
  drive(p, 48, { gas: 1 }, true);
  assert.equal(p.contact, false);
  return p;
}
const openLine = approach("easy", -2.3).ow;
for (const side of [-1, 1]) {
  const w = side * 2.3;
  const [easy, normal, hard] = difficulties.map(level => approach(level, w));
  assert.equal(easy.ow, openLine);
  for (const car of [normal, hard]) {
    assert.ok(side * car.ow > 0 && side * (car.ow - openLine) > 0);
    // A feint must not make the defender immediately sweep across the road.
    const before = car.ow;
    car.w = -w;
    drive(car, 12, { gas: 1 }, true);
    assert.ok(side * (car.ow - before) >= 0);
    drive(car, 60, { gas: 1 }, true);
  }
  // Hard commits earlier and holds the chosen line longer.
  assert.ok(!normal.block && normal.blockCooldown > 0);
  assert.ok(hard.block && side * (hard.ow - normal.ow) > 0);
  assert.equal(approach("normal", w, { op: 58 }).ow, openLine);
  assert.ok(approach("hard", w, { op: 58 }).block);
  assert.equal(approach("hard", w, { op: 100 }).ow, openLine);
  assert.equal(approach("hard", w, { v: 21 }).ow, openLine);
  assert.equal(approach("hard", w, { op: 40 }).ow, 0); // hold lane alongside
}
// A centred challenger cannot fit between the defender and the inside rail.
for (const { id: track } of [haruna, iroha]) for (const course of courses) {
  const route = { ...course, track };
  let station = 0;
  for (let i = 0; i < 2; i++) {
    const [start, span, angle] = nextTurn(station, route);
    const p = approach("hard", 0, { ...route, s: start - 37, op: start - 24 });
    drive(p, 48, { gas: 1 }, true);
    assert.ok(!p.contact && p.op - p.s > 6);
    assert.ok(4.52 - p.ow * Math.sign(angle) < 2.05);
    station = start + span;
  }
}
assert.ok(approach("hard", 2, { op: 64 }).block);
assert.ok(!approach("normal", 2, { op: 64 }).block);
assert.ok(approach("hard", 0, { s: 108, op: 121, v: 24 }).block);
assert.ok(approach("hard", -2.3, { s: 108, op: 121 }).ow < 0);

// Attack early when the inside is free, but stay outside if cutting across
// both lanes would leave the rival directly behind the player at 6 m.
for (const [op, w, ow, inside] of [
  [110, 0, -3.15, 1], [300, -0.8, 1.35, -1], [110, -1.1, -3.15, 1],
]) {
  const attack = gap => ({
    ...initial(false, { difficulty: "hard" }),
    s: op + gap, op, w, ow, v: 20, ov: 30, gear: 3,
  });
  assert.equal(drive(attack(35), 1, { gas: 1 }, true).attackSide, inside);
  const p = attack(12);
  for (let i = 0; i < 180; i++) {
    drive(p, 1, { gas: 1 }, true);
    assert.equal(p.contact, false);
  }
  assert.ok(p.op > p.s && p.ow * inside < 0);
}

// Run the final straight twice. Use only steering to get around the same block.
function sprint(changeLine) {
  const p = Object.assign(initial(false, { difficulty: "hard" }), {
    s: 5070, op: 5083, w: -2.3, ow: 0, v: 47, ov: 35, gear: 4,
  });
  let contact = false;
  for (let i = 0; i < 360 && Math.max(p.s, p.op) < haruna.length; i++) {
    const axis = !changeLine || i < 15 ? 0 : i < 85 ? 1 : i < 116 ? -1 : 0;
    tick(p, { ...coast, axis, gas: 1 }, 1 / 120, true, false, true);
    contact ||= p.contact;
    checkClearance(p);
  }
  assert.ok(Math.max(p.s, p.op) >= haruna.length);
  return { contact, won: p.s > p.op };
}
assert.deepEqual(sprint(false), { contact: true, won: false });
assert.deepEqual(sprint(true), { contact: false, won: true });

// Park the player to isolate pursuit from differences in downhill acceleration.
function rivalSpeed(difficulty, op, gap) {
  const p = { ...initial(false, { difficulty }), s: op + gap, op, ov: 17 };
  return drive(p, 1, parked, true).ov;
}
assert.ok(rivalSpeed("hard", 5100, 15) > rivalSpeed("hard", 300, 15));
assert.equal(rivalSpeed("hard", 5100, -15), rivalSpeed("hard", 300, -15));
assert.equal(rivalSpeed("normal", 5100, 15), rivalSpeed("normal", 300, 15));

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
console.log("Rival defense, passes, contact, dialogue timing and lead changes OK");

import { bindSteering, guardGameGestures, throttle } from "./steering.js";
{
  assert.equal(throttle(0, 0, false, true), 1);
  assert.equal(throttle(1, 0.2, false, true), 0);
  assert.equal(throttle(0, 0, true, true), 0);
  assert.equal(throttle(0, 0, false, false), 0);
  assert.equal(throttle(0.45, 0, true, false), 0.45);
}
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
    pad.onpointermove(touch(115));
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

  let lock;
  const adjustable = bindSteering(pad, () => lock);
  for (const [width, diameter, wheelTravel] of [[136, 68, 30], [224, 52, 82]]) {
    rail.clientWidth = width;
    wheel.clientWidth = diameter;
    for (const full of [84, 56, 44]) {
      lock = full;
      pad.onpointerdown(touch(100));
      lock = 92; // Changes only take effect on the next press.
      for (const dir of [-1, 1]) {
        pad.onpointermove(touch(100 + dir * 4));
        assert.equal(adjustable.axis, 0);
        pad.onpointermove(touch(100 + dir * (4 + (full - 4) / 2)));
        assert.equal(adjustable.axis, dir / 2);
        pad.onpointermove(touch(100 + dir * full));
        assert.equal(adjustable.axis, dir);
        assert.equal(
          wheel.style.transform,
          `translateX(${dir * wheelTravel}px) rotate(${dir * 100}deg)`,
        );
      }
      pad.onpointerup(touch(100));
      assert.equal(adjustable.axis, 0);
    }
  }
  // Starting near the left edge shortens only the left-hand stroke.
  lock = 56;
  pad.onpointerdown(touch(28));
  pad.onpointermove(touch(14));
  assert.equal(adjustable.axis, -0.5);
  pad.onpointermove(touch(4));
  assert.equal(adjustable.axis, -1);
  pad.onpointermove(touch(58));
  assert.equal(adjustable.axis, 0.5);
  adjustable.reset();
  pad.onpointerdown(touch(8));
  pad.onpointermove(touch(4));
  assert.equal(adjustable.axis, 0);
  pad.onpointermove(touch(0));
  assert.ok(adjustable.axis < 0 && adjustable.axis > -0.5);
  adjustable.reset();
}
console.log("Touch steering size, sensitivity, edge travel and pointer isolation OK");

import { flash, launchZoom, speedEffect } from "./arcade.js";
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

// Cross-check against the measured mesh bounds using Three's 3D box test.
// Use the same pitch/yaw order as the renderer, independently of the solver.
import { OBB } from "three/addons/math/OBB.js";
function chassis(s, w, yaw, ae86, course) {
  const road = at(s, course);
  const pose = new T.Matrix4()
    .makeRotationFromEuler(
      new T.Euler(-Math.atan(road.slope), -road.a, 0, "YXZ"),
    )
    .multiply(new T.Matrix4().makeRotationY(-yaw));
  pose.setPosition(...point(s, w, 0, course));
  return new OBB(
    new T.Vector3(0, 0.7, ae86 ? -0.075 : -0.013).applyMatrix4(pose),
    new T.Vector3(ae86 ? 0.967 : 1.024, 0.65, ae86 ? 2.149 : 2.222),
    new T.Matrix3().setFromMatrix4(pose),
  );
}
function checkClearance(p) {
  if (Math.abs(p.s - p.op) > 6) return;
  const player = chassis(p.s, p.w, p.dir + p.slip, p.ae86, p);
  const rival = chassis(p.op, p.ow, p.rivalYaw, false, p);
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

// The renderer can miss individual 120 Hz substeps. Keep brief, localised
// contacts alive between frames, including a light rub below the shake threshold.
for (const course of courses) {
  function contact(start, battle = true) {
    const p = Object.assign(initial(true, course), { s: 60, op: 60, v: 30, ov: 30 }, start);
    tick(p, coast, 1 / 120, true, false, battle);
    return p;
  }
  const rub = contact({ w: -0.7, ow: 1.35, dir: 0.02 });
  assert.equal(rub.bump, 0);
  assert.equal(rub.impacts[0].type, "panel");
  assert.ok(rub.impacts[0].w > rub.w && rub.impacts[0].w < rub.ow);
  const rear = contact({ op: 64.48, w: 0, ow: 0, ov: 18 });
  assert.equal(rear.impacts[0].type, "bumper");
  assert.ok(rear.impacts[0].s > rear.s && rear.impacts[0].s < rear.op);
  const pinned = contact({ w: 2.43, ow: 4.45, dir: 0.14 });
  assert.deepEqual(pinned.impacts.map(e => e.type), ["panel", "rivalRail"]);
  assert.equal(contact({ w: 4.45, op: 80 }).impacts.length, 0);
  for (const side of [-1, 1]) {
    const rail = contact({ w: side * 4.52, dir: side * 0.14 }, false);
    for (let i = 0; i < 8; i++) {
      rail.w = side * 4.52;
      rail.dir = side * 0.14;
      tick(rail, coast, 1 / 120);
    }
    assert.equal(rail.impacts.length, 1);
    assert.equal(rail.impacts[0].type, "rail");
    assert.ok(rail.impacts[0].w * side > 5.5);
    drive(rail, 36, {});
    assert.equal(rail.impacts.length, 0);
  }
}
console.log("Panel, bumper and guardrail sparks and cooldown OK");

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
