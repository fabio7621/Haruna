// Each touch gets its own neutral position, independent of pedal touches.
export function bindSteering(pad) {
  const rail = pad.querySelector(".steering-rail");
  const wheel = rail.querySelector("svg");
  let pointer = null,
    origin,
    travel,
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
    travel = Math.max(1, (rail.clientWidth - wheel.clientWidth) / 2 - 4);
    pad.classList.add("dragging");
  };
  pad.onpointermove = (e) => {
    if (pointer !== e.pointerId) return;
    const dx = e.clientX - origin;
    const distance = Math.max(0, Math.abs(dx) - 4);
    axis = distance ? Math.sign(dx) * Math.min(distance / travel, 1) : 0;
    wheel.style.transform = `translateX(${axis * travel}px) rotate(${axis * 100}deg)`;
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
