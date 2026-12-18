import * as T from "three";

// Keep the axle in road coordinates while the suspension tilts the shell.
// The disc rolls with the rim. The caliper only follows the steering pivot.
export function mountWheel(root, wheel, front, stationary) {
  const hub = new T.Group(), spin = new T.Group();
  wheel.getWorldPosition(hub.position);
  root.worldToLocal(hub.position);
  // Marks, smoke and spray all use the fitted axle. Hub height is the tire radius.
  if (!front && hub.position.x > 0) root.rearRight = hub.position;
  root.add(hub);
  hub.add(spin);
  spin.attach(wheel);
  for (const part of wheel.children.filter(stationary)) hub.attach(part);
  return { hub, spin, front };
}

export function rollWheels(wheels, p, dt) {
  for (let { front, hub, spin } of wheels) {
    hub.rotation.y = front ? -p.steer * 0.29 : 0;
    if (!p.s) spin.rotation.x = 0;
    if (front || !p.handbrake)
      spin.rotation.x = (spin.rotation.x - (p.v * dt) / hub.position.y) % (2 * Math.PI);
  }
}
