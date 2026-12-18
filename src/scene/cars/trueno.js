import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { texture } from "../textures.js";
import { enamel, phong } from "./enamel.js";
import { mountWheel, rollWheels } from "./wheels.js";

// The v4 export faces -X and its bumper midpoint is 67.5 mm behind the axles'
// midpoint. Keep the shell centered on the existing collision box at z = -.075.
const offset = -0.075 - 0.0675;

// Bake fixed parts into their assembly's coordinates, retaining every triangle.
// Keep each window separate for back-to-front sorting through the cabin.
function batchSection(section) {
  const batches = new Map(), panes = [];
  const inverse = section.matrixWorld.clone().invert();
  const local = new T.Matrix4(), identity = new T.Matrix4();
  section.traverse((part) => {
    if (!part.isMesh) return;
    const { material, geometry } = part;
    if (material.transparent && material.name !== "Lamp acrylic") {
      panes.push(part);
      return;
    }
    local.multiplyMatrices(inverse, part.matrixWorld);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(local.equals(identity)
      ? geometry : geometry.clone().applyMatrix4(local));
  });
  for (const pane of panes) section.attach(pane);
  section.clear();
  if (panes.length) section.add(...panes);
  for (const [material, parts] of batches) {
    const mesh = new T.Mesh(parts.length === 1 ? parts[0] : mergeGeometries(parts), material);
    mesh.name = material.name;
    section.add(mesh);
  }
}

function stopLens(source, brake) {
  const lens = source.clone();
  lens.onBeforeCompile = (shader) => {
    shader.uniforms.stopLamp = brake;
    shader.vertexShader =
      "varying vec2 lens;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlens=vec2(abs(position.z),position.y);",
      );
    shader.fragmentShader =
      "varying vec2 lens;uniform float stopLamp;\n" + shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        vec2 bulb = vec2(abs(lens.x-.474)-.114, lens.y-.701)*vec2(18.,27.);
        float core = exp(-dot(bulb,bulb));
        vec3 tail = vec3(.34,.002,.006) + vec3(.72,.045,.017)*core;
        vec3 stop = vec3(1.58,.024,.013) + vec3(2.32,.45,.19)*core;
        outgoingLight += mix(tail, stop, stopLamp);
        #include <opaque_fragment>`,
      );
  };
  lens.customProgramCacheKey = () => "trueno-stop";
  return lens;
}

function paintCar(model, sky, weather, brake) {
  const finishes = {
    "038 / Super White": enamel(0xe6edff, sky, 0.41, "panel", weather),
    "Duo tone / Onyx": enamel(0x101521, sky, 0.25, "panel", weather),
    "Graphite / polyurethane": phong(0x202634, 0x293247, 30),
    "W / Graphite · sand cast": phong(0x76583d, 0xe8be93, 43),
    "W / Gunmetal lip": phong(0x5b493c, 0xe5c195),
    "W / Rolled rim edge": phong(0x917556, 0xffdfad),
    "Silver mirror": enamel(0x566581, sky, 0.82),
  };
  const lenses = new Map();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const source = o.material, name = source.name.replace(/\s+/g, " ");
    // The badges and side markers share red materials with the brake lights.
    if (o.name.startsWith("Tail_lens") &&
        ["Garnet lens", "Garnet shade", "Ruby fresnel"].includes(name)) {
      if (!lenses.has(source)) lenses.set(source, stopLens(source, brake));
      o.material = lenses.get(source);
    } else if (o.name.startsWith("Parabolic_cup") || o.name.startsWith("Refractor_")) {
      if (!lenses.has(source)) {
        const lit = source.clone();
        lit.emissive.set(name === "Fluted glass" ? 0xabc8ea : 0xe4f4ff);
        lenses.set(source, lit);
      }
      o.material = lenses.get(source);
    } else if (name === "4A / Engine room · 038") {
      // The white strut towers are exposed inside the wheel wells. Shade
      // their lower halves while keeping the paint visible under the hood.
      source.onBeforeCompile = (shader) => {
        shader.vertexShader = "varying float height;\n" + shader.vertexShader.replace(
          "#include <begin_vertex>", "#include <begin_vertex>\nheight = position.y;",
        );
        shader.fragmentShader = "varying float height;\n" + shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          "outgoingLight *= mix(.009,1.,smoothstep(.64,.75,height));\n#include <opaque_fragment>",
        );
      };
    } else if (source.transparent) {
      if (name !== "Lamp acrylic") {
        o.material = enamel(source.color, sky, 0.6, "glass", weather);
        o.material.name = source.name;
        o.material.opacity = source.opacity;
        o.material.transparent = true;
      }
      o.material.depthWrite = false;
      o.material.forceSinglePass = true;
    } else if (finishes[name]) {
      o.material = finishes[name];
      o.material.name = source.name;
    }
  });
}

