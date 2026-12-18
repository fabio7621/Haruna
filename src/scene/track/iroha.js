import { texture } from "../textures.js";
import { mountainMist } from "../effects/rain.js";

// The downhill road continues the traditional sequence after the twenty
// bends on the ascent. All distances here are in the downhill road frame.
const kana = "ならむうゐのおくやまけふこえてあさきゆめみしゑひもせすん";
const routeName = "第一いろは坂";
export const signText = routeName + kana;
const bridges = [[1400, 1540, 11], [4900, 5060, 14], [5770, 5900, 0]];
const wall = d => 2.15 + 1.25 * Math.sin(d * .016);
const bank = d => -4.95 + 5.5 * Math.sin(d * .019 - .81);

function atlasUV(x, y, width, height) {
  return [x / 1024, 1 - (y + height) / 1024, (x + width) / 1024, 1 - y / 1024];
}

function signs() {
  return texture(1024, 1024, c => {
    c.textAlign = "center";
    for (let i = 0; i < kana.length; i++) {
      c.save();
      c.translate(i % 4 * 128, Math.floor(i / 4) * 128);
      c.fillStyle = "#263348";
      c.fillRect(2, 2, 124, 124);
      c.fillStyle = "#fefcf0";
      c.fillRect(5, 5, 118, 118);
      c.fillStyle = "#0d4f5a";
      c.fillRect(9, 9, 110, 110);
      c.fillStyle = "#ffad22";
      c.fillRect(9, 9, 110, 33);
      c.fillStyle = "#10192d";
      c.font = "bold 28px sans-serif";
      c.fillText("NO. " + (i + 21), 64, 36);
      c.fillStyle = "#fffde6";
      c.font = '800 72px "Noto Sans TC",sans-serif';
      c.fillText(kana[i], 64, 105);
      c.restore();
    }
    // A radial national route shield and a two-line mountain name board.
    c.translate(512, 0);
    c.fillStyle = "#162132";
    c.fillRect(0, 0, 512, 142);
    c.fillStyle = "#eef8ff";
    c.fillRect(4, 4, 504, 134);
    c.fillStyle = "#124892";
    c.fillRect(8, 8, 496, 126);
    c.fillStyle = "#f6faff";
    c.font = '800 55px "Noto Sans TC",sans-serif';
    c.fillText(routeName, 308, 74);
    c.font = "bold 27px sans-serif";
    c.fillText("NIKKO    IROHAZAKA", 306, 113);
    c.strokeStyle = "#eef8ff";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(33, 30);
    c.quadraticCurveTo(74, 24, 115, 30);
    c.quadraticCurveTo(145, 39, 86, 112);
    c.quadraticCurveTo(74, 127, 62, 112);
    c.quadraticCurveTo(3, 39, 33, 30);
    c.stroke();
    c.font = "bold 38px sans-serif";
    c.fillText("120", 74, 77);
  });
}

// A four-tree atlas. Draw forked branches first, then overlapping clusters
// of jagged leaves with violet shadows and copper-lit upper edges.
function maples() {
  let state = 517;
  const rand = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const colours = [
    ["#26172a", "#44172c", "#822531", "#ae4035", "#db673e"],
    ["#211b2a", "#492a28", "#87502c", "#bb7231", "#e8a34c"],
    ["#25192b", "#401d30", "#702634", "#95323b", "#bd4530"],
    ["#111c2c", "#192135", "#343034", "#565035", "#957542"],
  ];
  return texture(1024, 1024, c => {
    for (let tile = 0; tile < 4; tile++) {
      const shades = colours[tile];
      c.save();
      c.translate(tile % 2 * 512, Math.floor(tile / 2) * 512);
      c.beginPath();
      c.rect(6, 6, 500, 500);
      c.clip();
      const crown = [];
      c.lineCap = "round";
      function branch(x, y, tx, ty, width) {
        c.strokeStyle = "#130f1e";
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + (tx - x) * .4, y + (ty - y) * .62);
        c.lineTo(tx, ty);
        c.stroke();
      }
      branch(256, 512, 250, 225, 19);
      for (let i = 0; i < 46; i++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand());
        const x = 253 + Math.cos(a) * r * 183;
        const y = 191 + Math.sin(a) * r * 126;
        branch(254, 308 + rand() * 94, x, y, 2 + rand() * 5);
        crown.push([x, y, 31 + rand() * 32]);
      }
      crown.sort((a, b) => b[1] - a[1]);
      for (const [x, y, r] of crown) {
        for (let i = 0; i < 82; i++) {
          const a = rand() * Math.PI * 2, d = Math.sqrt(rand());
          const top = Math.sin(a) * d;
          const px = x + Math.cos(a) * d * r, py = y + top * r * .71;
          const radius = i < 15 ? 20 + rand() * 11 : 4 + rand() * 9;
          const light = (1 - top) * 1.9 - y / 180 + rand() * 1.75;
          c.fillStyle = shades[Math.min(4, Math.max(0, Math.floor(light)))];
          c.beginPath();
          for (let j = 0; j < 13; j++) {
            const t = j * Math.PI * 2 / 13;
            const b = radius * (.58 + rand() * .55);
            c.lineTo(px + Math.cos(t) * b, py + Math.sin(t) * b * .68);
          }
          c.fill();
        }
      }
      c.restore();
    }
  });
}

