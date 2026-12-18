// Rival difficulty, pace, exit boosts, defending, passing and the driver
// reactions that follow contact and lead changes.
import assert from "node:assert/strict";
import { initial, nextTurn, tick } from "../src/game/model.js";
import { courseKey } from "../src/game/course.js";
import { createReactions, drivers, columns } from "../src/ui/reactions.js";
import {
  baseRace, checkClearance, coast, courses, difficulties, drive, haruna, iroha, parked,
} from "./helpers.js";

assert.equal(initial().difficulty, "normal");
assert.deepEqual(initial(false, { difficulty: "invalid" }), initial());
assert.equal(initial(false, { difficulty: "constructor" }).difficulty, "normal");
const duelOptions = { ...baseRace, battle: true, difficulty: "easy" };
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
