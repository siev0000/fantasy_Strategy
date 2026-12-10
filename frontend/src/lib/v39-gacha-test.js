import config from "../../../config/v39-gacha-test.json";
import {createV39EquipmentEntry} from "./v39-equipment-rules.js";
import {normalizeV39GachaExploration} from "./v39-gacha-exploration.js";
import {buildV39UnitEntity} from "./v39-unit-creation-rules.js";
import {classData} from "./game-data-registry.js";
import {isV39ProfessionClassRow} from "./v39-class-rules.js";
import {resolveV39FusionRequirementNames} from "./v39-fusion-material-types.js";
import {matchV39FusionMaterialRequirement} from "./v39-monster-fusion.js";

export const V39_GACHA_TEST_PRESETS=config.presets;
export const V39_GACHA_TEST_TICKETS=99;

function buildTestUnits(definitions,roster){
  const ids=new Set(roster.map(unit=>unit.id));
  let serial=0;
  return definitions.map(({race,className=race,level,requiredClass})=>{
    let id;
    do { id=`gacha-test-unit-${++serial}`; } while(ids.has(id));
    const raceOnly=race===className;
    const unit=buildV39UnitEntity({id,name:race,race,className,level,raceOnly,isNamed:false,
      isMob:raceOnly,unitType:raceOnly?"通常ユニット":"ヒーロー",
      ...(requiredClass?{prerequisiteClassLevels:{[requiredClass]:1},
        classGrowthStart:{level,raceLevels:level-1,classLevels:0}}:{})});
    if(!unit.derivedCharacter?.ok)throw new Error(`ガチャ検証用ユニットを生成できません: ${race} / ${className}`);
    return unit;
  });
}

export function createV39GachaTestProgress(){
  const units=buildTestUnits(config.startingUnits,[]);
  const selectedId=units[0].id;
  const inventory=config.equipment.map(({name,rarity,count})=>({item:createV39EquipmentEntry(name,rarity),count}));
  const exploration=normalizeV39GachaExploration({starterConfirmed:true,tickets:V39_GACHA_TEST_TICKETS,inventory},units,selectedId);
  return {units,selectedId,exploration,mixedFusionSpecies:[],battle:null,pendingReward:""};
}

export function buildV39GachaTestMaterials(id,roster){
  const preset=config.presets.find(row=>row.id===id);
  return preset?buildTestUnits(preset.units,roster):[];
}

export function prepareV39GachaTestRecipeMaterials(slots,roster,selectedIds,mainSlot=0){
  if(slots.length<2||slots.length>12)return null;
  const added=[];
  const used=new Set();
  const assigned=slots.map((name,index)=>{
    const unit=roster.find(unit=>unit.id===selectedIds[index]&&!used.has(unit.id)&&
      (index!==mainSlot||unit.hp>0)&&matchV39FusionMaterialRequirement(unit,name));
    if(unit)used.add(unit.id);
    return unit;
  });
  for(const [index,name] of slots.entries()){
    if(assigned[index])continue;
    let unit=roster.find(unit=>unit.hp>0&&!used.has(unit.id)&&matchV39FusionMaterialRequirement(unit,name));
    if(!unit){
      const names=resolveV39FusionRequirementNames(name);
      const rows=names.map(name=>classData.find(row=>row.名前===name)).filter(Boolean);
      const base=rows.find(row=>Number(row.HP)>0&&!isV39ProfessionClassRow(row));
      const definition=base?{race:base.名前,level:10}:rows.length?{race:"ウルフ",level:10,requiredClass:rows[0].名前}:null;
      if(!definition)return null;
      [unit]=buildTestUnits([definition],[...roster,...added]);
      if(!matchV39FusionMaterialRequirement(unit,name))return null;
      added.push(unit);
    }
    assigned[index]=unit;
    used.add(unit.id);
  }
  return {added,materialIds:assigned.map(unit=>unit.id)};
}
