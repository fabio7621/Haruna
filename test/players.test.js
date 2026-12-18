import assert from "node:assert/strict";
import { courseFromKey, courseKey } from "../src/game/course.js";
import { recordGroups } from "../src/ui/rankings.js";
import { loadPlayers, maxPlayers, newPlayer, recordFinish, savePlayer, standings } from "../src/game/players.js";

const route = { battle: false, assist: true, manual: false };
const solo = courseKey(route);
const duel = courseKey({ ...route, track: "iroha", battle: true, difficulty: "hard" });
const game = { ...route, sound: false, deadZone: 0.2 };
const legacy = {
  name: "阿翔", avatar: 2, level: 28,
  bests: { "010": 174.8, "hard-iroha-110": 256.4 },
  bestSplits: { "010": [45, 93, 137, 174.8] },
  bindings: { gas: ["KeyI"] },
};
const opts = { ...game, ...legacy };
loadPlayers(opts);
const migrated = { ...legacy, wheelSize: "standard", steeringLock: 56 };
assert.deepEqual(opts, { ...game, activePlayer: 0, players: [migrated] });
assert.equal(standings(opts.players, duel)[0].time, 256.4); // older time without splits
assert.equal(savePlayer(opts, 2, "Gap", 0), false);
assert.ok(savePlayer(opts, 1, legacy.name, legacy.avatar));
const [first, second] = opts.players;
assert.equal(opts.activePlayer, 1);
assert.deepEqual(second, { ...newPlayer(1), name: legacy.name, avatar: legacy.avatar });
second.bindings.gas = ["KeyW"];
second.wheelSize = "large";
second.steeringLock = 44;
const splits = [41, 90, 128, 169];
assert.ok(recordFinish(second, solo, 169, splits));
splits[0] = 99;
assert.equal(recordFinish(second, solo, 173, [47, 94, 138, 173]), false);
assert.equal(second.level, 3);
assert.equal(second.bests[solo], 169);
assert.deepEqual(second.bestSplits[solo], [41, 90, 128, 169]);
assert.deepEqual(first, migrated);
assert.ok(savePlayer(opts, 0, "  新車手  ", 1));
assert.deepEqual(first, { ...migrated, name: "新車手", avatar: 1 });
assert.equal(opts.activePlayer, 0);

for (let i = 2; i < maxPlayers; i++) {
  const draft = newPlayer(i);
  assert.equal(draft.name, "PLAYER " + (i + 1));
  assert.ok(savePlayer(opts, i, draft.name, draft.avatar));
}
assert.equal(opts.players.length, 5);
assert.equal(savePlayer(opts, 5, "Overflow", 1), false);
assert.equal(savePlayer(opts, -1, "Invalid", 0), false);
assert.equal(opts.activePlayer, 4);
const [,, third, fourth, fifth] = opts.players;
third.level = 99;
assert.ok(recordFinish(third, solo, 169.0007, [43, 87, 130, 169.0007]));
assert.equal(third.level, 99);
assert.ok(recordFinish(fourth, solo, 179.2, [46, 91, 138, 179.2]));
assert.ok(recordFinish(fifth, duel, 250, [52, 125, 197, 250]));
const ranks = key => standings(opts.players, key).map(row => [row.index, row.rank]);
assert.deepEqual(ranks(solo), [[1, 1], [2, 1], [0, 3], [3, 4]]);
assert.deepEqual(ranks(duel), [[4, 1], [0, 2]]);
assert.equal(standings(opts.players, solo)[0].player, second);
assert.deepEqual(ranks("110"), []);
assert.deepEqual(recordGroups(opts).map(group => group.key), [solo, duel]);
assert.deepEqual(recordGroups({ ...opts, battle: true }).map(group => group.key), ["110", solo, duel]);
assert.equal(courseFromKey("unknown-010"), null);
// Every assist/transmission combination needs its own group, including
// reverse, wet and nonstandard duels with multiple prefixes.
for (let flags = 0; flags < 64; flags++) {
  for (const difficulty of [null, "easy", "normal", "hard"]) {
    const setup = {
      track: flags & 1 ? "iroha" : "haruna",
      uphill: !!(flags & 2), rain: !!(flags & 4), ae86: !!(flags & 8),
      assist: !!(flags & 16), manual: !!(flags & 32),
      battle: !!difficulty, difficulty: difficulty ?? "normal",
    };
    assert.deepEqual(courseFromKey(courseKey(setup)), setup);
  }
}
const reload = JSON.parse(JSON.stringify(opts));
loadPlayers(reload);
assert.deepEqual(reload, opts);

const empty = {};
loadPlayers(empty);
assert.deepEqual(empty, { players: [newPlayer(0)], activePlayer: 0 });
const corrupted = {
  activePlayer: 77,
  players: [
    null,
    { avatar: 5, level: -9, name: "123456789", wheelSize: "giant", steeringLock: 0,
      bests: JSON.parse('{"__proto__":8,"constructor":9,"010":-2,"110":"bad"}'),
      bestSplits: { "010": [1, 0] }, bindings: null },
    ...opts.players,
  ],
};
loadPlayers(corrupted);
assert.equal(corrupted.activePlayer, 0);
assert.ok(corrupted.players.length <= maxPlayers);
assert.deepEqual(corrupted.players[0], { ...newPlayer(0), name: "12345678" });
for (const key of ["__proto__", "constructor", "prototype"]) {
  assert.equal(recordFinish(first, key, 1, [1]), false);
  assert.deepEqual(ranks(key), []);
}
for (const time of [0, -7, Infinity, NaN, "10"]) {
  const player = newPlayer();
  assert.equal(recordFinish(player, solo, time, [time]), false);
  player.bests[solo] = time;
  assert.deepEqual(standings([player], solo), []);
}
console.log("Player migration, profiles, independent records, bindings and leaderboard OK");
