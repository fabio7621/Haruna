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
  for (let i = 0; i <= 45; i++) {
    const deg = 151 + i * 5;
    const major = i % 5 === 0;
    const color = i >= 36 ? "#ff4837" : "#f4f8ff";
    ticks.push(
      '<path stroke="' +
        color +
        '" stroke-width="' +
        (major ? 3 : 1.4) +
        '" d="M' +
        polar(deg, 106).join(" ") +
        " L" +
        polar(deg, major ? 92 : 99).join(" ") +
        '"/>',
    );
    if (major) {
      const [x, y] = polar(deg, 80);
      ticks.push(
        '<text x="' +
          x +
          '" y="' +
          (y + 6) +
          '" fill="' +
          color +
          '" font-family="race" font-size="19" text-anchor="middle" stroke="none">' +
          i / 5 +
          "</text>",
      );
    }
  }
  $("dial").innerHTML = `<defs>
 <radialGradient id="face"><stop stop-color="#233350"/><stop offset=".74" stop-color="#050915"/><stop offset="1" stop-color="#10192b"/></radialGradient>
 <linearGradient id="rim" x2="0" y2="1"><stop stop-color="#f9fbff"/><stop offset=".23" stop-color="#70839b"/><stop offset=".65" stop-color="#151e32"/><stop offset="1" stop-color="#cad5e6"/></linearGradient>
 <linearGradient id="revColor"><stop stop-color="#93e1ff"/><stop offset=".65" stop-color="#ffed93"/><stop offset="1" stop-color="#fa381e"/></linearGradient></defs>
 <path d="${arc(150, 386, 122)} L235 193 H55 Z" stroke="#050a14" stroke-width="6" fill="url(#face)" fill-opacity=".92"/>
 <path d="${arc(150, 386, 122)}" stroke="url(#rim)" stroke-width="5"/>
 <path d="${arc(151, 376, 112)}" stroke="#36485e" stroke-width="8"/>
 <path d="${arc(331, 376, 112)}" stroke="#bb1423" stroke-width="8"/>
 <path id="rev" d="${arc(151, 376, 112)}"  stroke="url(#revColor)" stroke-width="8"/>
 ${ticks.join("")}
 <text x="141" y="86" font-size="11" text-anchor="middle" stroke="none" fill="#adbbd7" font-family="bar" letter-spacing="1">×1000 r/min</text>
 <g id="needle"><path fill="#e32022" stroke="#470913" d="M116 126 143 126 246 130 143 134 116 134Z"/><path d="M141 130H240" stroke="#ffbf73" stroke-width="1.6"/></g>
 <circle cx="141" cy="130" r="12" fill="#101722" stroke="url(#rim)" stroke-width="4"/>
 <path d="M70 147H271L256 199H55Z" fill="#050914" stroke="#8a98ad" stroke-width="2"/>
 <path d="M60 152H255L241 194H46Z" fill="#111d31"/>
 <path d="M26 135H93L74 203H7Z" fill="#d80d26" stroke="#f6f8ff" stroke-width="3"/>
 <path d="M30 139H87L81 160H24Z" fill="#ff3b38"/>
 `;
}
export function tach(rpm) {
  $("needle").setAttribute(
    "transform",
    "rotate(" + (151 + rpm * 0.025) + " 141 130)",
  );
  $("rev").setAttribute(
    "stroke-dasharray",
    (rpm / 9000) * 140 * Math.PI + " 500",
  );
  $("gear").classList.toggle("shift", rpm > 7400);
}
export function flash(el, value, opts, split) {
  if (el.dataset.id === String(value) && el.hasChildNodes()) return;
  el.dataset.id = value;
  if (!value) {
    if (el.firstChild) el.replaceChildren();
    return;
  }
  const passing = !!split,
    go = value === "GO!";
  const word = passing ? "CHECK POINT" : go ? "GO!" : value;
  const type = passing ? "check" : go ? "launch" : "ready";
  const sub = passing
    ? "區段 0" + value.slice(-1) + "　" + split
    : go
      ? "全速出擊"
      : (opts.battle ? "雙車對決" : "計時挑戰") +
        "　／　" +
        (opts.ae86 ? "AE86" : "EVO VI");
  el.innerHTML = `<div class="cut ${type}"><div class="blast"></div><div class="headline">${!passing && !go ? "<i>READY</i>" : ""}<strong>${word}</strong>${passing ? "<em>+65 SEC</em>" : ""}</div><div class="subtitle">${sub}</div></div>`;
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
