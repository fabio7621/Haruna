import { RepeatWrapping } from "three";
import { texture } from "../textures.js";
import { point as harunaPoint } from "../../game/model.js";

// Each four-metre sheet wraps around a post. The bolt heads and overlaps are
// baked into the grain so they filter out smoothly on the way into a bend.
function galvanizedSheet() {
  const map = texture(128, 1024, (c, w, h) => {
    const steel = c.createLinearGradient(0, 0, w, 0);
    for (const [u, color] of [
      [0, "#253248"], [.19, "#52647e"], [.24, "#a3bbd1"],
      [.27, "#d2e2ec"], [.31, "#91a8c0"], [.48, "#61748e"],
      [.5, "#36445d"], [.67, "#485970"], [.76, "#95adc9"],
      [.79, "#dfedf9"], [.84, "#97afc4"], [.95, "#8499b0"],
      [.97, "#d9ebff"], [1, "#768ca7"],
    ]) steel.addColorStop(u, color);
    c.fillStyle = steel;
    c.fillRect(0, 0, w, h);
    const pixels = c.getImageData(0, 0, w, h);
    let seed = 187;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = (seed >>> 27) - 16;
      for (let j = i; j < i + 3; j++) pixels.data[j] += grain;
    }
    c.putImageData(pixels, 0, 0);
    c.fillStyle = "#13243ac0";
    c.fillRect(0, 509, w, 4);
    c.fillStyle = "#e8f8ffb0";
    c.fillRect(0, 513, w, 2);
    for (const x of [19, 47, 81, 109])
      for (const y of [495, 529]) {
        const head = c.createRadialGradient(x + 2, y - 1, 0, x, y, 7);
        head.addColorStop(0, "#ffffff");
        head.addColorStop(.54, "#8196b1");
        head.addColorStop(.75, "#243445");
        head.addColorStop(1, "#0d172000");
        c.fillStyle = head;
        c.fillRect(x - 7, y - 7, 14, 14);
      }
  });
  map.wrapT = RepeatWrapping;
  return map;
}

// A single cutout atlas for both directions. Upper row is the chevron,
// bottom row holds two pairs of rectangular and round prismatic lenses.
function reflectors() {
  return texture(512, 512, (c) => {
    function plate(x, y, w, h, r, paint) {
      c.beginPath();
      if (r >= w / 2) c.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2);
      else if (c.roundRect) c.roundRect(x, y, w, h, r);
      else c.rect(x, y, w, h);
      c.fillStyle = paint;
      c.fill();
    }
    function chrome(top, bottom) {
      const g = c.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0, "#e6f1ff");
      g.addColorStop(.47, "#606d8b");
      g.addColorStop(.61, "#2c394b");
      g.addColorStop(1, "#9daec1");
      return g;
    }
    function prisms(w, h, pitch) {
      c.save();
      c.clip();
      c.fillStyle = "#ffffff3c";
      for (let y = 0; y < h; y += pitch) {
        c.beginPath();
        for (let x = (y / pitch % 2) * pitch / 2; x < w; x += pitch) {
          c.moveTo(x, y);
          c.lineTo(x + pitch * .47, y + pitch * .57);
          c.lineTo(x - pitch * .47, y + pitch * .57);
        }
        c.fill();
      }
      c.restore();
    }
    plate(3, 3, 506, 314, 19, chrome(0, 320));
    plate(8, 8, 496, 304, 14, "#121725");
    const amber = c.createLinearGradient(0, 20, 0, 300);
    amber.addColorStop(0, "#ffbd27");
    amber.addColorStop(.48, "#ffa012");
    amber.addColorStop(1, "#e87109");
    plate(20, 19, 472, 282, 7, amber);
    prisms(512, 320, 6);
    c.fillStyle = "#10131d";
    c.beginPath();
    c.moveTo(84, 20);
    for (const [x, y] of [[249, 20], [427, 160], [249, 300], [84, 300], [260, 160]])
      c.lineTo(x, y);
    c.fill();
    for (const x of [39, 463]) plate(x, 154, 12, 12, 6, chrome(154, 166));

    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(i * 128, 368);
      const r = i % 2 ? 64 : 12;
      plate(2, 2, 124, 124, r, "#131e2b");
      plate(6, 6, 116, 116, r, chrome(6, 122));
      plate(13, 13, 102, 102, r, "#262333");
      const lens = c.createRadialGradient(53, 46, 6, 64, 64, 61);
      lens.addColorStop(0, i < 2 ? "#fffed2" : "#ffca48");
      lens.addColorStop(.64, i < 2 ? "#ffdb6a" : "#ff6a0d");
      lens.addColorStop(1, i < 2 ? "#ba721d" : "#a51c04");
      plate(17, 17, 94, 94, r, lens);
      prisms(128, 128, 9);
      c.restore();
    }
  });
}

