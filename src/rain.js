import * as T from "three";

// One draw call for all drops. Wrap them in a box around the camera, but
// anchor their travel to world space so speed and heading change the streaks.
export function rainfall(scene) {
  const geometry = new T.BufferGeometry();
  const points = new Float32Array(7800 * 6);
  for (let i = 0; i < points.length; i += 6) {
    points[i] = points[i + 3] = Math.random() * 48;
    points[i + 1] = points[i + 4] = Math.random() * 18;
    points[i + 2] = points[i + 5] = Math.random() * 48;
  }
  geometry.setAttribute("position", new T.BufferAttribute(points, 3));
  const uniforms = {
    time: { value: 0 },
    velocity: { value: new T.Vector3() },
  };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      uniform float time;
      uniform vec3 velocity;
      varying float opacity;
      void main() {
        vec3 size = vec3(48.,18.,48.);
        vec3 wind = vec3(2.,-16.-position.x*.14,1.);
        vec3 rel = mod(position + wind*time - cameraPosition, size) - size*.5;
        float tip = float(gl_VertexID % 2);
        float distanceToEye = length(rel);
        opacity = mix(.035,.53,tip)*smoothstep(.7,3.,distanceToEye)
          *(1.-smoothstep(10.,24.,distanceToEye));
        rel += (wind-velocity)*tip*.017;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*rel,1.);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() { gl_FragColor = vec4(.72,.86,1.,opacity); }`,
  });
  const drops = new T.LineSegments(geometry, material);
  drops.frustumCulled = false;
  scene.add(drops);
  return (dt, heading, speed, reduced) => {
    drops.visible = !reduced;
    uniforms.time.value += dt;
    uniforms.velocity.value.set(heading.x, -heading.y, heading.z).multiplyScalar(speed);
  };
}

// Paving UVs span 12 metres across and along the road. Break the reflections
// up with the asphalt grain and stretch the street lamps along the lane.
export const wetSurface = `
 if (wet > 0.) {
   float u = vMapUv.x;
   float s = vMapUv.y*12.;
   float grain = texture2D(map, vMapUv*vec2(.4,1.8)).r;
   float ripples = sin(s*42.+u*6.)*.018 + (grain-.32)*.19;
   float lampDist = mod(s+32.,64.)-32.;
   float highlight = (1.-smoothstep(0.,18.,abs(lampDist))) *
     (1.-smoothstep(0.,.115,abs(u-.2+ripples)));
   float tracks = smoothstep(.01,.085,abs(fract(u*2.)-.5)-.12);
   vec3 sheen = vec3(.08,.15,.23)*grain*(.38+.62*tracks);
   diffuseColor.rgb = diffuseColor.rgb*vec3(.39,.47,.54) + sheen
     + highlight*vec3(.92,.74,.49)*grain*1.65;
   float glow = 1.-smoothstep(.0,.5,abs(side-.65+ripples*4.));
   diffuseColor.rgb += vec3(.76,.018,.003)*glow*brakeGlow*grain
     *smoothstep(1.7,2.35,-dist)*(1.-smoothstep(2.45,6.,-dist));
 }`;
