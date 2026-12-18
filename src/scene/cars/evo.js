import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { texture } from "../textures.js";

const { sin, cos, PI, abs, exp, max, min, sqrt } = Math;
const V = (...p) => new T.Vector3(...p);
const mix = (a, b, t) => a + (b - a) * t;
function lerpCurve(profile, x) {
  for (let i = 1; i < profile.length; i++) {
    const [a, m] = profile[i - 1],
      [b, n] = profile[i];
    if (x <= b) return mix(m, n, max(0, (x - a) / (b - a)));
  }
  return profile.at(-1)[1];
}
const group = (p, x = 0, y = 0, z = 0) => {
  const g = new T.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
};
function part(parent, geo, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function block(g, m, x, y, z, w, h, d, r = 0.003) {
  return part(
    g,
    r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
    m,
    x,
    y,
    z,
  );
}
function surface(parent, mat, n, k, fn) {
  let v = [],
    idx = [],
    uv = [];
  for (let j = 0; j <= k; j++)
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        t = j / k,
        a = v.length / 3;
      v.push(...fn(u, t));
      uv.push(u, t);
      if (i && j) idx.push(a - n - 2, a - n - 1, a, a - n - 2, a, a - 1);
    }
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return part(parent, g, mat);
}
function bead(parent, m, r, n, fn) {
  const line = new T.CatmullRomCurve3(
    Array.from({ length: n + 1 }, (_, i) => V(...fn(i / n))),
  );
  return part(
    parent,
    new T.TubeGeometry(line, Math.ceil(n * 1.22), r, 4, false),
    m,
  );
}
function polygon(parent, m, points, depth, rad = 0.003) {
  const outline = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  const geo = new T.ExtrudeGeometry(outline, {
    depth,
    bevelThickness: rad,
    bevelSize: rad,
    bevelSegments: 2,
    steps: 1,
  });
  return part(parent, geo, m);
}
const basic = (color, opts) =>
  new T.MeshBasicMaterial({ color, side: T.DoubleSide, ...opts });
const phong = (color, specular = 0x263046, shininess = 45) =>
  new T.MeshPhongMaterial({ color, specular, shininess, side: T.DoubleSide });

// Consolidate immobile trim pieces per finish. Moving parts retain independent axes.
function batch(parent) {
  let groups = new Map();
  for (let mesh of parent.children) {
    if (!mesh.isMesh) continue;
    const m = mesh.material;
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push(mesh);
  }
  for (const [material, meshes] of groups) {
    if (meshes.length < 2) continue;
    let geos = meshes.map((mesh) => {
      mesh.updateMatrix();
      // Preserve shared vertices on the large curved panels. Only the small
      // extrusions and rounded boxes need an index to join the same batch.
      const g = mesh.geometry;
      if (!g.index)
        g.setIndex(
          Array.from({ length: g.attributes.position.count }, (_, i) => i),
        );
      g.applyMatrix4(mesh.matrix);
      parent.remove(mesh);
      return g;
    });
    part(parent, mergeGeometries(geos), material);
    for (let g of geos) g.dispose();
  }
}

// Keep the valley in the clear coat, with a narrow moving horizon highlight.
function enamel(color, sky, amount, finish = "metal", weather) {
  const glass = finish === "glass";
  const m = phong(color, glass ? 0x405271 : 0x7a8eae, glass ? 98 : 63);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.valley = { value: sky };
    shader.uniforms.overcast = weather?.clouds ?? { value: sky };
    shader.uniforms.gloss = { value: amount };
    shader.uniforms.rainOnCar = weather?.wet ?? { value: 0 };
    shader.uniforms.beads = weather?.water ?? { value: null };
    // The shell is batched in car coordinates. Shade the sill, underside of
    // the trunk lip and deck under the wing without a dynamic shadow pass.
    const shade =
      finish === "paint"
        ? `
      shade = .58 + .42 * smoothstep(.1, .49, position.y);
      float deck = smoothstep(1.36, 1.89, position.z) *
        (1. - smoothstep(2.04, 2.2, position.z));
      shade *= 1. - deck * (.36 * (1. - smoothstep(.02, .08, abs(position.y - .965)))
        + .42 * (1. - smoothstep(.0, .09, abs(position.y - .761))));
    `
        : "shade = 1.;";
    shader.vertexShader =
      "varying float shade; varying vec3 localPanel, panelNormal;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlocalPanel = position; panelNormal = normal;\n" + shade,
      );
    shader.fragmentShader =
      `uniform sampler2D valley, overcast, beads;
       uniform float gloss, rainOnCar;
       varying float shade;
       varying vec3 localPanel, panelNormal;\n` +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
    vec3 sight=normalize(vViewPosition);
    vec3 r=inverseTransformDirection(reflect(-sight,normal),viewMatrix);
    float edge=pow(1.-clamp(dot(sight,normal),0.,1.),2.);
    vec2 skyUV=vec2(.58+atan(r.x,r.z)*.31831,.48+.39*r.y);
    vec3 lights=texture2D(valley,skyUV).rgb;
    if (rainOnCar > 0.) lights=mix(lights,texture2D(overcast,skyUV).rgb,.56);
    float band=abs(r.y-.14-.15*r.x);
    float strip=.32*exp(-120.*band*band)+.68*exp(-1600.*band*band);
    float low=smoothstep(-.78,.1,r.y);
    outgoingLight*=.66+.34*low;
    outgoingLight+=gloss*(lights*(.58+edge)*(.4+.6*low)
      +vec3(.22,.32,.51)*edge+strip*vec3(.24,.31,.43));
    outgoingLight*=shade;
    // Use the broadest face of each panel so drops don't stretch into scratches.
    if (rainOnCar > 0.) {
      vec3 n = abs(panelNormal);
      vec2 uv = n.y > max(n.x,n.z) ? localPanel.xz :
          (n.x > n.z ? localPanel.zy : localPanel.xy);
      vec2 drop = texture2D(beads,uv*1.12).ba;
      float radius = drop.x*(1.3-.6*drop.y);
      float rim = 1.-smoothstep(.015,.12,abs(radius-.21));
      outgoingLight *= 1.-.26*(1.-smoothstep(.1,.28,radius));
      outgoingLight += vec3(.24,.41,.59)*rim*(.16+.62*edge)*drop.y;
    }
    #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () =>
    finish === "paint" ? "evo-paint" : "evo-night";
  return m;
}
const wheelZ = [-1.31, 1.2],
  radius = 0.326;
