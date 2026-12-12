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

export function migrateV39LegacyGiantFormSave(value,refreshUnit=unit=>unit){
  if(Array.isArray(value)){
    const entries=value.map(entry=>migrateV39LegacyGiantFormSave(entry,refreshUnit));
    return entries.some((entry,index)=>entry!==value[index])?entries:value;
  }
  if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return value;
  let next=value;
  for(const [key,entry] of Object.entries(value)){
    const migrated=migrateV39LegacyGiantFormSave(entry,refreshUnit);
    if(migrated!==entry){
      if(next===value)next={...value};
      next[key]=migrated;
    }
  }
  const renamed=renameUnit(next);
  return renamed===next?next:refreshUnit(renamed);
}
