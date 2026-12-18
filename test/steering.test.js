// Touch controls: auto throttle, the steering wheel pad and the browser's
// default zoom and double-tap gestures.
import assert from "node:assert/strict";
import { bindSteering, guardGameGestures, throttle } from "../src/input/steering.js";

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
