import * as T from "three";
export function texture(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  let t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function glowTex() {
  return texture(128, 128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let [i, v] of [
      [0, 1],
      [0.14, 0.6],
      [0.35, 0.25],
      [0.65, 0.07],
      [1, 0],
    ])
      g.addColorStop(i, "rgba(255,255,255," + v + ")");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}
