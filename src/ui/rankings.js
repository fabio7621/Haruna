import { courseFromKey, courseKey, routeMap } from "../game/course.js";
import { rivalLevels, trackFor } from "../game/model.js";
import { standings } from "../game/players.js";

// Keep the selected race first. Browse only combinations with saved times,
// using the same keys as the game so old and new results stay comparable.
export function recordGroups(options) {
  const keys = new Set([courseKey(options)]);
  for (const player of options.players)
    for (const key of Object.keys(player.bests)) keys.add(key);
  return [...keys].map(key => ({ key, course: courseFromKey(key) }))
    .filter(group => group.course);
}

function labels(course) {
  const track = trackFor(course);
  const direction = !course.uphill ? "下坡" : track.id === "iroha" ? "逆走" : "上坡";
  return [
    track.name + "・" + direction,
    (course.rain ? "雨夜" : "晴夜") + "　" +
      (course.battle ? "追走・" + rivalLevels[course.difficulty].label : "計時挑戰"),
    (course.ae86 ? "AE86" : "EVO IV") + (course.manual ? " MT" : " AT") +
      (course.assist ? "　轉向輔助" : "　低輔助"),
  ];
}

export function rankings(panel, opts, portraits, fmt) {
  const get = id => panel.querySelector("#" + id);
  const groups = recordGroups(opts);
  const active = opts.players[opts.activePlayer];
  const rows = get("boardRows");
  let page = 0;
  function showGroup(i) {
    page = (i + groups.length) % groups.length;
    const { key, course } = groups[page];
    const [track, mode, setup] = labels(course);
    get("boardTrack").textContent = track;
    get("boardNumber").textContent = (page ? "紀錄組別" : "目前設定") +
      "　" + (page + 1) + " / " + groups.length;
    get("boardConditions").textContent = mode + "\n" + setup;
    routeMap(get("boardMap"), course);
    const results = standings(opts.players, key);
    // Include unranked local players, without inventing times or places.
    const waiting = opts.players.map((player, index) => ({ player, index }))
      .filter(({ player }) => !player.bests[key]);
    rows.replaceChildren();
    for (const { player, index, time, rank } of [...results, ...waiting]) {
      const row = document.createElement("li");
      row.dataset.rank = rank || "";
      row.style.setProperty("--portrait", portraits[player.avatar]);
      if (player === active) row.setAttribute("aria-current", "true");
      row.innerHTML = '<i></i><span class="portrait"></span>' +
        '<div><b></b><small></small></div><strong></strong>';
      row.querySelector("i").textContent = rank || "–";
      row.querySelector("b").textContent = player.name;
      row.querySelector("small").textContent = "P" + (index + 1) + "　Lv. " + player.level +
        (player === active ? "　目前玩家" : "");
      row.querySelector("strong").textContent = time ? fmt(time) : "尚無紀錄";
      rows.append(row);
    }
    get("boardHint").textContent = results.length
      ? "同組每人取最佳時間，精確至毫秒。" + (groups.length > 1 ? "左右切換組別。" : "")
      : (course.battle ? "贏得這場追走" : "完成這場計時挑戰") + "，就能登上本機排行榜。";
  }

  function selectPage(mine) {
    get("standings").setAttribute("aria-pressed", !mine);
    get("myTimes").setAttribute("aria-pressed", mine);
    get("board").hidden = mine;
    get("personalTimes").hidden = !mine;
    panel.scrollTop = 0;
  }

  const driver = panel.querySelector(".board-driver");
  driver.style.setProperty("--portrait", portraits[active.avatar]);
  driver.querySelector("b").textContent = active.name;
  const list = get("timeList");
  groups.forEach(({ key, course }, i) => {
    if (!active.bests[key]) return;
    const [track, mode, setup] = labels(course);
    const button = document.createElement("button");
    button.innerHTML = '<span><b></b><small></small></span><strong></strong><i aria-hidden="true">›</i>';
    button.querySelector("b").textContent = track;
    button.querySelector("small").textContent = mode + "　" + setup;
    button.querySelector("strong").textContent = fmt(active.bests[key]);
    button.onclick = () => {
      showGroup(i);
      selectPage(false);
      get("standings").focus();
    };
    list.append(button);
  });
  driver.lastElementChild.textContent = list.childElementCount + " 組最佳成績";
  if (!list.childElementCount) {
    list.innerHTML = "<p>完成計時挑戰或贏得追走後，這裡會顯示你在各組的最佳時間。</p>";
  }
  get("standings").onclick = () => selectPage(false);
  get("myTimes").onclick = () => selectPage(true);
  get("prevBoard").onclick = () => showGroup(page - 1);
  get("nextBoard").onclick = () => showGroup(page + 1);
  get("prevBoard").disabled = get("nextBoard").disabled = groups.length < 2;
  const nav = panel.querySelector(".board-pages");
  nav.onkeydown = get("board").onkeydown = event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    if (get("board").hidden || groups.length === 1) {
      const button = get("board").hidden ? get("standings") : get("myTimes");
      button.click();
      button.focus();
    } else showGroup(page + (event.key === "ArrowLeft" ? -1 : 1));
  };
  selectPage(false);
  showGroup(0);
  get("standings").focus({ preventScroll: true });
}
