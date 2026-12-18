import * as T from "three";
import { blurStrength } from "./speed.js";

// Sample the already rendered scene, preserving its antialiasing and colour.
// The HUD is separate DOM. No framebuffer copy at low speed or in reduced motion.
export function edgeBlur(renderer) {
  const light = matchMedia("(pointer: coarse)").matches;
  const uniforms = {
    frame: { value: null },
    strength: { value: 0 },
    car: { value: new T.Vector3() },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    defines: { SAMPLES: light ? 4 : 8 },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D frame;
      uniform float strength;
      uniform vec3 car;
      void main() {
        vec2 radial = vUv - vec2(.5,.56);
        float edge = smoothstep(.21,.49,abs(radial.x));
        float outside = max(max(car.x-vUv.x,vUv.x-car.y), vUv.y-car.z);
        edge *= smoothstep(0.,.045,outside);
        if (edge <= 0.) discard;
        vec2 span = radial * (.115 * strength * edge);
        vec3 sum = vec3(0.);
        for (int i=1; i<=SAMPLES; ++i)
          sum += texture2D(frame, vUv - span * (float(i)/float(SAMPLES))).rgb;
        vec3 original = texture2D(frame,vUv).rgb;
        gl_FragColor = vec4(mix(original, sum/float(SAMPLES), strength*edge),1.);
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const camera = new T.Camera();
  const corner = new T.Vector3();
  return (kmh, cam, player) => {
    const strength = blurStrength(kmh);
    if (strength <= 0) return;
    const { width, height } = renderer.domElement;
    let frame = uniforms.frame.value;
    if (!frame || frame.image.width !== width || frame.image.height !== height) {
      frame?.dispose();
      frame = new T.FramebufferTexture(width, height);
      frame.magFilter = frame.minFilter = T.LinearFilter;
      uniforms.frame.value = frame;
    }
    // Project the car's footprint and roof, including on narrow screens and
    // during a slide. The bumper view has no visible player car.
    const bounds = uniforms.car.value.set(1, 0, 0);
    if (player.visible) {
      for (const x of [-1.1, 1.1]) for (const y of [0, 1.6]) for (const z of [-2.4, 2.4]) {
        corner.set(x, y, z).applyMatrix4(player.matrixWorld).project(cam);
        bounds.x = Math.min(bounds.x, 0.5 + corner.x * 0.5);
        bounds.y = Math.max(bounds.y, 0.5 + corner.x * 0.5);
        bounds.z = Math.max(bounds.z, 0.5 + corner.y * 0.5);
      }
    }
    uniforms.strength.value = strength;
    renderer.copyFramebufferToTexture(frame);
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(quad, camera);
    renderer.autoClear = clear;
  };
}
