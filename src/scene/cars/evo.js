import * as T from "three";
import { texture } from "../textures.js";

const { PI, abs } = Math;
function part(parent, geo, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
const basic = (color, opts) =>
  new T.MeshBasicMaterial({ color, side: T.DoubleSide, ...opts });
const phong = (color, specular = 0x263046, shininess = 45) =>
  new T.MeshPhongMaterial({ color, specular, shininess, side: T.DoubleSide });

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
    // The GLB faces +Z. Shade the sills, trunk lip and deck under the wing
    // without a dynamic shadow pass.
    const shade =
      finish === "paint"
        ? `
      shade = .58 + .42 * smoothstep(.1, .49, position.y);
      float deck = smoothstep(1.48, 1.85, -position.z) *
        (1. - smoothstep(2.04, 2.16, -position.z));
      shade *= 1. - deck * (.36 * (1. - smoothstep(.02, .08, abs(position.y - .994)))
        + .42 * (1. - smoothstep(.0, .09, abs(position.y - .668))));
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
    float strip=.42*exp(-100.*band*band)+.58*exp(-860.*band*band);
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

// Keep the axle in road coordinates while the suspension tilts the shell.
// The left and right wheel nodes have opposite local orientations in the GLB.
export function hubs(root, model) {
  return ["FL", "FR", "RL", "RR"].map((id) => {
    const wheel = model.getObjectByName("Wheel_" + id);
    const hub = new T.Group(), spin = new T.Group();
    wheel.getWorldPosition(hub.position);
    root.worldToLocal(hub.position);
    root.add(hub);
    hub.add(spin);
    spin.attach(wheel);
    // Steering moves the caliper, but only the disc spins with the rim.
    const caliper = wheel.children.find((child) => child.name.endsWith("caliper"));
    hub.attach(caliper);
    return { hub, spin, front: id.startsWith("F") };
  });
}

export function rollWheels(wheels, p, dt) {
  for (let { front, hub, spin } of wheels) {
    hub.rotation.y = front ? -p.steer * 0.29 : 0;
    if (!p.s) spin.rotation.x = 0;
    if (front || !p.handbrake)
      spin.rotation.x = (spin.rotation.x - (p.v * dt) / hub.position.y) % (2 * PI);
  }
}

// The red prisms and the separate light bar in the spoiler share one circuit.
// Use the original lens geometry so the reverse and amber sections stay dark.
function tailLights(brake) {
  const lens = phong(0x760318, 0x803138, 76);
  lens.onBeforeCompile = (shader) => {
    shader.uniforms.stopLamp = brake;
    shader.vertexShader =
      "varying vec2 lens;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlens=vec2(abs(position.x), position.y);",
      );
    shader.fragmentShader =
      "varying vec2 lens;uniform float stopLamp;\n" + shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        if (lens.y > 1.) {
          outgoingLight += vec3(1.9,.09,.025)*stopLamp;
        } else {
          vec2 bulb = (lens-vec2(.635,.86))*vec2(11.,24.);
          float core = exp(-dot(bulb,bulb));
          float ribs = .87+.07*cos(lens.x*374.)+.06*cos(lens.y*424.);
          vec3 tail = vec3(.36,.002,.004) + vec3(.76,.052,.012)*core;
          vec3 stop = vec3(1.75,.029,.009) + vec3(2.4,.56,.16)*core;
          outgoingLight += ribs*mix(tail,stop,stopLamp);
        }
        #include <opaque_fragment>`,
      );
  };
  lens.customProgramCacheKey = () => "cn9a-stop";
  return lens;
}

function lampCovers() {
  // All the clear lenses share one primitive. Light the fronts on the outer
  // glass, above the fluted inserts, leaving the indicators and rear clear.
  const cover = phong(0x9eafc8, 0xe7f4ff, 108);
  cover.transparent = cover.forceSinglePass = true;
  cover.opacity = 0.11;
  cover.depthWrite = false;
  cover.onBeforeCompile = (shader) => {
    shader.vertexShader = "varying vec3 housing;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nhousing=position;",
    );
    shader.fragmentShader = "varying vec3 housing;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      if (housing.z > 1.9 && abs(housing.x) < .66) {
        vec2 xy = vec2(abs(housing.x),housing.y);
        bool fogLamp = xy.y < .46;
        float d = fogLamp ? distance(xy,vec2(.49,.307))
          : min(distance(xy,vec2(.413,.545)),distance(xy,vec2(.553,.545)));
        float core = exp(-270.*d*d);
        diffuseColor.a += .73*core;
        vec3 tint = fogLamp ? vec3(1.,.72,.36) : vec3(.65,.83,1.);
        outgoingLight += tint*(.55+1.1*core);
      }
      #include <opaque_fragment>`,
    );
  };
  cover.customProgramCacheKey = () => "cn9a-headlamp";
  return cover;
}

