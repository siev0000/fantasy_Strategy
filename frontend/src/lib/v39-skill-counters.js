const persistentCounters = new Set(["食事"]);

function counterSpec(value) {
  const match = typeof value === "string" && value.trim().match(/^(.+)_(\d+)$/u);
  if (!match) return null;
  const amount = Number(match[2]);
  return Number.isSafeInteger(amount) && amount > 0 ? {name:match[1], amount} : null;
}

function counterCount(unit, name) {
  return Number(unit?.skillCounters?.[name]?.count) || 0;
}

const bloodLimit=10, hpPerBlood=5;
export function addV39Blood(unit,hits,turn,match=false) {
  if(!Number.isSafeInteger(hits)||hits<=0)return unit;
  const count=Math.min(bloodLimit,Math.max(0,counterCount(unit,"血"))+hits);
  return {...unit,skillCounters:{...unit.skillCounters,血:{count,lastCombatTurn:turn,idleTurns:0,match}}};
}

export function clearV39Blood(unit) {
  if(!unit?.skillCounters?.血)return unit;
  const {血,...skillCounters}=unit.skillCounters;
  return {...unit,skillCounters};
}

export function v39BloodCost(unit,row) {
  const nominal=Number(row?.HP消費);
  if(!(nominal>0)||!(row.系統==="血"||row.血代替===true))return null;
  const available=Math.min(bloodLimit,Math.max(0,Math.floor(counterCount(unit,"血"))));
  const current=Number(unit?.hp??unit?.currentHp);
  const maxSpend=Math.min(available,Math.floor(nominal/hpPerBlood));
  const blood=unit?.bloodPaymentPriority==="hp"
    ?Math.min(maxSpend,Math.max(0,Math.ceil((nominal-current+1)/hpPerBlood))):maxSpend;
  const hp=nominal-blood*hpPerBlood;
  return {blood,hp,allowed:current>hp};
}

export function payV39BloodCost(unit,cost) {
  if(!cost?.allowed)return unit;
  const hp=Number(unit.hp??unit.currentHp)-cost.hp;
  const paid={...unit,hp,currentHp:hp};
  if(!cost.blood)return paid;
  const count=counterCount(unit,"血")-cost.blood;
  return count>0?{...paid,skillCounters:{...unit.skillCounters,血:{...unit.skillCounters.血,count}}}:clearV39Blood(paid);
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
  if(v39BloodCost(unit,row)?.allowed===false)return "血・HPが不足しています";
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
    counters.set(name, {count:(counters.get(name)?.count ?? 0) + amount, idleTurns:0, lastCombatTurn:turn});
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
    if ((name==="血" && counter.match) || persistentCounters.has(name) || counter.lastCombatTurn === turn || counter.lastCountedTurn === turn) continue;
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
    remainingTurns:persistentCounters.has(name) || (name==="血" && counter.match) ? null : Math.max(0, holdTurns - (counter.idleTurns ?? 0))
  }));
}
