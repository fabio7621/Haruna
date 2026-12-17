// The two 1080 × 675 panels stack into one 4:5 print. Short landscape screens
// can show them side by side without changing the exported image.
export function resultCard(frame, sheet, result) {
  const card = document.createElement("canvas");
  card.width = 1080;
  card.height = 1350;
  const c = card.getContext("2d");
  const white = "#f8fbff", ice = "#accffb", gold = "#ffdc63", red = "#ff2738";
  const tc = '"Noto Sans TC", sans-serif';
  function type(value, x, y, size, color, face = tc, align = "left", max = 1020, slant = 0) {
    c.save();
    c.translate(x, y);
    c.transform(1, 0, -slant, 1, 0, 0);
    c.textAlign = align;
    c.fillStyle = color;
    c.font = (face === tc ? "800 " : "") + size + "px " + face;
    c.fillText(value, 0, 0, max);
    c.restore();
  }
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function fade(y, h, ...colors) {
    const gradient = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  }
  function band(x, y, width, h, color) {
    c.save();
    c.translate(x, y);
    c.transform(1, 0, -0.22, 1, 0, 0);
    rect(0, 0, width, h, color);
    c.restore();
  }
  function checks(x, y, count, rows, width, color) {
    c.save();
    c.translate(x, y);
    c.transform(1, 0, -0.22, 1, 0, 0);
    for (let j = 0; j < rows; j++)
      for (let i = j % 2; i < count; i += 2)
        rect(i * width, j * width, width, width, color);
    c.restore();
  }

  rect(0, 0, 1080, 1350, fade(0, 1350, "#1a3150", "#060f23", "#172945", "#060c19"));
  for (let x = -1350; x < 1080; x += 16) {
    c.fillStyle = "#96b3ff0c";
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + 3, 0);
    c.lineTo(x + 1353, 1350);
    c.lineTo(x + 1350, 1350);
    c.fill();
  }
  rect(0, 0, 1080, 10, red);
  c.save();
  c.translate(46, 31);
  c.scale(1.18, 1.18);
  c.fillStyle = red;
  c.fill(new Path2D("M0 35 35 3l9 12L56 5l14 30H57L52 19 33 35H20L37 20l-4-5L11 35Z"));
  c.restore();
  type("TOUGE", 145, 72, 56, white, "race");
  type("RUSH", 314, 72, 56, red, "race");
  checks(732, 26, 16, 3, 18, "#b5c6ec19");
  type("RACE RESULT", 1032, 69, 46, white, "race", "right");

  // Paper print with a longer white edge for the course caption.
  c.save();
  c.translate(540, 372);
  c.rotate(-0.033);
  c.shadowOffsetY = 13;
  c.shadowBlur = 20;
  c.shadowColor = "#010512c9";
  rect(-489, -260, 978, 521, fade(-260, 521, "#fffdf4", "#d9dbe3", "#fffdf4"));
  c.shadowColor = "transparent";
  c.imageSmoothingQuality = "high";
  // Keep the top of the gantry and the tyres in frame.
  c.drawImage(frame, 0, 53, 1280, 604, -475, -246, 950, 448);
  rect(-468, 218, 10, 32, red);
  type(result.route, -439, 248, 37, "#101c33", tc, "left", 592, 0.13);
  type(result.date, 458, 247, 39, "#364962", "bar", "right", 275, 0.12);

  // A bent steel loop passes behind the top edge and returns over the photo.
  c.translate(-338, -260);
  c.rotate(0.30);
  const wire = new Path2D("M-28 8V-14a29 29 0 0 1 58 0V110a22 22 0 0 1-44 0V19a14 14 0 0 1 28 0V95");
  c.lineCap = "round";
  c.shadowColor = "#000c";
  c.shadowOffsetX = 5;
  c.shadowOffsetY = 6;
  c.shadowBlur = 6;
  for (const [width, color] of [[14, "#344152"], [10, "#b3c5d0"], [5, "#f9ffff"], [2, "#c4d2e0"]]) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(wire);
    c.shadowColor = "transparent";
    c.translate(-0.8, -0.7);
  }
  c.restore();

  // Score strip. Preserve the full result for a missed gate or lost duel.
  rect(0, 675, 1080, 120, fade(675, 120, "#334e77", "#172946", "#0b142d"));
  rect(0, 675, 1080, 3, "#abc7ea");
  checks(0, 678, 11, 4, 29, "#e9efff12");
  for (let i = 0; i < 3; i++) band(10 + i * 16, 679, 10, 115, red);
  const headline = result.win ? fade(700, 74, "#fffde5", "#ffeb81", "#ffa81c") : white;
  type(result.title, 61, 762, 71, "#060919", tc, "left", 360, 0.15);
  type(result.title, 58, 757, 71, headline, tc, "left", 360, 0.15);
  const badgeX = result.title.length * 71 + 96;
  band(badgeX, 705, 194, 56, result.best ? "#e61e2e" : "#09172a");
  type(result.subtitle, badgeX + 89, 746, 35, result.best ? white : ice, "race", "center", 175);
  type(result.mode, 1024, 753, 44, white, tc, "right", 1010 - badgeX - 230, 0.12);
  rect(0, 792, 1080, 3, "#769ccc");

  const side = sheet.naturalWidth / 2;
  if (side) {
    rect(50, 833, 116, 116, "#c7d9ec");
    c.drawImage(sheet, side * (result.avatar % 2), side * Math.floor(result.avatar / 2),
      side, side, 53, 836, 110, 110);
  }
  const x = side ? 188 : 52;
  type("DRIVER", x, 856, 33, ice, "bar");
  type("Lv. " + result.level, x + 126, 856, 32, gold, "race");
  type(result.name, x, 910, 47, white, tc, "left", 525 - x, 0.10);
  type(result.car, x, 951, 33, ice, "bar", "left", 520 - x);
  band(551, 831, 3, 122, "#9cc3ef69");
  type("總時間", 602, 858, 34, ice, tc, "left", 160, 0.1);
  type("TOTAL TIME", 1020, 858, 33, ice, "race", "right");
  type(result.time, 1020, 953, 110, gold, "bar", "right", 450, 0.14);

  rect(47, 990, 986, 149, fade(990, 149, "#2d4972", "#152a49", "#0c192f"));
  rect(47, 990, 986, 3, "#86a9d3");
  rect(47, 1137, 986, 2, "#7393bf");
  const values = [result.speed, result.drift, result.distance];
  ["最高速度", "甩尾距離", "完成距離"].forEach((label, i) => {
    const center = 195 + i * 311 + (i === 2 ? 32 : 0);
    if (i) band(i * 311 + 38, 1017, 3, 96, "#93b6e080");
    type(label, center, 1044, 35, ice, tc, "center", 255, 0.09);
    type(values[i], center, 1111, 59, white, "bar", "center", i === 2 ? 338 : 260, 0.12);
  });
  for (let i = 0; i < 4; i++) {
    const center = 168 + i * 247;
    type("區段 0" + (i + 1), center, 1206, 34, ice, tc, "center", 195, 0.11);
    type(result.sections[i] ?? "—", center, 1270, 54, white, "bar", "center", 216, 0.09);
    if (i) band(center - 116, 1178, 2, 95, "#96bcec5c");
  }
  rect(0, 1311, 1080, 3, "#7c9fc5");
  rect(0, 1315, 1080, 35, "#122541");
  band(0, 1315, 682, 35, red);
  for (let i = 0; i < 4; i++) band(695 + 33 * i, 1315, 17, 35, red);
  checks(810, 1315, 18, 2, 18, "#e1eaff94");
  return card;
}
