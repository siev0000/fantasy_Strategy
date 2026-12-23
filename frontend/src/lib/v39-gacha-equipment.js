import {normalizeV39EquipmentItem,normalizeV39EquipmentInventory,takeV39EquipmentInventoryItem,getV39EquipmentSlotCandidates,
  getV39EquipmentRarity} from './v39-equipment-rules.js';
import {getGameDataRows} from './game-data-registry.js';
import {normalizeV39RaceName,resolveV39RaceDefinition} from './v39-race-definitions.js';
import {getV39CatalogEquipmentGroups,getV39SummonEquipmentGroups} from './v39-summon-rules.js';
import {applyV39DerivedCharacterData} from '../v39/unit/v39-character-derived-rules.js';

export function resolveV39GachaEquipment(unit,catalog){
  return getV39GachaEquipmentGroups(unit,{catalog}).map(({items})=>items[0]);
}

export function getV39GachaEquipmentGroups(unit,{catalog,enemyRow}={}){
  if(unit.splitBody?.generated)return [];
  const target=catalog?.名称??unit.fusionGrowth?.gachaCatalogName??unit.fusionGrowth?.recipeName??unit.name;
  catalog??=getGameDataRows('召喚モンスターリスト').find(row=>row.名称===target);
  const className=unit.className;
  const raceClass=resolveV39RaceDefinition(normalizeV39RaceName(unit.race))?.className??unit.race;
  const slots=new Map();
  if(enemyRow){
    for(const group of getV39CatalogEquipmentGroups(enemyRow))slots.set(group.slot,group);
  }
  const add=(entry,className)=>{
    for(const group of getV39SummonEquipmentGroups(entry,{className})){
      if(!slots.has(group.slot)&&group.items[0])slots.set(group.slot,group);
    }
  };
  const spec={target};
  if(catalog)add({catalog,spec},className);
  add({spec},className);
  if(raceClass&&raceClass!==className)add({spec:{target:raceClass}},raceClass);
  return [...slots.values()];
}

export const V39_GACHA_ACCESSORY_SLOTS=Object.freeze(['装飾1','装飾2']);
export function getV39GachaAccessories(unit){
  const slots=new Map();
  for(const raw of unit?.equipment??[]){
    if(!V39_GACHA_ACCESSORY_SLOTS.includes(raw.slot)||slots.has(raw.slot))continue;
    const item=normalizeV39EquipmentItem(raw);
    if(item&&getV39EquipmentSlotCandidates(item.source).includes(raw.slot))slots.set(raw.slot,item);
  }
  return [...slots.values()];
}
export function retainV39GachaAccessories(unit,main){
  return {...unit,gachaAccessoryCustomized:true,equipment:[...(unit.equipment??[]).filter(item=>!V39_GACHA_ACCESSORY_SLOTS.includes(item.slot)),...getV39GachaAccessories(main)]};
}

export function resolveV39GachaFusionLoadout(unit,main,materials,catalog){
  // Only replace occupied default slots. Ties keep the default, then main, then material order.
  const best=new Map(resolveV39GachaEquipment(unit,catalog)
    .filter(item=>!V39_GACHA_ACCESSORY_SLOTS.includes(item.slot)).map(item=>[item.slot,item]));
  for(const material of [main,...materials.filter(unit=>unit!==main)]){
    for(const raw of material.equipment??[]){
      const current=best.get(raw.slot);
      if(!current||getV39EquipmentRarity(raw.quality).level<=getV39EquipmentRarity(current.quality).level)continue;
      const item=normalizeV39EquipmentItem(raw);
      if(item?.slot===raw.slot)best.set(raw.slot,item);
    }
  }
  return retainV39GachaAccessories({gachaFixedEquipmentInherited:true,equipment:[...best.values()]},main);
}
export function changeV39GachaAccessory(progress,units,{unitId,slot,inventoryKey='',battle=false}={}){
  const fail=reason=>({ok:false,reason});
  if(battle||progress?.expedition)return fail('探索・戦闘中は変更できません');
  if(!V39_GACHA_ACCESSORY_SLOTS.includes(slot))return fail('装飾品のみ変更できます');
  const unit=units.find(row=>row.id===unitId);
  if(!unit||unit.splitBody?.generated||unit.summon)return fail('装備変更できないユニットです');
  let inventory=normalizeV39EquipmentInventory(progress.inventory);
  let nextItem=null;
  if(inventoryKey){
    const row=inventory.find(item=>item.key===inventoryKey);
    if(!row||!getV39EquipmentSlotCandidates(row.item.source).includes(slot))return fail('この装飾品は装備できません');
    const taken=takeV39EquipmentInventoryItem(inventory,row.name,row.quality,row.key);
    if(!taken.ok)return fail('在庫がありません');
    inventory=taken.inventory;nextItem={...taken.item,slot,slotLabel:slot};
  }
  const old=getV39GachaAccessories(unit).find(item=>item.slot===slot);
  if(!old&&!nextItem)return fail('取り外す装飾品がありません');
  if(old)inventory=normalizeV39EquipmentInventory([...inventory,{item:old,count:1}]);
  const equipment=(unit.equipment??[]).filter(item=>item.slot!==slot);
  if(nextItem)equipment.push(nextItem);
  const updated=applyV39DerivedCharacterData({...unit,equipment,gachaAccessoryCustomized:true});
  if(!updated.derivedCharacter?.ok)return fail('能力値を再計算できません');
  return {ok:true,unit:updated,inventory};
}
export function applyV39GachaEquipment(unit){
  // The saved loadout includes intentionally empty slots. Do not refill them on battle entry.
  if(unit.gachaFixedEquipmentInherited&&!unit.splitBody?.generated)return unit;
  const fixed=resolveV39GachaEquipment(unit);
  const equipment=unit.gachaAccessoryCustomized&&!unit.splitBody?.generated
    ?retainV39GachaAccessories({...unit,equipment:fixed},unit).equipment:fixed;
  const current=unit.equipment??[];
  if(current.length===equipment.length&&current.every(item=>equipment.some(fixed=>
    fixed.slot===item.slot&&fixed.name===item.name&&fixed.quality===item.quality&&JSON.stringify(fixed.enchantments??[])===JSON.stringify(item.enchantments??[])&&!item.namedWeapon))){
    return unit;
  }
  return applyV39DerivedCharacterData({...unit,equipment});
}