export function hubs(root, metal) {
  const { rubber, gun, alloy, bronze, bright, caliper, black } = metal;
  function turn(parent, m, points, segments = 40) {
    const geo = new T.LatheGeometry(
      points.map(([r, x]) => new T.Vector2(r, x)),
      segments,
    );
    geo.rotateZ(-PI / 2);
    return part(parent, geo, m);
  }
  // Build an alloy wheel once and instance its geometry for the other hubs.
  const rim = new T.Group();
  turn(rim, rubber, [
    [0.219, -0.104],
    [0.258, -0.113],
    [0.301, -0.108],
    [0.32, -0.095],
    [radius, -0.078],
    [radius, 0.078],
    [0.321, 0.095],
    [0.307, 0.109],
    [0.28, 0.116],
    [0.251, 0.117],
    [0.231, 0.112],
    [0.219, 0.106],
  ]);
  for (let x of [-0.064, -0.024, 0.024, 0.064])
    turn(rim, black, [
      [0.3264, x - 0.003],
      [0.3264, x + 0.003],
    ]);
  for (let r of [0.26, 0.294])
    turn(rim, gun, [
      [r, 0.117],
      [r + 0.002, 0.118],
    ]);
  turn(rim, bronze, [
    [0.216, -0.104],
    [0.233, -0.104],
    [0.235, 0.111],
    [0.223, 0.12],
    [0.215, 0.117],
    [0.214, 0.092],
    [0.216, -0.104],
  ]);
  turn(rim, alloy, [
    [0.221, 0.12],
    [0.231, 0.119],
    [0.235, 0.111],
  ]);
  turn(rim, gun, [
    [0.038, 0.022],
    [0.171, 0.025],
    [0.181, 0.036],
    [0.184, 0.043],
    [0.03, 0.045],
  ]);
  turn(rim, alloy, [
    [0.09, 0.046],
    [0.172, 0.046],
    [0.175, 0.044],
  ]);
  for (let j = 0; j < 28; j++) {
    const a = (j * PI) / 14,
      r = j % 2 ? 0.161 : 0.149;
    let o = part(
      rim,
      new T.CircleGeometry(0.004, 6),
      black,
      0.047,
      r * cos(a),
      r * sin(a),
    );
    o.rotation.y = PI / 2;
  }
  for (let j = 0; j < 6; j++) {
    let o = polygon(
      rim,
      bronze,
      [
        [0.025, -0.031],
        [0.115, -0.021],
        [0.207, -0.023],
        [0.217, -0.031],
        [0.222, 0.028],
        [0.19, 0.021],
        [0.117, 0.018],
        [0.03, 0.032],
      ],
      0.032,
      0.005,
    );
    o.geometry.rotateY(-PI / 2 + 0.15);
    o.geometry.translate(0.069, 0, 0);
    o.rotation.x = (j * PI) / 3;
  }
  turn(
    rim,
    bronze,
    [
      [0.001, 0.076],
      [0.066, 0.07],
      [0.071, 0.081],
      [0.059, 0.095],
      [0.001, 0.095],
    ],
    36,
  );
  turn(
    rim,
    bright,
    [
      [0.032, 0.096],
      [0.031, 0.105],
      [0.026, 0.106],
      [0.025, 0.103],
    ],
    24,
  );
  turn(
    rim,
    black,
    [
      [0, 0.103],
      [0.026, 0.103],
    ],
    24,
  );
  for (let j = 0; j < 5; j++) {
    let a = (j * 2 * PI) / 5;
    let nut = part(
      rim,
      new T.CylinderGeometry(0.009, 0.01, 0.014, 6),
      bright,
      0.101,
      0.046 * cos(a),
      0.046 * sin(a),
    );
    nut.rotation.z = PI / 2;
  }
  batch(rim);
  const wheels = [];
  for (let d of [-1, 1])
    for (let z of wheelZ) {
      const hub = group(root, d * 0.765, radius, z),
        spin = group(hub);
      const r = rim.clone();
      r.rotation.y = d < 0 ? PI : 0;
      spin.add(r);
      block(
        hub,
        caliper,
        d * 0.058,
        0.024,
        z < 0 ? 0.145 : -0.145,
        0.049,
        0.159,
        0.059,
        0.017,
      );
      wheels.push({ hub, spin, front: z < 0 });
    }
  return wheels;
}
export function rollWheels(wheels, p, dt) {
  for (let { front, hub, spin } of wheels) {
    hub.rotation.y = front ? -p.steer * 0.29 : 0;
    if (!p.s) spin.rotation.x = 0;
    if (front || !p.handbrake)
      spin.rotation.x = (spin.rotation.x - (p.v * dt) / radius) % (2 * PI);
  }
}

