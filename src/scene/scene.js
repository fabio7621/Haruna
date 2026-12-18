import { trueno } from "./cars/trueno.js";
import * as T from "three";
import { rainfall, mountainMist } from "./effects/rain.js";
import { guardrail, railMaterials } from "./track/guardrail.js";
import { wetRoad, roadShader, roadSurface } from "./track/wet-road.js";
import { createSpray } from "./effects/spray.js";
import { createSparks } from "./effects/sparks.js";
import { cameraMotion } from "./effects/speed.js";
import { edgeBlur } from "./effects/blur.js";
import { at, clamp, point, trackFor } from "../game/model.js";
import { createIroha } from "./track/iroha.js";
import { evolution } from "./cars/evo.js";
import { texture, glowTex } from "./textures.js";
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
  seed = 8123;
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
  const road = wetRoad(renderer, scene, matchMedia("(pointer: coarse)").matches);
  const spray = createSpray(scene);
  let evo, opponent, player, ae86, rain;
  const wet = { value: 0 }, brakeGlow = { value: 1 };
  const gates = [];
  const clouds = texture(1536, 512, (c, w, h) => {
    if (bg.image.naturalWidth) c.drawImage(bg.image, 0, 0, w, h);
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#07122ce8");
    sky.addColorStop(0.42, "#233c5bd4");
    sky.addColorStop(0.5, "#4e6d8bcf");
    sky.addColorStop(0.58, "#354f70c5");
    sky.addColorStop(1, "#132644");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
  });
  clouds.wrapS = T.RepeatWrapping;
  const finish = { clouds: { value: clouds }, wet, water: road.uniforms.water };
  // Build only the cars participating in this race. Reuse them when restarting.
  function select(models, course) {
    const track = trackFor(course);
    if (track !== active) changeMountain(track);
    wet.value = course.rain ? 1 : 0;
    // Keep the first ten metres clear for close battles.
    scene.fog.color.set(course.rain ? 0x395375 : 0x243d6a);
    scene.fog.density = course.rain ? 0.0142 : 0.0078;
    scene.background = course.rain ? clouds : bg;
    if (course.rain && !rain) rain = rainfall(scene);
    gates.forEach((gate, i) => {
      const r = at(track.ends[i], course);
      gate.position.set(r.x, r.y, r.z);
      gate.rotation.set(-r.slope, -r.a, 0, "YXZ");
    });
    lastS = Infinity;
    if (course.ae86 && !ae86) {
      ae86 = trueno(models.player, halo, bg);
      scene.add(ae86);
    }
    if (!course.ae86 && !evo) {
      evo = evolution(models.player, false, halo, bg, finish);
      scene.add(evo);
    }
    if (models.rival && !opponent) {
      opponent = evolution(models.rival, true, halo, bg, finish);
      scene.add(opponent);
    }
    if (player) player.visible = false;
    player = course.ae86 ? ae86 : evo;
  }
  let lamp = vec(),
    heading = vec();
  const horizon = { value: bg }, skyUv = { value: new T.Vector4() };
  function material(map, cut = false, effect = "", declarations = "") {
    const m = new T.MeshBasicMaterial({
      map,
      side: T.DoubleSide,
      vertexColors: true,
      alphaTest: cut ? 0.36 : 0,
    });
    m.customProgramCacheKey = () => declarations + effect;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, road.uniforms);
      shader.uniforms.wet = wet;
      shader.uniforms.brakeGlow = brakeGlow;
      shader.uniforms.lamp = { value: lamp };
      shader.uniforms.forwardDir = { value: heading };
      shader.uniforms.horizon = horizon;
      shader.uniforms.skyUv = skyUv;
      shader.vertexShader =
        "varying vec3 world;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nworld=position;",
        );
      shader.fragmentShader =
        `uniform float wet,brakeGlow,weatherTime;
         uniform vec3 lamp,forwardDir;
         uniform sampler2D water,horizon;
         uniform vec4 skyUv;
         varying vec3 world;
         ${declarations}
        ` +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 vec3 rel=world-lamp;
 float dist=dot(rel.xz,forwardDir.xz);
 float side=abs(dot(rel,vec3(-forwardDir.z,0.,forwardDir.x)));
 float spread=1.65+max(0.,dist)*.236;
 float beam=smoothstep(0.1,3.,dist)*(1.-smoothstep(9.,77.-wet*18.,dist))*(1.-smoothstep(.18,1.45,side/spread))*(1.-smoothstep(0.,5.,rel.y+dist*forwardDir.y));
 diffuseColor.rgb*=1.+beam*vec3(5.1,4.6,3.68);
 ${effect}
 `,
        ).replace(
          "#include <fog_fragment>",
          `#include <fog_fragment>
           // Match the actual mountain panorama at the far bank. The road
           // mirror stops at 106 m, so only the main camera needs this blend.
           if (vFogDepth > 115.) {
             vec2 uvSky = gl_FragCoord.xy * skyUv.xy + skyUv.zw;
             vec3 valley = linearToOutputTexel(texture2D(horizon, uvSky)).rgb;
             gl_FragColor.rgb = mix(gl_FragColor.rgb, valley, smoothstep(115., 225., vFogDepth));
           }`,
        );
    };
    return m;
  }
  const asphalt = pavement();
  const mats = [
    material(asphalt, false, roadSurface, roadShader),
    material(null),
    material(cedar(), true, mountainMist),
    material(pavement(true), false, `
      float height = vMapUv.x;
      float run = texture2D(water,vMapUv.yx*vec2(.83,.28)).r;
      float moss = 1.-smoothstep(.04,.26,height-.2*run);
      diffuseColor.rgb *= mix(vec3(1.),vec3(.42,.54,.4),moss);
      diffuseColor.rgb *= 1.-wet*(.12+.43*smoothstep(.4,.72,run));
      diffuseColor.rgb += vec3(.05,.08,.12)*wet*beam*run*run;
    ` + mountainMist),
    new T.MeshBasicMaterial({
      map: halo,
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      forceSinglePass: true,
      side: T.DoubleSide,
    }),
    material(asphalt, false, mountainMist),
    ...railMaterials(material),
  ];
  // Fade additive lights into the mist. Adding the fog colour itself would
  // turn distant amber lamps into bright blue spots.
  mats[4].onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <fog_fragment>",
      "gl_FragColor.a *= exp(-.64*fogDensity*fogDensity*vFogDepth*vFogDepth);",
    );
  };
  const fixtures = mats.push(material(null)) - 1;
  const paint = mats.push(material(null, false, `
    float wear = texture2D(water,world.xz*.34).g;
    diffuseColor.rgb *= (.61+.54*wear)/(1.+beam*2.55);
    diffuseColor.rgb += vec3(.1,.15,.21)*wet*wear*wear;
  `)) - 1;
  // Each mountain shares the road materials and gate meshes. Only keep the
  // strips around the camera resident, including when previewing a course.
  const chunks = [], scenerySeed = seed;
  let active, downhill, iroha, autumn;
  function release(chunk) {
    if (!chunk.group) return;
    scene.remove(chunk.group);
    for (const mesh of chunk.group.children) mesh.geometry.dispose();
    chunk.group = null;
  }
  function changeMountain(track) {
    for (const chunk of chunks) release(chunk);
    chunks.length = 0;
    active = track;
    downhill = { track: track.id };
    iroha = track.id === "iroha";
    if (iroha) autumn ??= createIroha(track, mats, material, paint, fixtures);
    // Keep the original deterministic tree layout even if the first visit is
    // an uphill preview. The two run-outs are generated in their original order.
    seed = scenerySeed;
    const bases = [];
    for (let base = -24; base < track.length + 110; base += 96) bases.push(base);
    bases.push(-120);
    for (const base of bases) {
      const trees = [];
      if (!iroha) {
        for (let s = base; s < base + 96; s += 4) {
          for (const m of [-1, 1]) {
            const treeH = 10 + random() * 14;
            const ww = treeH * (.25 + random() * .16);
            const yy = m === -1 ? 1 : Math.min(-7, -7 - 11 * Math.cos(s * .014) - 5 * random());
            const w = m * Math.max(6.45 + ww, 9 + random() * 6);
            const center = point(s + random() * 2, w, yy, downhill);
            trees.push({ treeH, ww, center, theta: random() * Math.PI });
          }
        }
      }
      chunks.push({ base, trees, group: null });
    }
  }
  function buildChunk({ base, trees }) {
    const pos = (s, w, h) => point(s, w, h, downhill);
    let treeIndex = 0;
    let arrays = mats.map(() => ({ p: [], uv: [], col: [], idx: [] }));
    const col = new T.Color();
    function quad(mi, a, b, c, d, color, uv = [0, 0, 1, 1], brightness = 1) {
      const data = arrays[mi],
        i = data.p.length / 3,
        [u, v, U, V] = uv;
      data.p.push(...a, ...b, ...c, ...d);
      data.uv.push(u, v, U, v, U, V, u, V);
      data.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
      col.set(color);
      for (let j = 0; j < 4; j++) {
        const level = Array.isArray(brightness) ? brightness[j >> 1] : brightness;
        data.col.push(col.r * level, col.g * level, col.b * level);
      }
    }
    const end = Math.min(base + 96, active.length + 198);
    for (let s = base; s < end; s += 2) {
      let { k } = at(s, downhill),
        left = -1,
        right = 1;
      const intensity = [s, s + 2].map(d =>
        .75 + Math.max(0, Math.cos(d * Math.PI / 32)) ** 10 * 1.65,
      );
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
          pos(start, a, h),
          pos(start, b, y),
          pos(end, b, y),
          pos(end, a, h),
          c,
          [0, start / t, 1, end / t],
          br,
        );
      }
      function face(s, w, y, width, h, c, mi = 1) {
        quad(
          mi,
          pos(s, w - width / 2, y - h / 2),
          pos(s, w + width / 2, y - h / 2),
          pos(s, w + width / 2, y + h / 2),
          pos(s, w - width / 2, y + h / 2),
          c,
        );
      }
      // On a sloping hairpin the corners of a 12 m quad aren't coplanar.
      // Split on the centreline so its paint never clips through the road.
      for (const x of [-6, 0])
        quad(0, pos(s, x), pos(s, x + 6), pos(s + 2, x + 6), pos(s + 2, x),
          0x414f72, [.5 + x / 12, s / 12, 1 + x / 12, (s + 2) / 12], intensity);
      if (s % 32 === 0)
        strip(-5.53, 5.53, 0.007, 0.007, 0x28334c, 1, 1, s, s + 0.055);
      const bridge = iroha && autumn.segment(s, pos, strip, face, quad);
      if (!iroha) strip(-0.083, 0.083, 0.01, 0.01, 0xf09932, paint);
      for (let side of [left, right]) {
        let m = side;
        strip(m * 5.08, m * 5.23, 0.013, 0.013, 0xbdc9db, paint);
        strip(m * 5.58, m * 6.27, 0.04, 0.04, 0x525e78, 5, 6);
        if (s % 8 === 0) {
          strip(m * 5.26, m * 5.55, 0.014, 0.014, 0x141d2c, 1, 1, s, s + 0.75);
          for (let i = 0; i < 6; i++) {
            const bar = s + 0.12 * i;
            strip(m * 5.26, m * 5.55, 0.019, 0.019, 0x67768c, 1, 1, bar, bar + 0.041);
          }
        }
        strip(m * 5.58, m * 5.58, 0, 0.065, 0x29324b);
        if (!bridge) guardrail(s, m, k, strip, face, quad, intensity, pos);
        if (iroha) {
          autumn.verge(s, m, k, bridge, pos, strip, face, quad, intensity);
          continue;
        }
        if (m === -1) {
          let high = 3.25 + Math.sin(s * 0.015) * 1.38;
          const next = 3.25 + Math.sin((s + 2) * 0.015) * 1.38;
          quad(
            3,
            pos(s, -6.4, 0),
            pos(s, -8.1, high),
            pos(s + 2, -8.1, next),
            pos(s + 2, -6.4, 0),
            0x364968,
            [0, s / 5, 1, (s + 2) / 5],
            intensity,
          );
          quad(5, pos(s, -8.02, high - .08), pos(s, -8.04, high + .04),
            pos(s + 2, -8.04, next + .04), pos(s + 2, -8.02, next - .08),
            0x465773, [0, s / 3, .04, (s + 2) / 3], intensity);
          quad(5, pos(s, -8.04, high + .04), pos(s, -21, 9),
            pos(s + 2, -21, 9), pos(s + 2, -8.04, next + .04),
            0x0b182d, [0, s / 8, 1, (s + 2) / 8], intensity);
        } else strip(6.23, 14, 0.02, -7, 0x0b192e, 5, 6);
        if (s % 4 === 0) {
          const { treeH, ww, center, theta } = trees[treeIndex++];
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
        if (Math.abs(k) > 0.012 && s % 6 === 0)
          strip(m * 4.52, m * 5.06, 0.017, 0.017, 0xd98442, paint, 1, s, s + 2);
      }
      if (s % 64 === 0) {
        face(s, -6.1, 4, 0.164, 8, 0x566789, fixtures);
        strip(-6.1, -6.1, 0, 8, 0x475272, fixtures, 1, s, s + 0.16);
        face(s, -4.8, 7.48, 2.7, 0.083, 0x8092a8, fixtures);
        face(s, -3.61, 7.51, 1.02, 0.15, 0x465472, fixtures);
        face(s, -3.61, 7.4, 0.9, 0.12, 0xfff5d2, fixtures);
        strip(-4.06, -3.16, 7.34, 7.34, 0xffefcf, fixtures, 1, s - .18, s + .18, 1);
        face(s - 0.13, -3.61, 7.37, 5.6, 5.6, 0xffbf79, 4);
        face(s, -3.61, 6.08, 5.2, 8.4, 0x805838, 4);
      }
      if (!iroha) for (let j of [0, 0.36]) {
        let sag = (n) =>
          7.93 - j - 0.96 * Math.abs(Math.sin((Math.PI * n) / 64));
        quad(
          1,
          pos(s, -6.09, sag(s)),
          pos(s, -6.09, sag(s) + 0.035),
          pos(s + 2, -6.09, sag(s + 2) + 0.035),
          pos(s + 2, -6.09, sag(s + 2)),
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
      const mesh = new T.Mesh(g, mats[i]);
      // Only elevated scenery is visible from the reflected camera.
      if (i === 2 || i === 3 || i === 4 || (i >= 6 && i !== paint)) mesh.layers.enable(1);
      group.add(mesh);
    });
    scene.add(group);
    return group;
  }
  for (const i of trackFor().ends.keys()) {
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
  function tyreSmoke(car, trueno) {
    for (const side of [-1, 1]) {
      const particle = particles[index++ % particles.length];
      particle.life = 0.95;
      particle.sprite.position.copy(
        car.localToWorld(vec((trueno ? 0.76 : 0.735) * side, 0.23, trueno ? 1.43 : 1.56)),
      );
    }
  }
  function resize() {
    let ratio = innerWidth / innerHeight;
    renderer.setDrawingBufferSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.75, 1900 / innerWidth));
    cam.aspect = ratio;
    cam.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);
  render.select = select;
  // Copy in the same frame, before WebGL discards its back buffer. The race
  // draws its own final frame immediately afterwards in the player's view.
  render.photo = (p, battle) => {
    const frame = document.createElement("canvas");
    frame.width = 1280;
    frame.height = 720;
    try {
      renderer.setDrawingBufferSize(frame.width, frame.height, 1);
      cam.aspect = frame.width / frame.height;
      cam.updateProjectionMatrix();
      render(p, 0, battle, 0, null, 1, 0, true);
      if (renderer.getContext().isContextLost()) throw new Error("WebGL context lost");
      frame.getContext("2d").drawImage(canvas, 0, 0);
      return frame;
    } finally {
      resize();
    }
  };
  return render;
  function render(p, view, battle, dt, intro = null, zoom = 1, rush = 0, photo = false) {
    const still = reduceMotion.matches || intro != null || !dt;
    const motion = still ? 0 : rush;
    const response = inertia(p, dt, still);
    const fov = photo ? 54 : cam.aspect < 1 ? 76 + 3 * motion : 57 + [8, 6, 5][view] * motion;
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
        p.rivalSlip,
        0,
        { s: p.op, v: p.ov, steer: p.rivalYaw - p.rivalSlip },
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
    const station = p.uphill ? active.length - s : s;
    const light = Math.max(0, Math.cos(station * Math.PI / 32)) ** 10;
    sun.intensity = (p.rain ? 1.35 : 1.91) + (still ? 0 : light * 0.85);
    hemi.intensity = 1.36 + (still ? 0 : light * 0.48);
    for (const chunk of chunks) {
      const { base } = chunk;
      const visible = p.uphill
        ? base < station + 27 && base + 96 > station - 285
        : base < station + 285 && base + 96 > station - 27;
      if (visible) chunk.group ??= buildChunk(chunk);
      else release(chunk);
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
    if (photo) {
      // Look across the car from the open side of the road, with room for
      // the gantry. Use the actual position even if the timer ran out early.
      const nearGate = active.length - s < 12;
      const behind = battle && s > p.op && s - p.op < 12;
      const side = behind ? Math.sign(p.ow - w) || 1 : Math.sign(w) || 1;
      const eye = clamp(w * 0.55 - side * 3.45, -4.8, 4.8);
      const focus = nearGate ? w * 0.15 : w * 0.8;
      const distance = nearGate ? (behind ? 10 : 9.35) : 7.4;
      cam.position.set(...point(s - distance, eye, behind ? 2.45 : 1.85, p));
      cam.lookAt(...point(s, focus, nearGate ? 2.64 : 1.1, p));
      target = r.a + Math.atan2(focus - eye, distance);
    } else if (!reduceMotion.matches) {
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
    horizon.value = sky;
    skyUv.value.set(sky.repeat.x / canvas.width, sky.repeat.y / canvas.height,
      sky.offset.x, sky.offset.y);
    const reset = s < lastS;
    if (reset) {
      rubber.fill(0);
      pos.needsUpdate = true;
      previous = null;
      particles.forEach((o) => (o.life = 0));
    }
    lastS = s;
    if (!p.rain && Math.abs(slip) > 0.115 && p.v > 8) {
      const axle = p.ae86 ? 0.76 * 0.89 : 0.735;
      const half = p.ae86 ? 0.11 * 0.89 : 0.1;
      const tires = [-axle - half, -axle + half, axle - half, axle + half].map((x) =>
        player.localToWorld(vec(x, 0, p.ae86 ? 1.14 : 1.255)),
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
    const hideRain = !p.rain || reduceMotion.matches;
    if (rain) rain(dt, lamp, heading, p.v, hideRain);
    spray(p, player, opponent, dt, reset, hideRain);
    if (timer > 0.028 && !reduceMotion.matches) {
      timer = 0;
      if (!p.rain && p.v > 10 && view !== 2 && Math.abs(slip) > 0.135)
        tyreSmoke(player, p.ae86);
    }
    for (let item of particles) {
      let obj = item.sprite;
      item.life -= dt * 1.23;
      obj.visible = item.life > 0 && view !== 2 && !reduceMotion.matches;
      if (obj.visible) {
        obj.position.y += dt * 0.65;
        obj.scale.setScalar(0.55 + (1 - item.life) * 3.6);
        obj.material.opacity = item.life * 0.52;
      }
    }
    sparks(p, cam, reduceMotion.matches);
    if (p.rain) road.reflect(cam, r, player, opponent, p, station, reduceMotion.matches ? 0 : dt);
    renderer.render(scene, cam);
    if (!still) blur(p.v * 3.6, cam, player);
  }
}
