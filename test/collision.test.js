// Car-to-car and guardrail contact: 3D clearance after impacts and the
// spark events produced by panel, bumper and rail hits.
import assert from "node:assert/strict";
import { initial, tick } from "../src/game/model.js";
import { checkClearance, coast, courses, drive } from "./helpers.js";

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