export function prepareTrueno(root, model, sky, weather, brake) {
  model.rotation.y = -Math.PI / 2;
  model.position.z = offset;
  paintCar(model, sky, weather, brake);
  const assembly = model.getObjectByName("AE86_•_ASSEMBLY");
  const axles = assembly.getObjectByName("05_|_Wheels");
  const wheels = [...axles.children].map((wheel) =>
    mountWheel(root, wheel, wheel.name.endsWith("Front"),
      (part) => /Brake_caliper|Hub_carrier/.test(part.name)),
  );
  // Keep the hinge independent of the fixed bodywork.
  assembly.attach(assembly.getObjectByName("HOOD_•_rotate_Y__0–55°"));
  assembly.updateWorldMatrix(true, true);
  for (const section of assembly.children) {
    if (section !== axles) batchSection(section);
  }
  return wheels;
}

export function trueno(model, halo, sky, weather) {
  const root = new T.Group(), body = new T.Group();
  root.add(body);
  body.add(model);
  const braking = { value: 0 };
  const wheels = prepareTrueno(root, model, sky, weather, braking);

  function decal(w, h, z, x, y, map, color, additive = false) {
    const mat = new T.MeshBasicMaterial({
      map,
      color,
      transparent: true,
      depthWrite: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    });
    const plane = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    plane.position.set(x, y, z);
    plane.rotation.x = -Math.PI / 2;
    root.add(plane);
    return mat;
  }
  const shadow = texture(128, 256, (c) => {
    c.filter = "blur(6px)";
    c.fillStyle = "#fff";
    c.fillRect(11, 16, 106, 224);
  });
  decal(2.18, 4.78, -0.075, 0, 0.023, shadow, 0x040717).opacity = 0.95;
  decal(3.5, 6.1, -0.075, 0, 0.028, halo, 0x02030b);
  const lights = [];
  for (const sign of [-1, 1]) {
    function bloom(x, y, z, w, h, color, opacity = 1) {
      const lamp = new T.Sprite(
        new T.SpriteMaterial({
          map: halo,
          color,
          opacity,
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      lamp.position.set(sign * x, y, z + offset);
      lamp.scale.set(w, h, 1);
      if (z < 0) lamp.rotation.y = Math.PI;
      // Pull the billboard towards the lens along the view ray so it doesn't
      // slice through the bumper. Fade it out at grazing angles.
      lamp.material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          "mvPosition.xy += rotatedPosition;",
          `
          float facing = dot(modelViewMatrix[2].xyz, normalize(-mvPosition.xyz));
          mvPosition.xy += rotatedPosition * smoothstep(.04,.68,facing);
          mvPosition.xyz *= max(.2, 1. + .4 / mvPosition.z);
          `,
        );
      };
      body.add(lamp);
      return lamp;
    }
    bloom(0.521, 0.736, -1.99, 0.96, 0.56, 0xc6e4ff, 0.48);
    bloom(0.456, 0.264, -2.049, 0.61, 0.39, 0xffc43e, 0.44);
    lights.push({
      sign,
      glow: bloom(0.47, 0.682, 2.147, 1.2, 0.65, 0xff0819),
      streak: bloom(0.47, 0.712, 2.153, 1.34, 0.096, 0xff0819),
      pool: decal(1.18, 4.4, 2.55, sign * 0.47, 0.037, halo, 0xff0a1f, true),
    });
  }
  root.update = (brake, yaw, slip, load, p, dt) => {
    body.rotation.z = 0.048 * yaw;
    body.rotation.x = -load * 0.087;
    rollWheels(wheels, p, dt);
    braking.value = brake ? 1 : 0;
    for (const { sign, glow, streak, pool } of lights) {
      glow.material.opacity = brake ? 1.08 : 0.38;
      pool.opacity = brake ? 1.05 : 0.35;
      streak.material.opacity = brake ? 0.98 : 0.31;
      streak.scale.x = 1.27 + 2.4 * Math.abs(slip);
      streak.position.x = sign * 0.47 + slip * 0.54;
    }
  };
  return root;
}