// Broad return across the near verge. The headlight cone takes over farther
// down the road. Keep the black arrow legible even at maximum illumination.
const pickup = `
  float pickup = max(beam, smoothstep(-1.,7.,dist) *
    (1.-smoothstep(10.,32.,dist)) * (1.-smoothstep(3.,13.,side)));
`;
export function railMaterials(material) {
  const steel = material(galvanizedSheet(), false, pickup + `
    float offset = abs(fract((vMapUv.y-.5)/16.+.5)-.5)*64.;
    float sodium = 1.-smoothstep(0.,9.,offset);
    float ridge = 1.-smoothstep(.0,.075,abs(abs(vMapUv.x-.5)-.26));
    float edge = (ridge + smoothstep(.89,.98,vMapUv.x))
      * (1.-smoothstep(.1,.4,fwidth(vMapUv.x)));
    diffuseColor.rgb *= (.75-.19*wet + .42*pickup + sodium*vec3(1.12,.86,.57))
      / (1.+3.65*beam);
    diffuseColor.rgb += edge*(.08+.18*wet) *
      (pickup*vec3(.69,.87,1.)+sodium*vec3(1.,.71,.39));
  `);
  const markers = material(reflectors(), true, pickup + `
    float lens = 1.-step(.33,vMapUv.y);
    diffuseColor.rgb *= mix(.72+.58*pickup, .92+1.95*pickup, lens) / (1.+4.85*beam);
  `);
  return [steel, markers];
}

const STEEL = 6, MARKER = 7;
// Lateral distance, height, texture coordinate through the two steel folds.
const section = [
  [5.97, .39, 0], [5.87, .47, .24], [5.97, .56, .5],
  [5.87, .655, .76], [5.97, .73, .95], [6.04, .74, 1],
];

export function guardrail(s, m, k, strip, face, quad, intensity, point = harunaPoint) {
  let a, b, u;
  for (const [w, h, v] of section) {
    const c = point(s, m * w, h), d = point(s + 2, m * w, h);
    if (a) quad(STEEL, a, c, d, b, 0xffffff, [u, s / 4 + .5, v, s / 4 + 1]);
    a = c;
    b = d;
    u = v;
  }

  function panel(w, h, width, height, uv) {
    const corner = (x, y) => point(s, m * (w - width * x), h + height * y);
    quad(MARKER, corner(-.5, -.5), corner(.5, -.5),
      corner(.5, .5), corner(-.5, .5), 0xffffff, uv);
  }
  const sign = k * m < -.006 && s % 10 === 0;
  if (s % 4 === 0) {
    strip(m * 5.925, m * 6.155, .052, .052, 0x273449, 1, 1, s - .13, s + .13);
    for (const end of [-.075, .075]) face(s + end, m * 6.04, .4, .14, .72, 0x73859d);
    strip(m * 5.97, m * 5.97, .04, .39, 0x394962, 1, 1, s - .075, s + .075, intensity);
    const tile = m > 0 ? .5 : 0;
    panel(5.96, .8, .19, .126, [tile, .03125, tile + .25, .28125]);
    if (s % 12 === 0 && !sign) {
      face(s, m * 5.96, 1.041, .081, .36, 0xaebcd2);
      strip(m * 5.92, m * 5.92, .861, 1.221, 0x42516a, 1, 1, s - .04, s + .04);
      panel(5.96, 1.34, .244, .244, [tile + .25, .03125, tile + .5, .28125]);
      face(s, m * 5.96, 1.34, .68, .68, m > 0 ? 0xff6929 : 0xffd572, 4);
    }
  }
  if (sign) {
    const base = s % 4 === 0 ? .861 : .74;
    face(s, m * 5.96, (base + 1.2) / 2, .092, 1.2 - base, 0x98a9c4);
    strip(m * 5.914, m * 5.914, base, 1.2, 0x41546e, 1, 1, s - .045, s + .045);
    panel(5.86, 1.63, 1.15, .88, [0, .375, 1, 1]);
  }
}
