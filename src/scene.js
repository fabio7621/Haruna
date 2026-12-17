import { trueno } from "./trueno.js";
import * as T from "three";
import { rainfall, wetSurface } from "./rain.js";
import { createSparks } from "./sparks.js";
import { cameraMotion } from "./speed.js";
import { edgeBlur } from "./blur.js";
import { at, point, ends, length } from "./model.js";
import { evolution } from "./evo.js";
import { texture, glowTex } from "./car.js";
let seed = 8123;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function pavement(wall = false) {
  let t = texture(512, 512, (c, w, h) => {
    let pixels = c.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const r = random(),
        b = 150 + r * 77 + (random() - 0.5) * 35;
      pixels.data.set([b, b, b, 255], i * 4);
    }
    c.putImageData(pixels, 0, 0);
    if (wall) {
      for (let i = 0; i < 512; i += 64)
        for (let j = -64; j < 512; j += 128) {
          c.fillStyle = "rgba(20,30,48," + random() * 0.46 + ")";
          c.strokeStyle = "#151a27";
          c.lineWidth = 4;
          c.strokeRect(j + (i % 128), i, 128, 64);
          c.fillRect(j + (i % 128), i, 128, 64);
        }
    } else {
      for (let i = 0; i < 750; i++) {
        c.fillStyle = "rgba(10,20,37," + random() * 0.27 + ")";
        c.fillRect(
          random() * 512,
          random() * 512,
          random() * 3,
          random() * 180,
        );
      }
      for (let i of [118, 208, 311, 402]) {
        let g = c.createLinearGradient(i - 23, 0, i + 23, 0);
        g.addColorStop(0, "#07102100");
        g.addColorStop(0.5, "#07102150");
        g.addColorStop(1, "#07102100");
        c.fillStyle = g;
        c.fillRect(i - 23, 0, 46, 512);
      }
    }
  });
  t.wrapT = t.wrapS = T.RepeatWrapping;
  return t;
}
function cedar() {
  return texture(256, 512, (c) => {
    c.fillStyle = "#090e1c";
    c.fillRect(122, 60, 12, 452);
    for (let i = 0; i < 190; i++) {
      let y = random() * 385 + 10,
        b =
          (0.35 + random() * 0.65) *
          Math.pow(y / 400, 0.75) *
          122 *
          (random() > 0.5 ? 1 : -1);
      c.fillStyle = ["#061225", "#0b1c33", "#0c253f", "#08162b", "#102543"][
        i % 5
      ];
      c.beginPath();
      c.moveTo(128, y - 19);
      for (let j = 0; j <= 25; j++)
        c.lineTo(
          128 + (b * j) / 25,
          y + (Math.abs(b) * 0.35 * j) / 25 + random() * 16,
        );
      for (let j = 25; j >= 0; j--)
        c.lineTo(
          128 + (b * j) / 25,
          y + (Math.abs(b) * 0.35 * j) / 25 + random() * 25 + 10,
        );
      c.fill();
    }
  });
}
const vec = (...args) => new T.Vector3(...args);
export function createScene(canvas, reduceMotion) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(60, 1, 0.065, 475);
  scene.fog = new T.FogExp2(0x243d6a, 0.0078);
  const hemi = new T.HemisphereLight(0xc3d7ff, 0x4d5c84, 1.36),
    sun = new T.DirectionalLight(0xdcebff, 1.91);
  sun.position.set(-4, 8, 3);
  scene.add(hemi, sun);
  const bg = new T.Texture(document.getElementById("sky"));
  bg.needsUpdate = true;
  bg.colorSpace = T.SRGBColorSpace;
  bg.wrapS = T.RepeatWrapping;
  scene.background = bg;
  const halo = glowTex();
  const sparks = createSparks(scene);
  const blur = edgeBlur(renderer);
  const inertia = cameraMotion();
  let evo, opponent, player, ae86, rain;
  const wet = { value: 0 }, brakeGlow = { value: 1 };
  const gates = [];
  const clouds = texture(1536, 512, (c, w, h) => {
    if (bg.image.naturalWidth) c.drawImage(bg.image, 0, 0, w, h);
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#07122ce8");
    sky.addColorStop(0.42, "#354d60b8");
    sky.addColorStop(0.5, "#617581cd");
    sky.addColorStop(0.58, "#445d6abb");
    sky.addColorStop(1, "#132644");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
  });
  clouds.wrapS = T.RepeatWrapping;
  // Build only the cars participating in this race. Reuse them when restarting.
  function select(model, battle, course) {
    wet.value = course.rain ? 1 : 0;
    // Light rain mist at the treeline, with less than 2% haze at 10 m.
    scene.fog.color.set(course.rain ? 0x455b69 : 0x243d6a);
    scene.fog.density = course.rain ? 0.014 : 0.0078;
    scene.background = course.rain ? clouds : bg;
    if (course.rain && !rain) rain = rainfall(scene);
    gates.forEach((gate, i) => {
      const r = at(ends[i], course);
      gate.position.set(r.x, r.y, r.z);
      gate.rotation.set(-r.slope, -r.a, 0, "YXZ");
    });
    lastS = Infinity;
    if (model && !ae86) {
      ae86 = trueno(model, halo, bg);
      scene.add(ae86);
    }
    if (!model && !evo) {
      evo = evolution(false, halo, bg);
      scene.add(evo);
    }
    if (battle && !opponent) {
      opponent = evolution(true, halo, bg);
      scene.add(opponent);
    }
    if (player) player.visible = false;
    player = model ? ae86 : evo;
  }
  let lamp = vec(),
    heading = vec();
  function material(map, cut = false, asphalt = false) {
    const m = new T.MeshBasicMaterial({
      map,
      side: T.DoubleSide,
      vertexColors: true,
      alphaTest: cut ? 0.36 : 0,
    });
    m.customProgramCacheKey = () => asphalt ? "road" : "scenery";
    m.onBeforeCompile = (shader) => {
      shader.uniforms.wet = wet;
      shader.uniforms.brakeGlow = brakeGlow;
      shader.uniforms.lamp = { value: lamp };
      shader.uniforms.forwardDir = { value: heading };
      shader.vertexShader =
        "varying vec3 world;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nworld=position;",
        );
      shader.fragmentShader =
        "uniform float wet,brakeGlow; uniform vec3 lamp,forwardDir;varying vec3 world;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 vec3 rel=world-lamp;
 float dist=dot(rel.xz,forwardDir.xz);
 float side=abs(dot(rel,vec3(-forwardDir.z,0.,forwardDir.x)));
 float spread=1.65+max(0.,dist)*.236;
 float beam=smoothstep(0.1,3.,dist)*(1.-smoothstep(9.,77.-wet*18.,dist))*(1.-smoothstep(.18,1.45,side/spread))*(1.-smoothstep(0.,5.,rel.y+dist*forwardDir.y));
 diffuseColor.rgb*=1.+beam*vec3(5.1,4.6,3.68);
 ${asphalt ? wetSurface : ""}
 `,
        );
    };
    return m;
  }
  const asphalt = pavement();
  const mats = [
    material(asphalt, false, true),
    material(null),
    material(cedar(), true),
    material(pavement(true)),
    new T.MeshBasicMaterial({
      map: halo,
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    material(asphalt),
  ];
  const chunks = [];
  // Generate the uphill run-out last to preserve the seeded scenery.
  const bases = [];
  for (let base = -24; base < length + 110; base += 96) bases.push(base);
  bases.push(-120);
  for (const base of bases) {
    let arrays = mats.map(() => ({ p: [], uv: [], col: [], idx: [] }));
    const col = new T.Color();
    function quad(mi, a, b, c, d, color, uv = [0, 0, 1, 1], brightness = 1) {
      const data = arrays[mi],
        i = data.p.length / 3,
        [u, v, U, V] = uv;
      data.p.push(...a, ...b, ...c, ...d);
      data.uv.push(u, v, U, v, U, V, u, V);
      data.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
      col.set(color).multiplyScalar(brightness);
      for (let j = 0; j < 4; j++) data.col.push(col.r, col.g, col.b);
    }
    for (let s = base; s < base + 96; s += 2) {
      let { k } = at(s),
        left = -1,
        right = 1;
      const intensity =
        0.75 +
        Math.pow(Math.max(0, Math.cos((s * Math.PI * 2) / 64)), 10) * 1.65;
      function strip(
        a,
        b,
        h,
        y,
        c,
        mi = 1,
        t = 1,
        start = s,
        end = s + 2,
        br = intensity,
      ) {
        quad(
          mi,
          point(start, a, h),
          point(start, b, y),
          point(end, b, y),
          point(end, a, h),
          c,
          [0, start / t, 1, end / t],
          br,
        );
      }
      function face(s, w, y, width, h, c, mi = 1) {
        quad(
          mi,
          point(s, w - width / 2, y - h / 2),
          point(s, w + width / 2, y - h / 2),
          point(s, w + width / 2, y + h / 2),
          point(s, w - width / 2, y + h / 2),
          c,
        );
      }
      strip(-6, 6, 0, 0, 0x414f72, 0, 12);
      if (s % 32 === 0)
        strip(-5.53, 5.53, 0.007, 0.007, 0x28334c, 1, 1, s, s + 0.055);
      strip(-0.083, 0.083, 0.01, 0.01, 0xf09932);
      for (let side of [left, right]) {
        let m = side;
        strip(m * 5.08, m * 5.23, 0.013, 0.013, 0xbdc9db);
        strip(m * 5.58, m * 6.27, 0.04, 0.04, 0x525e78, 5, 6);
        if (s % 8 === 0) {
          strip(m * 5.26, m * 5.55, 0.014, 0.014, 0x141d2c, 1, 1, s, s + 0.75);
          for (let i = 0; i < 6; i++) {
            const bar = s + 0.12 * i;
            strip(m * 5.26, m * 5.55, 0.019, 0.019, 0x67768c, 1, 1, bar, bar + 0.041);
          }
        }
        strip(m * 5.58, m * 5.58, 0, 0.065, 0x29324b);
        strip(m * 5.94, m * 5.94, 0.43, 0.71, 0x5e759b);
        strip(m * 5.922, m * 5.922, 0.51, 0.557, 0x34405e);
        strip(m * 5.922, m * 5.922, 0.66, 0.7, 0xb4ccec);
        strip(m * 5.93, m * 6.05, 0.71, 0.74, 0xa3b7ce);
        if (s % 4 === 0) {
          face(s, 6 * m, 0.4, 0.122, 0.8, 0x7285a7);
          strip(5.95 * m, 5.95 * m, 0, 0.73, 0x344664, 1, 1, s, s + 0.14);
          const reflector = m > 0 ? 0xff7334 : 0xffdf84;
          face(s, 5.97 * m, 0.803, 0.16, 0.11, reflector);
          if (s % 12 === 0) {
            face(s, 5.97 * m, 1.07, 0.1, 0.47, 0xabbacf);
            face(s, 5.97 * m, 1.36, 0.18, 0.2, reflector);
            face(s, 5.97 * m, 1.36, 0.58, 0.58, reflector, 4);
          }
        }
        if (m === -1) {
          let high = 3.25 + Math.sin(s * 0.015) * 1.38;
          quad(
            3,
            point(s, -6.4, 0),
            point(s, -8.1, high),
            point(s + 2, -8.1, 3.25 + Math.sin((s + 2) * 0.015) * 1.38),
            point(s + 2, -6.4, 0),
            0x364968,
            [0, s / 5, 1, (s + 2) / 5],
            intensity,
          );
          strip(-7.7, -21, high - 0.6, 9, 0x0b182d, 5, 8);
        } else strip(6.23, 14, 0.02, -7, 0x0b192e, 5, 6);
        if (s % 4 === 0) {
          let treeH = 10 + random() * 14,
            ww = treeH * (0.25 + random() * 0.16),
            yy = m === -1 ? 1 : Math.min(-7, -7 - 11 * Math.cos(s * 0.014) - 5 * random());
          let w = m * Math.max(6.45 + ww, 9 + random() * 6),
            d = s + random() * 2;
          const center = point(d, w, yy),
            theta = random() * Math.PI;
          for (let j = 0; j < 2; j++) {
            let ang = theta + (j * Math.PI) / 2,
              dx = ww * Math.cos(ang),
              dz = ww * Math.sin(ang),
              [x, y, z] = center;
            quad(
              2,
              [x - dx, y, z - dz],
              [x + dx, y, z + dz],
              [x + dx, y + treeH, z + dz],
              [x - dx, y + treeH, z - dz],
              0xffffff,
            );
          }
        }
        if (k * m < -0.006 && s % 10 === 0) {
          face(s, m * 5.81, 1.55, 1.12, 0.87, 0x161820);
          // Both sides of each sign point towards the inside of the bend.
          for (const offset of [-1, 1]) {
            face(s + offset * 0.018, m * 5.81, 1.55, 1.06, 0.8, 0xff9e16);
            for (let j of [-1, 1]) {
              const pt = (x, y) => point(s + offset * 0.034, m * (5.81 + x), 1.55 + y * j);
              quad(
                1,
                pt(-0.39, 0),
                pt(-0.06, 0),
                pt(0.34, 0.41),
                pt(-0.01, 0.41),
                0x130f17,
              );
            }
          }
          face(s, 5.87 * m, 1, 0.064, 0.7, 0xafbad1);
        }
        if (Math.abs(k) > 0.012 && s % 6 === 0)
          strip(m * 4.52, m * 5.06, 0.017, 0.017, 0xd98442, 1, 1, s, s + 2);
      }
      if (s % 64 === 0) {
        face(s, -6.1, 4, 0.164, 8, 0x566789);
        strip(-6.1, -6.1, 0, 8, 0x475272, 1, 1, s, s + 0.16);
        face(s, -4.8, 7.48, 2.7, 0.083, 0x8092a8);
        face(s, -3.61, 7.4, 0.86, 0.18, 0xfff5d2);
        face(s - 0.13, -3.61, 7.37, 5, 5, 0xffbd70, 4);
        quad(
          4,
          point(s - 11, -10, 0.019),
          point(s - 11, 3, 0.019),
          point(s + 11, 3, 0.019),
          point(s + 11, -10, 0.019),
          0x755334,
        );
      }
      for (let j of [0, 0.36]) {
        let sag = (n) =>
          7.93 - j - 0.96 * Math.abs(Math.sin((Math.PI * n) / 64));
        quad(
          1,
          point(s, -6.09, sag(s)),
          point(s, -6.09, sag(s) + 0.035),
          point(s + 2, -6.09, sag(s + 2) + 0.035),
          point(s + 2, -6.09, sag(s + 2)),
          0x0e1526,
        );
      }
    }
    let group = new T.Group();
    arrays.forEach(({ p, uv, col, idx }, i) => {
      if (!idx.length) return;
      let g = new T.BufferGeometry();
      for (let [k, v, size] of [
        ["position", p, 3],
        ["uv", uv, 2],
        ["color", col, 3],
      ])
        g.setAttribute(k, new T.Float32BufferAttribute(v, size));
      g.setIndex(idx);
      group.add(new T.Mesh(g, mats[i]));
    });
    scene.add(group);
    chunks.push({ base, group });
  }
  for (const i of ends.keys()) {
    let group = new T.Group();
    gates.push(group);
    function box(x, y, z, w, h, l, c) {
      let b = new T.Mesh(
        new T.BoxGeometry(w, h, l),
        new T.MeshBasicMaterial({ color: c }),
      );
      b.position.set(x, y, z);
      group.add(b);
    }
    for (let d of [-1, 1]) {
      box(5.54 * d, 2.75, 0, 0.27, 5.5, 0.31, 0x273651);
      box(5.54 * d, 2.8, 0.18, 0.14, 5.4, 0.03, 0xff3046);
    }
    let banner = texture(1024, 128, (c, w, h) => {
      c.fillStyle = "#c5162a";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff";
      c.textAlign = "center";
      c.font = "88px race,sans-serif";
      c.fillText(i === 3 ? "FINISH" : "CHECKPOINT  0" + (i + 1), 512, 94);
      for (let j = 0; j < 32; j++)
        for (let k = 0; k < 4; k++)
          if (j < 4 || j > 27) {
            c.fillStyle = (j + k) % 2 ? "#fff" : "#101829";
            c.fillRect(j * 32, k * 32, 32, 32);
          }
    });
    let sign = new T.Mesh(
      new T.PlaneGeometry(11.44, 1.43),
      new T.MeshBasicMaterial({ map: banner }),
    );
    sign.position.y = 5.25;
    group.add(sign);
    for (let j = 0; j < 22; j++)
      for (let k = 0; k < 2; k++)
        box(
          j * 0.5 - 5.25,
          0.034,
          k * 0.5,
          0.5,
          0.018,
          0.5,
          (j + k) % 2 ? 0xf4f6ff : 0x161724,
        );
    scene.add(group);
  }
  const particles = Array.from({ length: 42 }, () => {
    let sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color: 0xbbceec,
        depthWrite: false,
        transparent: true,
      }),
    );
    scene.add(sprite);
    return { sprite, life: 0 };
  });
  // A rolling buffer leaves paired rubber marks on the road behind the rear axle.
  const track = new T.BufferGeometry(),
    rubber = new Float32Array(320 * 36),
    pos = new T.BufferAttribute(rubber, 3);
  track.setAttribute("position", pos);
  let marks = new T.Mesh(
    track,
    new T.MeshBasicMaterial({
      color: 0x080c18,
      opacity: 0.58,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  marks.frustumCulled = false;
  scene.add(marks);
  let timer = 0,
    index = 0,
    trail = 0,
    previous,
    lastS = 0;
  function spray(car, trueno, rain) {
    for (const side of [-1, 1]) {
      const particle = particles[index++ % particles.length];
      particle.life = rain ? 0.58 : 0.95;
      particle.sprite.position.copy(
        car.localToWorld(vec((trueno ? 0.76 : 0.81) * side, 0.23, trueno ? 1.43 : 1.58)),
      );
    }
  }
  function resize() {
    let ratio = innerWidth / innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, 1900 / innerWidth));
    renderer.setSize(innerWidth, innerHeight, false);
    cam.aspect = ratio;
    cam.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);
  render.select = select;
  return render;
  function render(p, view, battle, dt, intro = null, zoom = 1, rush = 0) {
    const still = reduceMotion.matches || intro != null || !dt;
    const motion = still ? 0 : rush;
    const response = inertia(p, dt, still);
    const fov = cam.aspect < 1 ? 76 + 3 * motion : 57 + [8, 6, 5][view] * motion;
    if (cam.zoom !== zoom || cam.fov !== fov) {
      cam.fov = fov;
      cam.zoom = zoom;
      cam.updateProjectionMatrix();
    }
    let { s, w, dir, slip } = p,
      r = at(s, p),
      a = r.a + dir + slip;
    player.position.set(...point(s, w, 0, p));
    // Pitch along the road before yawing the chassis into a slide.
    player.rotation.set(-Math.atan(r.slope), -r.a, 0, "YXZ");
    player.rotateY(-dir - slip);
    player.update(p.braking, p.yaw, slip, p.load, p, dt);
    player.visible = intro != null || view !== 2;
    if (opponent) opponent.visible = battle && Math.abs(p.op - s) < 200;
    if (opponent?.visible) {
      opponent.position.set(...point(p.op, p.ow, 0, p));
      opponent.update(
        p.rivalBraking,
        0,
        0,
        0,
        { s: p.op, v: p.ov, steer: p.rivalYaw },
        dt,
      );
      opponent.rotation.set(
        -at(p.op, p).slope,
        -at(p.op, p).a - p.rivalYaw,
        0,
        "YXZ",
      );
    }
    lamp.copy(player.position);
    heading.set(Math.sin(a), r.slope, -Math.cos(a));
    brakeGlow.value = p.braking ? 2.3 : 1;
    const station = p.uphill ? length - s : s;
    const light = Math.max(0, Math.cos(station * Math.PI / 32)) ** 10;
    sun.intensity = (p.rain ? 1.35 : 1.91) + (still ? 0 : light * 0.85);
    hemi.intensity = 1.36 + (still ? 0 : light * 0.48);
    for (const { group, base } of chunks) {
      group.visible = p.uphill
        ? base < station + 27 && base + 96 > station - 285
        : base < station + 285 && base + 96 > station - 27;
    }
    let h = [2.04, 3.2, 1.1][view] - [0.18, 0.16, 0.08][view] * motion,
      d =
        [p.ae86 ? 5.72 : 6.15, 8.62, -2.19][view] +
        (view === 2 ? 0 : p.v * 0.011 * (1 - 0.75 * motion)) +
        response.pull * (view === 2 ? 0.42 : 1);
    let follow = r.a + dir * 0.72 + slip * 0.2 + response.lag * 0.12;
    cam.position
      .copy(player.position)
      .add(vec(-Math.sin(follow) * d, h + r.slope * d + response.shake, Math.cos(follow) * d));
    let lead = cam.aspect < 0.8 ? 0.24 : 0.43;
    let target =
      r.a +
      (at(s + 16, p).a - r.a) * lead +
      dir * 0.72 +
      slip * (view === 2 ? 0.44 : 0.12) +
      response.lag * 0.09;
    cam.rotation.set(
      -p.load * 0.044 - r.slope - [0.112, 0.165, 0.04][view],
      -target,
      p.yaw * 0.022 + response.roll,
      "YXZ",
    );
    if (intro != null) {
      // Use the grid's local axes for both starting directions.
      const distance = Math.max(3.45, 3.6 / cam.aspect);
      cam.position.set(...point(distance, w - 2.9 + intro, 1.12 - intro * 0.32, p));
      cam.lookAt(...point(0.45, w, 0.44, p));
      target = r.a + Math.PI;
    }
    if (!reduceMotion.matches) {
      if (p.hit > 0.2)
        cam.position.y += Math.sin(p.hit * 180) * (p.hit - 0.2) * 0.31;
      if (p.bump > 0)
        cam.position.y += Math.sin((0.24 - p.bump) * 85) * p.bump * 0.18;
    }
    let vf = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom;
    const sky = scene.background;
    sky.repeat.set(
      Math.atan(vf * cam.aspect) * 0.628,
      Math.min(0.89, vf * 1.32),
    );
    sky.offset.set(
      0.63 + target / Math.PI - sky.repeat.x * 0.64,
      Math.max(0.005, 0.515 - sky.repeat.y * (0.5 - cam.rotation.x / (2 * vf))),
    );
    if (s < lastS) {
      rubber.fill(0);
      pos.needsUpdate = true;
      previous = null;
      particles.forEach((o) => (o.life = 0));
    }
    lastS = s;
    if (!p.rain && Math.abs(slip) > 0.115 && p.v > 8) {
      let tires = [-0.87, -0.65, 0.65, 0.87].map((x) =>
        player.localToWorld(
          vec(p.ae86 ? x * 0.89 : x, 0, p.ae86 ? 1.14 : 1.29),
        ),
      );
      for (let t of tires)
        t.y =
          r.y +
          0.042 +
          r.slope * ((t.z - r.z) * Math.cos(r.a) - (t.x - r.x) * Math.sin(r.a));
      if (previous) {
        let off = (trail++ % 320) * 36;
        for (let j of [0, 2])
          for (let t of [
            previous[j],
            previous[j + 1],
            tires[j],
            previous[j + 1],
            tires[j],
            tires[j + 1],
          ]) {
            t.toArray(rubber, off);
            off += 3;
          }
        pos.needsUpdate = true;
      }
      previous = tires;
    } else previous = null;
    timer += dt;
    if (rain) rain(dt, heading, p.v, !p.rain || reduceMotion.matches);
    if (timer > 0.028 && !reduceMotion.matches) {
      timer = 0;
      if (p.v > 10 && view !== 2 && (p.rain || Math.abs(slip) > 0.135))
        spray(player, p.ae86, p.rain);
      if (p.rain && opponent?.visible && p.ov > 10) spray(opponent, false, true);
    }
    for (let item of particles) {
      let obj = item.sprite;
      item.life -= dt * 1.23;
      obj.visible = item.life > 0 && (p.rain || view !== 2);
      if (obj.visible) {
        obj.position.y += dt * (p.rain ? 1.05 : 0.65);
        obj.scale.setScalar(0.55 + (1 - item.life) * 3.6);
        obj.material.opacity = item.life * (p.rain ? 0.78 : 0.52);
      }
    }
    sparks(p, cam, reduceMotion.matches);
    renderer.render(scene, cam);
    if (!still) blur(p.v * 3.6, cam, player);
  }
}
