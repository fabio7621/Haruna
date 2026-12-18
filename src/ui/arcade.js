import { clamp, limit, trackFor } from "../game/model.js";

const $ = (id) => document.getElementById(id);
const polar = (deg, r) => {
  const a = (deg * Math.PI) / 180;
  return [141 + Math.cos(a) * r, 130 + Math.sin(a) * r];
};
function arc(a, b, r) {
  return (
    "M" +
    polar(a, r).join(" ") +
    " A" +
    r +
    " " +
    r +
    " 0 " +
    (b - a > 180 ? 1 : 0) +
    " 1 " +
    polar(b, r).join(" ")
  );
}
export function dial() {
  const ticks = [];
  for (let i = 0; i <= 90; i++) {
    const deg = 150 + (i * 8) / 3;
    const major = i % 10 === 0;
    const color = i >= 74 ? "#ff523e" : "#f3f8ff";
    const point = (r) => polar(deg, r).join(" ");
    ticks.push(`<path stroke="${color}" stroke-width="${major ? 3.4 : 1.35}"
       d="M${point(116)} L${point(major ? 101 : i % 5 ? 110 : 106)}"/>`);
    if (major) {
      const [x, y] = polar(deg, 84);
      ticks.push(
        `<text x="${x}" y="${y + 8}" fill="${color}">${i / 10}</text>`,
      );
    }
  }
  $("dial").innerHTML = `<defs>
 <radialGradient id="face"><stop stop-color="#293246"/><stop offset=".63" stop-color="#090c14"/><stop offset="1" stop-color="#202837"/></radialGradient>
 <linearGradient id="rim" x2="0" y2="1"><stop stop-color="#f9fbff"/><stop offset=".23" stop-color="#70839b"/><stop offset=".65" stop-color="#151e32"/><stop offset="1" stop-color="#cad5e6"/></linearGradient>
 </defs>
 <path d="${arc(150, 390, 126)} L226 204 H56 Z" fill="url(#face)" fill-opacity=".85"/>
 <path d="${arc(150, 390, 126)}" stroke="url(#rim)" stroke-width="3"/>
 <path d="${arc(150, 390, 120)}" stroke="#8cabc8" stroke-width="1.3"/>
 <path d="${arc(150 + (240 * 7400) / 9000, 390, 120)}" stroke="#f32c25" stroke-width="7"/>
 <g text-anchor="middle" font-family="tech" font-size="22">${ticks.join("")}</g>
 <g fill="#dfeaff" text-anchor="middle" font-family="bar" font-size="19" letter-spacing="2">
   <text x="141" y="90">rpm</text><text x="141" y="109">×1000</text>
 </g>
 <g id="needle"><path fill="#ff291c" stroke="#730813" d="M108 125 141 124 266 129 266 132 141 136 108 135Z"/><path d="M141 129H263" stroke="#ffac73" stroke-width="2"/></g>
 <circle cx="141" cy="130" r="11" fill="#101722" stroke="url(#rim)" stroke-width="3"/>`;
}
export function tach(rpm) {
  $("needle").setAttribute(
    "transform",
    `rotate(${150 + (rpm * 240) / 9000} 141 130)`,
  );
  $("gear").classList.toggle("shift", rpm > 7400);
  $("rpm").textContent = Math.round(rpm) + " RPM";
}

// The launch lens widens briefly, then returns to the selected driving view.
export function launchZoom(elapsed) {
  if (elapsed >= 0.6) return 1;
  const pulse =
    elapsed < 0.1 ? 1 - (1 - elapsed / 0.1) ** 2 : ((0.6 - elapsed) / 0.5) ** 3;
  return 1 - 0.068 * pulse;
}

// The camera and wind share a gradual ramp from 45 to 130 km/h.
export function speedEffect(previous, speedKmh, dt) {
  const x = clamp((speedKmh - 45) / (130 - 45), 0, 1);
  const target = x * x * (3 - 2 * x);
  return previous + (target - previous) * (1 - Math.exp(-dt / 0.21));
}

function startSignal(value, type) {
  const launch = type === "launch";
  const lights = [3, 2, 1]
    .map((n) => `<i class="${launch || n >= value ? "lit" : ""}"></i>`)
    .join("");
  const wing = `<svg viewBox="0 0 160 88" aria-hidden="true">
    <path fill="currentColor" d="M0 31 110 27 122 41 18 38Z M15 50 122 47 110 61 36 57Z"/>
    <path fill="#ffffff" d="M0 34 116 32 120 36Z M17 54 120 50 116 55Z"/>
    <path fill="currentColor" d="M100 12h11l27 32-27 32h-11l27-32z" opacity=".65"/>
    <path fill="#fff" d="M114 5h15l31 39-31 39h-15l31-39z"/>
  </svg>`;
  return `<div class="signal ${type}">
    <div class="lamps" aria-hidden="true">${lights}</div>
    <div class="impact" aria-hidden="true"></div>
    <div class="wings" aria-hidden="true">${wing}${wing}</div>
    <div class="cut"><strong>${value}</strong></div>
  </div>`;
}

