import { haruna, iroha } from "./tracks.js";

// The original single-course exports remain the defaults for existing callers.
export const { ends, turns, length } = haruna;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wetGrip = 0.78;
export const exitBoostDuration = 0.4;
const boostPower = 1.15;

// Brake marker and defensive range in metres, exit boost in seconds.
export const rivalLevels = {
  easy:   { label: "簡單", speed: 0.89, corner: 0.74,  brake: 12, acceleration: 0.85, chase: 0.7,  defend: 0,  boost: exitBoostDuration },
  normal: { label: "標準", speed: 1,    corner: 0.82,  brake: 7,  acceleration: 1,    chase: 1,    defend: 13, boost: exitBoostDuration },
  hard:   { label: "困難", speed: 1.09, corner: 0.915, brake: 3,  acceleration: 1.1,  chase: 1.35, defend: 26, boost: 0.8 },
};
export function difficultyFor(value) {
  return typeof value === "string" && Object.hasOwn(rivalLevels, value) ? value : "normal";
}

export function trackFor(course) {
  return course?.track === iroha.id ? iroha : haruna;
}

function prepare(track) {
  const { turns, length } = track;
  const climbTurns = [...turns].reverse().map(([s, span, angle]) => [
    length - s - span, span, -angle,
  ]);
  const road = [];
  let x = 0, z = 30, y = 1.8, a = 0, index = 0;
  for (let s = -30; s <= length + 200; s++) {
    const turn = turns[index];
    let k = 0;
    if (turn && s >= turn[0]) {
      const [d, l, r] = turn;
      k =
        ((r * Math.PI) / 180 / (l - 16)) *
        Math.min(1, (s + 0.5 - d) / 16, (d + l - s - 0.5) / 16);
      if (s + 1 === d + l) index++;
    }
    const slope = track.grade(s);
    road.push({ x, y, z, a, k, slope });
    x += Math.sin(a + k * 0.5);
    z -= Math.cos(a + k * 0.5);
    y -= slope;
    a += k;
  }
  return { road, climbTurns };
}

const routes = new Map([haruna, iroha].map(track => [track, prepare(track)]));

// Race distance always increases. Reverse the road frame, not the world mesh.
export function at(s, course) {
  const track = trackFor(course), { length } = track;
  const { road } = routes.get(track);
  const reverse = course?.uphill;
  // Extend the straight past the uphill finish for the chase camera.
  s = Math.min(reverse ? length - s : s, length + 198);
  let n = Math.max(-30, Math.floor(s)),
    f = s - n,
    p = road[n + 30],
    q = road[n + 31];
  return {
    x: p.x + (q.x - p.x) * f,
    y: p.y + (q.y - p.y) * f,
    z: p.z + (q.z - p.z) * f,
    a: p.a + p.k * f + (reverse ? Math.PI : 0),
    slope: reverse ? -p.slope : p.slope,
    k: reverse ? -p.k : p.k,
  };
}
export function point(s, w = 0, h = 0, course) {
  let p = at(s, course);
  return [p.x + w * Math.cos(p.a), p.y + h, p.z + w * Math.sin(p.a)];
}
export function nextTurn(s, course, endOffset = -18) {
  const track = trackFor(course);
  const list = course?.uphill ? routes.get(track).climbTurns : track.turns;
  return list.find(([d, l]) => d + l + endOffset > s);
}
export function limit(t, course) {
  const grip = course?.rain ? wetGrip : 1;
  return t
    ? Math.floor(
        Math.sqrt((((11.5 * grip * (t[1] - 16)) / Math.abs(t[2])) * 180) / Math.PI) *
          3.6,
      )
    : 180;
}
export function initial(ae86 = false, course = {}) {
  const { uphill = false, rain = false } = course;
  return {
    track: trackFor(course).id,
    difficulty: difficultyFor(course.difficulty),
    ae86,
    uphill,
    rain,
    s: 0,
    w: -1.9,
    v: 0,
    steer: 0,
    dir: 0,
    slip: 0,
    yaw: 0,
    slide: 0,
    exit: null,
    boost: 0,
    load: 0,
    gear: 1,
    rpm: 1000,
    hit: 0,
    dist: 0,
    max: 0,
    op: 0,
    ov: 0,
    ow: 1.9,
    attackSide: 0,
    block: null,
    blockCooldown: 0,
    rivalBraking: false,
    rivalYaw: 0,
    rivalSlip: 0,
    rivalExit: null,
    rivalBoost: 0,
    contact: false,
    impacts: [],
    push: 0,
    rivalPush: 0,
    bump: 0,
    shift: 0,
    braking: false,
  };
}
export const redlines = [0, 64, 102, 141, 184, 240];
// Blend adjacent power bands over 10 km/h so holding a gear has no sudden step.
export function powerFactor(kmh) {
  const ramp = (boundary) => clamp((kmh - boundary + 5) / 10, 0, 1);
  return 1.05 + 0.07 * ramp(60) + 0.06 * ramp(100) - 0.10 * ramp(140);
}

