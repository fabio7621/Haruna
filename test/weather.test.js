// Tyre spray visibility and the wet-road reflection camera.
import assert from "node:assert/strict";
import * as T from "three";
import { at, initial, point } from "../src/game/model.js";
import { createSpray } from "../src/scene/effects/spray.js";
import { wetRoad } from "../src/scene/track/wet-road.js";
import { haruna, iroha } from "./helpers.js";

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
