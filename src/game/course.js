import { at, difficultyFor, trackFor } from "./model.js";

// Keep all time attack and standard duel records on their existing keys.
export function courseKey(options) {
  const { id } = trackFor(options);
  const level = difficultyFor(options.difficulty);
  return (options.battle && level !== "normal" ? level + "-" : "") +
    (id === "haruna" ? "" : id + "-") +
    (options.uphill ? "hc-" : "") +
    (options.rain ? "wet-" : "") +
    (options.ae86 ? "ae86-" : "") +
    [+options.battle, +options.assist, +options.manual].join("");
}

// Recreate the exact race settings for a saved time. Only show known keys
// on the leaderboard, leaving any other entries intact in the save.
export function courseFromKey(key) {
  const tags = key.split("-");
  const flags = tags.pop();
  const course = {
    track: tags.includes("iroha") ? "iroha" : "haruna",
    uphill: tags.includes("hc"),
    rain: tags.includes("wet"),
    ae86: tags.includes("ae86"),
    difficulty: difficultyFor(tags[0]),
    battle: flags[0] === "1",
    assist: flags[1] === "1",
    manual: flags[2] === "1",
  };
  return courseKey(course) === key ? course : null;
}

export function routeMap(canvas, course) {
  const { length, ends, id } = trackFor(course);
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  // Fit the same road samples used by the race. Exaggerate lateral travel a
  // little on the narrow cabinet map to keep hairpins individually legible.
  const points = [];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let s = 0; s < length + 6; s += 6) {
    const { x, z } = at(Math.min(s, length), course);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, z);
    bottom = Math.max(bottom, z);
    points.push({ x, z });
  }
  const project = ({ x, z }) => [
    width * (.14 + .72 * (x - left) / (right - left)),
    height * (.107 + .786 * (z - top) / (bottom - top)),
  ];
  ctx.clearRect(0, 0, width, height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (const pt of points) ctx.lineTo(...project(pt));
  for (const [line, color] of [[18, "#040b1a"], [12, id === "iroha" ? "#ff7525" : "#30abff"], [5, "#fffbe8"]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = line;
    ctx.stroke();
  }
  ctx.font = "italic 800 39px bar, sans-serif";
  ctx.textBaseline = "middle";
  for (const s of [0, ...ends]) {
    const [x, y] = project(at(s, course));
    const end = s === length || !s;
    ctx.beginPath();
    ctx.arc(x, y, end ? 15 : 9, 0, 2 * Math.PI);
    ctx.fillStyle = !s ? "#86ff90" : s === length ? "#ff5744" : "#ffdd4a";
    ctx.fill();
    ctx.strokeStyle = "#020a18";
    ctx.lineWidth = 5;
    ctx.stroke();
    if (end) {
      const label = s ? "FINISH" : "START";
      const rightAlign = x > width / 2;
      ctx.textAlign = rightAlign ? "right" : "left";
      ctx.fillStyle = "#f4fbff";
      const tx = x + (rightAlign ? -27 : 27);
      // Haruna's upper straight runs horizontally beneath its label.
      const ty = id === "haruna" && !rightAlign ? y - 34 : y;
      ctx.strokeText(label, tx, ty);
      ctx.fillText(label, tx, ty);
    }
  }
}