export function createIroha(track, mats, material, paint, fixtures) {
  const canopy = mats.push(material(maples(), true, mountainMist)) - 1;
  const boards = mats.push(material(signs(), true,
    "diffuseColor.rgb /= 1.+4.3*beam;")) - 1;
  const bends = new Map();
  track.turns.forEach(([start, span, angle], i) => {
    // The signs sit between two chevrons, five metres clear of both.
    const at = Math.floor((start + span * .5) / 10) * 10 + 4;
    bends.set(at, { i, side: -Math.sign(angle) });
  });

  // Wrap the cut banks down into the gorge at both ends of each crossing.
  // The first row follows the same cross-section as the road verges.
  function abutment(d, dir, pos, quad) {
    for (const side of [-1, 1]) {
      const top = side < 0
        ? [[-6.27, 0], [-7.14, wall(d)], [-18, 10]]
        : [[6.23, .02], [13, bank(d)], [17, -16]];
      let previous;
      for (const [w, h] of top) {
        const pts = [
          pos(d, w, h),
          pos(d + 6 * dir, w, h - 7),
          pos(d + 21 * dir, w, -42),
          pos(d + 26 * dir, w, -180),
        ];
        if (previous) {
          for (let i = 0; i < 3; i++)
            quad(5, previous[i], pts[i], pts[i + 1], previous[i + 1],
              i ? 0x18162b : 0x343043, [0, 0, 1, i ? 4 : 1]);
        }
        previous = pts;
      }
    }
  }

  function segment(s, pos, strip, face, quad) {
    // Each printed plate has a readable front and back for reverse races.
    function sign(d, w, y, width, height, uv) {
      for (const dir of [-1, 1]) {
        const p = (x, h) => pos(d - dir * .03, w + x * width * dir, y + h * height);
        quad(boards, p(-.5, -.5), p(.5, -.5), p(.5, .5), p(-.5, .5), 0xffffff, uv);
      }
    }
    if (s === 28 || s === track.length - 28) {
      for (const dir of [-1, 1]) {
        face(s, dir * 5.8, 3.18, .19, 6.36, 0xa0aec4, fixtures);
        strip(dir * 5.71, dir * 5.71, 0, 6.36, 0x48526b, fixtures, 1, s, s + .19);
      }
      face(s, 0, 6.24, 11.72, .21, 0x788ca6, fixtures);
      sign(s, 0, 5.34, 7.25, 2.01, atlasUV(512, 0, 512, 142));
    }
    const bend = bends.get(s);
    if (bend) {
      const { i, side } = bend;
      face(s + 1, side * 5.85, 1.45, .108, 1.48, 0xb5c5d4, fixtures);
      sign(s + 1, side * 5.85, 2.85, 1.54, 1.54,
        atlasUV(i % 4 * 128, Math.floor(i / 4) * 128, 128, 128));
    }
    if (s % 8 === 0 || s % 8 === 2)
      strip(-.073, .073, .014, .014, 0xd1d6df, paint);
    const bridge = bridges.find(([a, b]) => s >= a && s < b);
    if (bridge) {
      if (s === bridge[0]) abutment(s, 1, pos, quad);
      if (s + 2 === bridge[1]) abutment(s + 2, -1, pos, quad);
      const arch = d => {
        const u = (d - bridge[0]) / (bridge[1] - bridge[0]);
        return 1.14 + bridge[2] * 4 * u * (1 - u);
      };
      // Cross-brace only the high span, well above the lamps and both cars.
      if (s % 16 === 0 && arch(s) > 8.2) {
        const h = arch(s);
        face(s, 0, h, 13.48, .56, 0xb73b20, fixtures);
        strip(-6.75, 6.75, h - .28, h - .28, 0x5a1d23, fixtures, 1, s - .3, s + .3);
        if (arch(s + 16) > 8.2)
          for (const m of [-1, 1])
            quad(fixtures, pos(s, -6.57 * m, h), pos(s, -6.3 * m, h),
              pos(s + 16, 6.57 * m, arch(s + 16)), pos(s + 16, 6.3 * m, arch(s + 16)),
              0x833027);
      }
      return arch;
    }
  }

  function verge(s, side, k, bridge, pos, strip, face, quad, intensity) {
    if (bridge) {
      const x = 5.88 * side;
      strip(6.26 * side, 6.26 * side, -1.05, .04, 0x542032, fixtures);
      strip(x, x, .04, .22, 0x762124, fixtures);
      strip(x, x, .82, 1.02, 0xb6341f, fixtures);
      strip(x, 6.14 * side, 1.02, 1.02, 0xf7804b, fixtures);
      face(s, side * 6, .52, .23, 1.04, 0xc94123, fixtures);
      for (let j = 0; j < 4; j++)
        strip(side * 6, side * 6, .2, .85, 0x762124, fixtures, 1,
          s + j * .5, s + j * .5 + .07);
      if (s % 8 === 0) face(s, side * 6, 1.06, .17, .10, 0xffc45c, fixtures);
      const a = bridge(s), b = bridge(s + 2);
      if (a > 1.14 || b > 1.14) {
        const d = 6.32 * side;
        quad(fixtures, pos(s, d, a - .36), pos(s, d, a + .36),
          pos(s + 2, d, b + .36), pos(s + 2, d, b - .36), 0xae351f);
        quad(fixtures, pos(s, d, a - .36), pos(s, 6.91 * side, a - .36),
          pos(s + 2, 6.91 * side, b - .36), pos(s + 2, d, b - .36), 0x671d1e);
        if (s % 8 === 0) {
          face(s, 6.58 * side, a * .5, .45, a, 0xbc3622, fixtures);
          strip(d, d, 0, a, 0x852225, fixtures, 1, s, s + .31);
        }
      }
      return;
    }
    if (Math.abs(k) > .017) {
      if (s % 8 === 0)
        strip(side * .25, side * 5, .014, .014, 0x974031, paint, 1, s, s + .82);
      strip(side * 4.68, side * 5.05, .018, .018,
        s % 4 === 0 ? 0xeae4ce : 0xd44221, paint);
    }
    if (side < 0) {
      quad(3, pos(s, -6.27, 0), pos(s, -7.14, wall(s)),
        pos(s + 2, -7.14, wall(s + 2)), pos(s + 2, -6.27, 0),
        0x594a56, [0, s / 4, 1, (s + 2) / 4], intensity);
      quad(5, pos(s, -7.14, wall(s)), pos(s, -18, 10),
        pos(s + 2, -18, 10), pos(s + 2, -7.14, wall(s + 2)),
        0x301929, [0, s / 7, 1, (s + 2) / 7], intensity);
      strip(-18, -18, 10, -180, 0x201729, 5, 10);
    } else {
      // Raise the near bank beneath the forest and let it fall away into
      // the exposed valley. Trunks always meet this surface in either view.
      quad(5, pos(s, 6.23, .02), pos(s, 13, bank(s)),
        pos(s + 2, 13, bank(s + 2)), pos(s + 2, 6.23, .02),
        0x241b2f, [0, s / 7, 1, (s + 2) / 7], intensity);
      quad(5, pos(s, 13, bank(s)), pos(s, 17, -16),
        pos(s + 2, 17, -16), pos(s + 2, 13, bank(s + 2)),
        0x19152d, [0, s / 7, 1, (s + 2) / 7], intensity);
      strip(17, 17, -16, -180, 0x15142a, 5, 10);
    }
    if (s % 4) return;
    const n = Math.sin(s * 17.1 + side * 33.2) * 4181;
    const r = n - Math.floor(n);
    const tile = Math.floor(r * 4);
    const ww = 4.3 + r * 2.7, height = 9 + r * 4 + 2 * Math.sin(s * .19);
    const floor = side < 0 ? wall(s) - 1 : bank(s) - .65;
    const [x, y, z] = pos(s, side * (ww + 5.8), floor);
    for (const a of [s * 1.3, s * 1.3 + Math.PI / 2]) {
      const dx = Math.cos(a) * ww, dz = Math.sin(a) * ww;
      quad(canopy, [x - dx, y, z - dz], [x + dx, y, z + dz],
        [x + dx, y + height, z + dz], [x - dx, y + height, z - dz],
        0xffffff, atlasUV(tile % 2 * 512, Math.floor(tile / 2) * 512, 512, 512),
        .53 + .29 * intensity[0]);
    }
  }
  return { segment, verge };
}
