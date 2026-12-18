// Menu shortcuts and race controls are independent. P opens the driver card
// at home and pauses during a race, for example.
const driving = {
  gas: ["油門", "ArrowUp", "KeyW"],
  brake: ["煞車", "ArrowDown", "KeyS"],
  left: ["左轉", "ArrowLeft", "KeyA"],
  right: ["右轉", "ArrowRight", "KeyD"],
  hand: ["手煞車", "Space"],
  downshift: ["降檔", "KeyQ"],
  upshift: ["升檔", "KeyE"],
};
const tools = {
  view: ["切換視角", "KeyC"],
  music: ["配樂開關", "KeyM"],
  pause: ["暫停", "KeyP"],
};
const home = {
  profile: ["切換或編輯玩家", "KeyP"],
  leaderboard: ["排行榜", "KeyL"],
  course: ["選擇賽道", "KeyR"],
  vehicle: ["選擇車輛", "KeyV"],
  gearbox: ["切換變速箱", "KeyT"],
};
const racing = { ...driving, ...tools };
const labels = { ...racing, ...home };
const symbols = {
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  Space: "SPACE", ShiftLeft: "L SHIFT", ShiftRight: "R SHIFT",
  Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]",
  Backslash: "\\", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/",
  NumpadAdd: "NUM +", NumpadSubtract: "NUM −", NumpadMultiply: "NUM ×",
  NumpadDivide: "NUM ÷", NumpadDecimal: "NUM .",
};
function keyName(code) {
  if (typeof code !== "string") return "";
  if (Object.hasOwn(symbols, code)) return symbols[code];
  if (/^(Key[A-Z]|Digit[0-9])$/.test(code)) return code.at(-1);
  if (/^Numpad[0-9]$/.test(code)) return "NUM " + code.at(-1);
  return "";
}
function allowed(group, code) {
  return !!keyName(code) && !(group === home && (code.startsWith("Arrow") || code === "Space"));
}

// A saved profile can predate keyboard settings. Copy both slots into a
// separate draft so closing the dialog never changes the current controls.
export function keymap(saved) {
  const map = {};
  for (const group of [racing, home]) {
    const used = new Set();
    let conflict = false;
    for (const [action, [, primary, secondary]] of Object.entries(group)) {
      const pair = saved?.[action];
      map[action] = Array.isArray(pair) && allowed(group, pair[0]) &&
        (pair[1] == null || allowed(group, pair[1]))
        ? [pair[0], pair[1] ?? null] : [primary, secondary ?? null];
      for (const code of map[action]) {
        if (!code) continue;
        if (used.has(code)) conflict = true;
        used.add(code);
      }
    }
    if (conflict) {
      for (const [action, [, primary, secondary]] of Object.entries(group))
        map[action] = [primary, secondary ?? null];
    }
  }
  return map;
}

export function keyText(map, action, primaryOnly = false) {
  const [a, b] = map[action];
  return keyName(a) + (b && !primaryOnly ? " / " + keyName(b) : "");
}

export function keyAction(map, code, atHome = false) {
  if (code === "Escape" && !atHome) return "pause";
  if (!code) return;
  return Object.keys(atHome ? home : racing).find(action => map[action].includes(code));
}

export function bindKey(map, action, slot, code, confirm = false) {
  const atHome = Object.hasOwn(home, action);
  if (slot === 1 && (code === "Delete" || code === "Backspace")) {
    map[action][1] = null;
    return;
  }
  if (!allowed(atHome ? home : racing, code))
    return { message: "這個鍵無法使用，請換一個鍵。" };
  const previous = map[action][slot];
  if (code === previous) return;
  const other = keyAction(map, code, atHome);
  if (other) {
    const otherSlot = map[other].indexOf(code);
    const taken = keyName(code) + " 已用於「" + labels[other][0] + "」。";
    if (previous == null && otherSlot === 0)
      return { message: taken + "請先更換該主鍵。" };
    if (!confirm)
      return { message: taken + "再按一次確認對調，或按其他鍵。", swap: true };
    map[other][otherSlot] = previous;
  }
  map[action][slot] = code;
}

export function shortcutTitles(map) {
  for (const action of [...Object.keys(home), ...Object.keys(tools)]) {
    const button = document.getElementById(action === "music" ? "musicKey" : action);
    const fixed = action === "pause" ? "ESC / " : "";
    button.title = labels[action][0] + "（" + fixed + keyText(map, action) + "）";
  }
}

export function keyboardSettings({ modal, panel, player, apply, back }) {
  let draft = keymap(player.bindings);
  const section = (title, actions) => `
    <div class="key-group">
      <div class="key-head"><strong>${title}</strong><span>主鍵</span><span>副鍵</span></div>
      ${Object.entries(actions).map(([action, [label]]) => `
        <div class="key-row"><span>${label}</span>
          <button data-bind="${action}" data-slot="0"></button>
          <button data-bind="${action}" data-slot="1"></button>
        </div>`).join("")}
    </div>`;
  modal("鍵盤設定", "KEYBOARD", `
    <div class="key-guide"><b id="keyDriver"></b><span role="status" id="keyStatus"></span></div>
    <div class="key-columns">
      <div>${section("駕駛操作", driving)}
        <p>方向鍵與 Enter 操作選單，Esc 暫停或返回。主畫面和賽中可以用相同的鍵。</p>
      </div>
      <div>${section("賽中功能", tools)}${section("主畫面", home)}</div>
    </div>
    <div class="key-actions">
      <button id="resetKeys" class="option">恢復預設</button>
      <button id="saveKeys" class="action">儲存按鍵</button>
    </div>`, [], back);
  panel.className = "keyboard";
  panel.querySelector("#keyDriver").textContent = player.name;
  const status = panel.querySelector("#keyStatus");
  const instructions = "點選鍵位後按新鍵，按 Delete 可清除副鍵。";
  const buttons = panel.querySelectorAll("[data-bind]");
  let listening, swap;
  function display(message = instructions) {
    listening = swap = null;
    status.textContent = message;
    for (const button of buttons) {
      const { bind, slot } = button.dataset;
      const name = keyName(draft[bind][slot]);
      button.textContent = name || "＋";
      button.classList.toggle("vacant", !name);
      button.setAttribute("aria-pressed", false);
      button.setAttribute("aria-label",
        labels[bind][0] + (slot === "0" ? "主鍵 " : "副鍵 ") + (name || "未指定"));
    }
  }
  for (const button of buttons) {
    const action = button.dataset.bind, slot = Number(button.dataset.slot);
    button.onclick = () => {
      if (listening === button) return display();
      button.focus();
      listening = button;
      swap = null;
      button.setAttribute("aria-pressed", true);
      button.textContent = "…";
      status.textContent = "請按下「" + labels[action][0] + "」的新鍵，按 Esc 取消。";
    };
    button.onblur = () => {
      if (listening === button) display();
    };
    button.onkeydown = e => {
      if (listening !== button || e.code === "Tab") return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (e.code === "Escape") return display();
      const code = e.metaKey || e.ctrlKey || e.altKey || e.isComposing ? "" : e.code;
      const error = bindKey(draft, action, slot, code, swap === code);
      if (error) {
        swap = error.swap ? code : null;
        status.textContent = error.message;
      } else display();
    };
  }
  panel.querySelector("#resetKeys").onclick = () => {
    draft = keymap();
    display("已恢復預設。按「儲存按鍵」套用至這位玩家。");
  };
  panel.querySelector("#saveKeys").onclick = () => {
    apply(draft);
    back();
  };
  display();
  panel.scrollTop = 0;
  buttons[0].focus({ preventScroll: true });
}
