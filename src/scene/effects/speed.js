import { clamp } from "../../game/model.js";

// Interpolate the streak strength independently of the wider camera lens.
export function blurStrength(kmh) {
  if (kmh <= 70) return 0;
  if (kmh <= 90) return 0.15 * (kmh - 70) / 20;
  if (kmh <= 120) return 0.15 + 0.20 * (kmh - 90) / 30;
  return 0.35 + 0.25 * clamp((kmh - 120) / 30, 0, 1);
}

export function cameraMotion() {
  let gear = 0, shift = 0, pull = 0, lean = 0, lag = 0, velocity = 0;
  return (p, dt, disabled) => {
    if (disabled || !dt) {
      gear = p.gear;
      shift = pull = lean = lag = velocity = 0;
      return { pull: 0, roll: 0, lag: 0, shake: 0 };
    }
    // Load is negative under acceleration. Keep the extra travel small so the
    // bumper camera and the chase cameras can use the same response.
    if (gear && p.gear > gear && p.v > 12) shift = 0.095;
    gear = p.gear;
    shift *= Math.exp(-dt * 14);
    const target = clamp(-p.load * 1.15, -0.23, 0.17) + (p.boost > 0 ? 0.26 : 0);
    pull += (target - pull) * (1 - Math.exp(-dt * 10));
    lean += (clamp(p.yaw * p.v / 15, -1, 1) - lean) * (1 - Math.exp(-dt * 7));

    // Exact damped spring response for the camera's share of drift yaw.
    const offset = lag - p.slip;
    const phase = 12 * dt, decay = Math.exp(-9 * dt);
    const c = Math.cos(phase), s = Math.sin(phase) / 12;
    lag = p.slip + decay * (offset * c + (velocity + 9 * offset) * s);
    velocity = decay * (velocity * c - (9 * velocity + 225 * offset) * s);
    const vibration = clamp((p.v * 3.6 - 110) / 50, 0, 1);
    return {
      pull: pull - shift,
      roll: lean * 0.012,
      lag: clamp(lag - p.slip, -0.3, 0.3),
      shake: vibration * (0.004 * Math.sin(p.s * 1.31) + 0.002 * Math.sin(p.s * 2.17)),
    };
  };
}