// Track the actual bend through the straightening phase, even after the HUD
// has advanced to the next turn. A clean exit pays out at most once per bend.
function exitFor(p, s, previous, handbrake = false) {
  const turn = nextTurn(s, p, 32);
  if (!turn || s < turn[0]) return null;
  const [start, span, angle] = turn;
  if (previous?.start === start) return previous;
  return {
    start, end: start + span, side: Math.sign(angle), drift: 0,
    pulls: handbrake ? 1 : 0, held: 0, closed: false,
  };
}

function boostLeft(boost, dt, cancelled) {
  return cancelled || boost <= dt + 1e-9 ? 0 : boost - dt;
}

function earnsBoost(exit, dt, s, v, slip, blocked, ready) {
  if (!exit || exit.closed) return false;
  if (blocked || exit.pulls > 1 || exit.held > 0.85) {
    exit.closed = true;
    return false;
  }
  if (v <= 10) return false;
  const remaining = exit.end - s;
  if (remaining > 0 && slip * exit.side > 0.18) exit.drift += dt;
  if (!ready || remaining >= 18 || exit.drift < 0.15 || Math.abs(slip) >= 0.105)
    return false;
  exit.closed = true;
  return true;
}

function updateExit(p, gas, hand, dt, scraped) {
  const blocked = scraped || p.hit > 0 || p.contact || p.bump > 0;
  p.boost = boostLeft(p.boost, dt, blocked || p.braking || !gas);
  p.exit = exitFor(p, p.s, p.exit, p.handbrake);
  if (p.exit && !p.exit.closed && hand) {
    if (!p.handbrake) p.exit.pulls++;
    p.exit.held += dt;
  }
  const ready = gas >= 0.55 && !p.braking && Math.abs(p.dir) < 0.16 && Math.abs(p.steer) < 0.42;
  if (earnsBoost(p.exit, dt, p.s, p.v, p.slip, blocked, ready))
    p.boost = exitBoostDuration;
}
// Keep contacts across physics substeps. A sustained scrape produces short,
// spaced bursts instead of one burst per solver iteration.
export const sparkLife = 0.21;
function impact(p, type, s, w, speed, strength) {
  if (p.impacts.some((e) => e.type === type && e.age < 0.11)) return;
  p.impacts.push({ type, s, w, speed, strength: Math.min(1, strength), age: 0 });
}
function railImpact(p, w, rival = false) {
  const speed = rival ? p.ov : p.v;
  if (speed < 1) return;
  const side = Math.sign(w);
  const yaw = rival ? p.rivalYaw : p.dir + p.slip;
  const s = (rival ? p.op : p.s) + 1.75 * clamp(yaw * side * 10, -1, 1);
  impact(p, rival ? "rivalRail" : "rail", s, side * 5.87, speed, speed / 36);
}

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
    { k, slope } = at(s, p);
  for (const event of p.impacts) event.age += dt;
  while (p.impacts[0]?.age >= sparkLife) p.impacts.shift();
  const traction = p.rain ? wetGrip : 1;
  const blend = (value, target, rate) =>
    value + (target - value) * (1 - Math.exp(-rate * dt));
  p.steer = blend(p.steer, axis, axis ? 8 : 11);
  // Match the wheelbase of each mesh.
  const wheelbase = p.ae86 ? 2.4 : 2.51;
  const load = clamp(
    (brake ? 0.11 + 0.13 * brake : 0.11 * (1 - gas)) + p.load * 0.92,
    0,
    0.54,
  );
  let drift = hand ? 1 : load * Math.abs(p.steer) * Math.min(v / 22, 1);
  // Wet rear tyres break away sooner on a lift and take longer to settle.
  if (p.rain && !hand) drift *= 1.25;
  p.slide = blend(p.slide, drift, hand ? 10 : p.rain ? 1.42 : 1.75);
  const angle = clamp(v / 13, 0, 1),
    slide = p.slide * angle;
  // Front axle steering and rear axle slip, with reduced lock at speed.
  let steer = p.steer,
    grip = 15.5 * traction * (1 - 0.11 * slide - 0.12 * brake);
  let demand =
    (v * Math.tan(steer * (0.235 / (1 + v * v * 0.00185)))) / wheelbase;
  // Extra centring only near the inside rail of a tight bend.
  const inside = clamp((k * w - 0.04) / 0.05, 0, 1);
  let correction =
    -(dir * (assist ? 2.65 : 1.65) + w * (assist ? 0.014 + 0.045 * inside : 0.004)) * angle;
  let counter = slip * steer < 0 && Math.abs(slip) > 0.12;
  let target = clamp(
    demand * (counter ? 0.5 : 1) + correction + slip * 0.87,
    -grip / Math.max(v, 2),
    grip / Math.max(v, 2),
  );
  p.yaw = blend(p.yaw, target, 7 + slide * 1.5 + load * 3);
  const sign = Math.sign(Math.abs(steer) > 0.18 ? steer : p.yaw);
  let rear =
    slide * (p.rain ? 1.08 : 1) *
    (counter ? 0.35 : 1) *
    sign *
    Math.min(1, Math.abs(steer) * 0.83 + Math.abs(p.yaw) * 0.62);
  p.slip = blend(
    slip,
    angle * (rear * (p.ae86 ? 0.73 : 0.66) + p.yaw * 0.085),
    (counter ? 6.5 : hand ? 5 : gas ? 3.8 : 3.1) * (hand ? 1 : Math.sqrt(traction)),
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
    Math.min(8250, Math.max(980 + 1770 * gas, ratio * 7900 + slide * 1200)),
    13,
  );
  let power =
    p.hit < 0.11 && gas && !p.shift && ratio < 1
      ? [0, 8.3, 6.2, 4.3, 3.1, 2.6][p.gear] *
        (0.6 + 0.4 * Math.min(1, ratio * 2))
      : 0;
  // RWD loses more launch traction than AWD. Both cars lose braking grip.
  const drive = p.rain ? 1 - (p.ae86 ? 0.18 : 0.1) * clamp(1.25 - v / 42, 0.3, 1) : 1;
  power *= powerFactor(speed);
  if (p.boost > 0 && !brake && !hand) power *= boostPower;
  let acc =
    power * gas * (p.ae86 ? 0.94 : 1) * (1 - 0.55 * hand) * drive +
    slope * 9.81 -
    0.74 -
    0.00125 * v * v -
    13.1 * brake * traction -
    6 * hand * traction -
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
  if (battle) {
    p.w += p.push * dt;
    p.push *= Math.exp(-6 * dt);
    p.bump = Math.max(0, p.bump - dt);
  }
  p.hit = Math.max(0, p.hit - dt);
  p.braking = !!brake || hand;
  const scraped = Math.abs(p.w) > 4.53;
  if (scraped) {
    railImpact(p, p.w);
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
  if (battle) driveRival(p, dt);
  updateExit(p, gas, hand, dt, scraped);
  p.handbrake = hand;
}

