import { drivers, columns, createReactions } from "./ui/reactions.js";
import { loadPlayers, maxPlayers, newPlayer, recordFinish, savePlayer } from "./game/players.js";
import { flipCard } from "./ui/card-flip.js";
import { rankings } from "./ui/rankings.js";
import { bindSteering, guardGameGestures, throttle, wheelSizes, lockDistances } from "./input/steering.js";
import { keyAction, keymap, keyText, keyboardSettings, shortcutTitles } from "./input/keyboard.js";
import { createController } from "./input/gamepad.js";
import { loadCars, ModelLoadError } from "./scene/cars/load.js";
import {
  dial,
  tach,
  flash,
  launchZoom,
  speedEffect,
  courseProgress,
  turnSign,
  driverName,
  splitDelta,
} from "./ui/arcade.js";
import { courseKey, routeMap } from "./game/course.js";
import { createEngine } from "./audio/engine.js";
import { createSkid } from "./audio/skid.js";
import { deck, cue } from "./audio/music.js";
import { createScene } from "./scene/scene.js";
import { resultCard } from "./ui/result.js";
import { prepareShare } from "./ui/share.js";
import { signText } from "./scene/track/iroha.js";
import {
  at,
  difficultyFor,
  exitBoostDuration,
  rivalLevels,
  trackFor,
  nextTurn,
  initial,
  tick,
  clamp,
} from "./game/model.js";
const $ = (id) => document.getElementById(id);
// Canvas road signs are drawn once, before any kana appear in the DOM.
const signFont = document.fonts.load('800 48px "Noto Sans TC"', signText).catch(() => {});
const pad = createController(navigator);
const deadZones = [0.06, 0.12, 0.2, 0.3];
const icons = {
  auto: "M3 11l2-6h14l2 6m-18 0h18l1 2v5H2v-5ZM3 18v2h3v-2m12 0v2h3v-2M5 14h2m10 0h2m-9 1h4",
  music:
    "M9 17V5l11-2v12m0-8L9 9m0 8a3 2.6 0 1 1-6 0 3 2.6 0 1 1 6 0m11-2a3 2.6 0 1 1-6 0 3 2.6 0 1 1 6 0",
  play: "m7 4 13 8-13 8Z",
  stop: "M5 5h14v14H5Z",
  sound: "M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14",
  mute: "M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6",
  gear: "M10 2h4l.7 2.5 2 .9L19 4.2 21.8 7l-1.2 2.3.9 2L23 12v2l-2.2 1-.9 2 .8 2-2.7 2.5-2.6-1-1.4.5-.5 1.5h-4L9 20.4l-2-.9-2.1.9L2.2 18l1.2-2.6L2.5 13 1 12.5v-3L3.3 9l.8-1.6L3 5.5 6 3.2l2 1.2 1.5-.5z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
  full: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  rain: "M7 15a4 4 0 1 1 .2-8 6 6 0 0 1 11.4 1A3.5 3.5 0 0 1 18 15M9 13l-3 7m8-7-3 7m8-3-2 4",
  descent: "M2 3h7l9 9 4-4v13H9l5-5ZM2 10l9 9H7l-5-5Z",
  climb: "M2 21h7l9-9 4 4V3H9l5 5ZM2 14l9-9H7l-5 5Z",
  reverse: "M3 21V10a8 8 0 0 1 16 0v2h4l-6.5 8L10 12h4v-2a3 3 0 0 0-6 0v11Z",
  moon: "M20.8 13.3A9 9 0 0 1 10.7 3.2 9 9 0 1 0 20.8 13.3Z",
  flag: "M4 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0M4 8.5q4-2 8 0t8 0M9 2.3v10.9M15 4v10.8",
  double: "m5 6 6 6-6 6m8-12 6 6-6 6",
  right: "m9 5 7 7-7 7",
  switch: "m8 7-5 5 5 5m8-10 5 5-5 5",
  pad: "M9 6h6q5-2 6 5l1 6q-1 5-6-1H8q-5 6-6 1l1-6q1-7 6-5ZM6 11h4m-2-2v4m7-1h.1m2.9-2h.1",
  clock: "M12 6a8 8 0 1 0 0 16 8 8 0 1 0 0-16M10 2h4m-2 0v4m6 2 2-2m-8 8 3-4",
  trophy:
    "M6 3h12v6a6 6 0 1 1-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-4 1h8",
  cam: "M2 7h5l2-3h6l2 3h5v13H2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  pause: "M8 5v14M16 5v14",
  close: "M6 6l12 12M6 18 18 6",
  battle: "M4 20V4m16 16V4M5 4l9 4-9 4m14-2-7 4 7 4",
  share: "M8 9H4v12h16V9h-4M12 15V2m-4 4 4-4 4 4",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
  download: "M12 3v12m-5-5 5 5 5-5M3 15v6h18v-6",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"' +
  (["descent", "climb", "reverse"].includes(k) ? ' class="grade-arrow"' : '') +
  '><path d="' +
  icons[k] +
  '"/></svg>';
document
  .querySelectorAll("[data-i]")
  .forEach((b) => (b.innerHTML = icon(b.dataset.i)));
let opts = {
  track: "haruna",
  ae86: true,
  uphill: false,
  rain: false,
  music: true,
  sound: true,
  battle: false,
  difficulty: "normal",
  manual: false,
  autoGas: false,
  deadZone: 0.12,
  assist: true,
  view: 0,
};
try {
  opts = { ...opts, ...JSON.parse(localStorage.getItem("touge-v1")) };
} catch {}
loadPlayers(opts);
const currentPlayer = () => opts.players[opts.activePlayer];
const steering = bindSteering($("steering"), () => currentPlayer().steeringLock);
window.addEventListener("resize", steering.reset);
const touchLayout = matchMedia("(pointer: coarse), (max-width: 800px)");
opts.track = trackFor(opts).id;
opts.difficulty = difficultyFor(opts.difficulty);
if (!deadZones.includes(opts.deadZone)) opts.deadZone = 0.12;
const save = () => {
  try {
    localStorage.setItem("touge-v1", JSON.stringify(opts));
  } catch {}
};
const autoGas = $("autoGas");
const coarsePointer = matchMedia("(pointer: coarse)");
function syncAutoGas() {
  autoGas.hidden = !coarsePointer.matches;
  autoGas.setAttribute("aria-checked", opts.autoGas);
  autoGas.querySelector("span").textContent = opts.autoGas ? "ON" : "OFF";
}
autoGas.onclick = () => {
  opts.autoGas = !opts.autoGas;
  syncAutoGas();
  save();
  ping();
};
coarsePointer.addEventListener("change", syncAutoGas);
syncAutoGas();
const record = () => courseKey(opts);
const direction = (course) =>
  !course.uphill ? "下坡" : course.track === "iroha" ? "逆走" : "上坡";
const conditions = (course) =>
  direction(course) + "・" + (course.rain ? "雨" : "晴") + "・夜";
const fmt = (t) =>
  t == null
    ? "--'--\"---"
    : String(Math.floor(t / 60)).padStart(2, "0") +
      "'" +
      String(Math.floor(t % 60)).padStart(2, "0") +
      '"' +
      String(Math.floor(t * 1000) % 1000).padStart(3, "0");
const views = ["追車", "遠景", "保桿"];
let state = "home",
  p,
  draw,
  elapsed,
  left,
  cp,
  splits,
  previousSplits,
  go,
  rush = 0,
  last = 0,
  msg = 0,
  keys = new Set(),
  accum = 0;
let previewing = false;
let turbo,
  music,
  audio,
  mix,
  engine,
  skid,
  rainNoise,
  sprayNoise,
  wind,
  fastWind,
  railWind;
function initAudio() {
  if (!opts.sound || !window.AudioContext) return;
  if (audio) {
    audio.resume();
    return;
  }
  audio = new AudioContext();
  mix = audio.createGain();
  mix.gain.value = 0.34;
  mix.connect(audio.destination);
  music = deck(audio, mix, () => {
    previewing = false;
    $("preview").disabled = true;
    $("previewText").textContent = "音樂無法載入";
  });
  let buf = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  turbo = buf;
  let data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  function noise(freq, q) {
    let src = audio.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    let f = audio.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    let g = audio.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(mix);
    src.start();
    return g;
  }
  engine = createEngine(audio, mix, buf);
  skid = createSkid(audio, mix, buf);
  wind = noise(390, 0.8);
  fastWind = noise(1250, 0.65);
  railWind = noise(760, 1.1);
  rainNoise = noise(3500, 0.65);
  sprayNoise = noise(1050, 1.1);
}
function ping(freq = 600, t = 0.11) {
  if (!audio || !opts.sound) return;
  let o = audio.createOscillator(),
    g = audio.createGain(),
    n = audio.currentTime;
  o.frequency.value = freq;
  o.connect(g).connect(mix);
  g.gain.setValueAtTime(0.35, n);
  g.gain.exponentialRampToValueAtTime(0.001, n + t);
  o.start();
  o.stop(n + t);
}
function volume() {
  if (!audio) return;
  let run = state === "race" || state === "ready",
    n = audio.currentTime;
  const playing = opts.sound && opts.music;
  music(
    previewing
      ? "preview"
      : playing && state === "race"
        ? "race"
        : state === "paused" ||
            state === "race" ||
            (state === "ready" && playing)
          ? "hold"
          : "stop",
  );
  engine(run && opts.sound ? p : null, run ? control().gas : 0, n);
  wind.gain.setTargetAtTime(run ? p.v * 0.007 : 0, n, 0.07);
  fastWind.gain.setTargetAtTime(
    run && opts.sound ? 0.105 * rush * Math.min(1, p.v / 34) : 0,
    n,
    0.1,
  );
  // A short rush of air at each reflector post, strongest beside the rail.
  const nearRail = run && opts.sound && !p.hit ? clamp((Math.abs(p.w) - 3) / 1.4, 0, 1) : 0;
  const post = nearRail ? Math.max(0, Math.cos((p.uphill ? trackFor(p).length - p.s : p.s) * Math.PI / 6)) ** 4 : 0;
  railWind.gain.setTargetAtTime(nearRail * rush * post * 0.33, n, 0.032);
  const wet = run && p.rain && opts.sound;
  rainNoise.gain.setTargetAtTime(wet ? 0.085 : 0, n, 0.045);
  sprayNoise.gain.setTargetAtTime(
    wet ? Math.min(p.v / 36, 1) * (0.37 + Math.abs(p.slip) * 0.42) : 0,
    n, 0.065,
  );
  skid(state === "race" && opts.sound ? p : null, n);
}
function previewUI() {
  $("preview").setAttribute("aria-pressed", previewing);
  $("preview").setAttribute(
    "aria-label",
    previewing ? "停止試聽" : "試聽 REDLINE 33",
  );
  $("previewIcon").innerHTML = icon(previewing ? "stop" : "play");
  if (!$("preview").disabled)
    $("previewText").textContent = previewing
      ? "NOW PLAYING"
      : "EUROBEAT　160 BPM";
}
function effect(kind) {
  if (audio && opts.sound) cue(audio, mix, turbo, kind);
}
$("preview").onclick = () => {
  if (!opts.sound) toggleSound();
  initAudio();
  if (!audio) return;
  previewing = !previewing;
  previewUI();
  volume();
};
function musicIcon() {
  $("musicKey").innerHTML = icon("music");
  $("musicKey").setAttribute("aria-pressed", !!(opts.music && opts.sound));
}
function toggleMusic() {
  const enable = !(opts.music && opts.sound);
  if (enable && !opts.sound) toggleSound();
  opts.music = enable;
  musicIcon();
  save();
  volume();
  if (!$("notice").firstElementChild)
    note(opts.music ? "♫  REDLINE 33" : "配樂關閉", 1);
}
$("musicKey").onclick = toggleMusic;
let react, hideQuipAt;
const lineIndex = drivers.map(() => ({ impact: 0, passed: 0, lead: 0 }));
const rivalIndex = () => (currentPlayer().avatar + 1) % drivers.length;
const portraits = ["0 0", "100% 0", "0 100%", "100% 100%"];
document.body.style.setProperty("--driver-sheet", "url(" + $("driverSheet").src + ")");
function expression(face, avatar, event) {
  face.classList.toggle("expressive", !!event);
  if (event)
    face.style.setProperty(
      "--frame",
      columns[event] * 50 + "% " + (avatar * 100) / 3 + "%",
    );
}
function nextLine(avatar, event) {
  const lines = drivers[avatar][event];
  return lines[lineIndex[avatar][event]++ % lines.length];
}
function reaction(event) {
  const bubble = $("quip");
  bubble.hidden = !event;
  if (!event) {
    hideQuipAt = 0;
    return;
  }
  const { avatar } = currentPlayer();
  expression(bubble.querySelector(".portrait"), avatar, event);
  $("quipLine").textContent = nextLine(avatar, event);
  hideQuipAt = elapsed + 1.25;
}
function setCondition(button, title, glyph, name, code) {
  button.setAttribute("aria-label", title + "，目前" + name);
  button.innerHTML = icon(glyph) + "<span>" + name + "<small>" + code + "</small></span>" + icon("switch");
}
const levels = Object.keys(rivalLevels);
const levelButtons = levels.map((level, index) => {
  const button = document.createElement("button");
  button.dataset.difficulty = level;
  button.textContent = rivalLevels[level].label;
  button.onclick = () => {
    opts.difficulty = level;
    refresh();
    initAudio();
    ping(520 + index * 150);
  };
  $("difficulty").append(button);
  return button;
});
function levelIndex(step = 0) {
  return (levels.indexOf(opts.difficulty) + step + levels.length) % levels.length;
}
function refresh() {
  syncKeyboard();
  $("hud").dataset.wheel = currentPlayer().wheelSize;
  const track = trackFor(opts), iroha = track.id === "iroha";
  const label = direction(opts);
  const grade = !opts.uphill ? "DOWNHILL" : iroha ? "REVERSE" : "HILL CLIMB";
  const summary = track.name + "・" + conditions(opts);
  document.title = track.name + "｜TOUGE RUSH";
  $("home").classList.toggle("iroha", iroha);
  $("harunaTitle").hidden = iroha;
  $("irohaTitle").toggleAttribute("hidden", !iroha);
  $("mapTitle").textContent = track.name;
  $("course").setAttribute("aria-label", "賽道選擇 " + summary);
  if ($("courseStatus").textContent !== summary) $("courseStatus").textContent = summary;
  $("courseName").textContent = track.english;
  $("courseKm").textContent = (track.length / 1000).toFixed(1) + " km";
  document.querySelector(".boot-course").textContent = track.english + " " + grade;
  const arrow = !opts.uphill ? "descent" : iroha ? "reverse" : "climb";
  setCondition($("routeLabel"), "切換方向", arrow, label, grade);
  setCondition($("skyLabel"), "切換天候", opts.rain ? "rain" : "moon",
    opts.rain ? "雨夜" : "晴夜", opts.rain ? "WET" : "DRY");
  $("home").classList.toggle("rainy", opts.rain);
  $("introCourse").textContent = summary;
  $("routeHud").textContent = label + (opts.rain ? " 雨" : " 晴");
  $("playerNumber").textContent = "P" + (opts.activePlayer + 1);
  setDriver($("profile"), currentPlayer());
  setDriver($("hud"), currentPlayer());
  $("raceType").textContent = opts.battle ? "雙車追走・" + rivalLevels[opts.difficulty].label : "計時挑戰";
  musicIcon();
  previewUI();
  $("home").classList.toggle("trueno", opts.ae86);
  const modelCode = opts.ae86 ? "AE86" : "EVO IV";
  $("modelCode").textContent = modelCode;
  $("vehicle").setAttribute("aria-label", "選擇車輛 " + modelCode);
  $("evoBrand").hidden = opts.ae86;
  $("truenoBrand").hidden = !opts.ae86;
  $("sound").innerHTML = icon(opts.sound ? "sound" : "mute");
  $("sound").setAttribute("aria-pressed", opts.sound);
  $("timeAttack").setAttribute("aria-pressed", !opts.battle);
  $("mode").setAttribute("aria-pressed", opts.battle);
  $("difficulty").hidden = !opts.battle;
  for (const button of levelButtons)
    button.setAttribute("aria-pressed", button.dataset.difficulty === opts.difficulty);
  $("auto").setAttribute("aria-pressed", !opts.manual);
  $("manual").setAttribute("aria-pressed", opts.manual);
  $("hud").classList.toggle("duel", opts.battle);
  document
    .querySelector(".rival-face")
    .style.setProperty("--portrait", portraits[rivalIndex()]);
  save();
}
$("vehicle").onclick = () => {
  opts.ae86 = !opts.ae86;
  refresh();
  initAudio();
  ping(opts.ae86 ? 740 : 560);
};
function toggleSound() {
  opts.sound = !opts.sound;
  if (!opts.sound) {
    previewing = false;
    volume();
  }
  initAudio();
  if (mix) mix.gain.value = opts.sound ? 0.34 : 0;
  refresh();
  ping();
}
$("sound").onclick = toggleSound;
$("timeAttack").onclick = () => selectMode(false);
$("mode").onclick = () => selectMode(true);
$("auto").onclick = () => selectTransmission(false);
$("manual").onclick = () => selectTransmission(true);
function selectTransmission(manual) {
  initAudio();
  opts.manual = manual;
  refresh();
  ping(manual ? 840 : 620);
}
function selectMode(battle) {
  initAudio();
  opts.battle = battle;
  refresh();
  ping(battle ? 510 : 750);
}
$("fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    modal(
      "全螢幕",
      "DISPLAY",
      "<p>此瀏覽器不支援網頁全螢幕。可使用瀏覽器選單切換全螢幕。</p>",
    );
  }
};
const panel = $("panel");
let back;
function modal(title, en, content, buttons = [], close = () => panel.close()) {
  panel.className = "";
  back = close;
  panel.innerHTML =
    "<h2>" +
    title +
    "<small>" +
    en +
    '</small></h2><button class="close" aria-label="關閉">' +
    icon("close") +
    "</button>" +
    content;
  panel.querySelector(".close").onclick = close;
  for (let [text, fn, cls = "option"] of buttons) {
    let b = document.createElement("button");
    b.className = cls;
    b.innerHTML = text;
    b.onclick = fn;
    panel.append(b);
  }
  if (!panel.open) panel.showModal();
  panel.querySelector(".action,.option")?.focus({ preventScroll: true });
}
panel.oncancel = (e) => {
  e.preventDefault();
  back();
};
panel.onclick = (e) => {
  if (e.target === panel) {
    let b = panel.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      back();
  }
};
function setDriver(root, { name, avatar, level, bests }) {
  root.style.setProperty("--portrait", portraits[avatar]);
  for (const field of root.querySelectorAll("[data-name]"))
    field.textContent = name;
  for (const field of root.querySelectorAll("[data-level]"))
    field.textContent = level;
  for (const field of root.querySelectorAll("[data-best]"))
    field.textContent = fmt(bests[record()]);
  for (const field of root.querySelectorAll("[data-car]"))
    field.textContent = opts.ae86
      ? "TRUENO GT-APEX (AE86)"
      : "LANCER EVOLUTION IV";
}
$("entry").append($("driverCard").content.cloneNode(true));
$("leaderboard").onclick = () => {
  modal("排行榜", "RANKING", $("rankingView").innerHTML);
  panel.className = "rankings";
  rankings(panel, opts, portraits, fmt);
};
$("profile").onclick = () => {
  let index = opts.activePlayer;
  let player = currentPlayer(), avatar = player.avatar;
  modal(
    "玩家字卡",
    "DRIVER　" + opts.players.length + " / " + maxPlayers,
    `
    <div id="roster" role="group" aria-label="切換玩家"></div>
    <div class="driver-sample"><div id="cardPreview"></div>
      <div id="emotes" role="group" aria-label="試看車手表情">
        <button data-face="impact">撞車</button><button data-face="passed">被超車</button><button data-face="lead">超車</button>
      </div><div id="sampleLine" aria-live="polite"></div></div>
    <form id="editDriver">
      <label for="nickname">車手名稱 <small>最多 8 個字</small></label>
      <input id="nickname" maxlength="8" placeholder="PLAYER" autocomplete="off">
      <div class="choices"></div>
      <button class="action" type="submit">儲存字卡</button>
    </form>`,
  );
  panel.className = "editor";
  panel.scrollTop = 0;
  const preview = $("cardPreview"), input = $("nickname"), roster = $("roster");
  preview.append($("driverCard").content.cloneNode(true));
  const updatePreview = () => setDriver(preview, {
    ...player, name: driverName(input.value), avatar,
  });
  input.oninput = updatePreview;
  let mood;
  function showSample(kind) {
    mood = kind;
    expression(preview.querySelector(".portrait"), avatar, kind);
    $("sampleLine").textContent = kind
      ? "「" + drivers[avatar][kind][0] + "」"
      : "點選上方按鈕試看表情";
    for (const button of $("emotes").children)
      button.setAttribute("aria-pressed", button.dataset.face === kind);
  }
  for (const button of $("emotes").children)
    button.onclick = () =>
      showSample(mood === button.dataset.face ? null : button.dataset.face);
  const choices = panel.querySelector(".choices");
  ["藍色外套男車手", "紅色外套女車手", "銀髮男車手", "黃衣女車手"].forEach(
    (label, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "portrait";
      button.setAttribute("aria-label", label);
      button.onclick = () => {
        choices.children[avatar].setAttribute("aria-pressed", false);
        avatar = i;
        showSample(mood);
        button.setAttribute("aria-pressed", true);
        updatePreview();
      };
      choices.append(button);
    },
  );
  function showPlayer() {
    const adding = index === opts.players.length;
    player = opts.players[index] ?? newPlayer(index);
    avatar = player.avatar;
    input.value = player.name;
    $("editDriver").querySelector(".action").textContent = adding ? "建立並使用" : "儲存字卡";
    [...roster.children].forEach((button, i) =>
      button.setAttribute("aria-pressed", i === index));
    [...choices.children].forEach((button, i) =>
      button.setAttribute("aria-pressed", i === avatar));
    showSample(null);
    updatePreview();
  }
  for (let i = 0; i < Math.min(maxPlayers, opts.players.length + 1); i++) {
    const button = document.createElement("button");
    const saved = opts.players[i];
    if (saved) {
      button.innerHTML = '<i>P' + (i + 1) + '</i><span></span>';
      button.lastElementChild.textContent = saved.name;
      button.title = saved.name;
    } else {
      button.className = "add-player";
      button.innerHTML = '<i aria-hidden="true">＋</i><span>新增玩家</span>';
    }
    button.onclick = () => {
      if (index === i) return;
      const step = i - index;
      index = i;
      flipCard(preview, () => {
        if (saved) {
          opts.activePlayer = i;
          refresh();
        }
        showPlayer();
      }, step);
      if (!saved && !coarsePointer.matches) input.select();
    };
    roster.append(button);
  }
  roster.onkeydown = event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const n = roster.children.length;
    const next = roster.children[(index + (event.key === "ArrowLeft" ? -1 : 1) + n) % n];
    next.focus();
    next.click();
  };
  $("editDriver").onsubmit = (event) => {
    event.preventDefault();
    if (!savePlayer(opts, index, input.value, avatar)) return;
    refresh();
    panel.close();
  };
  showPlayer();
  roster.children[index].focus({ preventScroll: true });
};
// Home switches apply immediately. The course dialog keeps a separate draft.
const trackOrder = Array.from($("courseSelect").content.querySelectorAll("[data-track]"),
  button => button.dataset.track);
