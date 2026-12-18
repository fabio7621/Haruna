import * as T from "three";
import { point, sparkLife } from "../../game/model.js";
import { texture } from "../textures.js";

// A pinprick of hot metal with a fine, tapered tail. Keep the bright end
// compact even when the sprite stretches along the projected trajectory.
function sparkTexture() {
  return texture(128, 48, (ctx) => {
    const glow = ctx.createRadialGradient(96, 24, 0, 96, 24, 24);
    glow.addColorStop(0, "#ffffdd");
    glow.addColorStop(0.35, "#ffe272f5");
    glow.addColorStop(0.65, "#ff78006a");
    glow.addColorStop(1, "#ff500000");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 48);
    const core = ctx.createLinearGradient(0, 0, 98, 0);
    core.addColorStop(0, "#ff540000");
    core.addColorStop(0.5, "#ff9219d9");
    core.addColorStop(0.77, "#fff798");
    core.addColorStop(1, "#fffff2");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(0, 24);
    ctx.lineTo(96, 16);
    ctx.arc(96, 24, 8, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
  });
}

export function createSparks(scene) {
  const map = sparkTexture();
  const pool = [];
  function add() {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map, transparent: true, depthWrite: false,
    }));
    sprite.center.set(0.75, 0.5);
    scene.add(sprite);
    pool.push(sprite);
    return sprite;
  }
  const tail = new T.Vector3(), tip = new T.Vector3();
  const scrapeDelay = 0.044;
  return (p, camera, reduced) => {
    let used = 0;
    if (p.impacts.length && !reduced) {
      camera.updateMatrixWorld();
      for (const hit of p.impacts) {
        const rail = hit.type === "rail" || hit.type === "rivalRail";
        const bumper = hit.type === "bumper";
        const count = (rail ? 8 : 5) + Math.round(hit.strength * 5);
        for (let i = 0; i < count; i++) {
          const seed = hit.s * 3.4 + i * 17.1;
          const spread = Math.sin(seed);
          // Stagger the flecks along a scrape. Body impacts pop almost at once.
          const delay = (rail ? scrapeDelay : 0.012) * i / count;
          const t = hit.age + 0.008 - delay;
          const life = (sparkLife - scrapeDelay) * (0.82 + 0.18 * Math.cos(seed * 3));
          if (t < 0 || t >= life) continue;
          const lift = 1.95 + 3.45 * Math.cos(seed * 2.2);
          const lateral = rail
            ? -Math.sign(hit.w) * (1.65 + 1.45 * spread)
            : spread * (bumper ? 10 : 1.45);
          const forward = rail
            ? -3 - hit.speed * (0.18 + 0.19 * Math.sin(seed * 4))
            : hit.speed * (0.2 + 0.26 * Math.sin(seed * 4)) - 3;
          const s = hit.s + hit.speed * delay + forward * t;
          const w = hit.w + (bumper ? spread * 0.55 : 0) + lateral * t;
          const y = 0.59 + lift * t - 4.905 * t * t;
          const origin = point(s, w, y, p);
          tip.set(...origin).applyMatrix4(camera.matrixWorldInverse);
          // Fade before fast debris can fill the bumper camera.
          const visibility = T.MathUtils.smoothstep(-tip.z, 1, 2.5);
          if (!visibility) continue;
          const sprite = pool[used++] ?? add();
          sprite.position.set(...origin);

          // A short exposure relative to the chase camera. Vary the length
          // independently of the ejection angle to break up parallel streaks.
          const exposure = (rail ? 0.009 : 0.006) * (0.72 + 0.5 * Math.cos(seed * 5));
          const ds = (p.v - forward) * exposure;
          const dw = -lateral * exposure;
          const dy = (9.81 * t - lift) * exposure;
          tail.set(...point(s + ds, w + dw, y + dy, p)).project(camera);
          tip.applyMatrix4(camera.projectionMatrix);
          sprite.material.rotation = Math.atan2(
            tip.y - tail.y, (tip.x - tail.x) * camera.aspect,
          );
          const fade = 1 - (t / life) ** 3;
          const width = 0.097 + 0.017 * Math.sin(seed * 2);
          const length = 0.066 + Math.min(0.24, Math.hypot(ds, dw, dy));
          sprite.scale.set(length, width * (0.65 + 0.35 * fade), 1);
          sprite.material.opacity = fade * visibility;
          sprite.material.color.setRGB(1, 0.42 + 0.58 * fade, 0.12 + 0.88 * fade);
          sprite.visible = true;
        }
      }
    }
    for (let i = used; i < pool.length; i++) pool[i].visible = false;
  };
}
