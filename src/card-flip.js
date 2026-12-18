// The portrait comes from the preview, outside the cloned card.
function face(card) {
  const copy = card.cloneNode(true);
  copy.style.setProperty("--portrait", getComputedStyle(card).getPropertyValue("--portrait"));
  return copy;
}

// Fan hot metal flecks up from the two lower notches. The shorter trails
// fall back toward the slot while the longer ones travel across the bezel.
function strike(stage) {
  stage.className = "card-strike";
  for (let corner = 0; corner < 2; corner++) {
    const flash = document.createElement("div");
    stage.append(flash);
    for (let i = 0; i < 12; i++) {
      const fleck = document.createElement("i");
      flash.append(fleck);
      const angle = (i + Math.random()) * 0.154;
      const speed = 7 + Math.random() * 10;
      const x = Math.cos(angle) * speed;
      const y = -Math.sin(angle) * speed;
      const trail = (t, size) =>
        `translate(${x * t}cqw, ${y * t + 3 * t * t}cqw) ` +
        `rotate(${Math.atan2(y + 6 * t, x)}rad) scaleX(${size})`;
      fleck.animate([
        { transform: trail(0, 0.2) },
        { transform: trail(0.35, speed / 13), offset: 0.28 },
        { transform: trail(0.72, 0.55), offset: 0.6 },
        { transform: trail(1, 0) },
      ], { duration: 150 + Math.random() * 130, fill: "forwards" });
    }
  }
  const glow = stage.animate([{ opacity: 1 }, { opacity: 1, offset: 0.32 }, { opacity: 0 }], 280);
  const cleanup = () => stage.remove();
  glow.finished.then(cleanup, cleanup);
}

// Commit the selection immediately. Only the decorative overlay is animated,
// so typing, switching again and closing the editor never need to wait.
export function flipCard(container, render, direction = 1) {
  container.querySelector(":scope > .card-flight, :scope > .card-strike")?.remove();
  const current = container.querySelector(":scope > .driver-card");
  if (!current?.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    render();
    return;
  }
  const front = face(current);
  render();
  const next = container.querySelector(":scope > .driver-card");
  if (!next || !container.isConnected) return;
  const stage = document.createElement("div");
  stage.className = "card-flight";
  stage.setAttribute("aria-hidden", "true");
  stage.style.setProperty("--shape", getComputedStyle(next).getPropertyValue("--shape"));
  const plate = document.createElement("div");
  plate.append(front, face(next));
  stage.append(plate);
  container.append(stage);

  const pose = (height, depth, tilt, angle) =>
    `translate3d(0, ${-height}%, ${depth}cqw) rotateX(${tilt}deg) rotateY(${direction < 0 ? angle : -angle}deg)`;
  const turn = plate.animate([
    { transform: pose(0, 0, 0, 0), easing: "cubic-bezier(.18,.8,.35,1)" },
    { transform: pose(10, 8, 5, 6), offset: 0.22, easing: "cubic-bezier(.45,0,.23,1)" },
    { transform: pose(10, 8, 3, 180), offset: 0.82, easing: "cubic-bezier(.6,0,.92,.53)" },
    { transform: pose(0, 0, 0, 180) },
  ], { duration: 640, fill: "forwards" });
  turn.finished.then(() => {
    if (!stage.isConnected) return;
    plate.remove();
    strike(stage);
  }, () => stage.remove());
}
