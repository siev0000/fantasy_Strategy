import {enemySpawnData, getGameDataRows} from "../../lib/game-data-registry.js";
import {lookupKey, text} from "../../lib/artwork-path.js";

// Display order only. Never reorder spawn definitions or the draw pool.
const numbers = new Map();
for (const row of [...enemySpawnData, ...getGameDataRows("モンスター画像参照")]) {
  const key = lookupKey(row.種族名);
  const value = text(row.No).normalize("NFKC");
  const number = Number(value);
  if (key && value && Number.isFinite(number) && number < (numbers.get(key) ?? Infinity)) {
    numbers.set(key, number);
  }
}

function displayNumber(entry) {
  if (entry.kind && entry.kind !== "monster") return Infinity;
  return numbers.get(lookupKey(entry.name)) ?? Infinity;
}

export function compareV39MonsterOrder(a, b) {
  const left = displayNumber(a), right = displayNumber(b);
  return left === right ? a.name.localeCompare(b.name, "ja") : left - right;
}
