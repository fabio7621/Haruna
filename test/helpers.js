// Shared fixtures for the test suites: both routes, common race options and
// inputs, a fixed-step driving loop and a 3D overlap check for duels.
import assert from "node:assert/strict";
import * as T from "three";
import { OBB } from "three/addons/math/OBB.js";
import { at, point, tick, trackFor } from "../src/game/model.js";

export const haruna = trackFor({}), iroha = trackFor({ track: "iroha" });
export const climb = { uphill: true };
export const courses = [{}, climb, { rain: true }, { uphill: true, rain: true }];
// Time attack, automatic, steering assist: the options behind the oldest record keys.
export const baseRace = { battle: false, manual: false, assist: true };
export const difficulties = ["easy", "normal", "hard"];
export const parked = { axis: 0, hand: false, gas: 0, brake: 1 };
export const coast = { axis: 0, gas: false, brake: false, hand: false };

export function drive(p, frames, input, battle = false) {
  const controls = { axis: 0, hand: false, gas: 0, brake: 0, ...input };
  for (let i = 0; i < frames; i++) {
    tick(p, controls, 1 / 120, true, false, battle);
    if (battle) checkClearance(p);
  }
  return p;
}

// Cross-check against the measured mesh bounds using Three's 3D box test.
// Use the same pitch/yaw order as the renderer, independently of the solver.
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
export function checkClearance(p) {
  if (Math.abs(p.s - p.op) > 6) return;
  const player = chassis(p.s, p.w, p.dir + p.slip, p.ae86, p);
  const rival = chassis(p.op, p.ow, p.rivalYaw, false, p);
  assert.ok(!player.intersectsOBB(rival), "overlap at " + JSON.stringify(p));
  assert.ok(Math.abs(p.w) <= 4.53 && Math.abs(p.ow) <= 4.45);
}
