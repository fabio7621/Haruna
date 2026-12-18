import { driverName } from "../ui/arcade.js";
import { drivers } from "../ui/reactions.js";
import { wheelSizes, lockDistances } from "../input/steering.js";

export const maxPlayers = 5;

const isObject = value => value && typeof value === "object" && !Array.isArray(value);
const validAvatar = value => Number.isInteger(value) && value >= 0 && value < drivers.length;
const validTime = value => Number.isFinite(value) && value > 0;
const validKey = key => typeof key === "string" && key.length > 0 &&
  key !== "prototype" && !(key in Object.prototype);
const validSplits = times => Array.isArray(times) && times.length > 0 &&
  times.every((t, i) => validTime(t) && (!i || t > times[i - 1]));

function copyEntries(source, accept) {
  const result = {};
  if (isObject(source)) {
    for (const [key, value] of Object.entries(source)) {
      if (validKey(key) && (!accept || accept(value)))
        result[key] = Array.isArray(value) ? value.slice() : value;
    }
  }
  return result;
}

export function newPlayer(index = 0) {
  return {
    name: index ? "PLAYER " + (index + 1) : "PLAYER",
    avatar: index % drivers.length,
    level: 1,
    bests: {},
    bestSplits: {},
    bindings: {},
    wheelSize: wheelSizes[1],
    steeringLock: lockDistances[1],
  };
}

// Older touge-v1 saves stored one driver's fields alongside the game options.
// Move them once, keeping all course keys and the selected slot on later loads.
export function loadPlayers(opts) {
  const players = [];
  let active = 0;
  const saved = Array.isArray(opts.players) ? opts.players.slice(0, maxPlayers) : [];
  const sources = saved.some(isObject) ? saved : [opts];
  sources.forEach((source, index) => {
    if (!isObject(source)) return;
    if (index === opts.activePlayer) active = players.length;
    const player = newPlayer(players.length);
    if (typeof source.name === "string") player.name = driverName(source.name);
    if (validAvatar(source.avatar)) player.avatar = source.avatar;
    if (Number.isInteger(source.level)) player.level = Math.min(99, Math.max(1, source.level));
    player.bests = copyEntries(source.bests, validTime);
    player.bestSplits = copyEntries(source.bestSplits, validSplits);
    player.bindings = copyEntries(source.bindings);
    if (wheelSizes.includes(source.wheelSize)) player.wheelSize = source.wheelSize;
    if (lockDistances.includes(source.steeringLock)) player.steeringLock = source.steeringLock;
    players.push(player);
  });
  for (const field of Object.keys(newPlayer(0))) delete opts[field];
  opts.players = players;
  opts.activePlayer = active;
}

// The slot identifies the player. Names and portraits are editable and may repeat.
export function savePlayer(opts, index, name, avatar) {
  if (!Number.isInteger(index) || index < 0 || index >= maxPlayers ||
      index > opts.players.length || !validAvatar(avatar)) return false;
  if (index === opts.players.length) opts.players.push(newPlayer(index));
  opts.players[index].name = driverName(name);
  opts.players[index].avatar = avatar;
  opts.activePlayer = index;
  return true;
}

// Called only for a time attack finish or a battle win.
export function recordFinish(player, key, elapsed, splits) {
  if (!validKey(key) || !validTime(elapsed)) return false;
  player.level = Math.min(99, player.level + 1);
  if (elapsed >= (player.bests[key] ?? Infinity)) return false;
  player.bests[key] = elapsed;
  if (validSplits(splits)) player.bestSplits[key] = splits.slice();
  else delete player.bestSplits[key];
  return true;
}

export function standings(players, key) {
  if (!validKey(key)) return [];
  const rows = players
    .map((player, index) => ({ player, index, time: player.bests[key] }))
    .filter(row => validTime(row.time))
    .sort((a, b) => a.time - b.time);
  // Use the same precision as the clock. Two first places are followed by third.
  rows.forEach((row, i) => {
    const tied = i > 0 && Math.floor(rows[i - 1].time * 1000) === Math.floor(row.time * 1000);
    row.rank = tied ? rows[i - 1].rank : i + 1;
  });
  return rows;
}
