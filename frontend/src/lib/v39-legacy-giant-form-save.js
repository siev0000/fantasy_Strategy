const giantForm='ジャイアントフォーム';
const legacyNames=new Set(['ジャイアントインセクト','ラージビースト']);
const classFields=['className','class','クラス','secondClassName','subClassName','第二クラス',
  'strongAnimalClassName','reincarnationSecondClassName'];
const growthFields=['fusionGrowth','summonGrowth'];
const classMapFields=['levelsByClass','classExp'];

function renameClassKey(values,legacyName){
  if(!values||!Object.hasOwn(values,legacyName))return values;
  const {[legacyName]:value,...rest}=values;
  return {...rest,[giantForm]:value};
}

function renameUnit(unit){
  if(typeof unit.id!=='string'||typeof unit.race!=='string')return unit;
  const maps=[unit.prerequisiteClassLevels,...growthFields.flatMap(field=>
    classMapFields.map(key=>unit[field]?.[key]))];
  const names=[...classFields.map(key=>unit[key]),...maps.flatMap(map=>Object.keys(map??{}))];
  const heldLegacy=[...new Set(names.filter(name=>legacyNames.has(name)))];
  // Colliding Lv/EXP pools are kept intact until their merge rule is decided.
  if(heldLegacy.length>1||heldLegacy.length&&names.includes(giantForm))return unit;
  const legacyName=heldLegacy[0];
  const oldAppearance=legacyNames.has(unit.fusionAppearanceClass);
  if(!legacyName&&!oldAppearance)return unit;
  const renamed={...unit};
  if(oldAppearance)renamed.fusionAppearanceClass=giantForm;
  if(!legacyName)return renamed;
  for(const field of classFields)if(unit[field]===legacyName)renamed[field]=giantForm;
  if(unit.prerequisiteClassLevels)renamed.prerequisiteClassLevels=renameClassKey(unit.prerequisiteClassLevels,legacyName);
  for(const field of growthFields){
    const growth=unit[field];
    if(!growth)continue;
    for(const key of classMapFields){
      const values=renameClassKey(growth[key],legacyName);
      if(values!==growth[key])renamed[field]={...renamed[field],[key]:values};
    }
  }
  return renamed;
}

// Reuse the same save traversal and derived-stat refresh for both migrations.
function renameSoulClasses(unit,resolveClass){
  if(!resolveClass||typeof unit.id!=='string'||typeof unit.race!=='string')return unit;
  const fields=[...classFields,'race','fusionAppearanceClass'];
  const maps=[unit.prerequisiteClassLevels,...growthFields.flatMap(field=>
    classMapFields.map(key=>unit[field]?.[key]))];
  const names=[...fields.map(key=>unit[key]),...maps.flatMap(map=>Object.keys(map??{})),
    ...growthFields.flatMap(field=>unit[field]?.priorSpecies??[])];
  if(!names.some(name=>resolveClass(name)!==name))return unit;
  const renamed={...unit};
  for(const key of fields)if(Object.hasOwn(unit,key))renamed[key]=resolveClass(unit[key]);
  function remap(values){
    const entries=new Map();
    for(const [name,value] of Object.entries(values)){
      const target=resolveClass(name);
      // Never overwrite a second pool when both legacy variants were held.
      entries.set(target,entries.has(target)?Number(entries.get(target))+Number(value):value);
    }
    return Object.fromEntries(entries);
  }
  if(unit.prerequisiteClassLevels)renamed.prerequisiteClassLevels=remap(unit.prerequisiteClassLevels);
  for(const field of growthFields){
    const growth=unit[field];
    if(!growth)continue;
    const next={...growth};
    for(const key of classMapFields)if(growth[key])next[key]=remap(growth[key]);
    if(Array.isArray(growth.priorSpecies))next.priorSpecies=[...new Set(growth.priorSpecies.map(resolveClass))];
    renamed[field]=next;
  }
  return renamed;
}

export function migrateV39LegacyGiantFormSave(value,refreshUnit=unit=>unit,resolveClass){
  if(Array.isArray(value)){
    const entries=value.map(entry=>migrateV39LegacyGiantFormSave(entry,refreshUnit,resolveClass));
    return entries.some((entry,index)=>entry!==value[index])?entries:value;
  }
  if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return value;
  let next=value;
  for(const [key,entry] of Object.entries(value)){
    const migrated=migrateV39LegacyGiantFormSave(entry,refreshUnit,resolveClass);
    if(migrated!==entry){
      if(next===value)next={...value};
      next[key]=migrated;
    }
  }
  const renamed=renameSoulClasses(renameUnit(next),resolveClass);
  return renamed===next?next:refreshUnit(renamed);
}