const holdLaneGap = 6; // metres between car centres
const contestSpeed = 6; // maximum lateral speed in m/s
const occupiedLane = 1.6; // switch sides if the player moves this far off centre

// Commit to one line from the visible approach. A feint can open the other side.
function defenseLine(p, dt, level, turn) {
  const lead = p.op - p.s;
  const hard = p.difficulty === "hard";
  p.blockCooldown = Math.max(0, p.blockCooldown - dt);
  if (p.block) {
    p.block.remaining -= dt;
    if (p.block.remaining > 0 && lead > holdLaneGap && lead < level.defend + 5)
      return p.block.line;
    p.block = null;
    p.blockCooldown = hard ? 0.85 : 1.8;
  }
  // Keep the current lane while the cars are close enough to overlap.
  if (Math.abs(lead) <= holdLaneGap) return p.ow;
  const closing = p.v * Math.cos(p.dir) - p.ov;
  const entry = turn && turn[0] - p.op < 1.55 * p.ov && p.op < turn[0] + turn[1] / 2;
  // Protect the apex even against a car keeping pace just behind us.
  const minClosing = hard ? (entry && lead < 15 ? -0.5 : 0.5) : 1.5;
  if (p.blockCooldown || p.attackSide || lead < 0 || lead > level.defend ||
      p.v < 10 || closing < minClosing || p.bump || p.hit) return null;

  // Predict from visible movement once. Leave room to switch back outside.
  const aim = p.w + clamp(p.v * Math.sin(p.dir) * (hard ? 0.36 : 0.12), -1.2, 1.2);
  const inside = turn ? Math.sign(turn[2]) : 0;
  let target = aim;
  // A car at 3 m leaves less than one car width to the inside rail.
  if (hard && entry && aim * inside > -1.2) target = 3 * inside;
  else if (!hard && turn && turn[0] - p.op < 1.25 * p.ov)
    target = 0.8 * aim + 0.65 * inside;
  p.block = {
    line: clamp(target, -3.5, 3.5),
    remaining: hard ? (entry || !turn ? 1.9 : 1.45) : 0.85,
  };
  return p.block.line;
}