function switchTrack(step) {
  const index = trackOrder.indexOf(opts.track);
  opts.track = trackOrder[(index + step + trackOrder.length) % trackOrder.length];
  refresh();
  initAudio();
  ping(step > 0 ? 820 : 640);
  if (!reduceMotion.matches) {
    $("course").querySelector(".course-art").animate([
      { transform: `translateX(${step * 7}%)`, opacity: 0.42, filter: "brightness(2)" },
      { transform: "translateX(0)", opacity: 1, filter: "brightness(1)" },
    ], { duration: 195, easing: "cubic-bezier(.15,.78,.32,1)" });
  }
}
$("prevCourse").onclick = () => switchTrack(-1);
$("nextCourse").onclick = () => switchTrack(1);
for (const [id, key] of [["routeLabel", "uphill"], ["skyLabel", "rain"]]) {
  $(id).onclick = () => {
    opts[key] = !opts[key];
    refresh();
    initAudio();
    ping(opts[key] ? 760 : 590);
  };
}
let swipe, swiped = false;
$("course").onpointerdown = e => {
  if (!e.isPrimary || e.button !== 0) return;
  swiped = false;
  swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
  e.currentTarget.setPointerCapture(e.pointerId);
};
$("course").onpointerup = e => {
  if (swipe?.id !== e.pointerId) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  swipe = null;
  swiped = Math.max(Math.abs(dx), Math.abs(dy)) > 32;
  if (swiped && Math.abs(dx) > Math.abs(dy) * 1.5) switchTrack(dx < 0 ? 1 : -1);
};
$("course").onpointercancel = () => { swipe = null; };
$("course").onclick = async (event) => {
  if (swiped && event?.detail) return;
  const draft = { ...opts };
  modal("賽道選擇", "COURSE SELECT", $("courseSelect").innerHTML);
  panel.className = "course-select";
  const canvas = $("coursePreview");
  const choices = panel.querySelectorAll('[role="group"] button');
  const option = b => "track" in b.dataset ? "track" : "rain" in b.dataset ? "rain" : "uphill";
  const value = (b, key) => key === "track" ? b.dataset.track : b.dataset[key] === "1";
  panel.querySelectorAll("[data-i]").forEach((el) => el.innerHTML = icon(el.dataset.i));
  let models, ready = false;
  function show() {
    const track = trackFor(draft), iroha = track.id === "iroha";
    for (const b of choices) {
      const key = option(b);
      b.setAttribute("aria-pressed", value(b, key) === draft[key]);
    }
    $("location").textContent = iroha ? "栃木・日光" : "群馬・榛名";
    $("returnIcon").innerHTML = icon(iroha ? "reverse" : "climb");
    $("returnLabel").textContent = iroha ? "逆走" : "上坡";
    $("returnCode").textContent = iroha ? "REV" : "HC";
    $("routeLength").textContent = (track.length / 1000).toFixed(1);
    $("turnCount").textContent = track.turns.length;
    $("routeMap").setAttribute("aria-label", track.name + direction(draft) + "路線圖");
    $("courseBest").textContent = fmt(currentPlayer().bests[courseKey(draft)]);
    $("condition").textContent = conditions(draft);
    const section = draft.uphill ? 2 : 3;
    $("courseAdvice").textContent = iroha
      ? `第 ${section} 區段連續 9 彎，` + (draft.rain ? "濕地提早煞車，出彎緩補油。" : "先收油再切入髮夾彎。")
      : draft.rain
        ? "濕地抓地力降低，提早煞車，出彎時漸進補油。"
        : `第 ${section} 區段連續髮夾彎，` + (draft.uphill ? "上坡出彎提早補油。" : "下坡入彎前先減速。");
    routeMap($("routeMap"), draft);
    if (ready) preview();
  }
  function preview() {
    if (!panel.open || !canvas.isConnected) return;
    const car = initial(draft.ae86, draft);
    car.s = trackFor(draft).preview[+draft.uphill];
    car.v = 25;
    const game = $("game");
    // A short, wide photo crops the chase view. Widen the lens to keep
    // both the rear bumper and the tops of the bridges inside the frame.
    const visible = (game.width / game.height) * (canvas.clientHeight / canvas.clientWidth);
    const zoom = game.width < game.height ? 0.82 : clamp(1.45 * visible, 0.6, 1);
    draw.select(models, draft);
    draw(car, 0, false, 0, null, zoom);
    canvas.width = game.width;
    canvas.height = game.height;
    canvas.getContext("2d").drawImage(game, 0, 0);
  }
  for (const b of choices) {
    b.onclick = () => {
      initAudio();
      ping(680);
      const key = option(b);
      if (draft[key] === value(b, key)) return;
      draft[key] = value(b, key);
      show();
    };
  }
  $("applyCourse").onclick = () => {
    initAudio();
    opts.track = draft.track;
    opts.uphill = draft.uphill;
    opts.rain = draft.rain;
    refresh();
    panel.close();
    ping(880);
    $("start").focus({ preventScroll: true });
  };
  show();
  panel.querySelector('[data-track][aria-pressed="true"]').focus();
  try {
    [models] = await Promise.all([
      loadCars(draft.ae86),
      $("sky").decode(),
      document.fonts.ready,
      signFont,
    ]);
    if (!panel.open || !canvas.isConnected) return;
    draw ??= createScene($("game"), reduceMotion);
    ready = true;
    show();
    window.addEventListener("resize", preview);
    panel.addEventListener("close", () => window.removeEventListener("resize", preview), { once: true });
  } catch (error) {
    console.error("Course preview unavailable", error);
    canvas.hidden = true;
  }
};
function moveCourse(horizontal, step) {
  const rows = [...panel.querySelectorAll('[role="group"]'), $("applyCourse")];
  const row = rows.findIndex(item => item.contains(document.activeElement));
  if (horizontal && row >= 0 && row < rows.length - 1) {
    const buttons = [...rows[row].querySelectorAll("button")];
    const index = buttons.indexOf(document.activeElement);
    const next = buttons[(index + step + buttons.length) % buttons.length];
    next.focus();
    next.click();
  } else {
    const next = rows[row < 0 ? 0 : (row + step + rows.length) % rows.length];
    (next.querySelector('[aria-pressed="true"]') || next).focus();
  }
}
let bindings;
function syncKeyboard() {
  bindings = keymap(currentPlayer().bindings);
  shortcutTitles(bindings);
}
const wheelNames = ["小型", "標準", "大型"];
function steeringSettings() {
  const player = currentPlayer();
  let { wheelSize, steeringLock } = player;
  const leave = () => {
    if (state === "paused") pauseMenu();
    else settings();
  };
  modal(
    "手機轉向",
    "STEERING",
    $("steeringView").innerHTML,
    [["套用設定", () => {
      Object.assign(player, { wheelSize, steeringLock });
      $("hud").dataset.wheel = wheelSize;
      save();
      ping();
      leave();
    }, "action"]],
    leave,
  );
  panel.className = "steering-settings";
  $("wheelDriver").textContent = player.name;
  const demo = $("wheelDemo");
  const value = $("wheelValue");
  demo.append($("steering").querySelector(".steering-rail").cloneNode(true));
  const preview = bindSteering(demo, () => steeringLock);
  function readout() {
    const n = Math.round(preview.axis * 100);
    value.textContent = (n < 0 ? "← " : n > 0 ? "→ " : "") + Math.abs(n) + "%";
  }
  for (const event of ["pointermove", "pointerup", "pointercancel", "lostpointercapture"])
    demo.addEventListener(event, readout);
  function choices(id, labels, selected, apply) {
    const group = $(id);
    function select(index) {
      preview.reset();
      readout();
      apply(index);
      [...group.children].forEach((b, i) => b.setAttribute("aria-pressed", i === index));
    }
    labels.forEach((text, i) => {
      const button = document.createElement("button");
      button.textContent = text;
      button.onclick = () => select(i);
      group.append(button);
    });
    select(selected);
  }
  choices("wheelSizes", wheelNames, wheelSizes.indexOf(wheelSize), i => {
    wheelSize = wheelSizes[i];
    demo.dataset.wheel = wheelSize;
  });
  choices("wheelResponse", ["低", "標準", "高"], lockDistances.indexOf(steeringLock), i => {
    steeringLock = lockDistances[i];
  });
  panel.scrollTop = 0;
}
function settings() {
  const sizeName = wheelNames[wheelSizes.indexOf(currentPlayer().wheelSize)];
  const touchOption = touchLayout.matches
    ? `<button id="steeringSetup" class="option split">手機轉向<span>方向盤・${sizeName}</span></button>`
    : "";
  let options = [
    ["變速箱", "manual", opts.manual ? "手排 MT" : "自排 AT"],
    ["轉向輔助", "assist", opts.assist ? "開啟" : "低輔助"],
    ["追走對手強度", "difficulty", rivalLevels[opts.difficulty].label],
    ["起始視角", "view", views[opts.view]],
    ["背景音樂", "music", opts.music ? "開啟" : "關閉"],
    ["總音效", "sound", opts.sound ? "開啟" : "關閉"],
  ];
  modal(
    "遊戲設定",
    "SETTINGS",
    `<p>點選各項即可切換。對手強度只影響雙車追走，各強度的最佳成績分開儲存。</p>
    ${touchOption}
    <button id="keyboardSetup" class="option split">鍵盤設定<span>自訂按鍵</span></button>
    <button id="padSetup" class="option split">手把設定<span id="padStatus"></span></button>`,
    options.map(([n, k, v], index) => [
      n + "<span>‹　" + v + "　›</span>",
      () => {
        if (k === "sound") toggleSound();
        else if (k === "difficulty") opts.difficulty = levels[levelIndex(1)];
        else opts[k] = k === "view" ? (opts.view + 1) % 3 : !opts[k];
        refresh();
        settings();
        panel.querySelectorAll(".game-option")[index].focus();
      },
      "option split game-option",
    ]),
  );
  if ($("steeringSetup")) $("steeringSetup").onclick = steeringSettings;
  $("keyboardSetup").onclick = () => keyboardSettings({
    modal, panel, player: currentPlayer(),
    apply(draft) {
      currentPlayer().bindings = draft;
      syncKeyboard();
      save();
      ping();
    },
    back() {
      settings();
      $("keyboardSetup").focus();
    },
  });
  $("padSetup").onclick = controllerSettings;
  updateControllerPanel();
}
$("settings").onclick = settings;
function updateControllerPanel() {
  const status = $("padStatus");
  if (!status) return;
  const label = {
    waiting: "按手把任一鍵連線",
    connected: pad.name + " 已連線",
    unavailable: "瀏覽器未開放手把",
    unmapped: "非標準按鍵配置",
  }[pad.status];
  if (status.textContent !== label) status.textContent = label;
  if (!panel.classList.contains("controller")) return;
  for (const key of ["axis", "gas", "brake"]) {
    const meter = $("pad-" + key);
    const value = Math.round(100 * pad.input[key]);
    if (meter.getAttribute("aria-valuenow") !== String(value)) {
      meter.setAttribute("aria-valuenow", value);
      meter.style.setProperty("--level", value / 100);
      meter.nextElementSibling.textContent = value + "%";
    }
  }
}
function controllerSettings() {
  const meter = (key, label) =>
    `<div>${label}<span id="pad-${key}" role="meter" aria-label="${label}"
      aria-valuemin="${key === "axis" ? -100 : 0}" aria-valuemax="100"
      aria-valuenow="0"></span><b>0%</b></div>`;
  modal(
    "手把設定",
    "GAMEPAD",
    `<div class="pad-calibration"><div id="padStatus" role="status"></div>
    <p>先用藍牙或 USB 連接 Xbox 或 PlayStation 手把，再按任一鍵。輕推搖桿、扣下扳機測試。</p>
    <div class="pad-test">
      ${meter("axis", "左搖桿　轉向")}
      ${meter("gas", "RT / R2　油門")}
      ${meter("brake", "LT / L2　煞車")}
    </div>
    <p>放開搖桿後若車子仍會偏移，可調大死區。</p>
    <button id="padZone" class="option split">搖桿死區<span></span></button>
    </div><div class="pad-mapping">
    <table class="pad-guide">
      <thead><tr><th>操作</th><th>Xbox</th><th>PlayStation</th></tr></thead>
      <tbody>
        <tr><td>手煞車／確認</td><td>A</td><td>×</td></tr>
        <tr><td>降檔／升檔</td><td>LB ／ RB</td><td>L1 ／ R1</td></tr>
        <tr><td>視角／配樂</td><td>Y ／ X</td><td>△ ／ □</td></tr>
        <tr><td>開始／暫停</td><td>Menu</td><td>Options</td></tr>
        <tr><td>返回</td><td>B</td><td>○</td></tr>
      </tbody>
    </table>
    <p>方向鍵選單　X／□ 換車　Y／△ 切換手自排</p></div>`,
    [["返回設定", settings]],
    settings,
  );
  panel.className = "controller";
  const zone = $("padZone");
  function showZone() {
    zone.querySelector("span").textContent =
      "‹　" + Math.round(100 * opts.deadZone) + "%　›";
  }
  zone.onclick = () => {
    opts.deadZone =
      deadZones[(deadZones.indexOf(opts.deadZone) + 1) % deadZones.length];
    showZone();
    save();
    ping();
  };
  showZone();
  updateControllerPanel();
  panel.scrollTop = 0;
}
const row = (a, b) => '<div class="row">' + a + "<b>" + b + "</b></div>";
function help() {
  const track = trackFor(opts);
  const key = action => keyText(bindings, action);
  modal(
    "操作說明",
    "HOW TO PLAY",
    row("自訂按鍵", "遊戲設定 → 鍵盤設定") +
      row("Xbox ／ PS 手把", "遊戲設定 → 手把設定") +
      row("切換或編輯玩家", key("profile")) +
      row("排行榜", key("leaderboard")) +
      row("賽中音樂開關", key("music")) +
      row("賽道、方向與天候", key("course")) +
      row("追走對手強度", "選到強度列後按 ← →") +
      row("主畫面選車", key("vehicle")) +
      row("切換變速箱", key("gearbox")) +
      row("油門", key("gas")) +
      row("煞車", key("brake")) +
      row("左轉", key("left")) +
      row("右轉", key("right")) +
      row("手煞車", key("hand")) +
      row("降檔（手排）", key("downshift")) +
      row("升檔（手排）", key("upshift")) +
      row("切換視角", key("view")) +
      row("暫停", "ESC / " + key("pause")) +
      `<p>點左上角字卡可新增或切換玩家，這台裝置最多可存 ${maxPlayers} 位。每位玩家有自己的等級、成績和鍵盤設定。</p>` +
      "<p>點主畫面的獎盃查看同組排行。在「我的紀錄」點選一筆成績，就能查看該組所有玩家的最佳時間。</p>" +
      "<p>手機在左下方左右拖曳轉向，拖得越遠轉得越多，放開回正。右手可同時踩踏板，手排用 ＋／− 換檔。從遊戲設定或暫停選單進入「手機轉向」，就能試轉並調整方向盤大小和靈敏度。</p>" +
      `<p>進彎前減速，轉向時輕點手煞車。甩尾後回正車身，乾淨補油出彎可獲得最多 ${exitBoostDuration} 秒的 BOOST。</p>` +
      `<p>追走對手也能甩尾出彎拿 BOOST。簡單和標準最多 ${exitBoostDuration} 秒，困難最多 ${rivalLevels.hard.boost} 秒。對手加速時，右上角會顯示「對手 BOOST」。</p>` +
      "<p>標準對手會封線，困難對手還會在入彎前關門。先佯攻內側，等它守住內線，再從外側超車。</p>" +
      `<p>點山名兩旁的箭頭或左右滑動山名即可換山。點下方按鍵切換方向和天候。點山名或按 ${key("course")} 查看路線圖，用上下鍵移動、左右鍵切換，按 Enter 確定。</p>` +
      `<p>${track.name}起始 ${track.startTime} 秒，通過三個檢查點各加 ${track.bonus} 秒。計時挑戰比最短完賽時間，雙車追走還需搶先對手抵達終點。</p>`,
    [["知道了", () => back(), "action"]],
    state === "paused" ? pauseMenu : () => panel.close(),
  );
}
$("help").onclick = help;
function clear() {
  keys.clear();
  steering.reset();
  document.querySelectorAll(".down").forEach((b) => b.classList.remove("down"));
}
function home() {
  state = "home";
  panel.close();
  clear();
  $("hud").hidden = true;
  $("home").hidden = false;
  $("home").inert = false;
  $("game").style.visibility = "hidden";
  volume();
  refresh();
  $("start").focus({ preventScroll: true });
}
const introDuration = 2.5;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
function skipIntro() {
  if (state === "ready" && go > 3) go = 3;
}
$("skip").onclick = skipIntro;
async function start() {
  if (state === "loading") return;
  previewing = false;
  volume();
  previewUI();
  state = "loading";
  $("home").inert = true;
  initAudio();
  panel.close();
  clear();
  try {
    const [models] = await Promise.all([
      loadCars(opts.ae86, opts.battle),
      $("sky").decode().catch(() => {}),
      signFont,
    ]);
    draw ??= createScene($("game"), reduceMotion);
    draw.select(models, opts);
  } catch (e) {
    console.error(e);
    home();
    if (e instanceof ModelLoadError) {
      const alternative = e.car === "AE86" ? "改選 EVO IV" : "改用 AE86 參加計時挑戰";
      modal(
        "車輛載入失敗",
        e.car,
        `<p>無法讀取內嵌的 ${e.car} 模型。可返回主畫面${alternative}。</p>`,
      );
      return;
    }
    modal(
      "無法啟動 3D",
      "WEBGL 2",
      "<p>請使用支援 WebGL 2 的瀏覽器並開啟硬體加速。</p>",
    );
    return;
  }
  $("game").style.visibility = "visible";
  $("home").hidden = true;
  $("hud").hidden = false;
  state = "ready";
  p = initial(opts.ae86, opts);
  p.view = opts.view;
  rush = 0;
  elapsed = 0;
  left = trackFor(p).startTime;
  cp = 0;
  splits = [];
  previousSplits = currentPlayer().bestSplits[record()];
  react = createReactions();
  reaction(null);
  go = 3 + introDuration;
  $("hud").classList.remove("finished");
  msg = 0;
  accum = 0;
  $("shifter").className = opts.manual ? "manual" : "";
  $("notice").textContent = "";
  $("count").replaceChildren();
  $("count").dataset.id = "";
  $("song").hidden = true;
  $("notice").className = "";
  drivingTips();
  update(0);
  last = performance.now();
  effect("ready");
}
$("start").onclick = start;
function resume() {
  panel.close();
  state = go > 0 ? "ready" : "race";
  last = performance.now();
  initAudio();
}
function pauseMenu() {
  modal(
    "暫停",
    "PAUSE",
    (pad.disconnected
      ? "<p>手把已斷線，請重新連接或改用鍵盤、觸控。</p>"
      : "") +
      '<p class="zoom-hint">畫面已放大，請用兩指向內捏合，恢復後再繼續競速。</p>',
    [
      ["繼續競速", resume, "action"],
      ...(touchLayout.matches ? [["手機轉向", steeringSettings]] : []),
      ["重新開始", start],
      ["操作說明", help],
      ["返回主畫面", home],
    ],
    resume,
  );
  panel.className = "pause-menu";
  panel.scrollTop = 0;
}
function pause() {
  if (!["ready", "race"].includes(state)) return;
  state = "paused";
  volume();
  clear();
  pauseMenu();
}
$("pause").onclick = pause;
guardGameGestures(document, window.visualViewport, pause);
function note(t, d = 1.65) {
  $("notice").className = "camera";
  $("notice").textContent = t;
  msg = d;
}
function camera() {
  if (state === "race" || state === "ready") {
    p.view = (p.view + 1) % 3;
    note(views[p.view] + "視角", 1);
  }
}
$("view").onclick = camera;
function finish(reason) {
  state = "end";
  reaction(null);
  clear();
  volume();
  const win = reason === "finish";
  const best = win && recordFinish(currentPlayer(), record(), elapsed, splits);
  if (win) save();
  const result = raceResult(reason, best);
  const print = makePrint(result).catch(error => {
    console.warn("Result image unavailable", error);
    return null;
  });
  effect(win ? "win" : "loss");
  if (win) {
    $("hud").classList.add("finished");
    flash($("count"), "FINISH");
    setTimeout(() => print.then(image => showResult(result, image)), 1350);
  } else print.then(image => showResult(result, image));
}
function raceResult(reason, best) {
  const track = trackFor(p);
  const win = reason === "finish";
  let title = win
    ? opts.battle
      ? "對決勝利"
      : "完賽"
    : reason === "time"
      ? "時間到"
      : "對手先抵達";
  const now = new Date();
  const { name, level, avatar } = currentPlayer();
  return {
    title, win, best,
    subtitle: best ? "NEW BEST" : win ? "FINISH" : reason === "time" ? "TIME UP" : "DEFEAT",
    date: [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, "0")).join("."),
    name, level, avatar,
    route: track.name + "  /  " + direction(p) + "・" + (p.rain ? "雨夜" : "晴夜"),
    car: (p.ae86 ? "TRUENO AE86" : "LANCER EVO IV") + (opts.manual ? "  /  MT" : "  /  AT"),
    mode: opts.battle ? "雙車追走・" + rivalLevels[p.difficulty].label : "計時挑戰",
    time: fmt(elapsed),
    speed: Math.round(p.max * 3.6) + " km/h",
    drift: Math.floor(p.dist) + " m",
    distance: Math.min(track.length, Math.floor(p.s)) + " / " + track.length + " m",
    sections: splits.map((t, i) => fmt(t - (splits[i - 1] || 0))),
  };
}
async function makePrint(result) {
  // Freeze the scene synchronously. Encoding can run during the finish flash.
  const frame = draw.photo(p, opts.battle);
  const file = "TOUGE-RUSH-" + p.track + "-" + result.date + "-" + result.time.replace(/\D/g, "") + ".png";
  const sheet = $("driverSheet");
  await Promise.all([
    sheet.decode().catch(() => {}),
    document.fonts.load('800 40px "Noto Sans TC"',
      result.name + result.title + result.mode + result.route + "總時間最高速度甩尾距離完成區段"),
    document.fonts.load("54px race"),
    document.fonts.load("54px bar"),
  ]);
  return prepareShare(resultCard(frame, sheet, result), file, "TOUGE RUSH " + result.route);
}
function showResult(result, image) {
  const { title, subtitle, win, route, mode, car, time, speed, drift, distance, sections } = result;
  // Retain readable text for assistive technology and if capture is unavailable.
  let html = '<div class="result-copy"><div class="finisher"><span class="portrait"></span><b data-name></b><small>Lv. <i data-level></i></small></div>' +
    row("賽道", route) + row("賽制", mode) + row("車輛", car) +
    row("總時間", time) + row("最高速度", speed) + row("甩尾距離", drift) + row("完成距離", distance);
  sections.forEach((t, i) => (html += row("區段 0" + (i + 1), t)));
  html += "</div>";
  if (image) {
    html += '<div class="result-print"><img alt="本場比賽照片與成績單"><img alt=""></div>' +
      '<div class="print-actions">' +
      (image.canShare || image.canCopy ? '<button id="shareResult">' +
        (image.canShare ? icon("share") + "分享成績" : icon("copy") + "複製分享圖") + '</button>' : "") +
      '<button id="saveResult">' + icon("download") + (image.canShare || image.canCopy ? "儲存圖片" : "儲存分享圖") +
      '</button></div><div id="resultStatus" role="status"></div>';
  } else html += "<p>這次無法產生照片，仍可查看本場成績。</p>";
  modal(
    title, subtitle,
    html,
    [
      ["再來一次", start, "action"],
      ["返回主畫面", home],
    ],
    home,
  );
  panel.className = "result " + (win ? "win" : "loss") + (image ? " printed" : "");
  panel.scrollTop = 0;
  setDriver(panel, result);
  if (image) bindPrint(image);
}
function bindPrint(image) {
  const url = URL.createObjectURL(image.png);
  const pictures = panel.querySelectorAll(".result-print img");
  for (const img of pictures) img.src = url;
  const status = $("resultStatus"), share = $("shareResult"), saveImage = $("saveResult");
  let timer;
  const message = text => {
    clearTimeout(timer);
    status.textContent = text;
    timer = setTimeout(() => { status.textContent = ""; }, 3600);
  };
  if (share) share.onclick = async () => {
    if (share.disabled) return;
    share.disabled = true;
    try {
      if (image.canShare) await image.share();
      else {
        await image.copy();
        message("已複製成績圖，可直接貼到社群。");
      }
    } catch (error) {
      if (error.name !== "AbortError") message("無法直接分享，請先儲存圖片再上傳。");
    } finally {
      share.disabled = false;
    }
  };
  saveImage.onclick = () => {
    try {
      image.download();
      message("已送出下載，可到下載項目查看成績圖。");
    } catch {
      message("請長按或右鍵點選成績圖來儲存。");
    }
  };
  panel.addEventListener("close", () => {
    clearTimeout(timer);
    URL.revokeObjectURL(url);
    for (const img of pictures) img.removeAttribute("src");
    if (share) share.onclick = null;
    saveImage.onclick = null;
  }, { once: true });
}
function drivingTips() {
  if (pad.name) {
    const ps = pad.name === "PlayStation";
    const labels = ps
      ? "R2 油門　L2 煞車　× 手煞車　△ 視角　Options 暫停"
      : "RT 油門　LT 煞車　A 手煞車　Y 視角　Menu 暫停";
    $("tips").textContent =
      labels + (opts.manual ? (ps ? "　L1 / R1 換檔" : "　LB / RB 換檔") : "");
    return;
  }
  const key = action => keyText(bindings, action, true);
  $("tips").textContent =
    `${key("gas")} 油門　${key("brake")} 煞車　${key("left")} ${key("right")} 轉向　${key("hand")} 手煞車　` +
    (opts.manual ? `${key("downshift")} / ${key("upshift")} 換檔　` : "") +
    `${key("view")} 視角　${key("pause")} / ESC 暫停`;
}
// Touch buttons hold the action itself. Keyboard events hold physical codes
// so releasing one source cannot release another source for the same action.
function held(action) {
  const [main, alternate] = bindings[action];
  return keys.has(action) || keys.has(main) || keys.has(alternate);
}
function control() {
  const gas = held("gas") ? 1 : pad.input.gas;
  const brake = held("brake") ? 1 : pad.input.brake;
  const hand = held("hand") || pad.input.hand;
  const automatic = state === "race" && !autoGas.hidden && opts.autoGas;
  return {
    axis: +held("right") - +held("left") || steering.axis || pad.input.axis,
    gas: throttle(gas, brake, hand, automatic),
    brake,
    hand,
  };
}
function press(action, source) {
  keys.add(source);
  if (action === "upshift" || action === "downshift") shiftGear(action === "upshift" ? 1 : -1);
}
function shiftGear(step) {
  if (state === "race" && opts.manual) {
    p.gear = clamp(p.gear + step, 1, 5);
    p.shift = 0.13;
  }
}
function moveFocus(step) {
  const items = panel.open
    ? [...panel.querySelectorAll("button:not(.close):not(:disabled)")].filter(b => !b.closest("[hidden]"))
    : [
        $("course"),
        $("routeLabel"),
        $("skyLabel"),
        $(opts.battle ? "mode" : "timeAttack"),
        ...(opts.battle ? [levelButtons[levelIndex()]] : []),
        $("start"),
        $(opts.manual ? "manual" : "auto"),
        $("vehicle"),
        $("help"),
        $("settings"),
        $("profile"),
        $("leaderboard"),
        $("sound"),
        $("preview"),
      ];
  if (!items.length) return;
  const focus = document.activeElement;
  const current = $("trackPicker").contains(focus) ? $("course")
    : $("difficulty").contains(focus) ? levelButtons[levelIndex()] : focus;
  const index = items.indexOf(current);
  items[index < 0 ? 0 : (index + step + items.length) % items.length].focus();
}
function chooseSide(right) {
  const focus = document.activeElement;
  if ($("trackPicker").contains(focus)) switchTrack(right ? 1 : -1);
  else if (focus === $("routeLabel") || focus === $("skyLabel")) focus.click();
  else if ($("difficulty").contains(focus)) {
    const button = levelButtons[levelIndex(right ? 1 : -1)];
    button.click();
    button.focus();
  } else if (focus === $("vehicle")) $("vehicle").click();
  else if ($("gearbox").contains(focus)) {
    selectTransmission(right);
    $(opts.manual ? "manual" : "auto").focus();
  } else {
    selectMode(right);
    $("start").focus();
  }
}
function pollController() {
  const previous = pad.name;
  pad.poll(opts.deadZone, {
    testing: panel.open && panel.classList.contains("controller"),
    driving: state === "race" || (state === "ready" && go <= 3),
  });
  if (previous !== pad.name) drivingTips();
  if (pad.disconnected) pause();
  if (panel.open) updateControllerPanel();
  if (!pad.name || !$("boot").hidden || document.hidden || !document.hasFocus())
    return;
  const b = pad.pressed;
  if (panel.open || state === "home") {
    if (!Object.values(b).some(Boolean)) return;
    document.body.classList.add("pad-focus");
    const focus = document.activeElement;
    if (panel.open) {
      if (b.back || b.menu) back();
      else if (panel.classList.contains("course-select")) {
        if (b.confirm && panel.contains(focus))
          (focus.matches('[aria-pressed="true"]') ? $("applyCourse") : focus).click();
        else if (b.left || b.right) moveCourse(true, b.left ? -1 : 1);
        else if (b.up || b.down) moveCourse(false, b.up ? -1 : 1);
      } else if (b.confirm && panel.contains(focus)) focus.click();
      else if (b.up || b.left) moveFocus(-1);
      else if (b.down || b.right) moveFocus(1);
    } else if (b.menu) start();
    else if (b.west) $("vehicle").click();
    else if (b.north) selectTransmission(!opts.manual);
    else if (b.up || b.down) moveFocus(b.up ? -1 : 1);
    else if (b.left || b.right) chooseSide(b.right);
    else if (b.confirm) {
      if (
        $("home").contains(focus) &&
        focus.tagName === "BUTTON" &&
        !focus.closest('.modes, #difficulty [aria-pressed="true"]')
      )
        focus.click();
      else start();
    }
    return;
  }
  if (state !== "ready" && state !== "race") return;
  if (b.menu) return pause();
  if (b.confirm) skipIntro();
  if (b.north) camera();
  if (b.west) toggleMusic();
  if (b.upshift !== b.downshift) shiftGear(b.upshift ? 1 : -1);
}
window.addEventListener(
  "pointerdown",
  () => document.body.classList.remove("pad-focus"),
  true,
);
window.addEventListener("keydown", (e) => {
  if (panel.open && panel.classList.contains("course-select")) {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      if (!e.repeat) moveCourse(e.key === "ArrowLeft" || e.key === "ArrowRight",
        e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1);
    } else if (e.key === "Enter" && document.activeElement.matches('[aria-pressed="true"]')) {
      e.preventDefault();
      if (!e.repeat) $("applyCourse").click();
    }
    return;
  }
  if (panel.open || !$("boot").hidden || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  const k = e.code;
  const action = keyAction(bindings, k, state === "home");
  if (state === "home") {
    if (k === "ArrowUp" || k === "ArrowDown") {
      e.preventDefault();
      moveFocus(k === "ArrowUp" ? -1 : 1);
    }
    if (action) {
      e.preventDefault();
      if (!e.repeat) {
        if (action === "gearbox") selectTransmission(!opts.manual);
        else $(action).click();
      }
      return;
    }
    if ((k === "ArrowLeft" || k === "ArrowRight") && !e.repeat) {
      e.preventDefault();
      chooseSide(k === "ArrowRight");
    }
    if (
      k === "Enter" &&
      (document.activeElement.tagName !== "BUTTON" ||
        document.activeElement.closest('.modes, #difficulty [aria-pressed="true"]'))
    ) {
      e.preventDefault();
      start();
    }
    return;
  }
  if (action || k.startsWith("Arrow") || k === "Space" || k === "Enter") e.preventDefault();
  if (e.repeat) return;
  if (state === "end" || state === "loading") return;
  if (go > 3 && (k === "Enter" || k === "Space")) {
    skipIntro();
    return;
  }
  if (action === "music") toggleMusic();
  else if (action === "pause") pause();
  else if (action === "view") camera();
  else if (action) press(action, k);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", pause);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pause();
    if (previewing) {
      previewing = false;
      previewUI();
      volume();
    }
  }
});
const touchKeys = keymap();
for (let b of document.querySelectorAll("[data-key]")) {
  const action = keyAction(touchKeys, b.dataset.key);
  b.onpointerdown = (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    press(action, action);
    b.classList.add("down");
  };
  b.onlostpointercapture =
    b.onpointerup =
    b.onpointercancel =
      () => {
        keys.delete(action);
        b.classList.remove("down");
      };
  b.oncontextmenu = (e) => e.preventDefault();
}
function map() {
  const { length, ends } = trackFor(p);
  const c = $("map").getContext("2d"),
    q = at(p.s, p);
  const proj = (s, w = 0) => {
    let r = at(s, p),
      x = r.x - q.x + Math.cos(r.a) * w,
      z = r.z - q.z + Math.sin(r.a) * w;
    return [
      180 + (x * Math.cos(q.a) + z * Math.sin(q.a)) * 0.76,
      205 + (z * Math.cos(q.a) - x * Math.sin(q.a)) * 0.76,
    ];
  };
  c.clearRect(0, 0, 360, 360);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  for (let i = -185; i < 276 && p.s + i < length; i += 3)
    c.lineTo(...proj(p.s + i));
  c.strokeStyle = "#0a1629";
  c.lineWidth = 19;
  c.stroke();
  c.strokeStyle = "#fffada";
  c.lineWidth = 9;
  c.stroke();
  function dot(s, w, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(...proj(s, w), 10, 0, 7);
    c.fill();
  }
  if (ends[cp] - p.s < 270) dot(ends[cp], 0, "#ffcb44");
  if (opts.battle && Math.abs(p.op - p.s) < 270) dot(p.op, p.ow, "#ff4a40");
  c.save();
  c.translate(...proj(p.s, p.w));
  c.rotate(p.dir + p.slip);
  c.fillStyle = "#289bff";
  c.strokeStyle = "#fff";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, -20);
  c.lineTo(14, 15);
  c.lineTo(0, 10);
  c.lineTo(-14, 15);
  c.closePath();
  c.stroke();
  c.fill();
  c.restore();
}
function updateTimes() {
  const rows = $("sectionTimes").children;
  for (let i = 0; i < rows.length; i++) {
    const time =
      i > cp ? "" : fmt((splits[i] ?? elapsed) - (splits[i - 1] ?? 0));
    if (rows[i].textContent !== time) rows[i].textContent = time;
  }
  // Only the current section clock changes between checkpoints.
  const section = String(Math.min(cp + 1, 4));
  if ($("sectionNum").textContent === section) return;
  $("sectionNum").textContent = section;
  const delta = splitDelta(splits, previousSplits);
  $("delta").textContent =
    delta == null
      ? "—"
      : (delta > 0 ? "+" : delta < 0 ? "−" : "") +
        (Math.abs(delta) / 1000).toFixed(3) +
        " s";
  $("delta").className = delta > 0 ? "behind" : delta < 0 ? "ahead" : "";
}
function update(dt) {
  const intro = go > 3;
  if ($("intro").hidden === intro) $("intro").hidden = !intro;
  const shot = intro
    ? reduceMotion.matches
      ? 0.5
      : 1 - (go - 3) / introDuration
    : null;
  const zoom =
    state === "race" && !reduceMotion.matches ? launchZoom(elapsed) : 1;
  rush = speedEffect(rush, p.v * 3.6, dt);
  draw(p, p.view, opts.battle, dt, shot, zoom, rush);
  volume();
  if (intro || state === "end") return;
  map();
  updateTimes();
  $("left").textContent = Math.ceil(left);
  $("left").classList.toggle("urgent", left < 11);
  $("elapsed").textContent = fmt(elapsed);
  if (opts.battle) {
    $("rivalBoost").hidden = !p.rivalBoost;
    $("rivalGap").textContent =
      (p.s >= p.op ? "領先 " : "落後 ") + Math.abs(p.op - p.s).toFixed(1) + " m";
  }
  courseProgress(p, cp, opts.battle);
  const value = go > 0 ? Math.ceil(go) : elapsed < 0.7 ? "GO!" : "";
  if (go > 0 && $("count").dataset.id !== String(value)) {
    ping([0, 660, 587, 523][value], 0.21);
    effect("count");
  }
  flash($("count"), value);
  $("song").hidden = !(
    opts.music &&
    opts.sound &&
    state === "race" &&
    elapsed < 4.2
  );
  $("speed").textContent = Math.round(p.v * 3.6);
  $("gear").textContent = p.gear;
  $("trans").textContent = opts.manual ? "MT" : "AT";
  tach(p.rpm);
  const drifting = Math.abs(p.slip) > 0.17 && p.v > 10;
  $("drift").textContent = p.boost > 0 ? "BOOST" : drifting
    ? "DRIFT  " + Math.round(Math.abs(p.slip) * 57.3) + "°"
    : "DRIFT";
  $("drift").classList.toggle("active", drifting || p.boost > 0);
  let t = nextTurn(p.s, p),
    show = t && t[0] - p.s < (p.rain ? 170 : 140);
  turnSign(show && !value && state === "race" ? t : null, p);
  msg -= dt;
  if (msg <= 0) $("notice").textContent = "";
}
function loop(now) {
  requestAnimationFrame(loop);
  pollController();
  let dt = clamp((now - last) / 1000, 0, 0.12);
  last = now;
  if (state === "ready") {
    go -= dt;
    if (go <= 0) {
      state = "race";
      ping(1047, 0.44);
      effect("go");
    }
    const readyInput = control();
    p.rpm = 980 + 4220 * readyInput.gas;
    p.braking = !!readyInput.brake || readyInput.hand;
    update(dt);
    return;
  }
  if (state !== "race") return;
  const { length, ends, bonus } = trackFor(p);
  accum += dt;
  const step = 1 / 120,
    input = control();
  while (accum >= step) {
    let hit = p.hit,
      bump = p.bump;
    tick(p, input, step, opts.assist, opts.manual, opts.battle);
    const event = react(p, opts.battle, elapsed);
    if (event) reaction(event);
    else if (hideQuipAt && elapsed >= hideQuipAt) reaction(null);
    if ((!hit && p.hit) || (!bump && p.bump)) ping(78, 0.23);
    elapsed += step;
    left -= step;
    accum -= step;
    if (left <= 0) {
      finish("time");
      break;
    }
    if (opts.battle && p.op >= length && p.op > p.s) {
      finish("lost");
      break;
    }
    if (p.s >= ends[cp]) {
      splits.push(elapsed);
      cp++;
      if (cp === ends.length) {
        finish("finish");
        break;
      }
      left += bonus;
      $("notice").className = "pass";
      flash(
        $("notice"),
        "CP" + cp,
        fmt(splits[cp - 1] - (splits[cp - 2] || 0)),
        p,
      );
      msg = 1.95;
      effect("pass");
    }
  }
  update(dt);
}
// Keep the opening visible even on a cached or offline load. Start the
// minimum duration on a rendered frame, not while the HTML is being parsed.
window.addEventListener("load", () => {
  requestAnimationFrame(() => {
    const boot = $("boot");
    boot.classList.add("running");
    setTimeout(() => {
      boot.hidden = true;
      $("home").inert = false;
    }, 2100);
  });
});
dial();
refresh();
requestAnimationFrame(loop);
