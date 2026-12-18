import assert from "node:assert/strict";
import { bindKey, keyAction, keymap, keyText } from "../src/input/keyboard.js";

const defaults = keymap();
for (const [code, action] of [
  ["ArrowUp", "gas"], ["KeyW", "gas"], ["ArrowDown", "brake"], ["KeyS", "brake"],
  ["ArrowLeft", "left"], ["KeyA", "left"], ["ArrowRight", "right"], ["KeyD", "right"],
  ["Space", "hand"], ["KeyQ", "downshift"], ["KeyE", "upshift"], ["KeyC", "view"],
  ["KeyM", "music"], ["KeyP", "pause"], ["Escape", "pause"],
]) assert.equal(keyAction(defaults, code), action);
for (const [code, action] of [
  ["KeyV", "vehicle"], ["KeyP", "profile"], ["KeyR", "course"],
  ["KeyT", "gearbox"], ["KeyL", "leaderboard"],
]) assert.equal(keyAction(defaults, code, true), action);

// A draft cannot change either a saved profile or another player's defaults.
const draft = keymap(defaults);
assert.equal(bindKey(draft, "gas", 0, "KeyI"), undefined);
assert.equal(bindKey(draft, "gas", 1, "Numpad8"), undefined);
assert.equal(bindKey(draft, "leaderboard", 0, "KeyI"), undefined);
assert.equal(keyText(draft, "gas"), "I / NUM 8");
assert.equal(keyText(draft, "gas", true), "I");
assert.equal(keyAction(draft, "KeyI"), "gas");
assert.equal(keyAction(draft, "KeyI", true), "leaderboard");
assert.equal(keyAction(draft, "ArrowUp"), undefined);
assert.equal(keyAction(draft, "KeyW"), undefined);
assert.equal(keyAction(draft, "KeyL", true), undefined);
assert.deepEqual(keymap(JSON.parse(JSON.stringify(draft))), draft);
assert.deepEqual(defaults, keymap());

// Conflicting assignments need confirmation, and no key can steal the
// only binding from another action.
const before = structuredClone(draft);
assert.ok(bindKey(draft, "brake", 0, "KeyI").swap);
assert.deepEqual(draft, before);
assert.equal(bindKey(draft, "brake", 0, "KeyI", true), undefined);
assert.equal(keyAction(draft, "KeyI"), "brake");
assert.equal(keyAction(draft, "ArrowDown"), "gas");
assert.equal(keyAction(draft, "KeyI", true), "leaderboard");
assert.ok(bindKey(draft, "hand", 1, "KeyI", true).message);
assert.equal(keyAction(draft, "KeyI"), "brake");
assert.equal(bindKey(draft, "hand", 1, "ShiftRight"), undefined);
assert.equal(keyAction(draft, "ShiftRight"), "hand");
assert.equal(bindKey(draft, "hand", 1, "Delete"), undefined);
assert.equal(keyAction(draft, "ShiftRight"), undefined);
assert.equal(keyText(draft, "hand"), "SPACE");

for (const code of ["Tab", "Escape", "Enter", "MetaLeft", "Backspace", "constructor", ""])
  assert.ok(bindKey(draft, "gas", 0, code).message);
for (const code of ["ArrowUp", "ArrowRight", "Space"])
  assert.ok(bindKey(draft, "vehicle", 0, code).message);
assert.equal(bindKey(draft, "pause", 0, "Digit9"), undefined);
assert.equal(keyAction(draft, "Escape"), "pause");
assert.equal(keyAction(draft, "KeyP"), undefined);
assert.equal(keyAction(draft, "KeyP", true), "profile");
assert.deepEqual(keymap({ gas: ["Space"], profile: ["ArrowDown"] }), defaults);
assert.deepEqual(keymap({ hand: ["<bad>"], music: 12, left: [], downshift: [null] }), defaults);
console.log("Player keyboard maps, shortcut scopes, conflicts and reserved keys OK");
