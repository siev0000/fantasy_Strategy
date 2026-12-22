const persistentCounters = new Set(["食事"]);

export const V39_BLOOD_HP = 5;
export const V39_BLOOD_CAP = 10;
export const v39BloodCount = unit => Math.max(0,Math.min(V39_BLOOD_CAP,Math.floor(counterCount(unit,'血'))));

// A saved match retains its counters. Only newly formed combatants start empty.
export function resetV39BloodCounters(unit){
  if(!unit.skillCounters)return unit;
  const counters={...unit.skillCounters};
  for(const key of ['血','吸血成功','血の不滅','神祖の再生力'])delete counters[key];
  return {...unit,skillCounters:counters};
}

function counterSpec(value) {
  const match = typeof value === "string" && value.trim().match(/^(.+)_(\d+)$/u);
  if (!match) return null;
  const amount = Number(match[2]);
  return Number.isSafeInteger(amount) && amount > 0 ? {name:match[1], amount} : null;
}

function counterCount(unit, name) {
  return Number(unit?.skillCounters?.[name]?.count) || 0;
}

export function inspectV39SkillCounterRequirements(unit, row) {
  const required = new Map();
  for (const field of ["条件カウンター", "消費カウンター"]) {
    const spec = counterSpec(row?.[field]);
    if (spec) required.set(spec.name, Math.max(required.get(spec.name) ?? 0, spec.amount));
  }
  return Array.from(required, ([name, amount]) => ({name, amount, count:counterCount(unit, name)}));
}

export function getV39SkillCounterBlock(unit, row) {
  if (!row?.条件カウンター && !row?.消費カウンター) return "";
  return inspectV39SkillCounterRequirements(unit, row)
    .filter(({count, amount}) => count < amount)
    .map(({name, count, amount}) => `${name} ${count}/${amount}`).join(" / ");
}

export function applyV39SkillCounters(unit, row, passives, defeatedCount, turn) {
  const spend = counterSpec(row?.消費カウンター);
  const gains = new Map();
  for (const source of [row, ...passives]) {
    for (const [field, times] of [["加算カウンター", 1], ["撃破時カウンター", defeatedCount]]) {
      const spec = counterSpec(source?.[field]);
      if (spec && times > 0) gains.set(spec.name, (gains.get(spec.name) ?? 0) + spec.amount * times);
    }
  }
  if ((!spend && !gains.size) || getV39SkillCounterBlock(unit, row)) return unit;
  const counters = new Map(Object.entries(unit.skillCounters ?? {}));
  if (spend) {
    const count = counterCount(unit, spend.name) - spend.amount;
    if (count > 0) counters.set(spend.name, {...counters.get(spend.name), count});
    else counters.delete(spend.name);
  }
  for (const [name, amount] of gains) {
    const count=(counters.get(name)?.count ?? 0) + amount;
    counters.set(name, {count:name==='血'?Math.min(V39_BLOOD_CAP,count):count, idleTurns:0, lastCombatTurn:turn});
  }
  return {...unit, skillCounters:Object.fromEntries(counters)};
}

export function markV39SkillCounterCombat(unit, turn) {
  if (!unit.skillCounters) return unit;
  const counters = Object.entries(unit.skillCounters ?? {});
  if (!counters.some(([name, counter]) => !persistentCounters.has(name) && counter.lastCombatTurn !== turn)) return unit;
  return {...unit, skillCounters:Object.fromEntries(counters.map(([name, counter]) => [
    name, persistentCounters.has(name) ? counter : {...counter, idleTurns:0, lastCombatTurn:turn}
  ]))};
}

export function advanceV39SkillCounters(unit, turn, holdTurns) {
  if (!unit.skillCounters) return unit;
  const counters = Object.entries(unit.skillCounters ?? {});
  const next = new Map(counters);
  let changed = false;
  for (const [name, counter] of counters) {
    if (persistentCounters.has(name) || counter.lastCombatTurn === turn || counter.lastCountedTurn === turn) continue;
    const idleTurns = (counter.idleTurns ?? 0) + 1;
    if (idleTurns >= holdTurns) next.delete(name);
    else next.set(name, {...counter, idleTurns, lastCountedTurn:turn});
    changed = true;
  }
  return changed ? {...unit, skillCounters:Object.fromEntries(next)} : unit;
}

export function describeV39SkillCounters(unit, holdTurns) {
  return Object.entries(unit?.skillCounters ?? {}).map(([name, counter]) => ({
    name, count:counter.count,
    remainingTurns:persistentCounters.has(name) ? null : Math.max(0, holdTurns - (counter.idleTurns ?? 0))
  }));
}

// Stage bonuses are cumulative. Only store a count, never mutate the base stat.
function damageStackPercent(row) {
  if (row?.行動 !== "P" || row.発動 !== "被弾" || !row.名前 ||
      !Number.isInteger(row.カウンター) || row.カウンター < 1 || row.カウンター > 5 ||
      !Array.isArray(row.段階補正) || row.段階補正.length !== row.カウンター + 1) return 0;
  return Number(/^被ダメージ_([1-9][0-9]?|100)$/u.exec(row.条件)?.[1]) || 0;
}

export function gainV39DamageStack(unit, row, lost, turn) {
  const percent = damageStackPercent(row);
  const maxHp = Number(unit.maxHp ?? unit.status?.HP);
  if (!percent || !Number.isFinite(maxHp) || maxHp <= 0 ||
      !Number.isFinite(lost) || lost * 100 < maxHp * percent) return unit;
  const name = row.名前;
  const count = Math.min(row.カウンター, Math.max(0, counterCount(unit, name)) + 1);
  return {...unit, skillCounters:{...unit.skillCounters,
    [name]:{count, idleTurns:0, lastCombatTurn:turn}}};
}

export function resolveV39DamageStack(unit, row) {
  if (!damageStackPercent(row)) return null;
  const count = Math.min(row.カウンター, counterCount(unit, row.名前));
  return count > 0 ? row.段階補正[count] : null;
}
