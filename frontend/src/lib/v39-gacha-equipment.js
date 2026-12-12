import {getGameDataRows} from './game-data-registry.js';
import {normalizeV39RaceName,resolveV39RaceDefinition} from './v39-race-definitions.js';
import {getV39SummonEquipmentGroups} from './v39-summon-rules.js';
import {applyV39DerivedCharacterData} from '../v39/unit/v39-character-derived-rules.js';

export function resolveV39GachaEquipment(unit,catalog){
  if(unit.splitBody?.generated)return [];
  const target=catalog?.名称??unit.fusionGrowth?.gachaCatalogName??unit.fusionGrowth?.recipeName??unit.name;
  catalog??=getGameDataRows('召喚モンスターリスト').find(row=>row.名称===target);
  const className=unit.className;
  const raceClass=resolveV39RaceDefinition(normalizeV39RaceName(unit.race))?.className??unit.race;
  const slots=new Map();
  const add=(entry,className)=>{
    for(const {slot,items} of getV39SummonEquipmentGroups(entry,{className})){
      if(!slots.has(slot)&&items[0])slots.set(slot,items[0]);
    }
  };
  const spec={target};
  if(catalog)add({catalog,spec},className);
  add({spec},className);
  if(raceClass&&raceClass!==className)add({spec:{target:raceClass}},raceClass);
  return [...slots.values()];
}

export function applyV39GachaEquipment(unit){
  const equipment=resolveV39GachaEquipment(unit);
  const current=unit.equipment??[];
  if(current.length===equipment.length&&current.every(item=>equipment.some(fixed=>
    fixed.slot===item.slot&&fixed.name===item.name&&fixed.quality===item.quality)&&!item.enchantments?.length&&!item.namedWeapon)){
    return unit;
  }
  return applyV39DerivedCharacterData({...unit,equipment});
}
