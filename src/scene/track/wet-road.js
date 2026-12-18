import * as T from "three";
import { point } from "../../game/model.js";

// A seamless tile shared by the puddles and the banks of fog. R holds broad
// variations in depth, G short waves, BA the radius and phase of each impact.
function waterTile() {
  const n = 256, pixels = new Uint8ClampedArray(n * n * 4);
  let seed = 9327;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function noise(size) {
    const grid = Float32Array.from({ length: size * size }, rand);
    const get = (x, y) => grid[(y % size) * size + x % size];
    const ease = x => x * x * (3 - 2 * x);
    return (x, y) => {
      x *= size / n;
      y *= size / n;
      const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j);
      return (1 - v) * ((1 - u) * get(i, j) + u * get(i + 1, j)) +
        v * ((1 - u) * get(i, j + 1) + u * get(i + 1, j + 1));
    };
  }
  const pools = noise(6), edges = noise(19), grit = noise(61);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (x + n * y) * 4;
    pixels[i] = 145 * pools(x, y) + 74 * edges(x, y) + 36 * grit(x, y);
    pixels[i + 1] = 145 * grit(x, y) + 110 * rand();
    pixels[i + 2] = 255;
  }
  for (let j = 0; j < 125; j++) {
    const cx = Math.floor(rand() * n), cy = Math.floor(rand() * n), phase = rand() * 255;
    for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
      const i = ((cx + x + n) % n + ((cy + y + n) % n) * n) * 4;
      const radius = Math.hypot(x, y) * 36;
      if (radius < pixels[i + 2]) {
        pixels[i + 2] = radius;
        pixels[i + 3] = phase;
      }
    }
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Reflect only the roadside batches in the local tangent plane. A small
// framebuffer keeps distant signs soft without rendering the car meshes twice.
export function wetRoad(renderer, scene, mobile) {
  const mirror = new T.PerspectiveCamera(), target = new T.WebGLRenderTarget(1, 1);
  const normal = new T.Vector3(), direction = new T.Vector3();
  const downhill = {};
  const uniforms = {
    reflected: { value: target.texture },
    invScreen: { value: new T.Vector2() },
    water: { value: waterTile() },
    weatherTime: { value: 0 },
    tailOffset: { value: 0.61 },
    rivalLamp: { value: new T.Vector4() },
    rivalDir: { value: new T.Vector2() },
    streetLights: { value: [new T.Vector2(), new T.Vector2()] },
  };
  mirror.layers.set(1);
  return {
    uniforms,
    reflect(cam, road, player, opponent, p, station, dt) {
      const { width, height } = renderer.domElement;
      const scale = Math.min(mobile ? .28 : .4, 640 / Math.max(width, height));
      target.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
      uniforms.invScreen.value.set(1 / width, 1 / height);
      uniforms.weatherTime.value += dt;
      uniforms.tailOffset.value = p.ae86 ? 0.47 : 0.61;
      const nearest = Math.round(station / 64) * 64;
      normal.set(Math.sin(road.a), 0, -Math.cos(road.a));
      const step = cam.getWorldDirection(direction).dot(normal) < 0 ? -64 : 64;
      downhill.track = p.track;
      for (let i = 0; i < 2; i++) {
        const [x, , z] = point(nearest + (p.uphill ? -step : step) * i, -3.61, 0, downhill);
        uniforms.streetLights.value[i].set(x - cam.position.x, z - cam.position.z);
      }
      const rival = uniforms.rivalLamp.value;
      rival.w = 0;
      if (opponent?.visible) {
        const { x, y, z } = opponent.position;
        rival.set(x, y, z, p.rivalBraking ? 2.3 : 1);
        const a = -opponent.rotation.y;
        uniforms.rivalDir.value.set(Math.sin(a), -Math.cos(a));
      }
      normal.multiplyScalar(road.slope).setY(1).normalize();
      mirror.position.copy(cam.position).sub(player.position).reflect(normal).add(player.position);
      direction.reflect(normal);
      mirror.up.set(0, 1, 0).applyQuaternion(cam.quaternion).reflect(normal).negate();
      mirror.lookAt(direction.add(mirror.position));
      mirror.fov = cam.fov;
      mirror.aspect = cam.aspect;
      mirror.zoom = cam.zoom;
      mirror.far = 106;
      mirror.updateProjectionMatrix();
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
    },
  };
}

