export function parseV39EnemyClassColumn(value) {
  const column = String(value ?? "").trim();
  if (!column) return [];
  return column.split(/[,、，]/).map(token => {
    const value = token.trim();
    const match = /^(.*?)\s*_(\d+)(?:\s*[~〜～]\s*(\d+))?$/.exec(value);
    if (!match) return {name:value,min:null,max:null,valid:!!value && !value.includes("_")};
    const name = match[1].trim(), min = Number(match[2]), max = Number(match[3] ?? match[2]);
    return {name,min,max,valid:!!name && Number.isSafeInteger(min) && Number.isSafeInteger(max) && min >= 1 && min <= max};
  });
}

export function parseV39EnemyClassComposition(row) {
  const main = parseV39EnemyClassColumn(row?.種族);
  const sub = parseV39EnemyClassColumn(row?.サブクラス);
  const entries = [...main,...sub];
  const race = main[0]?.name;
  const className = sub[0]?.name ?? main[1]?.name ?? race;
  const explicit = entries.some(entry => entry.min !== null) || main.length > 1 || sub.length > 1;
  if (!race || entries.some(entry => !entry.valid)) return null;
  if (!explicit) return {race,className,entries:null};
  if (new Set(entries.map(entry => entry.name)).size !== entries.length) return null;
  const rowMin = Number(row.Lv_Min), rowMax = Number(row.Lv_Max);
  if (!Number.isSafeInteger(rowMin) || !Number.isSafeInteger(rowMax) || rowMin < 1 || rowMax < rowMin) return null;
  const minLevel = Math.max(rowMin,entries.reduce((sum,entry) => sum+(entry.min ?? 1),0));
  const maxLevel = Math.min(rowMax,entries.reduce((sum,entry) => sum+(entry.max ?? rowMax),0));
  return minLevel <= maxLevel ? {race,className,entries,minLevel,maxLevel} : null;
}

export function resolveV39EnemyClassGrowth(composition, level, random = Math.random) {
  if (!composition?.entries?.length) return {};
  if (!Number.isInteger(level) || level < composition.minLevel || level > composition.maxLevel) return null;
  const {race,className,entries} = composition;
  let remainingMin = entries.reduce((sum,entry) => sum+(entry.min ?? 1),0);
  let remainingMax = entries.reduce((sum,entry) => sum+(entry.max ?? composition.maxLevel),0);
  let remaining = level;
  const levels = new Map();
  for (const {name,min,max} of entries) {
    const lower = min ?? 1, upper = max ?? composition.maxLevel;
    remainingMin -= lower;
    remainingMax -= upper;
    const first = Math.max(lower,remaining-remainingMax), last = Math.min(upper,remaining-remainingMin);
    if (first > last) return null;
    const value = first === last ? first : first + Math.floor(random() * (last-first+1));
    levels.set(name,value);
    remaining -= value;
  }
  return {
    raceOnly:race === className,
    enemyClassGrowthStart:{level,raceLevels:levels.get(race),classLevels:race === className ? 0 : levels.get(className)},
    prerequisiteClassLevels:Object.fromEntries([...levels].filter(([name]) => name !== race && name !== className))
  };
}

// Shared composition lookup for recipe fusion and future catalog consumers.
// Do not use encounter Lv_Min/Lv_Max as the new unit's Lv allocation.
export function resolveV39EnemyResultComposition(resultName,enemyRows,classRows){
  const fail=(reason,detail=[])=>({ok:false,reason,detail});
  if(typeof resultName!=='string'||!resultName.trim()||!Array.isArray(enemyRows)||!Array.isArray(classRows))return fail('invalid-input');
  const name=resultName.trim(),matches=enemyRows.filter(row=>String(row?.種族名??'').trim()===name);
  if(!matches.length)return fail('missing-result');
  const signatures=new Map(),counts=new Map();
  for(const row of classRows){
    const key=String(row?.名前??'').trim();
    if(key)counts.set(key,(counts.get(key)??0)+1);
  }
  for(const row of matches){
    // Image-only rows are not a composition. Encounter ID and Lv range are irrelevant.
    const main=parseV39EnemyClassColumn(row.種族),sub=parseV39EnemyClassColumn(row.サブクラス);
    if(!main.length&&!sub.length)continue;
    const entries=[...main,...sub];
    if(!main.length||entries.some(entry=>!entry.valid))return fail('invalid-result-composition');
    const names=entries.map(entry=>entry.name);
    if(new Set(names).size!==names.length)return fail('duplicate-result-class');
    const invalid=names.filter(key=>counts.get(key)!==1);
    if(invalid.length)return fail('unknown-or-ambiguous-class',invalid);
    const race=main[0].name,className=sub[0]?.name??main[1]?.name??race;
    const signature=JSON.stringify([race,className,names]);
    signatures.set(signature,{race,className,classNames:names});
  }
  if(!signatures.size)return fail('missing-result-composition');
  // Same composition at multiple encounter levels is allowed. Conflicting rows
  // are not resolved by arbitrary row order or by choosing the highest Lv.
  if(signatures.size!==1)return fail('ambiguous-result-composition',[...signatures.values()]);
  return {ok:true,resultName:name,...signatures.values().next().value};
}
