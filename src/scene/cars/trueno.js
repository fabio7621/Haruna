import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { texture } from "../textures.js";

// Parse the embedded bytes only once. No file fetch or external decoder is needed.
let asset;
export function loadTrueno() {
  if (!asset) {
    const raw = atob(document.getElementById("pre10").textContent.trim());
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
    asset = new GLTFLoader()
      .parseAsync(bytes.buffer, "")
      .then((gltf) => gltf.scene);
  }
  return asset;
}

export function trueno(model, halo, sky) {
  const root = new T.Group(),
    body = new T.Group();
  root.add(body);
  model.rotation.y = Math.PI / 2;
  body.add(model);
  const wheels = mountWheels(root, model);
  for (let side of ["L", "R"])
    model.getObjectByName("PopUp_Pivot_" + side).rotation.z = 0;
  const materials = new Map(),
    braking = { value: 0 };
  function finish(source) {
    let name = source.name;
    let mat = new T.MeshPhongMaterial({
      name,
      color: source.color,
      specular: 0x252b37,
      shininess: 28,
      side: source.side,
    });
    if (
      name === "Paint_White" ||
      name === "Paint_Black" ||
      name === "Glass_Dark"
    ) {
      const glass = name === "Glass_Dark",
        white = name === "Paint_White";
      mat.color.set(glass ? 0x0c1731 : white ? 0xe6edff : 0x161c2a);
      mat.shininess = glass ? 84 : 49;
      mat.specular.set(white ? 0x516b9c : 0x374d77);
      // Use the same night panorama as the course for moonlit body reflections.
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.nightMap = { value: sky };
        shader.uniforms.coat = { value: glass ? 0.63 : white ? 0.14 : 0.23 };
        shader.fragmentShader =
          "uniform sampler2D nightMap;uniform float coat;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `
          vec3 R=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float fresnel=pow(1.0-clamp(dot(normalize(vViewPosition),normal),0.0,1.0),2.0);
          vec2 uvSky=vec2(0.58+atan(R.x,R.z)*0.3183, clamp(.48+.36*R.y,.12,.98));
          vec3 reflection=texture2D(nightMap,uvSky).rgb;
          outgoingLight+=coat*(reflection*(.8+fresnel)+vec3(.16,.26,.46)*fresnel);
          #include <opaque_fragment>`,
          );
      };
      mat.customProgramCacheKey = () => "haruna-coat";
    }
    if (name === "RX • prism 0") {
      // Only the red prisms get running and stop illumination. Amber and reverse lenses are separate.
      mat.color.set(0x930719);
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.stopLamp = braking;
        shader.vertexShader =
          "varying vec2 lens;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nlens=abs(position.zy)*2.3;",
          );
        shader.fragmentShader =
          "varying vec2 lens;uniform float stopLamp;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `
        float core=exp(-1200.0*(lens.y-.761)*(lens.y-.761))+.6*exp(-510.0*(lens.x-.35)*(lens.x-.35));
        float ribs=.86+.07*cos(lens.x*420.)+.07*cos(lens.y*490.);
        vec3 tail=vec3(.45,.003,.009)+vec3(.72,.041,.019)*core;
        vec3 stop=vec3(2.4,.042,.021)+vec3(2.5,.48,.21)*core;
        outgoingLight+=ribs*mix(tail,stop,stopLamp);
        #include <opaque_fragment>`,
          );
      };
      mat.customProgramCacheKey = () => "trueno-lens";
    }
    if (name.includes("prismatic glass")) mat.emissive.set(0xd4ebff);
    if (name === "RX • prism 2") mat.color.set(0xa9b5cd);
    if (name.startsWith("Tire_")) mat.color.set(0x161828);
    if (name === "Wheel_Silver") {
      mat.color.set(0xa78a69);
      mat.specular.set(0xf3c795);
    }
    if (name === "Wheel_Lip" || name === "UB_TipChrome")
      mat.specular.set(0xe2ecff);
    if (name === "Plastic_Black") mat.color.set(0x181e2b);
    return mat;
  }
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (!materials.has(o.material))
      materials.set(o.material, finish(o.material));
    o.material = materials.get(o.material);
  });
  function decal(w, h, z, x, y, map, color, additive = false) {
    let mat = new T.MeshBasicMaterial({
      map,
      color,
      transparent: true,
      depthWrite: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    });
    let plane = new T.Mesh(new T.PlaneGeometry(w, h), mat);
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
  decal(2.18, 4.78, -0.05, 0, 0.023, shadow, 0x040717).opacity = 0.95;
  decal(3.5, 6.1, -0.04, 0, 0.028, halo, 0x02030b);
  const lights = [];
  for (let sign of [-1, 1]) {
    function bloom(w, h, y, z) {
      let l = new T.Sprite(
        new T.SpriteMaterial({
          map: halo,
          color: 0xff0819,
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      l.position.set(sign * 0.503, y, z);
      l.scale.set(w, h, 1);
      body.add(l);
      return l;
    }
    lights.push({
      sign,
      glow: bloom(1.2, 0.65, 0.747, 2.017),
      streak: bloom(1.34, 0.096, 0.764, 2.035),
      pool: decal(1.18, 4.4, 2.55, sign * 0.53, 0.037, halo, 0xff0a1f, true),
    });
  }
  let theta = 0;
  root.update = (brake, yaw, slip, load, p, dt) => {
    body.rotation.z = 0.048 * yaw;
    body.rotation.x = -load * 0.087;
    if (!p.s) theta = 0;
    theta = (theta - (p.v * dt) / 0.29) % (Math.PI * 2);
    for (let { steer, roll, front } of wheels) {
      steer.rotation.y = front ? -p.steer * 0.29 : 0;
      if (front || !p.handbrake) roll.rotation.x = theta;
    }
    braking.value = brake ? 1 : 0;
    for (let { sign, glow, streak, pool } of lights) {
      glow.material.opacity = brake ? 1.52 : 0.59;
      pool.opacity = brake ? 1.05 : 0.35;
      streak.material.opacity = brake ? 1.28 : 0.44;
      streak.scale.x = 1.27 + 2.4 * Math.abs(slip);
      streak.position.x = sign * 0.5 + slip * 0.54;
    }
  };
  return root;
}

export function mountWheels(root, model) {
  // All four hub pivots in the source model use a local Y axle. Isolate the
  // calipers from wheel rotation and keep the tires on the road as the body rolls.
  const wheels = [];
  for (let id of ["FL", "FR", "RL", "RR"]) {
    let wheel = model.getObjectByName("Wheel_" + id);
    let steer = new T.Group(),
      roll = new T.Group();
    steer.position
      .copy(wheel.position)
      .applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2);
    root.add(steer);
    steer.add(roll);
    // Preserve the parent model’s quarter turn so local Y maps onto the track X axle.
    roll.attach(wheel);
    wheel.position.set(0, 0, 0);
    for (let child of [...wheel.children])
      if (child.name.startsWith("Brake_Caliper")) steer.attach(child);
    wheels.push({ steer, roll, front: id[0] === "F" });
  }
  return wheels;
}