// Main shell. Sections are in metres, forward is -Z. Flares follow the actual
// wheel openings, and the bumper curves flow into the same side sections.
const widthProfile = [
  [0.12, 0.827],
  [0.17, 0.861],
  [0.204, 0.868],
  [0.226, 0.851],
  [0.269, 0.848],
  [0.285, 0.864],
  [0.404, 0.876],
  [0.498, 0.875],
  [0.51, 0.868],
  [0.534, 0.867],
  [0.546, 0.854],
  [0.585, 0.852],
  [0.724, 0.852],
  [0.76, 0.856],
  [0.78, 0.845],
  [0.85, 0.834],
  [0.92, 0.803],
  [1, 0.751],
];
const nose = [
  [-2.3, 0.664],
  [-2.03, 0.746],
  [-1.55, 0.791],
  [-1.02, 0.852],
  [0.35, 0.894],
  [1.38, 0.956],
  [1.82, 0.96],
  [2.2, 0.931],
];
function top(z) {
  return lerpCurve(nose, z);
}
function nearest(z) {
  return min(abs(z - wheelZ[0]), abs(z - wheelZ[1]));
}
function arch(z) {
  const dz = nearest(z);
  return dz < 0.365
    ? 0.33 + sqrt(0.365 ** 2 - dz ** 2)
    : max(0.137, 0.33 - (dz - 0.365) * 5.6);
}
function width(y, z) {
  const dz = nearest(z),
    belt = lerpCurve(widthProfile, y);
  const flare =
    exp(-((dz / 0.47) ** 4)) *
    (0.036 + 0.017 * exp(-((y - 0.64) ** 2) / 0.003));
  const inset =
    0.029 * exp(-((z / 0.7) ** 4)) * max(0, min(1, (0.76 - y) * 10));
  const door = 1 - Math.min(1, Math.max(0, (Math.abs(z) - 1.42) / 0.35));
  const smooth = lerpCurve(
    [
      [0.137, 0.855],
      [0.26, 0.867],
      [0.45, 0.872],
      [0.66, 0.864],
      [0.753, 0.857],
      [0.78, 0.845],
      [0.86, 0.829],
      [0.94, 0.795],
      [1, 0.751],
    ],
    y,
  );
  return mix(belt, smooth, door) + flare - inset;
}
const rearProfile = [
  [0.12, 2.07],
  [0.152, 2.109],
  [0.189, 2.148],
  [0.216, 2.154],
  [0.23, 2.119],
  [0.269, 2.118],
  [0.279, 2.16],
  [0.319, 2.178],
  [0.43, 2.201],
  [0.505, 2.203],
  [0.53, 2.19],
  [0.551, 2.172],
  [0.558, 2.113],
  [0.711, 2.136],
  [0.78, 2.139],
  [0.8, 2.164],
  [0.922, 2.12],
  [0.945, 2.09],
  [1, 1.97],
];
const frontProfile = [
  [0.12, -2.195],
  [0.16, -2.222],
  [0.19, -2.213],
  [0.211, -2.191],
  [0.335, -2.167],
  [0.47, -2.192],
  [0.513, -2.193],
  [0.533, -2.153],
  [0.649, -2.137],
  [0.68, -2.115],
  [0.726, -2.06],
];
function endZ(u, y, rear = true) {
  let center = lerpCurve(rear ? rearProfile : frontProfile, y);
  const t = abs(u);
  return mix(center, rear ? 1.81 : -1.8, 0.15 * t * t + 0.85 * t ** 9);
}
function endPos(u, y, rear = true, lift = 0) {
  const z = endZ(u, y, rear);
  return [width(y, z) * u, y, z + (rear ? lift : -lift)];
}
function shell(body, P) {
  const { paint, black, rubber, gun, glass, bright } = P;
  const marker = basic(0xff983d);
  // Sample the arch on an arc to keep the near-vertical edges smooth without
  // carrying the same subdivision density across the doors.
  const stations = [-1.8];
  for (const z of wheelZ) {
    const prev = stations.at(-1);
    const n = Math.ceil((z - 0.4 - prev) / 0.044);
    for (let i = 1; i <= n; i++) stations.push(mix(prev, z - 0.4, i / n));
    for (let i = 0; i <= 32; i++) stations.push(z - 0.365 * cos((PI * i) / 32));
    stations.push(z + 0.4);
  }
  for (let i = 1; i <= 5; i++) stations.push(mix(1.6, 1.81, i / 5));
  for (const d of [-1, 1]) {
    surface(body, paint, stations.length - 1, 22, (u, v) => {
      const z = stations[Math.round(u * (stations.length - 1))],
        y = mix(arch(z), top(z) - 0.026, v);
      return [d * width(y, z), y, z];
    });
    for (const z of wheelZ) {
      const backPlate = part(
        body,
        new T.CircleGeometry(0.38, 44, -0.52, PI + 1.04),
        black,
        d * 0.624,
        0.33,
        z,
      );
      backPlate.rotation.y = PI / 2;
      const polar = (u, r, x) => {
        const a = mix(-0.47, PI + 0.47, u),
          y = 0.33 + r * sin(a),
          s = z + r * cos(a);
        return [d * (width(y, s) + x), y, s];
      };
      surface(body, black, 46, 1, (u, v) =>
        polar(u, 0.362, mix(-0.35, 0.002, v)),
      );
      surface(body, paint, 48, 5, (u, v) =>
        polar(u, 0.361 + 0.065 * v, 0.004 + 0.012 * sin(PI * v)),
      );
      bead(body, rubber, 0.005, 46, (u) => polar(u, 0.362, 0.004));
    }
    const skirt = polygon(
      body,
      paint,
      [
        [-0.921, 0.16],
        [-0.925, 0.285],
        [-0.8, 0.235],
        [0.485, 0.207],
        [0.81, 0.282],
        [0.81, 0.15],
        [0.714, 0.13],
        [-0.881, 0.124],
      ],
      0.088,
      0.009,
    );
    skirt.rotation.y = -PI / 2;
    skirt.position.x = d * 0.848 + 0.044;
    bead(body, gun, 0.008, 9, (u) => [d * 0.886, 0.135, mix(-0.909, 0.802, u)]);
    for (const z of [-0.928, 0.127, 0.983]) {
      bead(body, gun, 0.0046, 19, (t) => {
        const s = z + (z > 0.5 ? 0.115 * (t - 1) : 0.007 * sin(PI * t)),
          y = mix(z > 0.5 ? 0.563 : 0.216, top(s) - 0.01, t);
        return [d * (width(y, s) + 0.006), y, s];
      });
    }
    for (const z of [-0.05, 0.79]) {
      let y = top(z) - 0.112,
        x = width(y, z);
      block(body, gun, d * (x + 0.006), y, z, 0.018, 0.046, 0.158, 0.009);
      block(
        body,
        paint,
        d * (x + 0.015),
        y + 0.007,
        z,
        0.025,
        0.025,
        0.142,
        0.01,
      );
    }
    bead(body, gun, 0.0034, 40, (t) => {
      let z = mix(-0.915, 0.798, t),
        y = 0.435 + 0.016 * t;
      return [d * (width(y, z) + 0.003), y, z];
    });
    surface(body, black, 3, 8, (a, b) => {
      let z = -0.89 + 0.052 * a + 0.027 * b,
        y = 0.28 + 0.219 * b;
      return [d * (width(y, z) + 0.006), y, z];
    });
    block(
      body,
      marker,
      d * (width(0.69, -0.76) + 0.003),
      0.695,
      -0.76,
      0.012,
      0.028,
      0.067,
      0.005,
    );
    for (let j = 0; j < 3; j++)
      bead(body, gun, 0.006, 3, (t) => {
        const y = 0.325 + j * 0.053 + 0.009 * t;
        const z = -0.886 + 0.05 * t + 0.006 * j;
        return [d * (width(y, z) + 0.012), y, z];
      });
    bead(body, bright, 0.003, 12, (t) => [
      d * 0.893,
      0.17,
      mix(-0.88, 0.76, t),
    ]);
  }
  // End caps, their stepped seams and the sloping deck/bonnet surfaces.
  for (const rear of [true, false]) {
    const lip = rear ? 0.93 : 0.666,
      z0 = rear ? 1.81 : -1.8;
    const levels = [
      0.137,
      ...new Set(
        [...(rear ? rearProfile : frontProfile), ...widthProfile]
          .map((r) => r[0])
          .filter((y) => y > 0.137 && y < lip),
      ),
      lip,
    ].sort((a, b) => a - b);
    surface(body, paint, 68, levels.length - 1, (t, v) =>
      endPos(t * 2 - 1, levels[Math.round(v * (levels.length - 1))], rear),
    );
    // Close the rolled transitions that connect the front and rear bumper skins.
    for (let d of [-1, 1])
      surface(body, paint, 4, 28, (u, v) => {
        const y = mix(0.139, top(z0) - 0.026, v),
          z = z0 + (rear ? -1 : 1) * u * 0.023;
        return [d * (width(y, z) + 0.0008), y, z];
      });
    const seam = rear ? 0.555 : 0.531;
    bead(body, black, 0.005, 60, (u) => endPos(u * 2 - 1, seam, rear, 0.006));
    surface(body, paint, 60, 9, (t, v) => {
      let u = 2 * t - 1,
        [x, y, z] = endPos(u, lip, rear);
      return [
        mix(x, u * width(top(z0) - 0.026, z0), v),
        mix(lip, top(z0) - 0.026, v) +
          (0.026 + 0.024 * (1 - u * u)) *
            (1 - (1 - v) ** 5) *
            (1 - abs(u) ** 15),
        mix(z, z0, v),
      ];
    });
  }
  surface(body, paint, 36, 62, (u, v) => {
    const x = u * 2 - 1,
      z = mix(-1.8, 1.81, v),
      h = top(z);
    return [
      width(h - 0.026, z) * x,
      h - 0.026 + (0.026 + 0.024 * (1 - x * x)) * (1 - abs(x) ** 15),
      z,
    ];
  });
  block(body, black, 0, 0.182, 0, 1.44, 0.076, 3.94, 0.024);
  // Four-door greenhouse. A continuous roof, separate glass and inset seals.
  const cab = [
    [-1.1, 0.847, 0.788],
    [-0.98, 0.94, 0.762],
    [-0.55, 1.267, 0.666],
    [-0.41, 1.357, 0.647],
    [-0.322, 1.396, 0.633],
    [-0.23, 1.411, 0.627],
    [0.16, 1.433, 0.617],
    [0.55, 1.421, 0.623],
    [0.695, 1.403, 0.635],
    [0.755, 1.387, 0.642],
    [0.85, 1.336, 0.659],
    [1.469, 0.97, 0.755],
    [1.54, 0.945, 0.776],
  ];
  const heights = cab.map(([z, h]) => [z, h]),
    widths = cab.map(([z, , w]) => [z, w]);
  function roof(z, u) {
    const y = lerpCurve(heights, z),
      x = lerpCurve(widths, z);
    return [x * u, y - 0.051 * u * u - 0.025 * abs(u) ** 14, z];
  }
  function side(z, t, d) {
    const [x, h] = roof(z, 1),
      y = top(z) - 0.012;
    return [
      d * (mix(width(y - 0.014, z) - 0.018, x, t) + 0.021 * sin(PI * t)),
      mix(y, h, t),
      z,
    ];
  }
  surface(body, paint, 34, 60, (u, v) => roof(mix(-1.1, 1.54, v), 2 * u - 1));
  for (const d of [-1, 1]) {
    surface(body, paint, 72, 11, (u, t) => side(mix(-1.1, 1.54, u), t, d));
    // The seals and painted window frames follow the same surface.
    for (const rear of [false, true]) {
      function windowAt(u, t, out) {
        let a = rear ? 0.18 + 0.013 * t : mix(-0.946, -0.332, t ** 1.74);
        let b = rear ? mix(1.197, 0.712, t ** 2.22) : 0.093 + 0.014 * t;
        let z = mix(a, b, u),
          [x, y] = side(z, t, d);
        return [x + d * out, y, z];
      }
      surface(body, black, 22, 12, (u, t) =>
        windowAt(u, mix(0.008, 0.986, t), 0.006),
      );
      surface(body, glass, 22, 12, (u, t) =>
        windowAt(mix(0.022, 0.978, u), mix(0.06, 0.932, t), 0.011),
      );
      if (rear) bead(body, black, 0.012, 16, (t) => windowAt(0.84, t, 0.013));
    }
    bead(body, black, 0.011, 42, (t) => side(mix(-0.97, 1.205, t), 0.026, d));
    surface(body, black, 4, 12, (u, v) => {
      const [x, y, z] = side(0.092 + u * 0.107, v * 0.98, d);
      return [x + d * 0.008, y, z];
    });
    bead(body, gun, 0.003, 12, (t) => {
      const [x, y, z] = side(0.133, t, d);
      return [x + d * 0.009, y, z];
    });
    bead(body, gun, 0.006, 32, (t) => roof(mix(-0.312, 0.753, t), d * 0.93));
    block(body, rubber, d * 0.807, 0.94, -0.755, 0.185, 0.046, 0.082, 0.014);
    let mirror = block(
      body,
      paint,
      d * 0.925,
      0.985,
      -0.732,
      0.195,
      0.115,
      0.13,
      0.049,
    );
    mirror.rotation.y = -d * 0.19;
    block(
      body,
      gun,
      d * 0.933,
      0.98,
      -0.666,
      0.151,
      0.082,
      0.014,
      0.006,
    ).rotation.y = -d * 0.19;
    block(
      body,
      glass,
      d * 0.933,
      0.98,
      -0.661,
      0.142,
      0.071,
      0.014,
      0.006,
    ).rotation.y = -d * 0.19;
  }
  for (let rear of [false, true]) {
    const shape = (u, t, h) => {
      let z = rear ? mix(0.747, 1.48, t) : mix(-0.365, -1.02, t);
      z += u * u * (rear ? -0.052 : 0.055) * t;
      let [x, y] = roof(z, u * (rear ? 0.883 : 0.92));
      return [x, y + h, z];
    };
    surface(body, black, 31, 21, (u, v) => shape(u * 2 - 1, v, 0.007));
    surface(body, glass, 31, 21, (u, v) =>
      shape((u * 2 - 1) * 0.97, mix(0.036, 0.951, v), 0.011),
    );
    if (rear) {
      for (let i = 1; i < 10; i++)
        bead(body, gun, 0.0016, 14, (u) =>
          shape((u * 2 - 1) * 0.93, i / 10, 0.014),
        );
      bead(body, black, 0.007, 14, (u) =>
        shape(0.09 - 0.49 * u, 0.92 - u * 0.12, 0.023),
      );
      bead(body, rubber, 0.009, 14, (u) =>
        shape(-0.71 + 0.7 * u, 0.798 + 0.017 * u, 0.026),
      );
    } else {
      for (const start of [-0.83, -0.03]) {
        bead(body, black, 0.009, 12, (u) =>
          shape(start + 0.81 * u, 0.82 + u * 0.063, 0.02),
        );
        bead(body, gun, 0.0075, 8, (u) =>
          shape(start + 0.69 - 0.35 * u, 0.997 - 0.146 * u, 0.025),
        );
      }
    }
  }
}

