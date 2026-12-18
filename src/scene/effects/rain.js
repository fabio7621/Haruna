import * as T from "three";

// One draw call. The two ends of a streak share one world-space starting
// point, speed and exposure so the rain stays coherent as the camera turns.
export function rainfall(scene) {
  const geometry = new T.BufferGeometry();
  const points = new Float32Array(9600 * 6);
  for (let i = 0; i < points.length; i += 6) {
    points[i] = points[i + 3] = Math.random() * 48;
    points[i + 1] = points[i + 4] = Math.random() * 18;
    points[i + 2] = points[i + 5] = Math.random() * 48;
  }
  geometry.setAttribute("position", new T.BufferAttribute(points, 3));
  const uniforms = {
    time: { value: 0 },
    velocity: { value: new T.Vector3() },
    lamp: { value: new T.Vector3() },
    forward: { value: new T.Vector3() },
  };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      uniform float time;
      uniform vec3 velocity, lamp, forward;
      varying vec4 tint;
      void main() {
        vec3 size = vec3(48.,18.,48.);
        float seed = fract(dot(position,vec3(.511,.372,.137)));
        vec3 wind = vec3(1.55+seed,-12.-seed*12.,.83);
        vec3 rel = mod(position + wind*time - cameraPosition, size) - size*.5;
        float tip = float(gl_VertexID % 2);
        float d = length(rel);
        vec3 local = rel+cameraPosition-lamp;
        float ahead = dot(local.xz,forward.xz);
        float height = local.y+forward.y*ahead;
        float side = abs(dot(local.xz,vec2(-forward.z,forward.x)));
        float beam = smoothstep(1.,4.,ahead) * (1.-smoothstep(1.,3.8,height))
          * (1.-smoothstep(.9,2.4+.33*max(ahead,0.),side));
        float alpha = mix(.045,.48,tip)*(.45+.75*seed+.7*beam)
          *smoothstep(1.3,3.7,d)*(1.-smoothstep(10.,24.,d));
        tint = vec4(mix(vec3(.58,.76,1.),vec3(1.,.98,.88),beam),alpha);
        rel += (wind-velocity)*tip*(.009+.012*seed);
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*rel,1.);
      }`,
    fragmentShader: `
      varying vec4 tint;
      void main() { gl_FragColor = tint; }`,
  });
  const drops = new T.LineSegments(geometry, material);
  drops.frustumCulled = false;
  scene.add(drops);
  return (dt, lamp, heading, speed, reduced) => {
    drops.visible = !reduced;
    if (reduced) return;
    uniforms.time.value += dt;
    uniforms.lamp.value.copy(lamp);
    uniforms.forward.value.copy(heading);
    uniforms.velocity.value.set(heading.x, -heading.y, heading.z).multiplyScalar(speed);
  };
}

// Keep the near field clear. Fog gathers at the bottom of the trees, with
// patchy density in world coordinates so the car drives through the banks.
export const mountainMist = `
 if (wet > 0.) {
   vec2 wind = vec2(.008,-.004)*weatherTime;
   float cloud = texture2D(water,world.xz*.008+wind+world.y*.006).r;
   float wisp = texture2D(water,world.xz*.013-wind+world.y*vec2(.02,.067)).r;
   float height = rel.y+dist*forwardDir.y;
   float low = 1.-smoothstep(1.,13.,abs(height-1.9));
   float veil = smoothstep(.36,.72,.52*cloud+.48*wisp);
   float mist = smoothstep(9.,53.,length(rel))*low*(.14+.38*veil);
   diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.124,.214,.34),mist);
 }`;
