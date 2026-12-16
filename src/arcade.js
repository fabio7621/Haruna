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

export function flash(el, value, split) {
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
    ? `<small>區段 ${value.slice(-1)}　${split}　<b>+65 SEC</b></small>`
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

export function turnSign(t, p, limit) {
  const hint = $("hint");
  hint.hidden = !t;
  if (!t) return;
  const [s, , angle] = t,
    tight = Math.abs(angle) > 130,
    fast = p.v * 3.6 > limit(t) + 8;
  if (hint.dataset.curve !== String(s)) {
    $("arrow").setAttribute(
      "d",
      tight
        ? "M9 48V23C9 1 42 1 42 23V38M31 28L42 40L53 28"
        : "M10 48V28Q10 16 22 16H45M35 5L47 16L35 28",
    );
    $("arrow").setAttribute(
      "transform",
      angle < 0 ? "translate(56,0) scale(-1,1)" : "",
    );
    $("turnName").textContent =
      (angle > 0 ? "右" : "左") + (tight ? "髮夾彎" : "彎");
    $("turnLimit").textContent = limit(t) + " km/h";
    hint.dataset.curve = s;
  }
  hint.classList.toggle("fast", fast);
  $("meters").textContent =
    p.s < s ? Math.ceil(s - p.s) + " m" : fast ? "減速" : "彎中";
}