// Sample one panel in an atlas while retaining a shared, batchable material.
function panel(mesh, x, y, w, h) {
  const uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, x + w * uv.getX(i), y + h * uv.getY(i));
}

function wing(body, P, lens) {
  const { paint, bright, gun, black } = P;
  for (let d of [-1, 1]) {
    // Swept uprights taper towards the rear lip, in two distinct levels.
    let support = polygon(
      body,
      paint,
      [
        [1.56, 0.963],
        [1.625, 1.03],
        [1.905, 1.258],
        [1.967, 1.277],
        [2.158, 1.29],
        [2.159, 1.263],
        [2.093, 1.131],
        [2.117, 1.098],
        [2.098, 1.056],
        [2.044, 0.955],
        [1.988, 0.942],
        [1.7, 0.948],
      ],
      0.042,
      0.009,
    );
    support.rotation.y = -PI / 2;
    support.position.x = d * 0.722 + 0.021;
    block(body, gun, d * 0.723, 0.96, 1.824, 0.085, 0.014, 0.47, 0.006);
    for (const z of [2.044, 2.101]) {
      for (const [r, m, x] of [
        [0.015, gun, 0.754],
        [0.009, bright, 0.759],
      ])
        part(
          body,
          new T.CylinderGeometry(r, r, 0.006, 8),
          m,
          d * x,
          1.238,
          z,
        ).rotation.z = PI / 2;
    }
    // The return edge of each upright is visible in the chase camera.
    bead(body, gun, 0.004, 4, (u) => [
      d * 0.722,
      1.126 + 0.135 * u,
      2.103 + u * 0.066,
    ]);
  }
  for (let upper of [false, true]) {
    const y = upper ? 1.246 : 1.089,
      z = upper ? 2.026 : 1.929;
    const blade = (u, v, dir) => {
      const h = upper ? 0.047 : 0.033;
      const x = (u * 2 - 1) * 0.723;
      return [
        x,
        y +
          0.024 * (v - 0.5) +
          0.015 * (1 - u) * u * 4 +
          dir * (0.005 + h * sqrt(v * (1 - v)) * (1.3 - v)),
        z +
          (v - 0.5) * (upper ? 0.232 : 0.203) +
          0.035 * (1 - (2 * u - 1) ** 2),
      ];
    };
    for (let d of [-1, 1])
      surface(body, paint, 22, 10, (u, v) => blade(u, v, d));
    for (let v of [0, 1]) bead(body, paint, 0.007, 22, (u) => blade(u, v, 0));
    bead(body, gun, 0.004, 22, (u) => blade(u, 0.99, -1));
    if (!upper) {
      // The third brake light follows the camber of the lower blade.
      const stop = (u, v, frame) => {
        const [x, h, b] = blade(
          0.5 + (u - 0.5) * (frame ? 0.397 : 0.384),
          1,
          0,
        );
        return [
          x,
          h - 0.01 + (v - 0.5) * (frame ? 0.037 : 0.028),
          b + (frame ? 0.008 : 0.011),
        ];
      };
      surface(body, black, 16, 1, (u, v) => stop(u, v, true));
      panel(
        surface(body, lens, 16, 1, (u, v) => stop(u, v, false)),
        0,
        2 / 384,
        1,
        28 / 384,
      );
    }
  }
}

