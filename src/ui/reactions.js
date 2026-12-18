// Rows match drivers.jpg in reading order. Each row in reactions.jpg is
// ordered impact / passed / leading.
export const drivers = [
  {
    name: "蒼介",
    impact: ["可惡！", "太晚煞了！", "穩住……"],
    passed: ["什麼時候追上的？", "可惡，被超了！", "還追得上！"],
    lead: ["先走一步！", "這個空檔，夠了。", "甩開你！"],
  },
  {
    name: "玲奈",
    impact: ["啊！我的車！", "嘖，失手了！", "好險……"],
    passed: ["竟然從那裡過？", "別得意太早！", "下個彎見！"],
    lead: ["謝啦，借過！", "跟得上嗎？", "這次換你追！"],
  },
  {
    name: "岳",
    impact: ["嘖，亂了節奏。", "可惡，太急了！", "車身偏了！"],
    passed: ["好快的出彎！", "被看穿了嗎？", "這小子……！"],
    lead: ["破綻太大了。", "這才叫切線！", "拿下了！"],
  },
  {
    name: "千夏",
    impact: ["哇！撞到了！", "痛痛痛……", "糟了！"],
    passed: ["咦？怎麼可能！", "等等，別跑！", "這也能超？"],
    lead: ["嘿，超過你了！", "看我這一招！", "換我帶路囉！"],
  },
];
export const columns = { impact: 0, passed: 1, lead: 2 };

// Race time drives both the hold and the lockout, so pause freezes dialogue.
// A first established lead is the grid launch, not an overtake.
export function createReactions() {
  let leader = 0,
    nextImpact = 0,
    release = 0,
    pending = null;
  let touching = false;
  return function advance(p, battle, time) {
    const contact = p.hit > 0 || (battle && p.contact);
    const impact = contact && !touching && time >= nextImpact;
    touching = contact;
    if (battle && Math.abs(p.s - p.op) >= 2.3) {
      const side = Math.sign(p.s - p.op);
      if (leader && side !== leader) pending = side > 0 ? "lead" : "passed";
      leader = side;
    }
    if (impact) {
      nextImpact = time + 3.8;
      release = time + 0.85;
      return "impact";
    }
    if (pending && time >= release) {
      const kind = pending;
      pending = null;
      release = time + 0.85;
      return kind;
    }
    return null;
  };
}
