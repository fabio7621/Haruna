// Both routes: checkpoints, mirrored uphill geometry, the route preview and
// the record keys that keep every race combination separate.
import assert from "node:assert/strict";
import { at, initial, limit, nextTurn, point, trackFor } from "../src/game/model.js";
import { courseKey, routeMap } from "../src/game/course.js";
import { baseRace, courses, difficulties, haruna, iroha } from "./helpers.js";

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
assert.equal(courseKey(baseRace), "010");
assert.equal(courseKey({ ...baseRace, battle: true }), "110");
assert.equal(courseKey({ ...baseRace, ae86: true }), "ae86-010");
assert.equal(courseKey({ ...baseRace, uphill: true, rain: true, ae86: true }), "hc-wet-ae86-010");
const records = new Set(), difficultyRecords = new Set();
for (const course of courses) {
  for (const ae86 of [false, true]) for (const battle of [false, true]) {
    const opts = { ...baseRace, ...course, ae86, battle };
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