function lampTextures(stop) {
  // Independent prismatic chambers, plus a strip for the high stop light.
  return texture(640, 384, (c, w, h) => {
    h -= 32;
    const gradient = c.createLinearGradient(0, 0, 0, h);
    for (let [v, color] of [
      [0, "#540217"],
      [0.16, "#990b20"],
      [0.28, "#83071a"],
      [0.36, "#a00519"],
      [0.51, "#c50418"],
      [0.65, "#8d0114"],
      [0.755, "#590119"],
      [0.76, "#b7b8c6"],
      [0.91, "#736b80"],
      [1, "#d3d9eb"],
    ])
      gradient.addColorStop(v, color);
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
    for (let x of [81, 241, 383]) {
      let g = c.createRadialGradient(x, 173, 2, x, 173, 94);
      g.addColorStop(0, stop ? "#fffde1" : "#ffcb8d");
      g.addColorStop(0.21, stop ? "#fff1b9" : "#ff7242");
      g.addColorStop(0.46, stop ? "#ff9e4a" : "#ff311b");
      g.addColorStop(0.76, stop ? "#ff2918" : "#ff121a80");
      g.addColorStop(1, "#f0001300");
      c.fillStyle = g;
      c.fillRect(0, 97, w, 156);
      c.lineWidth = 4;
      for (let r = 22; r < 79; r += 13) {
        c.strokeStyle = stop ? "#ffef9959" : "#ffa17455";
        c.beginPath();
        c.ellipse(x, 173, r, r * 0.94, 0, 0, PI * 2);
        c.stroke();
      }
    }
    c.fillStyle = "#65031460";
    c.fillRect(458, 0, 182, 260);
    c.strokeStyle = "#ff795849";
    c.lineWidth = 4;
    for (let x of [216, 347])
      for (let r = 16; r < 52; r += 11) {
        c.beginPath();
        c.ellipse(x, 51, r, r * 0.65, 0, 0, PI * 2);
        c.stroke();
      }
    c.fillStyle = "#640a24";
    c.fillRect(0, 258, 158, 94);
    for (let x of [207, 267, 330]) {
      let g = c.createRadialGradient(x, 301, 2, x, 301, 38);
      g.addColorStop(0, "#f8eaf4");
      g.addColorStop(0.76, "#bdb6cc");
      g.addColorStop(1, "#524861");
      c.fillStyle = g;
      c.fillRect(x - 32, 267, 64, 67);
    }
    for (let x = 0; x < w; x += 7) {
      c.fillStyle = "#3b000a41";
      c.fillRect(x, 0, 2, h);
      c.fillStyle = "#fff4cc4a";
      c.fillRect(x + 2, 0, 1, h);
    }
    for (let y = 0; y < h; y += 9) {
      c.fillStyle = "#1b0b2649";
      c.fillRect(0, y, w, 3);
      c.fillStyle = "#ffe8dc55";
      c.fillRect(0, y + 3, w, 1);
    }
    for (let y of [91, 256]) {
      c.fillStyle = "#390518";
      c.fillRect(0, y, w, 6);
      c.fillStyle = "#fed6e882";
      c.fillRect(0, y + 6, w, 3);
    }
    c.fillStyle = "#4a0218";
    c.fillRect(154, 0, 7, h);
    c.fillStyle = "#f8826b";
    c.fillRect(6, 101, w, 5);
    c.fillStyle = "#ffdbb980";
    c.fillRect(0, 117, w, 5);
    c.fillStyle = "#13041788";
    c.fillRect(0, 243, w, 8);
    c.fillStyle = stop ? "#ff3015" : "#540916";
    c.fillRect(0, h, w, 32);
    for (let i = 0; i < w; i += 20) {
      c.fillStyle = stop ? "#ffe7a7" : "#951429";
      c.fillRect(i, h + 6, 15, 17);
    }
  });
}

