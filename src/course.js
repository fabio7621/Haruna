import { at, ends, length } from "./model.js";

// Preserve the old keys for a dry downhill run.
export function courseKey(options) {
  return (options.uphill ? "hc-" : "") +
    (options.rain ? "wet-" : "") +
    (options.ae86 ? "ae86-" : "") +
    [+options.battle, +options.assist, +options.manual].join("");
}

export function routeMap(canvas, course) {
  const ctx = canvas.getContext("2d");
  const project = (s) => {
    const { x, z } = at(s, course);
    return [315 + x * 0.23 + z * 0.022, 480 + z * 0.138];
  };
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  for (let s = 0; s <= length; s += 8) ctx.lineTo(...project(s));
  for (const [width, color] of [[21, "#050e22"], [12, "#38baff"], [5, "#f5fbff"]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.font = "36px race";
  ctx.textBaseline = "middle";
  for (const s of [0, ...ends]) {
    const [x, y] = project(s);
    const end = s === length || !s;
    ctx.beginPath();
    ctx.arc(x, y, end ? 14 : 9, 0, 2 * Math.PI);
    ctx.fillStyle = !s ? "#86ff90" : s === length ? "#ff5744" : "#ffdd4a";
    ctx.fill();
    ctx.strokeStyle = "#020a18";
    ctx.lineWidth = 4;
    ctx.stroke();
    if (end) {
      ctx.textAlign = x > 220 ? "right" : "left";
      const label = s ? "FINISH" : "START";
      const offset = x > 220 ? [x - 24, y] : [x - 10, y - 33];
      ctx.strokeText(label, ...offset);
      ctx.fillText(label, ...offset);
    }
  }
}
