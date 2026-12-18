import * as T from "three";

// One instanced quad batch for both cars. Each wheel leaves a short history
// of jets in world space so its wake stays on the bend as the body rotates.
const rate = 80, history = 24, perJet = 8;

export function createSpray(scene) {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  function jets(name) {
    const data = new T.InstancedBufferAttribute(
      new Float32Array(4 * history * 4), 4, false, perJet,
    ).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name, data);
    return data;
  }
  const source = jets("source"), flow = jets("flow");
  const now = { value: 0 }, brake = { value: new T.Vector2() };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { now, brake },
    vertexShader: `
      attribute vec4 source, flow;
      uniform float now;
      uniform vec2 brake;
      varying vec4 tint;
      varying vec2 xy;
      void main() {
        float age = now - source.w;
        float power = flow.w;
        bool mist = gl_InstanceID % ${perJet} < 2;
        float id = float(gl_InstanceID) + floor(source.w * 7.);
        vec3 r = fract(id * vec3(.618034,.754878,.392731));
        r = fract((r.xxy + r.yzz) * r.zyx * 13.73);
        float life = mist ? ${history / rate} : .11 + r.x * .08;
        if (power == 0. || age < 0. || age >= life) {
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        vec3 v = flow.xyz * (.35 + .95 * r.x);
        v.y += (.65 + r.y * (mist ? 1.1 : 2.6)) * (.55 + .65 * power);
        vec3 center = source.xyz + v * age;
        center.y -= 4.905 * age * age;
        vec4 eye = viewMatrix * vec4(center,1.);
        float fade = smoothstep(.65,2.6,-eye.z) * (1.-smoothstep(20.,65.,-eye.z))
          * (1.-smoothstep(.12,1.,age/life)) * power;
        float hot = gl_InstanceID < ${2 * history * perJet} ? brake.x : brake.y;
        float red = (1.-smoothstep(.018,.115,age)) * (.22 + .34 * hot);
        xy = position.xy;
        if (mist) {
          float radius = (.15 + 3.45 * age) * (.78 + .46 * r.z);
          eye.xy += xy * vec2(radius, radius * .57);
          tint = vec4(mix(vec3(.66,.79,.94),vec3(1.,.27,.30),red),.135 * fade);
        } else {
          // Stretch flecks along their projected, gravity-bent trajectories.
          v.y -= 9.81 * age;
          vec2 dir = (mat3(viewMatrix) * v).xy;
          dir /= max(.001,length(dir));
          eye.xy += dir * xy.x * (.016 + .044 * r.z)
            + vec2(-dir.y,dir.x) * xy.y * (.006 + .009 * r.y);
          tint = vec4(mix(vec3(.86,.94,1.),vec3(1.,.58,.56),red),.74 * fade);
        }
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec4 tint;
      varying vec2 xy;
      void main() {
        float edge = max(0.,1.-dot(xy,xy));
        gl_FragColor = vec4(tint.rgb,tint.a * edge * edge);
      }`,
  });
  const batch = new T.Mesh(geometry, material);
  batch.frustumCulled = false;
  batch.visible = false;
  scene.add(batch);

  const wheels = Array.from({ length: 4 }, () => new T.Vector3().setScalar(Infinity));
  const current = new T.Vector3(), start = new T.Vector3(), velocity = new T.Vector3();
  let lastEmission = -1;
  function emit(i, car, ae86, speed, slip, dt, first, end) {
    const side = i % 2 ? 1 : -1;
    const previous = wheels[i];
    if (!car?.visible) {
      if (previous.x !== Infinity) {
        previous.setScalar(Infinity);
        flow.array.fill(0, i * history * 4, (i + 1) * history * 4);
      }
      return;
    }
    current.set(side * (ae86 ? .73 : .735), .09, ae86 ? 1.42 : 1.56)
      .applyQuaternion(car.quaternion).add(car.position);
    const slide = Math.min(1, Math.abs(slip) * 3);
    const power = Math.min(1, Math.max(0, speed - 5) / 30 * (1 + .65 * slide));
    if (power > 0 && end >= first) {
      velocity.set(side * (1.3 + 4.2 * power + slide) - slip * 4, 0, .08 * speed)
        .applyQuaternion(car.quaternion);
      // Interpolate births even at low frame rates. A newly visible wheel
      // starts a fresh line instead of joining its last camera position.
      if (previous.x === Infinity) previous.copy(current);
      for (let n = first; n <= end; n++) {
        const k = i * history + n % history;
        const birth = n / rate;
        start.lerpVectors(current, previous, (now.value - birth) / dt);
        source.setXYZW(k, start.x, start.y, start.z, birth);
        flow.setXYZW(k, velocity.x, velocity.y, velocity.z, power);
        lastEmission = birth;
      }
    }
    previous.copy(current);
  }
  return (p, player, opponent, dt, reset, disabled) => {
    disabled ||= !player.visible && !opponent?.visible;
    if (reset || disabled) {
      if (lastEmission >= 0) flow.array.fill(0);
      for (let i = 0; i < wheels.length; i++) wheels[i].setScalar(Infinity);
      now.value = 0;
      lastEmission = -1;
      batch.visible = false;
      if (disabled) return;
    }
    const next = Math.floor(now.value * rate) + 1;
    now.value += dt;
    const end = Math.floor(now.value * rate);
    const first = Math.max(next, end - history + 1);
    brake.value.set(+p.braking, +p.rivalBraking);
    for (let i = 0; i < 2; i++) {
      emit(i, player, p.ae86, p.v, p.slip, dt, first, end);
      emit(i + 2, opponent, false, p.ov, p.rivalSlip, dt, first, end);
    }
    batch.visible = now.value - lastEmission < history / rate;
    if (!batch.visible) return;
    geometry.instanceCount = (opponent?.visible ? 4 : 2) * history * perJet;
    source.needsUpdate = flow.needsUpdate = true;
  };
}