function tailLights(stopLamp) {
  const tailMat = basic(0xffffff, { map: lampTextures(false) });
  const on = lampTextures(true);
  tailMat.onBeforeCompile = (s) => {
    s.uniforms.activeBrake = stopLamp;
    s.uniforms.stopTex = { value: on };
    s.fragmentShader =
      "uniform float activeBrake;uniform sampler2D stopTex;\n" +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        `
   diffuseColor*=mix(texture2D(map,vMapUv),texture2D(stopTex,vMapUv),activeBrake);
   `,
      );
  };
  tailMat.customProgramCacheKey = () => "cp9a-lens";
  return tailMat;
}
function diamonds(body, badge, y, z) {
  for (let j = 0; j < 3; j++) {
    const o = polygon(
      body,
      badge,
      [
        [0, 0.002],
        [-0.013, 0.025],
        [0, 0.048],
        [0.013, 0.025],
      ],
      0.007,
      0.001,
    );
    o.position.set(0, y, z);
    o.rotation.z = (j * PI * 2) / 3;
  }
}
function tail(body, P, rival, tailMat) {
  const { black, alloy, bright, rubber, gun, badge } = P;
  // Continuous trunk and quarter panel light assemblies, bent around the rear corners.
  for (let d of [-1, 1]) {
    function lens(a, t, r) {
      const u = mix(0.404 - 0.032 * t, 1, a);
      const y1 = lerpCurve(
        [
          [0, 0.762],
          [0.235, 0.782],
          [0.405, 0.924],
          [0.553, 0.925],
          [0.72, 0.865],
          [0.89, 0.79],
          [1, 0.757],
        ],
        a,
      );
      const y0 = lerpCurve(
        [
          [0, 0.617],
          [0.234, 0.617],
          [0.244, 0.56],
          [1, 0.562],
        ],
        a,
      );
      let y = mix(y0, y1, t);
      // The light under the trunk lip stays flush, independent of trunk curvature.
      const z = mix(2.126, 2.164, t) - 0.029 * t ** 9;
      const s = mix(z, 1.81, 0.15 * u * u + 0.85 * u ** 9);
      return [
        d * (width(y, s) * u + r * u ** 6 * (1 - u ** 12)),
        y,
        s + r * (1 - u ** 9),
      ];
    }
    let g = surface(body, tailMat, 42, 16, (u, v) => lens(u, v, 0.024));
    const uv = g.geometry.attributes.uv,
      p = g.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i), 1 - ((0.928 - p.getY(i)) / 0.377) * (352 / 384));
    }
    for (let i of [0, 1]) {
      bead(body, black, 0.0065, 55, (u) => lens(u, i, 0.026));
      bead(body, rubber, 0.005, 12, (v) => lens(i, v, 0.025));
      surface(body, gun, 54, 1, (u, v) => lens(u, i, mix(-0.014, 0.023, v)));
    }
    bead(body, black, 0.005, 18, (u) => lens(0.242, u, 0.029));
    // Inset reflectors follow the curve around the bumper corners.
    for (const m of [rubber, badge, bright]) {
      const edge = m === rubber,
        glint = m === bright;
      surface(body, m, 10, 1, (u, v) =>
        endPos(
          d * (0.812 + (u - 0.5) * (edge ? 0.163 : 0.151)),
          (glint ? 0.357 : 0.342) +
            (v - 0.5) * (edge ? 0.045 : glint ? 0.004 : 0.035),
          true,
          edge ? 0.006 : glint ? 0.014 : 0.011,
        ),
      );
    }
  }
  // Recessed plate surround with a curved upper garnish and individual fasteners.
  surface(body, gun, 14, 7, (u, v) =>
    endPos((u - 0.5) * (0.631 + 0.117 * v), 0.556 + 0.224 * v, true, 0.007),
  );
  block(body, black, 0, 0.764, 2.157, 0.48, 0.039, 0.026, 0.012);
  const plate = texture(512, 256, (c, w, h) => {
    c.fillStyle = "#172536";
    c.fillRect(0, 0, w, h);
    const wash = c.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, "#667088");
    wash.addColorStop(0.21, "#fffbe9");
    wash.addColorStop(1, "#adbfd7");
    c.fillStyle = wash;
    c.fillRect(7, 7, w - 14, h - 14);
    c.strokeStyle = "#a9b3bb";
    c.lineWidth = 4;
    c.strokeRect(16, 16, w - 32, h - 32);
    c.fillStyle = "#142e29";
    c.textAlign = "center";
    c.font = "bold 52px sans-serif";
    c.fillText("群馬  330", 256, 74);
    c.font = "bold 48px sans-serif";
    c.fillText("ほ", 65, 168);
    c.font = "bold 154px bar,sans-serif";
    c.fillText(rival ? "84-02" : "63-01", 287, 215, 355);
  });
  block(body, alloy, 0, 0.667, 2.163, 0.383, 0.192, 0.026, 0.008);
  part(
    body,
    new T.PlaneGeometry(0.379, 0.188),
    basic(0xffffff, { map: plate }),
    0,
    0.667,
    2.178,
  );
  for (let d of [-1, 1]) {
    part(
      body,
      new T.SphereGeometry(0.007, 12, 6),
      gun,
      0.138 * d,
      0.734,
      2.181,
    );
    bead(body, gun, 0.004, 20, (t) => endPos(0.37 * d * t, 0.783, true, 0.011));
  }
  diamonds(body, badge, 0.855, 2.154);
  // Raised trunk badging and the shallow stamp in the middle of the bumper.
  const emblems = texture(1024, 384, (c) => {
    c.font = "bold 108px sans-serif";
    c.textAlign = "center";
    for (const [i, label] of [
      "MITSUBISHI",
      "L A N C E R",
      "E V O L U T I O N  VI",
    ].entries()) {
      const y = 102 + i * 128;
      c.fillStyle = i === 2 ? "#e9f6ff6b" : "#e9f6ff";
      c.fillText(label, 512, y + 8, 990);
      c.fillStyle = i === 2 ? "#10183066" : "#142035";
      c.fillText(label, 512, y, 990);
    }
  });
  const lettering = basic(0xffffff, {
    map: emblems,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });
  for (let d of [-1, 1]) {
    panel(
      surface(body, lettering, 12, 2, (u, v) =>
        endPos(0.383 * d + (u - 0.5) * 0.355, 0.812 + 0.048 * v, true, 0.008),
      ),
      0,
      (d < 0 ? 2 : 1) / 3,
      1,
      1 / 3,
    );
  }
  panel(
    surface(body, lettering, 24, 2, (u, v) =>
      endPos((u - 0.5) * 0.99, 0.347 + 0.071 * v, true, 0.003),
    ),
    0,
    0,
    1,
    1 / 3,
  );
  // Molded outlet, lower bumper recess and a polished, hollow exhaust.
  surface(body, gun, 42, 4, (u, v) =>
    endPos(
      (u - 0.5) * 1.88,
      0.227 + v * (0.041 - 0.022 * (2 * u - 1) ** 8),
      true,
      0.007,
    ),
  );
  surface(body, black, 36, 4, (u, v) =>
    endPos((u - 0.5) * 1.12, 0.144 + 0.054 * v, true, 0.012),
  );
  for (let i = -2; i <= 2; i++)
    block(body, gun, i * 0.169, 0.16, 2.058, 0.015, 0.065, 0.22, 0.006);
  // Crimped heat shield hugging the bumper around the exhaust exit.
  for (const m of [gun, black]) {
    const r = m === gun ? 0.123 : 0.107;
    surface(body, m, 24, 10, (u, t) => {
      const x = u * 2 - 1,
        y = mix(0.142, 0.211 + r * sqrt(1 - x * x), t);
      return endPos((-0.54 + r * x) / 0.865, y, true, m === gun ? 0.01 : 0.014);
    });
  }
  const muff = new T.Group();
  muff.position.set(-0.538, 0.206, 2.115);
  muff.rotation.y = -0.122;
  const pipe = (r1, r2, start, end, m) => {
    const o = part(
      muff,
      new T.CylinderGeometry(r2, r1, end - start, 48, 1, true),
      m,
      0,
      0,
      (start + end) * 0.5,
    );
    o.rotation.x = PI / 2;
  };
  pipe(0.105, 0.094, -0.27, 0.02, gun);
  pipe(0.092, 0.085, -0.015, 0.105, alloy);
  pipe(0.085, 0.084, 0.105, 0.119, gun);
  pipe(0.084, 0.082, 0.119, 0.132, bright);
  pipe(0.076, 0.072, 0.063, 0.111, black);
  pipe(0.072, 0.078, 0.111, 0.132, gun);
  part(muff, new T.CircleGeometry(0.079, 42), black, 0, 0, 0.067);
  part(muff, new T.TorusGeometry(0.081, 0.0048, 8, 48), bright, 0, 0, 0.132);
  // Highlight the bumper crease.
  for (let d of [-1, 1])
    bead(body, gun, 0.003, 32, (t) => endPos(d * t, 0.504, true, 0.002));
  // Lock in the exhaust angle so the chrome and shield batch with the shell.
  muff.updateMatrix();
  for (const mesh of [...muff.children]) {
    mesh.applyMatrix4(muff.matrix);
    body.add(mesh);
  }
}
function noseTrim(body, P) {
  const { black, gun, bright, alloy } = P;
  const lamps = texture(672, 148, (c, w, h) => {
    let g = c.createLinearGradient(0, 0, 0, h);
    for (let [p, s] of [
      [0, "#0a1122"],
      [0.12, "#5d7188"],
      [0.5, "#e7f3ff"],
      [0.85, "#8297ad"],
      [1, "#111523"],
    ])
      g.addColorStop(p, s);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let x of [109, 295, 592]) {
      const fog = x === 592;
      let glow = c.createRadialGradient(x, 74, 3, x, 74, fog ? 72 : 87);
      glow.addColorStop(0, "#fff");
      glow.addColorStop(0.34, fog ? "#fff2c7" : "#f2fbff");
      glow.addColorStop(0.68, fog ? "#93959f" : "#a9c6e9");
      glow.addColorStop(0.84, "#527295");
      glow.addColorStop(0.94, "#b7d1ed");
      glow.addColorStop(1, "#182439");
      c.fillStyle = glow;
      c.fillRect(x - 92, fog ? 0 : 14, 184, fog ? h : 120);
      c.strokeStyle = "#f7fdff90";
      c.lineWidth = 2;
      for (let r = 33; r < 72; r += 9) {
        c.beginPath();
        c.arc(x, 74, r, 0, PI * 2);
        c.stroke();
      }
    }
    const amber = c.createRadialGradient(445, 73, 4, 445, 73, 79);
    amber.addColorStop(0, "#ffe29c");
    amber.addColorStop(0.53, "#ff911d");
    amber.addColorStop(1, "#863515");
    c.fillStyle = amber;
    c.fillRect(403, 17, 104, 112);
    for (let i = 0; i < w; i += 7) {
      c.fillStyle = "#05112c36";
      c.fillRect(i, 0, 2, h);
      c.fillStyle = "#ffffff42";
      c.fillRect(i + 2, 0, 1, h);
    }
    c.fillStyle = "#131927";
    c.fillRect(392, 0, 9, h);
    c.fillRect(0, 0, 512, 7);
    c.fillStyle = "#fffbec9e";
    c.fillRect(0, 23, w, 5);
    c.fillRect(0, 99, w, 3);
  });
  const grille = texture(384, 192, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#010209");
    g.addColorStop(0.76, "#151c28");
    g.addColorStop(1, "#030611");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#4c5666";
    c.lineWidth = 1.8;
    for (let i = -h; i < w + h; i += 19) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + h, h);
      c.moveTo(i, 0);
      c.lineTo(i - h, h);
      c.stroke();
    }
  });
  const mesh = basic(0xffffff, { map: grille });
  const lamp = basic(0xffffff, { map: lamps });
  for (let d of [-1, 1]) {
    surface(body, mesh, 14, 5, (u, t) =>
      endPos(d * (0.369 + 0.037 * t) * u, 0.532 + t * 0.13, false, 0.012),
    );
    const headlight = (u, t) =>
      endPos(
        d * mix(0.384 + 0.033 * t, 0.972, u),
        0.532 + t * 0.124 + 0.016 * u,
        false,
        0.02 + 0.008 * sin(PI * t),
      );
    panel(surface(body, lamp, 32, 8, headlight), 0, 0, 512 / 672, 1);
    for (let t of [0, 1]) bead(body, gun, 0.005, 26, (u) => headlight(u, t));
    for (let u of [0, 1]) bead(body, black, 0.005, 6, (t) => headlight(u, t));

    // Twin trapezoidal ducts with a rolled lip and an inset round driving lamp.
    const duct = (u, t) =>
      endPos(
        d * mix(0.546 + 0.029 * t, 0.902 - 0.026 * t, u),
        0.22 + t * 0.246 + 0.016 * u,
        false,
        0.017,
      );
    surface(body, mesh, 17, 5, duct);
    for (const edge of [0, 1]) {
      bead(body, gun, 0.009, 14, (u) => duct(u, edge));
      bead(body, gun, 0.009, 8, (t) => duct(edge, t));
    }
    const center = endPos(d * 0.712, 0.35, false, 0.042);
    const angle = PI - d * 0.29;
    for (const [r, thickness, mat] of [
      [0.085, 0.015, black],
      [0.078, 0.009, alloy],
      [0.065, 0.005, bright],
    ]) {
      part(
        body,
        new T.TorusGeometry(r, thickness, 6, 28),
        mat,
        ...center,
      ).rotation.y = angle;
    }
    const fog = part(body, new T.CircleGeometry(0.068, 28), lamp, ...center);
    fog.rotation.y = angle;
    panel(fog, 518 / 672, 0, 148 / 672, 1);
    surface(body, mesh, 12, 10, (u, t) => {
      const z = -1.74 + t * 0.37,
        x = (0.079 + u * 0.297) * d;
      return [x, top(z) + 0.032 - 0.024 * (x / 0.85) ** 2, z];
    });
    for (let k = 0; k < 4; k++) {
      let z = -1.691 + k * 0.083;
      block(
        body,
        gun,
        d * 0.227,
        top(z) + 0.04,
        z,
        0.294,
        0.021,
        0.023,
        0.008,
      ).rotation.x = -0.22;
    }
    bead(body, gun, 0.004, 28, (u) => {
      const z = mix(-1.78, -1.06, u);
      const x = mix(0.595, 0.658, u);
      return [x * d, top(z) + 0.025 - 0.024 * (x / 0.86) ** 2, z];
    });
  }
  const intake = (u, t) =>
    endPos((u - 0.5) * (0.958 + t * 0.113), 0.226 + t * 0.236, false, 0.013);
  surface(body, black, 18, 6, intake);
  for (const edge of [0, 1]) {
    bead(body, gun, 0.008, 14, (u) => intake(u, edge));
    bead(body, gun, 0.01, 8, (t) => intake(edge, t));
  }
  // Fins of the front-mounted intercooler, behind its two dark retaining bands.
  for (let j = 0; j < 12; j++) {
    const y = 0.243 + j * 0.018;
    surface(body, alloy, 12, 1, (u, v) =>
      endPos((u - 0.5) * 0.88, y + 0.006 * v, false, 0.017),
    );
  }
  for (const d of [-1, 1])
    surface(body, gun, 1, 8, (u, v) =>
      endPos(d * (0.242 + 0.029 * u), 0.234 + 0.217 * v, false, 0.023),
    );
  diamonds(body, P.badge, 0.59, -2.181);
  bead(body, black, 0.013, 38, (t) => endPos(t * 2 - 1, 0.141, false, 0.012));
}
function lightRig(root, body, halo) {
  const flares = [];
  function ground(map, x, z, w, l, color, add = false) {
    let m = basic(color, {
      map,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
    });
    let o = part(root, new T.PlaneGeometry(w, l), m, x, add ? 0.035 : 0.024, z);
    o.rotation.x = -PI / 2;
    return m;
  }
  const shade = texture(256, 512, (c) => {
    c.filter = "blur(13px)";
    c.fillStyle = "#fff";
    c.fillRect(24, 32, 208, 448);
  });
  ground(shade, 0, 0, 2.36, 4.92, 0x02040d).opacity = 0.97;
  ground(halo, 0, 0, 3.85, 6.9, 0x00020c);
  for (let d of [-1, 1]) {
    const lamp = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color: 0xff0814,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    lamp.position.set(d * 0.619, 0.731, 2.181);
    lamp.scale.set(1.35, 0.78, 1);
    const trail = lamp.clone();
    trail.material = lamp.material.clone();
    trail.position.z += 0.034;
    const front = lamp.clone();
    front.material = lamp.material.clone();
    front.material.color.set(0xb1d9ff);
    front.material.opacity = 0.56;
    front.position.set(d * 0.508, 0.609, -2.19);
    front.scale.set(0.97, 0.46, 1);
    body.add(lamp, trail, front);
    flares.push({
      d,
      lamp,
      trail,
      pool: ground(halo, 0.638 * d, 2.84, 1.38, 5, 0xff0a18, true),
    });
  }
  return (brake, slip) => {
    for (let { d, lamp, trail, pool } of flares) {
      lamp.material.opacity = brake ? 1.28 : 0.43;
      trail.scale.set(1.12 + 2.44 * abs(slip), 0.104, 1);
      trail.position.x = d * 0.62 + 0.54 * slip;
      trail.material.opacity = brake ? 1.04 : 0.46;
      pool.opacity = brake ? 1.07 : 0.45;
    }
  };
}
export function evolution(rival, halo, sky, weather) {
  const root = new T.Group(),
    body = group(root);
  root.name = rival ? "Evolution VI • rival" : "Evolution VI • CP9A";
  const P = {
    paint: enamel(
      rival ? 0x2155c8 : 0xe9efff,
      sky,
      rival ? 0.41 : 0.39,
      "paint",
      weather,
    ),
    glass: enamel(0x081222, sky, 0.58, "glass", weather),
    gun: phong(0x343c50),
    rubber: phong(0x141623, 0x151a21, 14),
    black: phong(0x080b13, 0x121423),
    alloy: enamel(0x80889c, sky, 0.54),
    bronze: phong(0x996333, 0xffcf8c, 42),
    bright: enamel(0xc5d2de, sky, 0.68),
    caliper: phong(0xc42522),
    badge: phong(0xdb1427, 0xff8a72),
  };
  const stopLamp = { value: 0 },
    lens = tailLights(stopLamp),
    wheels = hubs(root, P);
  shell(body, P);
  wing(body, P, lens);
  tail(body, P, rival, lens);
  noseTrim(body, P);
  batch(body);
  const light = lightRig(root, body, halo);
  root.update = (brake, yaw, slip, load, p, dt) => {
    body.rotation.z = 0.043 * yaw;
    body.rotation.x = -load * 0.079;
    rollWheels(wheels, p, dt);
    stopLamp.value = brake ? 1 : 0;
    light(brake, slip);
  };
  return root;
}
