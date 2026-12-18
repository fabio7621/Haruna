export const wheelSizes = ["small", "standard", "large"];
export const lockDistances = [84, 56, 44];

export function throttle(gas, brake, hand, automatic) {
  return automatic ? (brake || hand ? 0 : 1) : gas;
}

// Keep browser gestures separate from the pointer events that drive the car.
// Never block a pinch back to normal size if the browser has already zoomed.
export function guardGameGestures(doc, viewport, pause) {
  const zoomed = () => viewport?.scale > 1.01;
  function syncZoom() {
    const active = zoomed();
    doc.documentElement.classList.toggle("zoomed", active);
    if (active) pause();
  }
  viewport?.addEventListener("resize", syncZoom);
  syncZoom();

  const options = { passive: false };
  function preventZoom(event) {
    if (event.cancelable && !zoomed()) event.preventDefault();
  }
  for (const surface of doc.querySelectorAll("#boot, #home, #hud")) {
    // WebKit can emit its own pinch gesture in addition to touch events.
    surface.addEventListener("gesturestart", preventZoom, options);
    surface.addEventListener("gesturechange", preventZoom, options);
    surface.addEventListener("dblclick", preventZoom);
    surface.addEventListener(
      "touchmove",
      (event) => {
        if (event.touches.length > 1) preventZoom(event);
      },
      options,
    );
  }
  // These controls work entirely on pointerdown/up. Suppress the synthetic
  // taps here without swallowing clicks on pause, camera or menu buttons.
  for (const control of doc.querySelectorAll("#steering, [data-key]")) {
    control.addEventListener("touchstart", preventZoom, options);
    control.addEventListener("touchend", preventZoom, options);
  }
}

// Each touch gets its own neutral position, independent of pedal touches.
export function bindSteering(pad, getLockDistance = () => lockDistances[1]) {
  const rail = pad.querySelector(".steering-rail");
  const wheel = rail.querySelector("svg");
  const deadZone = 4;
  let pointer = null,
    origin,
    travel,
    leftTravel,
    wheelTravel,
    axis = 0;

  function reset() {
    if (pointer === null) return;
    const id = pointer;
    pointer = null;
    axis = 0;
    if (pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
    pad.classList.remove("dragging");
    wheel.style.transform = "";
  }
  pad.onpointerdown = (e) => {
    if (pointer !== null || e.button !== 0) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    origin = e.clientX;
    // Keep the same thumb travel across wheel sizes and orientations.
    travel = getLockDistance() - deadZone;
    // Leave 4px at the screen edge, but keep at least 12px of fine control.
    leftTravel = Math.min(travel, Math.max(12, origin - 4 - deadZone));
    wheelTravel = Math.max(0, (rail.clientWidth - wheel.clientWidth) / 2 - 4);
    pad.classList.add("dragging");
  };
  pad.onpointermove = (e) => {
    if (pointer !== e.pointerId) return;
    const dx = e.clientX - origin;
    const distance = Math.max(0, Math.abs(dx) - deadZone);
    const range = dx < 0 ? leftTravel : travel;
    axis = distance ? Math.sign(dx) * Math.min(distance / range, 1) : 0;
    wheel.style.transform = `translateX(${axis * wheelTravel}px) rotate(${axis * 100}deg)`;
  };
  pad.onpointerup =
    pad.onpointercancel =
    pad.onlostpointercapture =
      (e) => {
        if (pointer === e.pointerId) reset();
      };
  pad.oncontextmenu = (e) => e.preventDefault();
  return {
    get axis() {
      return axis;
    },
    reset,
  };
}