function passingSide(p, gap, curve, turn, hard) {
  const offset = p.ow - p.w;
  const inside = hard && turn && turn[0] - p.op < 2 * p.ov ? Math.sign(turn[2]) : 0;
  const side = Math.abs(p.w) > 0.9 ? -Math.sign(p.w) : inside || Math.sign(curve || offset || 1);
  if (!hard || offset * side >= 0 || -side * p.w > occupiedLane) return side;

  // Leave time to straighten after crossing and before holding the lane at 6 m.
  const crossingTime = (2.5 + Math.abs(offset)) / contestSpeed + 0.3;
  const closing = p.ov - p.v * Math.cos(p.dir);
  return gap - holdLaneGap < closing * crossingTime ? -side : side;
}

function driveRival(p, dt) {
  const level = rivalLevels[p.difficulty];
  const gap = p.s - p.op;
  const turn = nextTurn(p.op, p);
  const traction = p.rain ? wetGrip : 1;
  const road = at(p.op, p);
  const climb = p.uphill ? -road.slope * 9.81 : 0;
  // Hard can push further when dropped and builds pace after halfway.
  // The extra pace fades with the gap and is zero when the rival leads.
  const hard = p.difficulty === "hard";
  const late = hard ? clamp(2 * p.op / trackFor(p).length - 1, 0, 1) : 0;
  const chase = clamp(gap / 22, 0, hard ? 2 : 1) * (level.chase + 0.2 * late);
  const straight = Math.min(63, ((turn ? 37 : 41) * level.speed + 6 * chase) * Math.sqrt(traction) - 4 * climb);
  const goal = turn
    ? Math.min(
        straight,
        Math.sqrt(
          ((limit(turn, p) / 3.6) * (level.corner + (p.rain ? 0.067 : 0.055) * chase)) ** 2 +
            16 * traction * Math.max(0, turn[0] - p.op - level.brake + 4 * chase),
        ),
      )
    : straight;
  const powering = goal > p.ov;
  const power = (p.op < 90 ? 6.6 : 4.9 + 1.65 * chase) * level.acceleration *
    powerFactor(p.ov * 3.6) * Math.sqrt(traction);
  const acceleration = power * (powering && p.rivalBoost > 0 ? boostPower : 1) - 2 * climb;
  p.rivalBraking = goal < p.ov - 0.25;
  p.ov += clamp(goal - p.ov, -(9.8 * traction + climb) * dt, acceleration * dt);
  p.op += p.ov * dt;

  const curve = at(p.op + 12, p).k;
  if (gap > 40 || gap < -9) p.attackSide = 0;
  if (gap > holdLaneGap && gap < (hard ? 38 : 32) &&
      (!p.attackSide || p.attackSide * p.w > occupiedLane))
    p.attackSide = passingSide(p, gap, curve, turn, hard);
  const guard = level.defend ? defenseLine(p, dt, level, turn) : null;
  const passWidth = hard ? clamp(2.7 + p.attackSide * p.w, 3.15, 4.1) : 3.15;
  const line = guard ?? (p.attackSide ? p.attackSide * passWidth : 1.35 + 1.45 * Math.tanh(curve * 80));
  const contest = hard && (p.block || p.attackSide);
  const lateral = contest
    ? clamp((line - p.ow) * 3.8, -contestSpeed, contestSpeed)
    : clamp((line - p.ow) * 2.6, -5, 5);
  const ow = p.ow + (lateral + p.rivalPush) * dt;
  const scraped = Math.abs(ow) > 4.45;
  if (scraped) railImpact(p, ow, true);
  p.ow = clamp(ow, -4.45, 4.45);
  p.rivalPush *= Math.exp(-6 * dt);
  const heading = Math.atan2(lateral, Math.max(14, p.ov));
  // The rival follows a path. Model its tail sliding in tight turns from
  // the road's yaw rate, separately from the heading used for lane changes.
  const slip = clamp(0.55 * road.k * p.ov / Math.sqrt(traction), -0.3, 0.3);
  const response = 1 - Math.exp(-12 * dt);
  p.rivalSlip += (slip - p.rivalSlip) * response;
  p.rivalYaw += (heading + slip - p.rivalYaw) * response;
  p.contact = false;
  if (Math.abs(p.s - p.op) < 6) resolveContact(p, lateral);

  const blocked = scraped || p.contact || p.bump > 0;
  p.rivalBoost = boostLeft(p.rivalBoost, dt, blocked || !powering);
  p.rivalExit = exitFor(p, p.op, p.rivalExit);
  const ready = powering && Math.abs(p.rivalYaw - p.rivalSlip) < 0.16;
  if (earnsBoost(p.rivalExit, dt, p.op, p.ov, p.rivalSlip, blocked, ready))
    p.rivalBoost = level.boost;
}

