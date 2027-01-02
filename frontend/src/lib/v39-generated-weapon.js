import {findGameDataRow} from "./game-data-registry.js";
import {computeSkillScaledTriplet} from "./skill-power.js";
import {V39_WEAPON_PHYSICAL_TYPES} from "./v39-weapon-physical-power.js";

export const V39_GENERATED_WEAPON_SLOTS = ["武器1","武器2",""];
const includesEffect = (row,name) => String(row?.効果 ?? "").split(/[\s,:：;；/／|｜、]+/u).includes(name);
export const isV39WeaponGeneration = row => includesEffect(row,"武器生成");
export const usesV39GeneratedWeaponFollowUp = row => includesEffect(row,"生成武器追撃");

export function normalizeV39WeaponGenerationSkill(row) {
  if (!isV39WeaponGeneration(row)) return row;
  const legacy = row.名前 === "魔力の剣" && row.行動 === "S";
  return {...row,行動:"A",攻撃手段:row.攻撃手段==="楽器"?"楽器":"魔法",対象:"自身",効果時間:row.武器配置==="手持ち" && /^\d+t$/.test(row.効果時間) ? row.効果時間 : "持続",判定:row.判定 || "魔力",
    AP消費:legacy || row.AP消費 == null ? 20 : row.AP消費};
}

export function canV39PlaceGeneratedWeapon(unit,slot) {
  return V39_GENERATED_WEAPON_SLOTS.includes(slot) && (!slot || unit?.namedUnit?.weaponSlot !== slot);
}

export function createV39GeneratedWeapon(row, caster, slot) {
  if (!canV39PlaceGeneratedWeapon(caster,slot)) return null;
  const {multiplier} = computeSkillScaledTriplet(row,caster);
  const damage = Object.fromEntries(V39_WEAPON_PHYSICAL_TYPES.map(key=>[
    key,Math.max(0,Number(((Number(row[key]) || 0)*multiplier).toFixed(6)))
  ]));
  const type=row.武器配置==="手持ち" && !String(row.武器種).includes("/") && row.武器種;
  const extra=type ? {type,enchantAttackFields:Object.fromEntries(["光","闇","疲労","音"]
    .filter(key=>Number(row[key]))
    .map(key=>[key,Math.max(0,Number((Number(row[key])*multiplier).toFixed(6)))]))} : {};
  return {...extra,name:row.名前,系統:row.系統,slot,damage,activationAp:Math.max(0,Number(row.AP消費)||0),
    criticalRate:Number(row.Cr率)||0,criticalPower:100+(Number(row.Cr威力)||0),
    attackAp:Math.max(1,Number(row.武器攻撃AP)||25)};
}

export function getV39GeneratedWeapon(unit) {
  const weapon = unit?.generatedWeapon;
  return weapon && unit.state !== "死亡" && Number(unit.hp ?? unit.currentHp)>0 ? weapon : null;
}

export function getV39EffectiveEquipment(unit) {
  const equipment = Array.isArray(unit?.equipment) ? unit.equipment : [];
  const weapon = getV39GeneratedWeapon(unit);
  if (!weapon?.slot || !canV39PlaceGeneratedWeapon(unit,weapon.slot)) return equipment;
  const {name,slot,damage,criticalPower,criticalRate,attackAp}=weapon;
  const power=Object.values(damage).reduce((sum,value)=>sum+value,0);
  const type=weapon.type || "剣";
  const base=weapon.type && findGameDataRow("装備","装備名",type);
  const range=Number(base?.射程)||1;
  const attr=["切断","打撃","貫通"].reduce((a,b)=>damage[b]>damage[a]?b:a);
  const ranged=type==="弓" ? {shot:damage.貫通} : {};
  return [...equipment.filter(item=>item && item.slot!==slot),{
    generated:true,系統:weapon.系統,name,slot,attackAp,criticalRate,criticalPower,power,range,rarityMultiplier:1,...ranged,
    ...(weapon.type?{enchantAttackFields:weapon.enchantAttackFields}:{}),
    source:{装備名:name,武器分類:type,攻撃属性:weapon.type?attr:"切断",威力:power,...damage}
  }].sort((a,b)=>(a.slot==="武器1"?0:a.slot==="武器2"?1:2)-(b.slot==="武器1"?0:b.slot==="武器2"?1:2));
}

export function buildV39GeneratedWeaponFollowUp(unit, row) {
  const weapon = getV39GeneratedWeapon(unit);
  if (!weapon || weapon.slot || !usesV39GeneratedWeaponFollowUp(row)) return null;
  return {名前:`${weapon.name}（追撃）`,行動:"A",攻撃手段:"生成武器",対象:"相手",判定:"精神",
    ...weapon.damage,Cr率:weapon.criticalRate,Cr威力:weapon.criticalPower,攻撃回数:1,生成武器追撃:true};
}