export function flash(el, value, split, course) {
  if (el.dataset.id === String(value) && (!value || el.hasChildNodes())) return;
  el.dataset.id = value;
  if (!value) {
    el.replaceChildren();
    return;
  }
  const type = split
    ? "check"
    : value === "GO!"
      ? "launch"
      : value === "FINISH"
        ? "finish"
        : "ready";
  if (type === "ready" || type === "launch") {
    el.innerHTML = startSignal(value, type);
    return;
  }
  const word = split ? "CHECK POINT" : value;
  const sub = split
    ? `<small>區段 ${value.slice(-1)}　${split}　<b>+${trackFor(course).bonus} SEC</b></small>`
    : "";
  el.innerHTML = `<div class="cut ${type}"><strong>${word}</strong>${sub}</div>`;
}

export function driverName(value) {
  return (
    Array.from(String(value ?? "").trim())
      .slice(0, 8)
      .join("") || "PLAYER"
  );
}

export function splitDelta(splits, bestSplits) {
  const i = splits.length - 1;
  if (i < 0 || bestSplits?.[i] == null) return null;
  // Match the milliseconds shown by the two clocks.
  return Math.floor(1000 * splits[i]) - Math.floor(1000 * bestSplits[i]);
}

export function courseProgress(p, cp, battle) {
  const { length, ends, id } = trackFor(p);
  const progress = $("progress");
  $("fill").style.width = (100 * p.s) / length + "%";
  if (battle) $("rivalMark").style.left = (100 * p.op) / length + "%";

  const sector = Math.min(cp, ends.length - 1);
  if (progress.dataset.sector !== String(sector) || progress.dataset.track !== id) {
    progress.dataset.track = id;
    progress.dataset.sector = sector;
    $("sectorIndex").textContent = "0" + (sector + 1);
    progress.querySelectorAll("i").forEach((marker, i) => {
      marker.style.left = (100 * ends[i]) / length + "%";
      marker.classList.toggle("passed", i < sector);
      marker.classList.toggle("next", i === sector);
    });
  }
  const remaining = String(Math.max(0, Math.ceil(ends[sector] - p.s)));
  if ($("sectorLeft").textContent !== remaining)
    $("sectorLeft").textContent = remaining;
}

// Grade the bend by its recommended speed, independent of the car's speed.
export function turnGrade(speed) {
  if (speed >= 135) return "blue";
  if (speed >= 110) return "green";
  if (speed >= 90) return "yellow";
  return "red";
}

const arrows = {
  blue: "M38 73V61Q38 44 51 34L44 28 63 31 66 51 60 44Q51 51 51 62V73Z",
  green: "M35 70V56Q35 36 54 34V25L73 40 55 55V46Q48 47 48 57V70Z",
  sharp: "M32 68V48Q32 37 43 37H55V26L78 44 55 62V51H46V68Z",
  hairpin: "M27 62V45A21 21 0 0 1 69 45V46H79L63 66 47 46H56V44A8 8 0 0 0 40 44V62Z",
};

export function turnSign(t, p) {
  const hint = $("hint");
  hint.hidden = !t;
  if (!t) return;
  const [s, , angle] = t,
    speed = limit(t, p),
    tight = Math.abs(angle) > 130;
  const curve = [s, angle, speed].join("/");
  if (hint.dataset.curve !== curve) {
    const grade = turnGrade(speed);
    hint.dataset.grade = grade;
    $("arrow").setAttribute(
      "d",
      tight ? arrows.hairpin : arrows[grade] ?? arrows.sharp,
    );
    $("arrow").setAttribute(
      "transform",
      angle < 0 ? "translate(100,0) scale(-1,1)" : "",
    );
    $("turnName").textContent =
      (angle > 0 ? "右" : "左") + (tight ? "髮夾彎" : "彎");
    $("turnLimit").textContent = speed;
    hint.dataset.curve = curve;
  }
  hint.classList.toggle("fast", p.v * 3.6 > speed + 8);
  const status = p.s < s ? Math.ceil(s - p.s) + " m" : "彎中";
  if ($("meters").textContent !== status) $("meters").textContent = status;
}