function paintCar(model, rival, sky, weather, brake) {
  const color = rival ? 0x2155c8 : 0xe9efff, gloss = rival ? 0.41 : 0.39;
  const paint = enamel(color, sky, gloss, "paint", weather);
  // The deck shadow belongs on the body, not on the wing or hinged hood.
  const panel = enamel(color, sky, gloss, "panel", weather);
  const rubber = phong(0x141623, 0x151a21, 14);
  const dark = phong(0x0a0e18, 0x121423);
  const amber = phong(0xed7815, 0xffba5e, 66);
  amber.emissive.set(0x572401);
  const transfer = phong(rival ? 0xd4e3ff : 0x26354c);
  const finishes = {
    "EPDM • rubber trimming": dark,
    "Shadow • panel gaps": dark,
    "Satin anthracite": phong(0x2a3140),
    "Machine finish": phong(0x8891a5, 0xccdbf1),
    "Aluminium • fins": phong(0x979fb4, 0xc6d4eb),
    "Garnet • reflector": phong(0x6e0314, 0x8c4752),
    "Ruby • stop lamp": tailLights(brake),
    "Reflector • bright chrome": enamel(0xb8c4d5, sky, 0.64),
    "Turn signal • amber": amber,
    "Ralliart vermilion": phong(0xe41522, 0xff8a72),
    "Smoke transfer • L": transfer,
    "Smoke transfer • R": transfer,
    "Clear polycarbonate": lampCovers(),
    "Wheel • ceramic white": phong(0x996333, 0xffcf8c, 42),
    "Wheel • inner barrel": phong(0x4b3626, 0xc2996d),
    "Brake • aluminium casting": phong(0xc42522),
    "Tyre • carbon black rubber": rubber,
    "Tyre • road contact": rubber,
  };
  model.traverse((o) => {
    if (!o.isMesh) return;
    const source = o.material;
    const name = source.name.replace(/\s+/g, " ");
    if (name.startsWith("A69")) {
      o.material = ["Hood", "Rear_Wing"].includes(o.parent.name) ? panel : paint;
    } else if (o.parent.name === "Glazing") {
      // Retain the different tints and transmission of each pane under the night reflections.
      const glass = enamel(source.color, sky, 0.58, "glass", weather);
      glass.transparent = glass.forceSinglePass = true;
      glass.depthWrite = false;
      glass.opacity = source.opacity;
      o.material = glass;
    } else {
      // Keep the original PBR finishes, including the upholstery maps and instrument lighting.
      o.material = finishes[name] ?? source;
    }
  });
}

function plates(body, rival) {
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
  const material = basic(0xffffff, { map: plate });
  const size = new T.PlaneGeometry(0.333, 0.165);
  part(body, size, material, 0, 0.777, 2.082);
  part(body, size, material, 0, 0.36, -2.214).rotation.y = PI;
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
  ground(shade, 0, 0, 2.24, 4.82, 0x02040d).opacity = 0.97;
  ground(halo, 0, 0, 3.85, 6.9, 0x00020c);
  function bloom(x, y, z, w, h, color, opacity = 1) {
    const lamp = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color,
        opacity,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    lamp.position.set(x, y, z);
    lamp.scale.set(w, h, 1);
    body.add(lamp);
    return lamp;
  }
  // Keep the narrow stop bar parallel to the wing so it stays lit from the side.
  const center = part(
    body,
    new T.PlaneGeometry(0.66, 0.12),
    new T.MeshBasicMaterial({
      map: halo,
      color: 0xff150b,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    0, 1.032, 2.06,
  );
  for (let d of [-1, 1]) {
    bloom(d * 0.51, 0.546, -2.13, 0.97, 0.46, 0xb1d9ff, 0.67);
    bloom(d * 0.49, 0.307, -2.2, 0.56, 0.44, 0xffe7ad, 0.48);
    flares.push({
      d,
      lamp: bloom(d * 0.63, 0.857, 2.088, 1.19, 0.67, 0xff0814),
      trail: bloom(d * 0.63, 0.857, 2.122, 1.12, 0.104, 0xff0814),
      pool: ground(halo, 0.63 * d, 2.74, 1.38, 5, 0xff0a18, true),
    });
  }
  return (brake, slip) => {
    center.visible = !!brake;
    for (let { d, lamp, trail, pool } of flares) {
      lamp.material.opacity = brake ? 1.28 : 0.43;
      trail.scale.set(1.12 + 2.44 * abs(slip), 0.104, 1);
      trail.position.x = d * 0.63 + 0.54 * slip;
      trail.material.opacity = brake ? 1.04 : 0.46;
      pool.opacity = brake ? 1.07 : 0.45;
    }
  };
}

export function evolution(model, rival, halo, sky, weather) {
  // Share geometry between cars, with independent poses, paint and brake lights.
  const root = new T.Group(), body = new T.Group(), car = model.clone();
  root.name = rival ? "Evolution IV • rival" : "Evolution IV • CN9A";
  root.add(body);
  car.rotation.y = PI;
  body.add(car);
  const stopLamp = { value: 0 };
  paintCar(car, rival, sky, weather, stopLamp);
  const wheels = hubs(root, car);
  plates(body, rival);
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