export const roadShader = `
 uniform sampler2D reflected;
 uniform vec2 invScreen, rivalDir;
 uniform vec2 streetLights[2];
 uniform vec4 rivalLamp;
 uniform float tailOffset;
 // Reflections narrow towards the eye. Project both lamps along the actual
 // sightline so a sliding car doesn't drag two parallel red stripes sideways.
 vec3 lamps(vec3 car, vec2 forward, float brake, float jitter, float tailX) {
   vec2 delta = world.xz-car.xz;
   vec2 toEye = cameraPosition.xz-car.xz;
   bool front = dot(toEye,forward)>0.;
   if (front) forward = -forward;
   float behind = -dot(delta,forward);
   float span = -dot(toEye,forward)-2.1;
   float f = clamp((behind-2.1)/max(.1,span),0.,1.);
   float lateral = dot(delta-toEye*f,vec2(-forward.y,forward.x));
   float x = abs(abs(lateral+jitter)-(front ? .51 : tailX)*(1.-f));
   vec3 color = front ? vec3(.82,1.1,1.42) : vec3(.78,.015,.006)*brake;
   return color*(1.-smoothstep(.015,.39,x)) * smoothstep(1.89,2.35,behind) *
     (1.-smoothstep(.16,.63,f)) * smoothstep(.11,1.,span);
 }
 // Elongate the warm highlights along the line of sight to the lamp.
 float streetGlint(vec2 axis, float jitter) {
   vec2 ray = world.xz-cameraPosition.xz;
   float len = max(length(axis),.1);
   axis /= len;
   float along = max(0.,dot(ray,axis));
   float x = abs(dot(ray,vec2(axis.y,-axis.x))+jitter);
   float f = along/len;
   float strip = (1.-smoothstep(.0,.24+.014*along,x)) +
      .38*(1.-smoothstep(.0,.9+.025*along,x));
   return strip*smoothstep(.0,.15,f)*(1.-smoothstep(.17,.65,f))*
      (1.-smoothstep(40.,86.,len));
 }
`;

export const roadSurface = `
 vec2 road = vec2(vMapUv.x-.5, vMapUv.y)*12.;
 float lampDist = mod(road.y+32.,64.)-32.;
 vec2 footprint = vec2((road.x+3.61)*.15,lampDist*.084);
 float pool = 1.-smoothstep(.0,1.,length(footprint));
 diffuseColor.rgb += vec3(.122,.073,.028)*pool;
 if (wet > 0.) {
   vec4 drop = texture2D(water,road*.25);
   float depth = texture2D(water,road*vec2(.117,.046)).r;
   float grit = texture2D(map,vMapUv*vec2(1.15,3.1)).r;
   float rut = abs(abs(abs(road.x)-2.68)-.83);
   float puddle = smoothstep(.45,.64,depth+.13*(drop.r-.5)+.06*grit)
      *(.29+.71*smoothstep(.02,.42,rut));
   float nearEye = 1.-smoothstep(6.,18.,length(world-cameraPosition));
   float age = fract(drop.a+weatherTime*.82);
   float ripple = (1.-smoothstep(.01,.14,abs(drop.b-age*1.45))) *
       (1.-age)*nearEye*(1.-smoothstep(.3,.8,drop.b));
   vec2 waves = vec2(grit-.48,drop.g-.5);
   waves *= 1.-.65*puddle;
   waves.y += .42*ripple;
   vec2 screen = gl_FragCoord.xy*invScreen;
   vec2 uv = vec2(screen.x,1.-screen.y)+waves*vec2(.026,.162);
   vec2 stretch = vec2(.001,.012+.012*nearEye)*(1.-puddle*.55);
   vec3 mirror = texture2D(reflected,uv).rgb*.5 +
     (texture2D(reflected,uv+stretch).rgb+texture2D(reflected,uv-stretch).rgb)*.25;
   float gloss = .23+.53*puddle+.16*(1.-nearEye);
   vec3 sky = vec3(.016,.036,.077)*(.38+.62*drop.r);
   diffuseColor.rgb *= vec3(.29,.36,.43)*(1.-puddle*.53);
   diffuseColor.rgb += (mirror*gloss+sky)*(.59+.74*grit);
   diffuseColor.rgb += vec3(.06,.094,.12)*ripple*(.035+.64*puddle);
   float jitter = waves.x*.72+waves.y*.22;
   float streak = streetGlint(streetLights[0],jitter)+streetGlint(streetLights[1],jitter);
   vec3 light = lamps(lamp,forwardDir.xz,brakeGlow,jitter,tailOffset);
   if (rivalLamp.w>0.) light += lamps(rivalLamp.xyz,rivalDir,rivalLamp.w,jitter,.61);
   diffuseColor.rgb += (light+vec3(.95,.64,.33)*streak)
     *(.05+.59*grit+.21*puddle);
 }`;
