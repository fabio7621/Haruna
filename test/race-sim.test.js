// Drive every track, direction, weather and car with scripted drivers:
// clean, drifting, low assist, manual, duel, coasting and wall-hugging.
import assert from "node:assert/strict";
import { at, exitBoostDuration, initial, limit, nextTurn, tick, trackFor } from "../src/game/model.js";
import { checkClearance, courses } from "./helpers.js";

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
