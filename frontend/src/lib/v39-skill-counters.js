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

const bloodLimit=10;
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

const resources=[["HP","hp","currentHp"],["MP","mp","currentMp"],["ST","st","currentSt"]];

export function v39CostRules(unit) {
  const rules=new Map();
  for(const technique of unit?.techniques??[]){
    const row=technique?.source??technique;
    if(row?.行動!=="P"||row.未完成||row.条件||row.発動||row.条件系統)continue;
    const match=/^([^_\s:/]+)_(HP|MP|ST)_([1-9]\d*)$/u.exec(row.消費代替??"");
    if(!match||!Number.isSafeInteger(Number(match[3])))continue;
    const [,name,resource,value]=match;
    const key=name+"_"+resource;
    if((rules.get(key)?.rate??0)<Number(value))rules.set(key,{name,resource,rate:Number(value)});
  }
  return [...rules.values()];
}

export function v39ResourceFirst(unit) {
  return unit?.skillCostPriority ? unit.skillCostPriority==="resource" : unit?.bloodPaymentPriority==="hp";
}

// Reserve direct counter costs before substitution. Never spend gains from this action.
export function v39SkillCost(unit,row) {
  if(!row||!resources.some(([resource])=>Number(row[resource+"消費"])>0))return null;
  const rules=v39CostRules(unit), direct=counterSpec(row.消費カウンター);
  const spent=new Map(), amounts={}, missing=[];
  for(const [resource,key,alias] of resources){
    let due=Number(row[resource+"消費"]);
    if(!(due>0))continue;
    const balance=unit?.[key]??unit?.[alias];
    // Older units have no MP/ST pool. Do not enable a new resource system implicitly.
    if(balance==null&&key!=="hp"&&!rules.some(r=>r.resource===resource))continue;
    const current=Number(balance??0), minimum=key==="hp"?1:0;
    for(const rule of rules){
      if(rule.resource!==resource)continue;
      const {name,rate}=rule;
      const reserved=direct?.name===name?direct.amount:0;
      const used=spent.get(name)??0;
      const available=Math.max(0,Math.floor(counterCount(unit,name))-reserved-used);
      const needed=v39ResourceFirst(unit)?Math.max(0,Math.ceil((due+minimum-current)/rate)):Infinity;
      const count=Math.min(available,Math.floor(due/rate),needed);
      if(count>0){
        spent.set(name,used+count);
        due-=count*rate;
      }
    }
    amounts[key]=due;
    if(!Number.isFinite(current)||current-due<minimum)missing.push(resource);
  }
  if(!Object.keys(amounts).length)return null;
  const label=[...spent].map(([name,n])=>name+n);
  for(const [key,n] of Object.entries(amounts))label.push(key.toUpperCase()+n);
  return {spent,amounts,allowed:!missing.length,reason:missing.length?missing.join("・")+"不足":"",label:label.join("・")};
}

export function payV39SkillCost(unit,cost) {
  if(!cost?.allowed)return unit;
  const paid={...unit};
  for(const [,key,alias] of resources){
    if(cost.amounts[key])paid[key]=paid[alias]=Number(unit[key]??unit[alias])-cost.amounts[key];
  }
  if(cost.spent.size){
    paid.skillCounters={...unit.skillCounters};
    for(const [name,n] of cost.spent){
      const count=counterCount(unit,name)-n;
      if(count>0)paid.skillCounters[name]={...unit.skillCounters[name],count};
      else delete paid.skillCounters[name];
    }
  }
  return paid;
}

// Direct counter costs are paid before on-hit gains so a full counter can refill.
export function payV39CombatCost(unit,row,cost) {
  if(getV39SkillCounterBlock(unit,row))return unit;
  const paid=payV39SkillCost(unit,cost);
  if(!row.消費カウンター)return paid;
  return applyV39SkillCounters(paid,{消費カウンター:row.消費カウンター},[],0,0,unit);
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
  const cost=v39SkillCost(unit,row);
  if(cost?.reason)return cost.reason;
  if (!row?.条件カウンター && !row?.消費カウンター) return "";
  return inspectV39SkillCounterRequirements(unit, row)
    .filter(({count, amount}) => count < amount)
    .map(({name, count, amount}) => `${name} ${count}/${amount}`).join(" / ");
}

export function applyV39SkillCounters(unit, row, passives, defeatedCount, turn, before=unit) {
  const spend = counterSpec(row?.消費カウンター);
  const gains = new Map();
  for (const source of [row, ...passives]) {
    for (const [field, times] of [["加算カウンター", 1], ["撃破時カウンター", defeatedCount]]) {
      const spec = counterSpec(source?.[field]);
      if (spec && times > 0) gains.set(spec.name, (gains.get(spec.name) ?? 0) + spec.amount * times);
    }
  }
  if ((!spend && !gains.size) || getV39SkillCounterBlock(before, row)) return unit;
  const counters = new Map(Object.entries(unit.skillCounters ?? {}));
  if (spend) {
    const count = counterCount(unit, spend.name) - spend.amount;
    if (count > 0) counters.set(spend.name, {...counters.get(spend.name), count});
    else counters.delete(spend.name);
  }
  for (const [name, amount] of gains) {
    const count=(counters.get(name)?.count ?? 0) + amount;
    counters.set(name, {...counters.get(name),count:name==="血"?Math.min(count,bloodLimit):count, idleTurns:0, lastCombatTurn:turn});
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