// Oriented footprints in the same ground plane as point(), with -Z forward.
// Mesh bounds include the mirrors. The AE86 origin is aft of its centre.
function footprint(s, w, yaw, ae86, course) {
  const road = at(s, course),
    sin = Math.sin(road.a),
    cos = Math.cos(road.a);
  const fx = Math.sin(road.a + yaw),
    fz = Math.cos(road.a + yaw);
  const offset = ae86 ? 0.075 : 0.013;
  return {
    x: road.x + w * cos + fx * offset,
    z: -road.z - w * sin + fz * offset,
    fx,
    fz,
    sin,
    cos,
    scale: 1 - road.k * w,
    halfLength: ae86 ? 2.17 : 2.245,
    halfWidth: ae86 ? 1 : 1.05,
  };
}

function radius(car, x, z) {
  return (
    car.halfLength * Math.abs(x * car.fx + z * car.fz) +
    car.halfWidth * Math.abs(x * car.fz - z * car.fx)
  );
}

// Test both axes of both cars. The shortest overlapping projection gives
// the contact normal, pointing from the rival towards the player's car.
function overlap(a, b) {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  let depth = Infinity,
    nx,
    nz;
  function axis(x, z) {
    const distance = dx * x + dz * z;
    const penetration = radius(a, x, z) + radius(b, x, z) - Math.abs(distance);
    if (penetration < depth) {
      const sign = distance < 0 ? -1 : 1;
      depth = penetration;
      nx = x * sign;
      nz = z * sign;
    }
  }
  axis(a.fx, a.fz);
  axis(a.fz, -a.fx);
  axis(b.fx, b.fz);
  axis(b.fz, -b.fx);
  return depth > 0 ? { depth, nx, nz } : null;
}

