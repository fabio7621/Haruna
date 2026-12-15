// Arc length in metres, positive angles turn right. Each row is a downhill sector.
export const ends = [1300, 2600, 3900, 5200];
const plan = [
  [
    [145, 130, 42],
    [335, 145, -68],
    [546, 110, 52],
    [708, 102, -96],
    [895, 130, 105],
    [1110, 115, -44],
  ],
  [
    [1370, 110, 56],
    [1545, 138, -137],
    [1770, 122, 114],
    [1975, 96, -60],
    [2140, 142, 90],
    [2360, 128, -119],
  ],
  [
    [2680, 125, 148],
    [2900, 124, -154],
    [3120, 128, 160],
    [3350, 125, -156],
    [3570, 132, 145],
    [3770, 95, -66],
  ],
  [
    [3970, 142, -95],
    [4180, 115, 68],
    [4380, 134, -112],
    [4605, 112, 65],
    [4780, 108, -49],
    [4950, 114, 38],
  ],
];
export const turns = plan.flat(),
  length = ends[3],
  clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const road = [];
let x = 0,
  z = 30,
  y = 1.8,
  a = 0;
for (let s = -30; s <= 5400; s++) {
  let turn = turns.find(([d, l]) => s >= d && s < d + l),
    k = 0;
  if (turn) {
    let [d, l, r] = turn;
    k =
      ((r * Math.PI) / 180 / (l - 16)) *
      Math.min(1, (s + 0.5 - d) / 16, (d + l - s - 0.5) / 16);
  }
  let slope = 0.061 + 0.025 * Math.sin(s * 0.009) + 0.014 * Math.sin(s * 0.021);
  road.push({ x, y, z, a, k, slope });
  x += Math.sin(a + k * 0.5);
  z -= Math.cos(a + k * 0.5);
  y -= slope;
  a += k;
}
export function at(s) {
  s = clamp(s, -29, 5398);
  let n = Math.floor(s),
    f = s - n,
    p = road[n + 30],
    q = road[n + 31];
  return {
    x: p.x + (q.x - p.x) * f,
    y: p.y + (q.y - p.y) * f,
    z: p.z + (q.z - p.z) * f,
    a: p.a + p.k * f,
    slope: p.slope,
    k: p.k,
  };
}
export function point(s, w = 0, h = 0) {
  let p = at(s);
  return [p.x + w * Math.cos(p.a), p.y + h, p.z + w * Math.sin(p.a)];
}
export function nextTurn(s) {
  return turns.find(([d, l]) => d + l - 18 > s);
}
export function limit(t) {
  return t
    ? Math.floor(
        Math.sqrt((((11.5 * (t[1] - 16)) / Math.abs(t[2])) * 180) / Math.PI) *
          3.6,
      )
    : 180;
}
export function initial(ae86 = false) {
  return {
    ae86,
    s: 0,
    w: -1.9,
    v: 0,
    steer: 0,
    dir: 0,
    slip: 0,
    yaw: 0,
    slide: 0,
    load: 0,
    gear: 1,
    rpm: 1000,
    hit: 0,
    dist: 0,
    max: 0,
    op: 0,
    ov: 0,
    ow: 1.9,
    shift: 0,
    braking: false,
  };
}
export const redlines = [0, 64, 102, 141, 184, 240];
// Reduced-order bicycle model. Integrate travel heading separately from body yaw.
// Lateral demand saturates with speed. Rear unloading and handbrake sustain sideslip.
export function tick(
  p,
  input,
  dt,
  assist = true,
  manual = false,
  battle = false,
) {
  let { gas, brake, hand, axis } = input,
    { v, s, w, dir, slip } = p,
    { k, slope } = at(s);
  const blend = (value, target, rate) =>
    value + (target - value) * (1 - Math.exp(-rate * dt));
  p.steer = blend(p.steer, axis, axis ? 8 : 11);
  // Match the wheelbase of each mesh.
  const wheelbase = p.ae86 ? 2.4 : 2.51;
  const load = clamp((brake ? 0.24 : gas ? 0 : 0.11) + p.load * 0.92, 0, 0.54);
  let drift = hand ? 1 : load * Math.abs(p.steer) * Math.min(v / 22, 1);
  p.slide = blend(p.slide, drift, hand ? 10 : 1.75);
  const angle = clamp(v / 13, 0, 1),
    slide = p.slide * angle;
  // Front axle steering and rear axle slip, with reduced lock at speed.
  let steer = p.steer,
    grip = 14.6 * (1 - 0.11 * slide - 0.12 * brake);
  let demand =
    (v * Math.tan(steer * (0.235 / (1 + v * v * 0.00185)))) / wheelbase;
  let correction =
    -(dir * (assist ? 2.65 : 1.65) + w * (assist ? 0.014 : 0.004)) * angle;
  let counter = slip * steer < 0 && Math.abs(slip) > 0.12;
  let target = clamp(
    demand * (counter ? 0.5 : 1) + correction + slip * 0.87,
    -grip / Math.max(v, 2),
    grip / Math.max(v, 2),
  );
  p.yaw = blend(p.yaw, target, 7 + slide * 1.5 + load * 3);
  const sign = Math.sign(Math.abs(steer) > 0.18 ? steer : p.yaw);
  let rear =
    slide *
    (counter ? 0.35 : 1) *
    sign *
    Math.min(1, Math.abs(steer) * 0.83 + Math.abs(p.yaw) * 0.62);
  p.slip = blend(
    slip,
    angle * (rear * (p.ae86 ? 0.73 : 0.66) + p.yaw * 0.085),
    counter ? 6.5 : hand ? 5 : gas ? 3.8 : 3.1,
  );
  const speed = v * 3.6;
  p.shift = Math.max(0, p.shift - dt);
  if (!manual && p.shift === 0) {
    const old = p.gear;
    if (speed > redlines[p.gear] * 0.95 && p.gear < 5) p.gear++;
    else if (p.gear > 1 && speed < redlines[p.gear - 1] * 0.77) p.gear--;
    if (old !== p.gear) p.shift = 0.15;
  }
  let ratio = speed / redlines[p.gear];
  p.rpm = blend(
    p.rpm,
    Math.min(8250, Math.max(gas ? 2750 : 980, ratio * 7900 + slide * 1200)),
    13,
  );
  let power =
    p.hit < 0.11 && gas && !p.shift && ratio < 1
      ? [0, 8.3, 6.2, 4.3, 3.1, 2.6][p.gear] *
        (0.6 + 0.4 * Math.min(1, ratio * 2))
      : 0;
  let acc =
    power * (p.ae86 ? 0.94 : 1) * (1 - 0.55 * hand) +
    slope * 9.81 -
    0.74 -
    0.00125 * v * v -
    12 * brake -
    6 * hand -
    3.2 * Math.abs(slip) -
    Math.abs(p.yaw) * 1.45 -
    (ratio > 1 ? 5 : 0);
  p.load = blend(
    p.load,
    clamp((-acc * 0.51) / (wheelbase * 9.81), -0.15, 0.25),
    9,
  );
  p.v = clamp(v + acc * dt, 0, 63);
  p.max = Math.max(p.max, p.v);
  let ds = (p.v * Math.cos(dir) * dt) / (1 - k * w);
  p.s += ds;
  p.dir = clamp(dir + p.yaw * dt - ds * k, -0.82, 0.82);
  p.w += Math.sin(p.dir) * p.v * dt;
  p.hit = Math.max(0, p.hit - dt);
  p.braking = brake || hand;
  p.handbrake = hand;
  if (Math.abs(p.w) > 4.53) {
    let side = Math.sign(p.w);
    p.w = side * 4.52;
    if (p.dir * side > 0) {
      if (p.hit === 0) {
        p.v *= 0.57 - 0.46 * Math.abs(p.dir);
        p.hit = 0.54;
      }
      p.v = Math.max(0, p.v - 16 * dt);
      p.dir = -side * 0.09;
      p.yaw *= 0.3;
      p.slip *= 0.65;
    }
  }
  if (Math.abs(p.slip) > 0.18 && v > 10 && p.hit === 0) p.dist += ds;
  if (battle) {
    const t = nextTurn(p.op),
      goal = t
        ? Math.min(
            36,
            Math.sqrt(
              ((limit(t) / 3.6) * 0.82) ** 2 +
                16 * Math.max(0, t[0] - p.op - 7),
            ),
          )
        : 40;
    p.ov = clamp(p.ov + clamp(goal - p.ov, -9, 4.9) * dt, 0, 40);
    p.op += p.ov * dt;
    p.ow = blend(p.ow, 1.4 + Math.tanh(at(p.op).k * 80) * 1.35, 1.8);
    if (Math.abs(p.op - p.s) < 4.4 && Math.abs(p.ow - p.w) < 1.85) {
      if (Math.abs(p.op - p.s) > 3.9) {
        if (p.s < p.op) {
          p.s = p.op - 4.4;
          p.v = Math.min(p.v, p.ov);
        } else {
          p.op = p.s - 4.4;
          p.ov = Math.min(p.v, p.ov);
        }
      } else
        p.w = clamp(p.ow + Math.sign(p.w - p.ow || -1) * 1.85, -4.52, 4.52);
    }
  }
}