function resolveContact(p, lateral) {
  // Re-project after each correction because the road bends and one car
  // may be pinned against a rail. Only apply the impact impulse once.
  for (let pass = 0; pass < 6; pass++) {
    const a = footprint(p.s, p.w, p.dir + p.slip, p.ae86, p);
    const b = footprint(p.op, p.ow, p.rivalYaw, false, p);
    const hit = overlap(a, b);
    if (!hit) return;
    p.contact = true;
    const { depth, nx, nz } = hit;
    const forward = nx * a.sin + nz * a.cos;
    const side = nx * a.cos - nz * a.sin;
    const rivalForward = nx * b.sin + nz * b.cos;
    const rivalSide = nx * b.cos - nz * b.sin;
    if (!pass) {
      const alongTravel = forward * Math.cos(p.dir) + side * Math.sin(p.dir);
      const closing =
        p.ov * b.scale * rivalForward +
        (lateral + p.rivalPush) * rivalSide -
        p.v * alongTravel -
        p.push * side;
      if (closing > 0) {
        if (closing > 0.25) {
          // Midpoint of the shared bumper or side panel in road coordinates.
          const end = Math.abs(forward) > Math.abs(side);
          const s = end
            ? p.s - (Math.sign(forward) * a.halfLength) / a.scale
            : (p.s + p.op) / 2;
          const w = end ? (p.w + p.ow) / 2 : p.w - Math.sign(side) * a.halfWidth;
          impact(p, end ? "bumper" : "panel", s, w, (p.v + p.ov) / 2, closing / 10);
        }
        // Equal masses, a little restitution. Lateral impulses decay with grip.
        const impulse = 0.56 * closing;
        p.v = clamp(p.v + impulse * alongTravel, 0, 63);
        p.ov = clamp(p.ov - (impulse * rivalForward) / b.scale, 0, 63);
        p.push = clamp(p.push + impulse * side, -6, 6);
        p.rivalPush = clamp(p.rivalPush - impulse * rivalSide, -6, 6);
        if (closing > 1.4 && !p.bump) p.bump = 0.24;
      }
    }

    // Split the correction, giving any blocked lateral motion to the other car.
    const move = (depth + 0.002) / 2;
    p.s += (move * forward) / a.scale;
    p.op -= (move * rivalForward) / b.scale;
    const w = p.w + move * side,
      ow = p.ow - move * rivalSide;
    const blocked = w - clamp(w, -4.52, 4.52);
    const rivalBlocked = ow - clamp(ow, -4.45, 4.45);
    if (blocked) railImpact(p, w);
    if (rivalBlocked) railImpact(p, ow, true);
    p.ow = clamp(ow - blocked, -4.45, 4.45);
    p.w = clamp(w - rivalBlocked, -4.52, 4.52);
  }
}
