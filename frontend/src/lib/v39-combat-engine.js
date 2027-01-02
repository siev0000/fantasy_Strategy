import {undeadSupport,nextAttackEffects,doomMultiplier} from './v39-undead-effects.js';
import {resolveV39BreathArea} from "./v39-breath-rules.js";
import {getV39EffectiveEquipment,isV39WeaponGeneration,normalizeV39WeaponGenerationSkill} from "./v39-generated-weapon.js";
import {resolveV39WeaponPhysicalPower,resolveV39WeaponShotPower} from "./v39-weapon-physical-power.js";
import {resolveV39PoisonDamageRate} from './v39-periodic-status.js';
import {combineV39Resistance,isV39FlatReduction,mergeV39Resistances,normalizeV39ReductionKey,normalizeV39ReductionFields,readV39UnitResistance} from './v39-reduction-keys.js';
import {resolveV39PerceptionDamage,V39_ELEMENTAL_CONTROL_RESISTANCES} from './v39-control-status.js';
import {applyV39RestraintPenalties,v39BiteTarget} from './v39-restraint.js';
import {abilityDamageTarget} from './v39-ability-damage.js';
import {hegemonyLightMultiplier} from './v39-hegemony-areas.js';
import {resolveV39ResistanceReduction} from './v39-resistance-math.js';
import {attackMethods,hasAttackMethod,equipmentAttackMethod,hasV39WeaponTrait,isV39ShootingMethod,isV39Shot,isV39MagicSkill} from './v39-attack-methods.js';
import {applyAttackGrants,collectAttackGrants,scaledStateWithGrant,hitGrantAmounts} from './v39-attack-grants.js';
import {applyPreparations,matchingPreparations,mergePreparationAction,preparationCommands} from './v39-attack-preparation.js';
import {isV39SquadAction,scaleV39SquadSupport} from "./v39-squad-passive-context.js";
import {hasV39CityAuraSources} from './v39-city-aura.js';
import {applyV39TerrainModifiers} from './v39-terrain-modifiers.js';
import { computeSkillScaledTriplet, resolveSkillAllPowerMultiplier, resolveSkillBasePower, resolveSkillBaseState, resolveScaleStatValue, DAMAGE_SUM_KEYS, SKILL_STATE_KEYS, toSafeNumber } from "./skill-power.js";
import {resolveV39UnitBaseBodyType} from './v39-body-types.js';
import { findGameDataRow, getGameDataRows } from "./game-data-registry.js";
import { getV39UnitTestSkillRows } from "./v39-test-skill-rules.js";
import { isV39LineWall, isV39PlacedDefense, resolveV39DefenseKind, resolveV39DefenseReducedPower } from "./v39-defense-rules.js";
import {resolveV39DamageMultiplier} from './v39-combat-settings.js';
import { hasV39SkillEffect } from "./v39-combat-ray.js";
import {classFields,classPassive,isClassField,hasClassEffect,spatialActive} from './v39-class-effects.js';
import {isSpatialMelee} from './v39-attack-preparation.js';
import {bodyRangeBonus,enhanceBodyAttack,isBodyEnhancement,isMethodStat,percentChange} from './v39-body-enhancements.js';
import {resolveV39TransformationSpec} from './v39-transformation.js';
import {resolveV39TransformedSiz,resolveV39TransformationSizeBonus} from './v39-transformation.js';
import {applyV39SizChangeToDerived} from './v39-siz-status-rules.js';
import { getV39PassiveRows, matchV39PassiveCondition, resolveV39PassiveContext } from "./v39-passive-rules.js";
import { resolveV39BodyAttackBaseAp, resolveV39BodyWeaponAttackRows, resolveV39BodyWeaponBase, resolveV39BodyWeaponAccuracy } from "./v39-body-weapon-rules.js";
import {applyV39EquipmentModifiers} from "./v39-equipment-modifiers.js";
import { DAMAGE_TYPE_FIELDS, TIMED_EFFECT_FIELDS, SKILL_LEVEL_FIELDS, RESISTANCE_FIELDS } from "../constants/unitCommon.js";
import {collectV39TimedModifier} from './v39-timed-modifiers.js';
import {normalizeScoutModifiers,resolveUnitScoutValue} from '../composables/unitCoreUtils.js';
import {V39_TERRAIN_DESTRUCTION_RULES} from './v39-terrain-destruction.js';
import {getV39DisasterFieldAt} from './v39-disaster-dynamics.js';
import {resolveV39StormShotPowerLoss,resolveV39ColdWaveShotPowerLoss} from './v39-storm-effects.js';
import { V39_BODY_WEAPON_BALANCE, resolveV39RangeTiles, V39_SQUAD_MOVEMENT_BALANCE, V39_CAVE_BALANCE, V39_HIT_RATE_MAX, V39_HIT_RATE_MIN } from "./v39-gameplay-balance.js";
import {resolveV39SpatialDistortionPercent} from './v39-spatial-distortion.js';
import {getV39ConditionEventRules,getV39ConditionEffect} from './v39-condition-event-rules.js';
import {resolveV39ChainSpec} from './v39-chain-attacks.js';
import {getV39NamedWeaponEffect} from './v39-named-weapon-rules.js';
import {getV39EquipmentSkillNames} from './v39-equipment-skill-effects.js';
import {resolveV39EquipmentAttackCount,resolveV39SkillAttackCount,resolveV39AttackCountSpec,resolveV39AdditiveHitPower} from './v39-attack-count-rules.mjs';

const NATURAL_COUNTER_METHODS = new Set(["素手", "角", "牙", "爪", "翼", "尾", "針"]);
const RANGED_WEAPON_NAMES = /弓|銃|砲|ボウ|ライフル|ピストル/;
const RANGED_MELEE_CRITICAL = Object.freeze({criticalRate:5,criticalPower:115});
const diseaseCombatScale=(unit,state)=>{
  if(!Number.isFinite(Number(unit?.x))||!Number.isFinite(Number(unit?.y))
    ||(unit.worldId||'surface')!==(state?.activeWorldId||'surface'))return 1;
  const tile=`${Math.floor(Number(unit.x))},${Math.floor(Number(unit.y))}`;
  return (state?.worldEnvironment?.activeDisasters||[]).reduce((scale,event)=>{
    if(!(event.tileKeys||[]).includes(tile))return scale;
    const rule=getV39ConditionEventRules('combatMultiplier').find(rule=>rule.id===event.disasterId);
    return scale*(getV39ConditionEffect(rule,'combatMultiplier')?.multiplier??1);
  },1);
};



const text = (value, fallback = "") => String(value ?? "").trim() || fallback;
const number = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export function resolveActionSkillRows(unit,passives=getV39PassiveRows(unit)) {
  const rows = (Array.isArray(unit?.techniques) ? unit.techniques : [])
    .map((technique) => normalizeV39WeaponGenerationSkill(technique?.source || technique))
    .filter((row) => text(row?.名前) && text(row?.行動).toUpperCase() === "A" && row.条件 !== "ゴーレム作成時"
      && (row.条件 !== "搭乗" || unit?.boardingPilot));
  const names = new Set(rows.map(row => text(row?.名前)));
  for (const source of getV39UnitTestSkillRows(unit)) {
    const row = normalizeV39WeaponGenerationSkill(source);
    if(row.検証分身===true&&row.参照スキル===row.名前){
      const acquired=rows.findIndex(action=>action.名前===row.参照スキル);
      if(acquired>=0)rows[acquired]=row;
      continue;
    }
    if (text(row?.行動).toUpperCase() !== "A" || names.has(text(row?.名前))
      || row.条件 === "搭乗" && !unit?.boardingPilot) continue;
    names.add(text(row?.名前));
    rows.push(row);
  }
  rows.push(...resolveV39EquipmentActionRows(unit,names));
  const muto=passives.some(p=>p.名前==="無刀");
  return rows.map(row=>{
    if(['影渡り','短距離転移'].includes(row.効果))return {...row,対象:'地点',pointTeleport:true};
    if(row.名前==='影化（シャドウ）'&&classPassive(unit,'影化の熟練（シャドウ）'))return {...row,MP消費:0,ST消費:0,効果時間:'9t'};
    return row;
  }).flatMap(row=>{
    if(!muto||!canUseUnarmed(row))return hasV39SkillWeapon(unit,row)?[row]:[];
    const alternate=unarmedVariant(row);
    return equippedWeaponForMethod(unit,row.攻撃手段)?[row,alternate]:[alternate];
  }).map(row => hasAttackMethod(row,"蹴り") && !text(row.対象)
    ? {...row, 対象:"敵"}
    : row);
}

function weaponMatchesMethod(item, method) {
  const actual = equipmentAttackMethod(item);
  const name = text(item?.source?.装備名 || item?.equipmentName || item?.name);
  if (method === "剣" || method === "槍") return name.includes(method);
  if (method === "射撃") return isV39ShootingMethod(actual);
  if (method === "銃器") return actual === "銃";
  if (method === "武器") return actual !== "素手" && item?.source?.武器分類 !== "盾" && !name.endsWith("盾");
  return actual === method || name === method;
}

const requiredWeaponMethods = new Set(["武器","弓","銃","銃器","射撃","剣","槍",...getGameDataRows("装備")
  .filter(row=>row.装備箇所==="武器"&&row.武器分類!=="盾").map(row=>text(row.装備名)).filter(Boolean)]);
function weaponMethod(value, unit) {
  const methods=attackMethods(value).filter(method=>requiredWeaponMethods.has(method));
  return methods.length>1 && unit
    ? methods.find(method=>equippedWeaponForMethod(unit,method)) ?? methods[0]
    : methods[0];
}
export const isV39WeaponAttackMethod = value => !!weaponMethod(value);

const shootingMethods=new Set(getGameDataRows("装備").filter(row=>/射撃|射出/.test(row.武器分類)).map(row=>row.装備名));
function canUseUnarmed(row){
  const method=weaponMethod(row?.攻撃手段);
  return isV39WeaponAttackMethod(method)&&!isV39ShootingMethod(method)&&!shootingMethods.has(method)&&!RANGED_WEAPON_NAMES.test(method)
    &&!row.身体武器&&!row.装備攻撃&&!row.獲得元装備&&!number(row.射撃)
    &&!["自身","自分","味方"].includes(text(row.対象))&&!isV39TimedWeaponEnhancement(row)&&!isV39WeaponGeneration(row);
}
function unarmedVariant(row){
  const methods=attackMethods(row.攻撃手段).map(part=>requiredWeaponMethods.has(part)?"素手":part);
  return {...row,名前:row.名前+"（無刀）",無刀元:row.名前,攻撃手段:[...new Set(methods)].join("/"),判定:"攻撃",装備元:null};
}

export function equippedWeaponForMethod(unit, method) {
  return getV39EffectiveEquipment(unit).find(item => ["武器1","武器2"].includes(text(item?.slot)) && attackMethods(method).some(part=>weaponMatchesMethod(item,part)));
}

export function resolveV39EquipmentActionRows(unit, learnedNames = new Set()) {
  const granted = new Map();
  for (const item of getV39EffectiveEquipment(unit)) {
    for (const name of getV39EquipmentSkillNames(item)) {
      if (learnedNames.has(name)) continue;
      const skill = findGameDataRow("スキル一覧", "名前", name);
      if (text(skill?.行動).toUpperCase() !== "A" || skill.条件 === "ゴーレム作成時"
        || skill.条件 === "搭乗" && !unit.boardingPilot) continue;
      const weapon = ["武器1","武器2"].includes(item.slot);
      const row = {...skill, 獲得元装備:item, ...(weapon ? {装備元:item} : {})};
      if (!granted.has(name) || hasV39SkillWeapon(unit,row)) granted.set(name,row);
    }
  }
  return [...granted.values()];
}

export function hasV39SkillWeapon(unit, row) {
  if(row?.条件==="天使の角笛"&&row.行動==="A"){
    return getV39EffectiveEquipment(unit).some(item=>item?.generated&&item.name==="天使の角笛"&&["武器1","武器2"].includes(item.slot));
  }
  if (row?.条件 === "悪魔の刃装備中") {
    return getV39EffectiveEquipment(unit).some(item => item?.generated &&
      ["武器1","武器2"].includes(item.slot) && ["悪魔の刃","悪魔の刃（アークデヴィル）"].includes(item.name));
  }
  if(row?.無刀元)return getV39PassiveRows(unit).some(p=>p.名前==="無刀");
  const method = weaponMethod(row?.攻撃手段,unit);
  if (row?.獲得元装備) {
    const origin = row.獲得元装備;
    const equipped = getV39EffectiveEquipment(unit).find(item => item.slot === origin.slot && item.name === origin.name
      && (!origin.instanceId || item.instanceId === origin.instanceId)
      && getV39EquipmentSkillNames(item).includes(row.名前));
    if (!equipped) return false;
    if (["武器1","武器2"].includes(equipped.slot)) {
      const weaponMethod = requiredWeaponMethods.has(method) ? method : equipmentAttackMethod(equipped);
      if (equippedWeaponForMethod(unit,weaponMethod) !== equipped) return false;
    }
  }
  if (row?.身体武器 || !requiredWeaponMethods.has(method) || isV39TimedWeaponEnhancement(row)) return true;
  if (row?.装備攻撃 && row.装備元) {
    return getV39EffectiveEquipment(unit).some(item => item.slot === row.装備スロット
      && text(item.name ?? item.equipmentName ?? item.source?.装備名) === text(row.装備元.name ?? row.装備元.equipmentName ?? row.装備元.source?.装備名));
  }
  if (equippedWeaponForMethod(unit, method)) return true;
  if(canUseUnarmed(row)&&getV39PassiveRows(unit).some(p=>p.名前==="無刀"))return true;
  const target = text(row?.対象);
  if (["自身","自分","味方"].includes(target) || (!target && text(row?.効果時間))) return true;
  return isV39SupportSkill(row, unit);
}

function skillWeaponRow(skillRow, unit) {
  if(isV39ElementalWeaponBuff(skillRow))return null;
  if(skillRow?.無刀元)return innateAttackRow("素手");
  const method=weaponMethod(skillRow?.攻撃手段,unit);
  if (skillRow?.装備攻撃 && skillRow?.装備元) return buildWeaponAttackRow(skillRow.装備元);
  const legacyWeaponMethod=method==="武器"||isV39ShootingMethod(method);
  const additiveWeaponMethod=text(skillRow?.攻撃タイプ)==="加算"&&isV39WeaponAttackMethod(method);
  if(!legacyWeaponMethod&&!additiveWeaponMethod)return null;
  const item=skillRow?.装備元??equippedWeaponForMethod(unit,method);
  return item ? buildWeaponAttackRow(item,{melee:method==="武器"}) : null;
}

function attackAccuracyModifier(row,attacker,weapon){
  const method=text(row.攻撃手段);
  if(row.無刀元||row.身体武器)return resolveV39BodyWeaponAccuracy(method);
  const item=weapon??(isV39WeaponAttackMethod(method)?equippedWeaponForMethod(attacker,method):null);
  if(!item)return resolveV39BodyWeaponAccuracy(method);
  // 盾の補正は装備中の能力に反映済み。
  return item.source?.武器分類==="盾"?0:item.accuracyModifier??item.source?.命中補正??0;
}

export function resolveV39AttackChain(skillRow, attacker, {isCounter = false} = {}) {
  const weapon = skillWeaponRow(skillRow, attacker)?.装備元;
  const skillChain = resolveV39ChainSpec(skillRow?.効果);
  const weaponChain = resolveV39ChainSpec(getV39NamedWeaponEffect(weapon));
  const chain = weaponChain ?? skillChain;
  if (chain?.attribute && resolveAttackPower(skillRow, attacker, {onlyDamageType:chain.attribute, unrounded:true, isCounter}) <= 0) {
    return null;
  }
  return chain;
}

function passiveActionContext(unit,skillRow) {
  const weapon=skillWeaponRow(skillRow,unit);
  return weapon && !skillRow.装備元 ? {...skillRow,装備元:weapon.装備元} : skillRow;
}

function matchingPassiveRows(unit,skillRow,isCounter=false) {
  const action=passiveActionContext(unit,skillRow);
  return getV39PassiveRows(unit).filter(row=>matchV39PassiveCondition(row,unit,action,{isCounter}).matches);
}

export function resolveV39CounterPassives(unit, skillRow, isCounter = false) {
  const candidates = getV39PassiveRows(unit).filter(row=>row.加算カウンター || row.撃破時カウンター);
  if (!candidates.length) return candidates;
  const action = passiveActionContext(unit,skillRow);
  return candidates.filter(row=>matchV39PassiveCondition(row,unit,action,{isCounter}).matches);
}

// 射程・攻撃アイコン・着弾時で同じ元スキルと武器を照合する。
function attackPreparations(unit,row,base,additive){
  if(!unit?.attackPreparations?.length||!row||row.__automaticAttack||row.反撃||row.生成武器追撃||isV39SquadAction(row))return [];
  const original=passiveActionContext(unit,row.__preparationSource??row);
  base??=resolveAttackBase(original,unit);
  additive??=isAdditiveAttack(original,base);
  return matchingPreparations(unit,original,additive?base.row:null,
    isV39WeaponAttackMethod(original.攻撃手段)&&!!original.装備元&&!original.身体武器);
}

export function applyV39PassiveCombatSkills(attacker,skillRow,options={}) {
  if(isV39SquadAction(skillRow))return {attacker,skillRow,appliedPassiveSkillNames:[],passiveDiagnostics:[]};
  // Only transient callers that already resolved both actor and action set this flag.
  if(skillRow.__resolvedTriggerContext)return {attacker,skillRow,appliedPassiveSkillNames:[],passiveDiagnostics:[]};
  if(canUseUnarmed(skillRow)&&!equippedWeaponForMethod(attacker,skillRow.攻撃手段)&&getV39PassiveRows(attacker).some(p=>p.名前==="無刀")){
    skillRow=unarmedVariant(skillRow);
  }
  // Resolve the source notation before passive/body effects add numeric hit bonuses.
  const base=resolveAttackBase(skillRow,attacker);
  const additive=isAdditiveAttack(skillRow,base);
  if(!skillRow.__resolvedSkillAttackCount&&["","A"].includes(text(skillRow.行動).toUpperCase())
    &&!["自身","自分","味方"].includes(text(skillRow.対象))){
    const baseCount=additive?(base.row?.攻撃回数??1):1;
    skillRow={...skillRow,攻撃回数:resolveV39SkillAttackCount(skillRow,baseCount),__resolvedSkillAttackCount:true};
  }
  // Preserve the authored damage components before P and body enhancements merge into the action.
  const intrinsicPower=Object.fromEntries([...DAMAGE_SUM_KEYS,"威力","全威力"].map(key=>[key,skillRow[key]]));
  const original=passiveActionContext(attacker,skillRow);
  if(isSpatialMelee(original)&&spatialActive(options.state??globalThis.window?.getV39GameState?.(),attacker))attacker={...attacker,spatialConnection:true};
  const preparations=options.isCounter||options.skipPreparations?[]:
    attackPreparations(attacker,options.originalAction??original,base,additive);
  if(attacker.spatialConnection&&isSpatialMelee(original)){
    const boost=classPassive(attacker,'空間強化');
    if(boost)preparations.push(boost);
  }
  const result=resolveV39PassiveContext(attacker,original,options);
  const enhanced=enhanceBodyAttack(result.unit,result.action);
  let action=additive?{...enhanced.action,__intrinsicAttackPower:intrinsicPower}:enhanced.action;
  // A timed weapon count enhancement affects the already resolved skill count:
  // even a fixed 4-hit technique becomes 8 under a 2x effect.
  const actualWeapon=skillWeaponRow(action,attacker)?.装備元;
  // 付与した属性は武器を振る側の攻撃・追加威力で再計算しない。
  if(["武器1","武器2"].includes(actualWeapon?.slot)&&!action.身体武器&&!action.無刀元
    &&(action.装備攻撃||additive||isV39ShootingMethod(action.攻撃手段))){
    for(const effect of attacker.timedWeaponEnhancements||[]){
      if(effect.weaponGrants)result.grants.push(...effect.weaponGrants);
    }
  }
  if(actualWeapon&&!action.__squadWeaponApplied&&!action.身体武器&&!action.無刀元
    &&!isV39SquadAction(action)&&!["自身","自分","味方"].includes(text(action.対象))){
    const grants=new Map();
    for(const row of attacker.squadWeaponSupport||[])grants.set(row.名前,row);
    for(const effect of attacker.timedWeaponEnhancements||[]){
      const row=effect.skillRow;
      if((isV39SquadAction(row)||['太陽の守り','天界の護り手'].includes(row?.名前)||row?.効果==='破滅の武装')&&hasAttackMethod(row,"武器"))grants.set(row.名前,row);
    }
    if(grants.size){
      action={...action,__squadWeaponApplied:true};
      for(const row of grants.values()){
        for(const key of DAMAGE_SUM_KEYS){
          if(!number(row[key]))continue;
          action[key]=number(action[key])+number(row[key]);
          if(toSafeNumber(action.全威力,null)!==null)action.全威力=number(action.全威力)+number(row[key]);
        }
        action.__timedWeaponFlatPower=number(action.__timedWeaponFlatPower)+number(row.威力);
        if(row.名前==='天界の護り手'){
          action.呪い=number(action.呪い)+number(row.呪い);
          action.効果=[...new Set([...(action.効果||'').split('/').filter(Boolean),'麻痺'])].join('/');
        }
        if(row.効果==='破滅の武装'){
          action.呪い=number(action.呪い)+number(row.呪い);
          action.__doomCurse=number(row.呪い);
        }
      }
    }
  }
  if(!action.__timedWeaponCountApplied&&actualWeapon&&["武器1","武器2"].includes(actualWeapon.slot)
    &&!action.身体武器&&!action.無刀元&&!["自身","自分","味方"].includes(text(action.対象))){
    for(const effect of attacker?.timedWeaponEnhancements||[]){
      const row=effect?.skillRow;
      if(!isV39TimedWeaponEnhancement(row)
        ||!["add","fixed","multiply"].includes(resolveV39AttackCountSpec(row).kind)
        ||!matchV39PassiveCondition({...row,対象:"自身"},attacker,{...action,攻撃手段:"武器",装備元:actualWeapon},options).matches)continue;
      const hitCount=resolveV39SkillAttackCount(row,action.攻撃回数);
      const scale=1+number(effect.additionalPowerValue,resolveScaleStatValue(row.追加威力,attacker))/500;
      const multiplier=resolveSkillAllPowerMultiplier(row);
      action={...action,攻撃回数:hitCount,__timedWeaponCountApplied:true,
        __timedWeaponFlatPower:number(action.__timedWeaponFlatPower)+number(row.威力)*scale,
        ...(multiplier===null?{}:{__allPowerMultiplier:(resolveSkillAllPowerMultiplier(action)??1)*multiplier})};
    }
  }
  if(!action.__nextEffects){
    const keys=nextAttackEffects(attacker,action);
    if(keys.length)action={...action,__nextEffects:keys};
  }
  if(attacker?.releaseHit&&actualWeapon&&!action.__releaseHit&&!action.身体武器&&!action.無刀元
    &&!['自身','自分','味方'].includes(action.対象)){
    action={...action,攻撃回数:Math.max(1,number(action.攻撃回数))+1,__releaseHit:true};
  }
  if(preparations.length){
    const {skill,extras,attacker:prepared}=applyPreparations(action,enhanced.unit,preparations);
    enhanced.unit=prepared;
    action=applyAttackGrants(skill,[...result.grants,...extras]);
  }else action=applyAttackGrants(action,result.grants);
  const fixedShot=isV39ShootingMethod(action.攻撃手段)&&hasV39WeaponTrait(actualWeapon,"火器");
  if(fixedShot)action={...action,__fixedFirearmPower:true};
  const psychic=!fixedShot&&!action.身体武器&&!action.無刀元&&!hasAttackMethod(action,"素手")&&isV39WeaponAttackMethod(action.攻撃手段)
    &&(!action.判定||action.判定==="攻撃")&&result.rows.some(p=>p.名前==="念動武装")
    &&(action.装備元||equippedWeaponForMethod(attacker,action.攻撃手段));
  return {attacker:enhanced.unit,skillRow:psychic?{...action,判定:number(enhanced.unit.status?.精神)*4/5,念動武装:true}:action,
    ...(options.includePassiveRows?{passiveRows:result.rows,passiveGrants:result.grants,preparations}:{}),
    appliedPassiveSkillNames:result.rows.map(row=>row.名前),passiveDiagnostics:result.unsupported};
}
export function buildWeaponAttackRow(item,{melee=false}={}) {
  const source = item?.source && typeof item.source === "object" ? item.source : {};
  const method=equipmentAttackMethod(item);
  const rangedWeapon=isV39ShootingMethod(method);
  const shooting=rangedWeapon&&!melee;
  const striking=rangedWeapon&&melee;
  const name = text(item?.name ?? item?.equipmentName ?? source?.装備名, "武器");
  const attackAp = Math.abs(number(item?.attackAp, number(source?.攻撃AP, 0)));
  const magicAp = Math.abs(number(item?.magicAp, number(source?.魔法AP, 0)));
  const rawAp = attackAp > 0 ? attackAp : magicAp;
  const range = toSafeNumber(item?.range, toSafeNumber(source?.射程, null));
  const enchantAttack = item?.enchantAttackFields && typeof item.enchantAttackFields === "object" ? item.enchantAttackFields : {};
  return {
    名前:item?.generated ? `${name}（${item.slot}）` : name,
    行動:"A",
    攻撃手段:striking?"武器":method,
    射撃武器近接:striking,
    対象:"相手",
    判定:shooting&&hasV39WeaponTrait(item,"火器")?null:"攻撃",
    ...(shooting?{貫通:number(enchantAttack.貫通)}:resolveV39WeaponPhysicalPower(item)),
    魔法:number(enchantAttack.魔法),
    射撃:shooting?resolveV39WeaponShotPower(item):striking?0:number(enchantAttack.射撃),
    炎:number(enchantAttack.炎),
    氷:number(enchantAttack.氷),
    雷:number(enchantAttack.雷),
    毒:number(enchantAttack.毒),
    光:number(enchantAttack.光),
    闇:number(enchantAttack.闇),
    音:number(enchantAttack.音),
    ...(item?.generated && enchantAttack.疲労 ? {疲労:number(enchantAttack.疲労)} : {}),
    出血:number(enchantAttack.出血),
    怯み:number(enchantAttack.怯み),
    呪い:number(enchantAttack.呪い),
    盲目:number(enchantAttack.盲目),
    幻覚:number(enchantAttack.幻覚),
    拘束:number(enchantAttack.拘束),
    効果:(item?.enchantEffects||[]).join("/"),
    AP消費:rawAp > 0 ? rawAp : 25,
    射程:striking?0:range,
    範囲:null,
    炸裂:null,
    攻撃回数:striking?1:resolveV39EquipmentAttackCount(item),
    ガード:Math.max(0,number(item?.guard,Math.round(number(source.ガード)*number(item?.rarityMultiplier,1)))),
    アニメ:"",
    装備攻撃:true,
    装備スロット:text(item?.slot),
    装備元:item
  };
}

function innateAttackRow(method) {
  const source=findGameDataRow("装備","装備名",method);
  if(!source)return null;
  return {...buildWeaponAttackRow({source}),攻撃手段:method,身体武器:true,
    攻撃回数:number(source.攻撃回数,1),ガード:number(source.ガード)};
}

export function prepareV39AttackRow(unit,row){
  return mergePreparationAction(row,attackPreparations(unit,row));
}

export function wishChoices(unit){
  const wish=(unit?.techniques||[]).map(t=>t.source||t).find(r=>r.効果==='限られた願い');
  if(!wish?.選択魔法)return [];
  const allowed=new Set(wish.選択魔法);
  return getGameDataRows('スキル一覧').filter(r=>allowed.has(r.名前)&&r.行動==='A'&&!r.未完成&&r.Rank>0&&r.Rank<=5
    &&!/専用|個体固有/.test(r.取得条件||'')&&hasV39SkillWeapon(unit,r)).map(r=>prepareV39AttackRow(unit,{
      ...r,名前:'願い・'+r.名前,wishSource:r.名前,MP消費:Math.ceil(number(r.MP消費)*1.5),CT:wish.CT,
      ...(['短距離転移','影渡り'].includes(r.効果)?{対象:'地点',pointTeleport:true}:{})
    }));
}
export function resolveV39CombatCommands(unit){
  if(!unit)return [];
  const rows=resolveAttackRows(unit);
  return [...(unit.attackPreparations?.length?rows.map(row=>prepareV39AttackRow(unit,row)):rows),...preparationCommands(unit)];
}

export function resolveAttackRows(unit) {
  const weapons = getV39EffectiveEquipment(unit)
    .filter((item) => ["武器1", "武器2"].includes(text(item?.slot)))
    .map(item=>buildWeaponAttackRow(item));
  const bodyWeapons = resolveV39BodyWeaponAttackRows(unit);
  const passives=getV39PassiveRows(unit);
  const noWeapon=!weapons.some(row=>text(row.装備元?.source?.武器分類)!=="盾");
  const muto=passives.some(row=>row.名前==="無刀");
  const methods=muto?["素手","蹴り"]:noWeapon&&passives.some(row=>row.名前==="素手")?["素手"]:[];
  for(const method of methods){
    const innate=innateAttackRow(method);
    if(innate&&muto&&method==="素手"&&noWeapon)innate.名前="素手（無刀）";
    if(innate&&!bodyWeapons.some(row=>row.名前===method))bodyWeapons.push(innate);
  }
  const bodyNames = new Set(bodyWeapons.map(row => row.名前));
  return [...weapons, ...bodyWeapons, ...resolveActionSkillRows(unit,passives).filter(row => !bodyNames.has(row.名前) && !/^(召喚|呼集)_|^転移(?:門|_|$)/.test(text(row.効果)))];
}

// 隣接していても射撃・魔法は柵を通す。武器指定の技は実際の武器も参照する。
export function isV39FenceMelee(row,unit,map,state){
  const method=text(row?.攻撃手段);
  if(hasAttackMethod(row,"魔法")||row?.攻撃タイプ==="魔法"||isV39Shot(row)||attackMethods(method).some(part=>shootingMethods.has(part))
    ||RANGED_WEAPON_NAMES.test(method)||hasV39SkillEffect(row,"曲射"))return false;
  const weapon=skillWeaponRow(row,unit);
  if(weapon&&(RANGED_WEAPON_NAMES.test(weapon.攻撃手段)||number(weapon.射撃)>0))return false;
  return resolveAttackRange(row,unit,map,state)<=1||resolveAttackRawRange(row,unit,state)<=0;
}

function isMeleeCounterRow(row, unit, allowWeaponSkill = false) {
  if (!row || resolveAttackRange(row, unit) > 1) return false;
  if (resolveAreaType(row) !== "single" || resolveSplashSpec(row).value > 0) return false;
  const method = text(row?.攻撃手段);
  if (hasAttackMethod(row,"魔法") || isV39Shot(row)
    || (!hasAttackMethod(row,"武器")&&RANGED_WEAPON_NAMES.test(text(row?.名前)))) return false;
  // 武器スキルを受けた場合も反撃対象にするが、反撃に使う技は基礎攻撃だけに限定する。
  if (allowWeaponSkill && hasAttackMethod(row,"武器") && row?.装備攻撃 !== true) {
    return isMeleeCounterRow(skillWeaponRow(row,unit), unit);
  }
  return row?.装備攻撃 === true || attackMethods(method).some(part=>NATURAL_COUNTER_METHODS.has(part)) || NATURAL_COUNTER_METHODS.has(text(row?.名前));
}

export function resolveCounterAttackRow(unit) {
  if (unit?.testTrainingTarget) return null;
  const passives = getV39PassiveRows(unit);
  const weapon = passives.some(row => hasV39SkillEffect(row,"武器反撃"));
  const body = passives.some(row => hasV39SkillEffect(row,"肉体反撃"));
  if (!weapon && !body) return null;
  const candidates = resolveAttackRows(unit).filter(row => row.装備攻撃 === true
    && (row.身体武器 ? body : weapon) && isMeleeCounterRow({...row,反撃:true},unit));
  const lastUsed = text(unit?.lastUsedAttack);
  const selected = candidates.find((row) => text(row?.名前) === lastUsed) || candidates[0] || null;
  if (!selected) return null;
  const counterApCost = Math.ceil(resolveAttackApCost(selected, unit) / 2);
  return {
    ...selected,
    名前:`${text(selected?.名前)}（反撃）`,
    AP消費:counterApCost,
    射程:0,
    範囲:null,
    炸裂:null,
    攻撃回数:1,
    待機:null,
    CT:null,
    効果時間:null,
    反撃:true
  };
}

export function canTriggerMeleeCounter(skillRow, attacker) {
  return isMeleeCounterRow(skillRow, attacker, true);
}

function equipmentMagicAp(item) {
  if (!item || typeof item !== "object") return 0;
  const source = item?.source && typeof item.source === "object" ? item.source : {};
  return Math.floor(number(item?.magicAp, number(item?.魔法AP, number(source?.魔法AP, 0))));
}

export function resolveEquipmentMagicApCost(unit) {
  const items = getV39EffectiveEquipment(unit);
  return items.reduce((sum, item) => sum + equipmentMagicAp(item), 0);
}

export function resolveAttackApCost(skillRow, attacker = null) {
  if(skillRow?.行動==="Q")return Math.max(0,number(skillRow.AP消費));
  if(skillRow?.効果==='限られた願い')return 0;
  if (skillRow?.範囲検証) return skillRow.AP消費;
  if (skillRow?.反撃 === true) return skillRow.AP消費;
  if (attacker) skillRow=applyV39PassiveCombatSkills(attacker,skillRow).skillRow;
  const skillAp = Math.max(0, Math.floor(number(skillRow?.AP消費, 0)));
  // 独立攻撃は攻撃手段に関係なく、武器・肉体武器・装備魔法APの補正を受けない。
  if (text(skillRow?.攻撃タイプ) === "独立") return skillAp;
  if (skillRow?.装備攻撃 === true || isV39WeaponGeneration(skillRow)) return skillAp;
  const magic = isV39MagicSkill(skillRow);
  if (skillRow?.無刀元||text(skillRow?.攻撃タイプ) === "加算") {
    const base = resolveAttackBase(skillRow, attacker);
    const baseAp = base.body ? resolveV39BodyAttackBaseAp(skillRow) : base.row?.AP消費 ?? 0;
    const magicAp = magic ? resolveEquipmentMagicApCost(attacker) : 0;
    return Math.max(0, skillAp + Math.max(0, Math.floor(number(baseAp))) + magicAp);
  }
  if (magic) return Math.max(0, skillAp + resolveEquipmentMagicApCost(attacker));
  if (hasAttackMethod(skillRow,"武器")) {
    const weaponAp = Math.max(0, Math.floor(number(primaryWeaponRow(attacker)?.AP消費, 0)));
    return skillAp + weaponAp;
  }
  return skillAp + resolveV39BodyAttackBaseAp(skillRow);
}

export function resolveSkillHealing(skillRow, attacker) {
  const adjusted=applyV39PassiveCombatSkills(attacker,skillRow,{skipPreparations:true});
  skillRow=adjusted.skillRow; attacker=adjusted.attacker;
  const base = Math.max(0, number(skillRow?.回復));
  if (!base) return 0;
  const reference = text(skillRow?.追加威力);
  const value = resolveScaleStatValue(reference,attacker);
  const bonus = reference === "-APP" ? value : Math.max(0,value);
  return Math.max(0, Math.round(base * (1 + bonus / 500)));
}

export function resolveV39RevivalSpec(skillRow) {
  const match = text(skillRow?.効果).match(/蘇生[_＿]?Lv-(\d+)/i);
  if (!match && !hasV39SkillEffect(skillRow,"蘇生")) return null;
  return {
    levelLoss:Math.max(0, Math.floor(number(match?.[1]))),
    reviveHp:Math.max(1, Math.floor(number(skillRow?.回復, 1)))
  };
}

export function resolveSkillGuard(skillRow, attacker, options = {}) {
  if (resolveV39DefenseKind(skillRow)) return 0;
  const adjusted = applyV39PassiveCombatSkills(attacker, skillRow, {...options,skipPreparations:true});
  const row=adjusted.skillRow;
  const base=resolveAttackBase(row,adjusted.attacker);
  const own=number(computeSkillScaledTriplet(row,adjusted.attacker).guard);
  const inherited=isAdditiveAttack(row,base)
    ?number(computeSkillScaledTriplet(base.row??{},adjusted.attacker).guard):0;
  return Math.max(0,Math.floor(own+inherited));
}

export function resolveSkillTimedModifiers(skillRow,unit) {
  if(isV39SquadAction(skillRow))skillRow=scaleV39SquadSupport(skillRow,unit);
  skillRow=normalizeV39ReductionFields(normalizeScoutModifiers(skillRow));
  if(skillRow?.効果==='悪臭')return {速度:-skillRow.速度低下,命中:-skillRow.命中低下};
  if(skillRow?.効果==='空間接続'&&classPassive(unit,'空間接続の極意'))return {};
  const fields=[...new Set([...TIMED_EFFECT_FIELDS,'回避','装甲','再生','APP','飛行','SIZ'])];
  if(skillRow?.全技能)skillRow={...skillRow,...Object.fromEntries(SKILL_LEVEL_FIELDS.map(k=>[k,number(skillRow[k])+number(skillRow.全技能)]))};
  if(skillRow?.条件==='搭乗')fields.push('攻撃回数');
  return Object.fromEntries(fields
    .filter(key=>!isMethodStat(skillRow,key))
    .map(key => [key, number(skillRow?.[key]) || Math.round(number(unit?.status?.[key])*percentChange(skillRow?.[key])/100)])
    .filter(([, value]) => value !== 0));
}

const weaponElements=["炎","氷","雷","光","闇","音"];
export function isV39ElementalWeaponBuff(row){
  return row?.行動==="A"&&row.対象==="味方単体"&&row.攻撃手段==="武器"&&Number(row.Rank)>0&&!row.攻撃タイプ
    &&!row.効果&&!number(row.回復)&&!number(row.ガード)&&!number(row.炸裂)
    &&(!row.範囲||row.範囲==="単体")&&/^[1-9]\d*t$/i.test(text(row.効果時間))
    &&weaponElements.some(key=>number(row[key])>0);
}

export function elementalWeaponGrants(row,caster){
  return collectAttackGrants({行動:"A"},[row],caster).filter(grant=>weaponElements.includes(grant.key));
}

export function isV39TimedWeaponEnhancement(skillRow) {
  if(isV39ElementalWeaponBuff(skillRow))return true;
  if(['太陽の守り','天界の護り手'].includes(skillRow?.名前)||skillRow?.効果==='破滅の武装')return true;
  if(isV39SquadAction(skillRow))return hasAttackMethod(skillRow,"武器");
  return hasAttackMethod(skillRow,'武器') && (number(skillRow?.物理)>0
    || ["add","fixed","multiply"].includes(resolveV39AttackCountSpec(skillRow).kind))
    && /\d+t/i.test(text(skillRow?.効果時間)) && ['自身','自分','味方'].includes(text(skillRow?.対象));
}

export function applyV39ActiveCombatEffects(unit, effects) {
  const active = Array.isArray(effects) ? effects : [];
  unit={...unit,status:normalizeV39ReductionFields(unit?.status),resistances:mergeV39Resistances(unit?.resistances)};
  if (!active.length) return unit;
  let status = { ...(unit?.status || {}) };
  const resistances = { ...(unit?.resistances || {}) };
  let skillLevels={...unit?.skillLevels};
  const transformation=active.find(effect=>effect?.stackGroup==='transformation');
  const sizeBonus=transformation?resolveV39TransformationSizeBonus(unit,transformation):0;
  if(transformation?.sizeSpec||sizeBonus){
    const originalSiz=number(unit?.status?.SIZ,number(unit?.SIZ,100));
    const nextSiz=resolveV39TransformedSiz(originalSiz,transformation.sizeSpec)+sizeBonus;
    const changed=applyV39SizChangeToDerived(status,skillLevels,originalSiz,nextSiz);
    status=changed.status;
    skillLevels=changed.skillLevels;
  }
  const persistent={},stacked={};
  for(const effect of active)for(const [key,value] of Object.entries(normalizeV39ReductionFields(normalizeScoutModifiers(effect?.modifiers)))){
    if(effect===transformation&&key==='SIZ')continue;
    if(RESISTANCE_FIELDS.includes(key)&&!isV39FlatReduction(key)){
      resistances[key]=combineV39Resistance(key,resistances[key],value);
      continue;
    }
    collectV39TimedModifier(persistent,stacked,effect.stackGroup,key,value);
  }
  for(const key of new Set([...Object.keys(persistent),...Object.keys(stacked)])){
    if(key==='装甲'){
      const levels={...(unit.bodyWeaponLevels??unit.derivedCharacter?.bodyWeaponLevels)};
      levels.装甲=Math.max(0,number(levels.装甲)+(number(persistent[key])+number(stacked[key]))/V39_BODY_WEAPON_BALANCE.levelDivisor);
      unit.bodyWeaponLevels=levels;
      continue;
    }
    const target=RESISTANCE_FIELDS.includes(key)?resistances:SKILL_LEVEL_FIELDS.includes(key)?skillLevels:status;
    if(key==='移動'){
      status.移動=Math.max(0,number(status.移動??unit.移動??unit.movement??unit.moveRange??unit.move,V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile)+number(persistent[key])+number(stacked[key]));
      continue;
    }
    if(key==='索敵'){
      skillLevels.索敵=resolveUnitScoutValue(unit,{roundTo1:Number});
      for(const bucket of [unit,skillLevels,status]){
        delete bucket.知覚;
        delete bucket.感知;
        if(bucket!==skillLevels)delete bucket.索敵;
      }
    }
    target[key]=number(target[key])+number(persistent[key])+number(stacked[key]);
  }
  return { ...unit, status, resistances,skillLevels };
}

export function isV39MovementDebuff(row){
  return number(row?.移動)<0 && !!row.効果時間 && !['自身','自分','味方','他部隊員','部隊全員'].includes(text(row.対象));
}

export function isV39SupportSkill(skillRow, attacker) {
  if(skillRow?.pointTeleport||isClassField(skillRow)||skillRow?.効果==="空間接続")return true;
  if(skillRow?.効果==="自動攻撃"&&skillRow.対象==="自身")return true;
  if(skillRow?.行動==="Q")return true;
  const support=undeadSupport(skillRow);
  if(support!==undefined)return support;
  if(isV39MovementDebuff(skillRow))return false;
  if(hasV39SkillEffect(skillRow,'狂乱')&&['自身','自分','味方'].includes(text(skillRow.対象)))return true;
  if(isV39SquadAction(skillRow)||skillRow?.効果==='流水加速')return true;
  return isBodyEnhancement(skillRow) || isV39WeaponGeneration(skillRow) || isV39TimedWeaponEnhancement(skillRow) || !!resolveV39TransformationSpec(skillRow) || (hasV39SkillEffect(skillRow,"魂回収") && resolveAttackPower(skillRow,attacker)<=0) || hasV39SkillEffect(skillRow,"アンデッド化") || hasV39SkillEffect(skillRow,"遮断") || hasV39SkillEffect(skillRow,"守護") || !!resolveV39DefenseKind(skillRow) || !!resolveV39RevivalSpec(skillRow)
    || resolveSkillHealing(skillRow, attacker) > 0
    || (resolveAttackPower(skillRow, attacker) <= 0
      && (hasV39SkillEffect(skillRow,'浄化') || Object.keys(resolveSkillTimedModifiers(skillRow,attacker)).length > 0 || resolveSkillGuard(skillRow, attacker) > 0));
}

export function isV39FireSkill(row, unit) {
  return number(row?.炎)>0 || number(skillWeaponRow(row,unit)?.炎)>0 || !!row?.__attackGrants?.some(item=>item.key==="炎"&&item.power>0);
}

export function applyV39GuardToDamage(target, damage) {
  let remaining = Math.max(0, number(target?.guard));
  const guardBefore = remaining;
  let shieldRemaining = Math.max(0, number(target?.shield?.remaining));
  const shieldBefore = shieldRemaining;
  const hitsBeforeGuard = Array.isArray(damage?.hits) ? damage.hits.map(value => Math.max(0,number(value))) : [];
  const guardApplied=damage?.guardAppliedAtPower===true;
  const appliedHits = hitsBeforeGuard.map((value,index) => {
    const shieldAbsorbed = guardApplied
      ?Math.min(shieldRemaining,Math.max(0,number(damage.hitResults?.[index]?.shieldAbsorbed)))
      :Math.min(shieldRemaining,value);
    shieldRemaining -= shieldAbsorbed;
    // Actual attacks already consumed shield/guard at the power stage. Recount
    // only retained hits here (instant death may truncate the hit list).
    const guardAbsorbed = guardApplied
      ?Math.min(remaining,Math.max(0,number(damage.hitResults?.[index]?.guardAbsorbed)))
      :Math.min(remaining,value-shieldAbsorbed);
    remaining -= guardAbsorbed;
    return {damage:Math.round(Math.max(0,value-(guardApplied?0:shieldAbsorbed+guardAbsorbed))),shieldAbsorbed,guardAbsorbed};
  });
  const hits = appliedHits.map(hit=>hit.damage);
  return {
    ...damage,
    total:hits.reduce((sum, value) => sum + value, 0),
    hits,
    hitsBeforeGuard:guardApplied?hitsBeforeGuard.map((v,i)=>number(damage.hitResults?.[i]?.damageBeforeGuard,v)):hitsBeforeGuard,
    guardBefore,
    guardAbsorbed:guardBefore - remaining,
    guardRemaining:remaining,
    shieldRemaining,
    shieldAbsorbed:shieldBefore - shieldRemaining,
    hitResults:(damage.hitResults || []).map((row, index) => ({ ...row, ...appliedHits[index] }))
  };
}

export function resolveV39HitOutcome(hit,detail,{includeStatuses=true}={}) {
  if (!hit) return "";
  if (hit.hit === false) return "回避";
  const absorbed = [
    [hit.guardAbsorbed,"ガード"], [hit.shieldAbsorbed,"盾"], [hit.barrierAbsorbed,"障壁"]
  ].filter(([amount])=>amount>0).map(([,label])=>label);
  if (absorbed.length) return absorbed.join("・");
  if (hit.damage > 0) return "";
  if (includeStatuses && hit.resistedStatuses?.length) return "耐性軽減";
  if (detail?.power === 0) return "威力0";
  if (detail?.levelReduction > 0 || detail?.resistanceRate > 0) return "耐性軽減";
  return "命中";
}

export function formatV39CombatHit(entry,hit) {
  const label = resolveV39HitOutcome(hit,entry.detail);
  if (hit.hit === false) return label;
  const result=label ? `${hit.damage}（${label}）` : String(hit.damage);
  return hit.resistedStatuses?.length&&label!=="耐性軽減"
    ?result+'・'+hit.resistedStatuses.join('・')+' 0（耐性軽減）':result;
}

function primaryWeaponRow(unit) {
  const items = getV39EffectiveEquipment(unit);
  const item = items.find((entry) => text(entry?.slot) === "武器1")
    || items.find((entry) => text(entry?.slot) === "武器2");
  return item ? buildWeaponAttackRow(item) : null;
}

export function resolveAttackRawRange(skillRow, unit, state) {
  if(skillRow?.行動==="Q")return 0;
  if(isBodyEnhancement(skillRow))return 0;
  const connection=isSpatialMelee(skillRow)&&spatialActive(state??globalThis.window?.getV39GameState?.(),unit);
  const preparationBonus=attackPreparations(unit,skillRow).reduce((sum,row)=>sum+number(row.射程補正),connection?20:0);
  if(skillRow?.範囲検証)return Math.max(0,number(skillRow.射程)+preparationBonus);
  const weapon=skillWeaponRow(skillRow,unit);
  const explicit = toSafeNumber(skillRow?.射程, null);
  const bonus=skillRangeBonus(skillRow);
  const base=bonus !== null ? number(weapon?.射程) : explicit ?? toSafeNumber(weapon?.射程,0);
  const passiveBonus=matchingPassiveRows(unit,skillRow).reduce((sum,row)=>sum+(skillRangeBonus(row) ?? number(row.射程)),0);
  return Math.max(0,base+number(bonus)+passiveBonus+preparationBonus+bodyRangeBonus(unit,skillRow,state));
}

function skillRangeBonus(row) {
  const value=toSafeNumber(row?.射程補正,null);
  if (value !== null) return value;
  // 古い保存データは「射程+5」を射程:5として保持している。
  const match=text(row?.詳細).match(/(?:^|\s)射程([+-]\d+(?:\.\d+)?)(?=\s|$)/);
  return match ? Number(match[1]) : null;
}

function effectiveRangeValue(skillRow, unit, mapData, state) {
  const raw=resolveAttackRawRange(skillRow,unit,state);
  if(raw<=0)return raw;
  const rangeMultiplier=mapData?.attackRangeMultiplier
    ?? (mapData?.isUnderground?V39_CAVE_BALANCE.attackRangeMultiplier:1);
  const currentState = state === undefined ? globalThis.window?.getV39GameState?.({includeWorlds:false}) : state;
  return raw*rangeMultiplier*(resolveV39SpatialDistortionPercent(unit,currentState)??100)/100;
}

export function resolveAttackRange(skillRow, unit, mapData = null, state) {
  return resolveV39RangeTiles(effectiveRangeValue(skillRow,unit,mapData,state),1);
}

export function resolveAttackRangeScale(skillRow, unit, distance, mapData = null, state) {
  const raw=effectiveRangeValue(skillRow,unit,mapData,state);
  if (raw <= 0) return distance <= 1 ? 1 : 0;
  const maximum=resolveV39RangeTiles(raw,1);
  if (distance > maximum) return 0;
  const step=V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile;
  const remainder=raw % step;
  if(distance!==maximum||remainder<=0)return 1;
  // Retain the minimum reach of ordinary single-target attacks.
  const area=raw<step&&(resolveAreaType(skillRow)!=="single"||resolveSplashSpec(skillRow).value>0||hasV39SkillEffect(skillRow,"貫通"));
  return raw>=step||area?remainder/step:1;
}

// 原本の次回出力までは旧「小放射」の霧だけを指定地点への設置として読む。
const legacyMist=row=>row?.名前==="覆い隠す霧"&&row.範囲==="小放射"&&row.炸裂==null&&row.効果==="霧";
export function resolveSplashSpec(skillRow) {
  const raw = legacyMist(skillRow)?20:toSafeNumber(skillRow?.炸裂, 0);
  const value = Math.max(0, raw ?? 0)/V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile;
  const fullRadius = Math.floor(value);
  const fractionalRatio = Math.max(0, value - fullRadius);
  return {
    value,
    fullRadius,
    fractionalRadius:fractionalRatio > 0 ? fullRadius + 1 : 0,
    fractionalRatio
  };
}

// Only the two-point battle picker supplies a second endpoint. Preserve the
// normal AP, range and casting rules for real spells without a test override.
export function resolveV39GachaAreaType(row) {
  if (!row?.範囲検証 && row?.名前 === "雷網" && row.範囲 === "ライン") return "segment";
  return resolveAreaType(row);
}

export function resolveAreaType(skillRow) {
  // 着弾点中心の周囲は単体照準＋炸裂。放射→周囲だけなら自身中心。
  if(skillRow?.__impactSplash)return "single";
  const breathArea=!skillRow?.__preparationArea&&resolveV39BreathArea(skillRow);
  if(breathArea)return breathArea;
  if(skillRow?.範囲検証&&!skillRow.__preparationArea)return skillRow.範囲検証;
  if(skillRow?.範囲==='半径1'&&skillRow.名前==='死者の号令')return 'circle';
  if (isV39LineWall(skillRow)) return "segment";
  if (isV39PlacedDefense(resolveV39DefenseKind(skillRow))) return "single";
  const area = text(skillRow?.範囲).replace(/\s+/g, "");
  if (legacyMist(skillRow)) return "single";
  if (area==="円" && skillRow.名前==="高潮") return "ground";
  if (area==="柱" && (Number(skillRow.高さ)>0 || hasV39SkillEffect(skillRow,"竜巻") && !skillRow.効果時間)) return "pillar";
  if (!area || ["-", "なし", "無し", "単体"].includes(area)) return "single";
  const configured = text(findGameDataRow("範囲", "範囲タイプ", area)?.処理タイプ);
  if (["single", "line", "fan", "circle", "around", "front", "all"].includes(configured)) return configured;
  console.error("[ゲームデータ] 範囲の処理タイプが未設定です", { テーブル:"範囲", 範囲タイプ:area, 項目:"処理タイプ" });
  return "single";
}

function strongestDamageType(skillRow,attacker) {
  // 射撃武器の通常攻撃・加算技は、技の加算分だけで主属性を決めない。
  if(isV39ShootingMethod(skillRow?.攻撃手段)&&(skillRow.装備攻撃||skillRow.攻撃タイプ==="加算"))return "射撃";
  let selected = "物理";
  let highest = Number.NEGATIVE_INFINITY;
  for (const key of DAMAGE_SUM_KEYS) {
    if(key==="毒")continue;
    const value = toSafeNumber(skillRow?.[key], null);
    if (value === null || value <= highest) continue;
    selected = key;
    highest = value;
  }
  // 属性指定のない加算攻撃も、参照した武器・部位の主属性で判定する。
  if(highest<=0&&attacker){
    const base=resolveAttackBase(skillRow,attacker);
    if(base.row&&isAdditiveAttack(skillRow,base))return strongestDamageType(base.row);
  }
  return selected;
}

// 射撃は威力の参照元。貫通属性の集計に含めるが、効果「貫通」は付けない。
const matchesDamageType=(key,type)=>key===type||(type==="貫通"&&key==="射撃");

export function resolveAttackPower(skillRow, attacker, options = {}) {
  if(options.onlyDamageType==="魔法"||isV39SquadAction(skillRow))return 0;
  if (isV39WeaponGeneration(skillRow)||isBodyEnhancement(skillRow)||isV39TimedWeaponEnhancement(skillRow)) return 0;
  const adjusted = options.resolvedContext?{attacker,skillRow}:applyV39PassiveCombatSkills(attacker, skillRow, options);
  const grants=adjusted.skillRow.__attackGrants;
  if(!grants)return baseAttackPower(adjusted,options);
  const base=baseAttackPower(adjusted,{...options,unrounded:true});
  const total=base+grants.reduce((sum,item)=>sum+(item.damage&&(!options.onlyDamageType||matchesDamageType(item.key,options.onlyDamageType))?item.power:0),0);
  return options.unrounded?total:Math.round(total);
}

function baseAttackPower(adjusted,options){
  const onlyDamageType = options.onlyDamageType;
  let effectiveSkill = Number(adjusted.skillRow.毒)>0&&!options.damageType&&!onlyDamageType?{...adjusted.skillRow,毒:0}:adjusted.skillRow;
  if(!onlyDamageType&&effectiveSkill.効果==='呪詛炸裂'){
    effectiveSkill={...effectiveSkill,全威力:resolveSkillBasePower(effectiveSkill)+number(effectiveSkill.呪い)};
  }
  // An inherited weapon attack does not become poison-only just because a P adds poison.
  const inheritedBase=resolveAttackBase(effectiveSkill,adjusted.attacker);
  const inheritedAttack=isAdditiveAttack(effectiveSkill,inheritedBase)&&!!inheritedBase.row;
  const poisonOnly=!inheritedAttack&&Number(adjusted.skillRow.毒)>0&&resolveSkillBasePower({...adjusted.skillRow,毒:0})<=0;
  const effectiveAttacker = adjusted.attacker;
  const standardPowerMultiplier=resolveSkillAllPowerMultiplier(effectiveSkill);
  const chargePowerMultiplier=number(effectiveSkill.gachaChargePowerMultiplier,1);
  // 技固有の倍率とは分け、固定値と武器・身体威力を合算した後に一度だけ掛ける。
  const passivePowerMultiplier=effectiveSkill.__passivePowerMultiplier??1;
  const allPowerMultiplier=chargePowerMultiplier===1&&passivePowerMultiplier===1
    ?standardPowerMultiplier:(standardPowerMultiplier??1)*passivePowerMultiplier*chargePowerMultiplier;
  const pureGuardSkill = number(effectiveSkill?.ガード) > 0
    && resolveSkillBasePower(effectiveSkill) <= 0
    && resolveSkillBaseState(effectiveSkill) <= 0
    && number(effectiveSkill?.回復) <= 0;
  const base = !pureGuardSkill && !poisonOnly ? inheritedBase : {};
  const additive=isAdditiveAttack(effectiveSkill,base);
  const passiveFlat=onlyDamageType?0:number(effectiveSkill.__passiveFlatPower);
  const scaledPower=(row,weight=1)=>{
    const powerRow = onlyDamageType ? {...row, 全威力:number(row?.[onlyDamageType])+(onlyDamageType==="貫通"?number(row?.射撃):0)} : row;
    // 火器の射撃は加算技でも能力倍率を掛けない。命中・状態・ガードの判定は維持する。
    const fixed=effectiveSkill.__fixedFirearmPower;
    const scaled=fixed?null:computeSkillScaledTriplet(powerRow,effectiveAttacker);
    if(options.components&&weight){
      const scale=weight*(scaled?.multiplier??1)*(allPowerMultiplier??1);
      for(const key of DAMAGE_SUM_KEYS){
        if(key==="毒"||!number(row[key]))continue;
        const type=key==="射撃"?"貫通":key;
        options.components.set(type,(options.components.get(type)??0)+number(row[key])*scale);
      }
    }
    if(fixed)return Math.max(0,resolveSkillBasePower(powerRow));
    return Math.max(0,options.unrounded||additive||passiveFlat||allPowerMultiplier!==null?scaled.powerBase*scaled.multiplier:scaled.power);
  };
  // 肉体武器と念動武装は判定だけを引き継ぎ、技の追加威力は武器本体に渡さない。
  const baseRow=base.row&&(base.body||effectiveSkill.念動武装)
    ?{...base.row,判定:effectiveSkill.判定}:base.row;
  if(additive&&!pureGuardSkill&&!poisonOnly){
    const basePower=baseRow?scaledPower(baseRow):0;
    const intrinsic=effectiveSkill.__intrinsicAttackPower;
    const intrinsicRow=intrinsic?{...effectiveSkill,...intrinsic}:effectiveSkill;
    if(intrinsic&&Number(adjusted.skillRow.毒)>0&&!options.damageType&&!onlyDamageType)intrinsicRow.毒=0;
    const hits=Math.max(1,Math.floor(number(effectiveSkill.__preparationBaseHits??effectiveSkill.攻撃回数,1)));
    // 技固有分だけ追加威力を掛けてHit数で割る。属性別の内訳にも同じ差分を反映する。
    const separateBonus=intrinsic&&effectiveSkill.追加威力&&!effectiveSkill.__fixedFirearmPower;
    const skillPower=scaledPower(intrinsicRow,separateBonus?1/hits:1/hits-1);
    const contextPower=separateBonus
      ?scaledPower({...effectiveSkill,追加威力:null})-scaledPower({...intrinsicRow,追加威力:null},-1)
      :scaledPower(effectiveSkill)-skillPower;
    let power=resolveV39AdditiveHitPower(basePower+contextPower+passiveFlat,skillPower,hits);
    if(!onlyDamageType)power+=number(effectiveSkill.__timedWeaponFlatPower);
    power*=allPowerMultiplier??1;
    return options.unrounded?Math.max(0,power):Math.max(0,Math.round(power));
  }
  // 既存の身体攻撃は技と部位を合わせてから一度だけ丸める。
  let power;
  if(base.body){
    const key=onlyDamageType||"全威力";
    const component=row=>onlyDamageType?number(row[key]):resolveSkillBasePower(row);
    const combined={...effectiveSkill,[key]:component(effectiveSkill)+component(baseRow)};
    if(options.components)for(const type of DAMAGE_SUM_KEYS)combined[type]=number(effectiveSkill[type])+number(baseRow[type]);
    power=scaledPower(combined);
  }else{
    power=scaledPower(effectiveSkill)+(baseRow?scaledPower(baseRow):0);
  }
  if (!onlyDamageType && !pureGuardSkill && !poisonOnly) power += passiveFlat+number(effectiveSkill?.__timedWeaponFlatPower);
  power *= allPowerMultiplier??1;
  return options.unrounded?power:Math.round(power);
}

const innateBaseMethods=new Map([["素手","素手"],["蹴り","蹴り"],["肉体","素手"]]);
function isAdditiveAttack(row,base={}){
  if(row?.装備攻撃||row?.身体武器||isBodyEnhancement(row)||isV39TimedWeaponEnhancement(row)
    ||["自身","自分","味方"].includes(text(row?.対象)))return false;
  const type=text(row?.攻撃タイプ);
  // Legacy weapon/body A rows with a real base already added it; treat that same
  // path as additive, without reclassifying explicitly independent/magic rows.
  return type==="加算"||!!row?.無刀元||(!type&&row?.Rank==null&&!hasAttackMethod(row,"魔法")&&text(row?.判定)!=="魔力"&&!!base.row);
}

function resolveAttackBase(row,attacker) {
  if(row.装備攻撃||row.身体武器||row.範囲検証)return {};
  const weapon=skillWeaponRow(row,attacker);
  if(weapon)return {row:weapon};
  if(text(row.行動).toUpperCase()!=="A"||["自身","自分","味方"].includes(text(row.対象)))return {};
  const method=text(row.攻撃手段);
  const body=resolveV39BodyWeaponBase(attacker,method);
  if(body&&resolveSkillBasePower(body)>0)return {row:body,body:true};
  if(text(row.攻撃タイプ)!=="加算"&&!(resolveSkillAllPowerMultiplier(row)!==null&&!text(row.攻撃タイプ)))return {};
  const innateMethod=attackMethods(method).map(part=>innateBaseMethods.get(part)).find(Boolean);
  const innate=innateMethod&&innateAttackRow(innateMethod);
  return innate?{row:{...innate,判定:row.判定||innate.判定}}:{};
}

export function resolveV39SkillStatePower(row,attacker) {
  if(isBodyEnhancement(row))return 0;
  const adjusted=applyV39PassiveCombatSkills(attacker,row);
  const skill=adjusted.skillRow;
  const judgement=text(skill.判定)||(
    hasV39SkillEffect(skill,'強化解除')&&(number(skill.魔法)>0||hasAttackMethod(skill,'魔法'))?'魔力':undefined
  );
  const scaled=computeSkillScaledTriplet({...skill,判定:judgement},adjusted.attacker);
  const fixed=skill.__attackGrants?.reduce((sum,g)=>sum+(!g.damage&&g.key!=="体幹"&&g.key!=="呪い"?g.power:0),0)??0;
  const curse=skill.__attackGrants?.find(g=>g.key==="呪い")?.power??0;
  return Math.max(0,Math.round(Math.max(0,scaled.stateBase-fixed)*scaled.multiplier+fixed+curse));
}

export function resolveV39TerrainAttackPower(skillRow,attacker,options={}){
  const adjusted=applyV39PassiveCombatSkills(attacker,skillRow,options);
  const physicalPower=row=>{
    const value=Math.max(0,...(options.damageTypes??V39_TERRAIN_DESTRUCTION_RULES.eligibleDamageTypes).map(key=>number(row?.[key])));
    if(!value)return 0;
    const filtered={...row,全威力:undefined,...Object.fromEntries(DAMAGE_TYPE_FIELDS.map(key=>[key,0])),物理:value};
    return Math.max(0,number(computeSkillScaledTriplet(filtered,adjusted.attacker)?.power));
  };
  const weapon=adjusted.skillRow.装備攻撃===true?null:skillWeaponRow(adjusted.skillRow,adjusted.attacker);
  return Math.round(physicalPower(adjusted.skillRow)+physicalPower(weapon&&adjusted.skillRow.念動武装?{...weapon,判定:adjusted.skillRow.判定}:weapon));
}

// The effect selects defense; the attack classification selects exactly one resistance.
export function resolveV39HarmfulEffectDefense(row,effectKey){
  const magical=text(row?.判定)==='魔力'||hasAttackMethod(row,'魔法');
  return {defenseKey:['精神','精神攻撃','幻覚'].includes(effectKey)?'精神':'防御',
    resistanceKey:V39_ELEMENTAL_CONTROL_RESISTANCES[effectKey]??(magical?'魔法軽減':'物理軽減')};
}
export function isV39Riddle(row){
  // 既存の出力には原本一括更新まで効果欄がない。
  return hasV39SkillEffect(row,'謎掛け')||(!row?.効果&&row?.名前==='謎掛けの呪縛');
}

export function resolveV39HarmfulEffectPower(attacker,target,row,basePower,effectKey,options={}){
  const scaled=computeSkillScaledTriplet({全威力:basePower,判定:options.judgement??row?.判定,追加威力:row?.追加威力},attacker);
  const amount=scaledStateWithGrant(row,effectKey,scaled.powerBase,scaled.multiplier);
  const power=options.unrounded?amount:Math.round(amount);
  const {defenseKey,resistanceKey}=resolveV39HarmfulEffectDefense(row,effectKey);
  const resistance=number(readV39UnitResistance(target,resistanceKey));
  const reduced=resolveV39ResistanceReduction(power,number(target?.level,1),resistance,number(attacker?.status?.耐性貫通),resistanceKey);
  if(effectKey==='幻覚'&&isV39Riddle(row)){
    // 魔法軽減後に一度だけ対抗。通常の精神除算や拘束の攻防判定は重ねない。
    const challenge=Math.floor(reduced.reducedPower*(1-reduced.resistanceRate));
    if(challenge<=0){
      if(power>0)options.onResisted?.(effectKey);
      return 0;
    }
    const skill=key=>number(target?.skillLevels?.[key]??target?.status?.[key]);
    const knowledge=skill('知識'),insight=skill('看破');
    const resistanceValue=number(target?.status?.精神)+Math.max(knowledge,insight);
    if(resistanceValue>=challenge){
      options.onRiddleSolved?.(knowledge>=insight?'知識':'看破');
      return 0;
    }
    return challenge-resistanceValue;
  }
  const defense=options.defense??number(target?.status?.[defenseKey]);
  const poisonRate=effectKey==='毒'?resolveV39PoisonDamageRate(target):1;
  const damage=Math.max(0,resolveV39DefenseReducedPower(reduced.reducedPower,defense)*(1-reduced.resistanceRate)*poisonRate);
  const amountAfterDefense=value=>options.unrounded?value:Math.floor(value);
  const result=amountAfterDefense(damage);
  if(result===0&&options.onResisted&&(reduced.effectiveResistance>0||poisonRate<1)
    &&amountAfterDefense(resolveV39DefenseReducedPower(power,defense))>0)options.onResisted(effectKey);
  return result;
}

export const V39_INSTANT_DEATH_HP_THRESHOLD = 0.30;

export function resolveV39InstantDeath(attacker,target,row,damage,powerScale=1){
  const ascend=hasClassEffect(row,'昇天');
  if(!ascend&&!hasV39SkillEffect(row,'即死'))return null;
  const forceField=damage.detail?.damageType==='力場';
  const base=number(ascend?row.光:row?.呪い)*powerScale;
  if(base<=0&&!forceField)return null;
  const curseDamage=base>0
    ?resolveV39HarmfulEffectPower(attacker,target,row,base,'即死',{defense:number(target?.status?.精神)})
    :0;
  let beforeHp=Math.max(0,number(target?.hp??target?.currentHp));
  for(const [index,hit] of (damage.hitResults||[]).entries()){
    if(beforeHp<=0)break;
    if(!hit.hit)continue;
    const threshold=beforeHp*V39_INSTANT_DEATH_HP_THRESHOLD;
    if(curseDamage>threshold)return {index,beforeHp,curseDamage};
    if(forceField&&number(hit.damage)>threshold)return {index,beforeHp,forceFieldDamage:hit.damage};
    beforeHp=Math.max(0,beforeHp-number(hit.damage));
  }
  return null;
}
export function resolveV39StaggerDamage(attacker, target, row, random = Math.random,onResisted) {
  const adjusted = applyV39PassiveCombatSkills(attacker, row, {target});
  const basePower = number(adjusted.skillRow.怯み);
  if (basePower <= 0) return 0;
  const {multiplier} = computeSkillScaledTriplet({
    判定:adjusted.skillRow.判定,
    追加威力:adjusted.skillRow.追加威力
  }, adjusted.attacker);
  const power=scaledStateWithGrant(adjusted.skillRow,"怯み",basePower,multiplier);
  const reduced = resolveV39ResistanceReduction(
    power, target.level, readV39UnitResistance(target, '怯み耐性'),
    adjusted.attacker.status?.耐性貫通, '怯み耐性'
  );
  const defense = number(target.status?.防御) + number(target.hp ?? target.currentHp);
  const effective = reduced.reducedPower * (1 - reduced.resistanceRate);
  const roll=0.7+0.3*random();
  const damage=Math.round(resolveV39DefenseReducedPower(effective*roll,defense));
  if(!damage&&reduced.effectiveResistance>0&&Math.round(resolveV39DefenseReducedPower(power*roll,defense))>0)onResisted?.('怯み');
  return damage;
}

export function resolvesV39Knockdown(attacker, target, row, random = Math.random) {
  const adjusted = applyV39PassiveCombatSkills(attacker, row, {target});
  const power = number(adjusted.skillRow.体幹 ?? adjusted.skillRow.ノックバック);
  if (power <= 0) return false;
  const {multiplier} = computeSkillScaledTriplet({
    判定:adjusted.skillRow.判定, 追加威力:adjusted.skillRow.追加威力
  }, adjusted.attacker);
  const defense = number(target.status?.防御) + number(target.skillLevels?.軽業);
  return resolveV39DefenseReducedPower(160 * scaledStateWithGrant(adjusted.skillRow,"体幹",power,multiplier) / 35 * (0.3 + 0.7 * random()), defense) >= 100;
}

export function resolveV39StateInfliction(attacker,target,row,stateKey,options={}){
  const key=stateKey==='精神攻撃'?'精神':stateKey;
  const base=row?.[stateKey]??(key==='精神'?row?.精神攻撃??row?.精神:undefined);
  return SKILL_STATE_KEYS.includes(key)?resolveV39HarmfulEffectPower(attacker,target,row,number(base),key,options):0;
}

// 同じ対象への全Hitで1回の対抗結果を共有。条件:不意打ち（未認識）は別扱い。
function resolveSurpriseAttack(attacker,target,passives,random) {
  if(passives.some(row=>hasV39SkillEffect(row,'不意打ち無効'))){
    return {immune:true,chance:0,success:false};
  }
  const deception=Math.max(0,resolveScaleStatValue('騙す',attacker));
  const defense=Math.max(0,resolveScaleStatValue('看破',target),resolveScaleStatValue('索敵',target)*0.75);
  const chance=deception>0?deception/(deception+defense):0;
  return {deception,defense,chance,success:chance===1||(chance>0&&random()<chance)};
}

const golemRaces=new Set(getGameDataRows('ゴーレム作成レシピ').map(row=>row.ゴーレム名).filter(Boolean));
function isDisassemblyTarget(target){
  if(target.structureKind)return ['壁','岩壁'].includes(target.structureKind);
  return !!target.golemBuild||golemRaces.has(target.race??target.種族)
    ||(target.bodyType??resolveV39UnitBaseBodyType(target))==='人造';
}

export function computeAttackDamage({ attacker, target, skillRow, scale = 1, powerScale = 1, friendly = false, random = Math.random, isCounter = false, damageType = '', onlyDamageType = '', gameSettings, state, mapData, deferRounding = false, landedAttack, applyPowerGuard = true }) {
  if (onlyDamageType) damageType = onlyDamageType;
  const settings = gameSettings ?? (state === undefined ? undefined : state?.gameSettings ?? {});
  if(state===undefined)state=globalThis.window?.getV39GameState?.({includeWorlds:false});
  const fieldMap=mapData===undefined?globalThis.window?.__v39FieldRuntime?.mapData:mapData;
  const damageMultiplier=resolveV39DamageMultiplier(settings)*doomMultiplier(state,target,skillRow);
  if(hasV39CityAuraSources()||attacker?.cityAuraSkillNames?.length||target?.cityAuraSkillNames?.length){
    attacker=applyV39TerrainModifiers(attacker,fieldMap,state);
    target=applyV39TerrainModifiers(target,fieldMap,state);
  }
  const periodicOnly=!damageType&&(Number(skillRow?.毒)>0||Number(skillRow?.燃焼)>0)&&resolveSkillBasePower({...skillRow,毒:0})<=0
    &&!(skillRow.攻撃タイプ==='加算'&&resolveAttackBase(skillRow,attacker).row);
  const originalAction=skillRow;
  if(!damageType&&Number(skillRow?.毒)>0)skillRow={...skillRow,毒:0};
  const attackerDiseaseScale=diseaseCombatScale(attacker,state),targetDiseaseScale=diseaseCombatScale(target,state);
  const adjusted = applyV39PassiveCombatSkills(attacker, skillRow, { isCounter,mapData:fieldMap,originalAction:skillRow===originalAction?undefined:originalAction });
  adjusted.attacker=applyV39RestraintPenalties(adjusted.attacker,state,fieldMap);
  const targetContext=resolveV39PassiveContext(target,passiveActionContext(target,skillRow),{isCounter:false,mapData:fieldMap});
  target=applyV39RestraintPenalties(targetContext.unit,state,fieldMap);
  const sourceType=[...DAMAGE_SUM_KEYS,'精神'].includes(damageType)?damageType:strongestDamageType(adjusted.skillRow,adjusted.attacker);
  const attackType=sourceType==="射撃"?"貫通":sourceType;
  const forceField=attackType==='力場';
  const areaScale=fieldMap?.hegemonyInterior?hegemonyLightMultiplier(fieldMap,attacker,attackType,state?.activeWorldId):1;
  const ranged=sourceType==="射撃"||isV39Shot(adjusted.skillRow);
  const stormShotPowerLoss=ranged?resolveV39StormShotPowerLoss(fieldMap,adjusted.attacker,target):0;
  const coldWaveShotPowerLoss=ranged?resolveV39ColdWaveShotPowerLoss(fieldMap,adjusted.attacker,target):0;
  const source=adjusted.skillRow.__preparationSource??adjusted.skillRow.__bodySource??adjusted.skillRow;
  // 魂吸の魔眼 deals dark damage in addition to its HP curse.
  const noDirectDamage=(!onlyDamageType&&source.名前!=='魂吸の魔眼'&&abilityDamageTarget(source))||periodicOnly;
  const grants=onlyDamageType?null:adjusted.skillRow.__attackGrants;
  const components=damageType?null:new Map();
  const basePower=noDirectDamage?0:resolveAttackPower(adjusted.skillRow,adjusted.attacker,{damageType,onlyDamageType,unrounded:true,resolvedContext:true,components})*areaScale*powerScale;
  const power=landedAttack?.detail.power??Math.max(0,basePower-stormShotPowerLoss-coldWaveShotPowerLoss)*attackerDiseaseScale;
  const magicalJudge = text(adjusted.skillRow?.判定).includes("魔");
  const defenseKey = magicalJudge || forceField ? "精神" : "防御";
  const defense = Math.max(0, number(target?.status?.[defenseKey], 0))*targetDiseaseScale;
  const resistanceKey = forceField?'':normalizeV39ReductionKey(`${attackType}耐性`);
  const resistance = forceField?0:Math.max(0, number(readV39UnitResistance(target,resistanceKey)));
  const resistancePenetration = Math.max(0, number(adjusted.attacker?.status?.耐性貫通, 0));
  const level=number(target?.level,target?.status?.Lv||1);
  const grantScale=noDirectDamage?0:areaScale*powerScale*attackerDiseaseScale;
  const addedPower=grants?.reduce((sum,g)=>sum+(g.damage?g.power*grantScale:0),0)??0;
  const baseShare=addedPower>power?power/addedPower:1;
  const mainPower=Math.max(0,power-addedPower);
  // 無属性の加算分は主属性へ。天候などで総威力が下がった場合は比率を保つ。
  const amounts=new Map();
  let allocated=0;
  for(const [type,value] of components??[]){
    const amount=Math.max(0,value*grantScale);
    if(amount){amounts.set(type,amount);allocated+=amount;}
  }
  if(allocated>mainPower){
    for(const [type,value] of amounts)amounts.set(type,value*mainPower/allocated);
  }else amounts.set(attackType,(amounts.get(attackType)??0)+mainPower-allocated);
  const grantType=item=>item.key==="射撃"?"貫通":item.key;
  for(const item of grants??[])if(item.damage){
    const type=grantType(item);
    amounts.set(type,(amounts.get(type)??0)+item.power*grantScale*baseShare);
  }
  const reductions=new Map();
  let resistedPower=0,levelReduction=0,reducedPower=0,rangedReduction=0;
  for(const [type,value] of amounts){
    const key=type==="力場"?"":normalizeV39ReductionKey(type+"耐性");
    const remote=ranged&&type==="貫通"
      ?resolveV39ResistanceReduction(value,level,readV39UnitResistance(target,"遠隔軽減"),resistancePenetration,"遠隔軽減").levelReduction:0;
    const part=resolveV39ResistanceReduction(Math.max(0,value-remote),level,key?readV39UnitResistance(target,key):0,resistancePenetration,key);
    const remaining=part.reducedPower*(1-part.resistanceRate);
    reductions.set(type,{...part,value,remaining});
    rangedReduction+=remote;
    levelReduction+=remote+part.levelReduction;
    reducedPower+=part.reducedPower;
    resistedPower+=remaining;
  }
  const {effectiveResistance,resistanceRate,targetLevel}=reductions.get(attackType)??resolveV39ResistanceReduction(0,level,resistance,resistancePenetration,resistanceKey);
  const resolvedGrants=grants?.map(item=>{
    if(!item.damage)return item;
    const value=item.power*grantScale*baseShare;
    const part=reductions.get(grantType(item));
    return {...item,resistedPower:part.value?part.remaining*value/part.value:0};
  });
  const attackCount = onlyDamageType || skillRow.生成武器追撃 === true || skillRow.__singleHit ? 1 : landedAttack?.hitResults.length ?? (Math.max(1, Math.floor(number(adjusted.skillRow?.攻撃回数, 1)))
    * Math.max(1,Math.floor(number(adjusted.attacker?.combatProfile?.attackCount,1)))
    + Math.max(0,Math.floor(number(adjusted.attacker?.status?.攻撃回数))));
  const magicalAttack = hasAttackMethod(adjusted.skillRow,"魔法") || magicalJudge;
  const weaponRow=skillWeaponRow(adjusted.skillRow,adjusted.attacker);
  const weapon=weaponRow?.装備元;
  // 射撃武器で殴る場合も命中補正は使用し、装備由来のCrだけを除く。
  const criticalWeapon=weaponRow?.射撃武器近接?RANGED_MELEE_CRITICAL:weapon;
  const physicalCritical=!magicalAttack&&['物理','射撃','切断','貫通','打撃'].includes(attackType);
  const criticalRate=physicalCritical?Math.max(0,Math.min(100,
    number(adjusted.attacker?.status?.Cr率)+number(adjusted.skillRow?.Cr率)
    +number(criticalWeapon?.criticalRate,number(criticalWeapon?.source?.Cr率))
    -number(readV39UnitResistance(target,'Cr率耐性'))))/100:0;
  const criticalMultiplier=Math.max(1,(
    number(criticalWeapon?.criticalPower,number(criticalWeapon?.source?.Cr威力,100))
    +number(adjusted.attacker?.status?.Cr威力)+number(adjusted.skillRow?.Cr威力)
    -number(readV39UnitResistance(target,'Cr威力耐性')))/100);
  const spiritAccuracy = magicalAttack || skillRow.生成武器追撃 === true;
  const accuracyKey = spiritAccuracy ? "精神" : "命中";
  const weatherAccuracy=ranged?Math.min(getV39DisasterFieldAt(fieldMap,attacker?.x,attacker?.y).rangedAccuracyMultiplier,getV39DisasterFieldAt(fieldMap,target?.x,target?.y).rangedAccuracyMultiplier):1;
  const baseAccuracy=number(adjusted.attacker?.status?.[accuracyKey])+number(adjusted.skillRow.__preparationAccuracy);
  const attackAccuracy=spiritAccuracy?baseAccuracy:applyV39EquipmentModifiers(baseAccuracy,
    [attackAccuracyModifier(adjusted.skillRow,adjusted.attacker,weapon)]);
  const accuracy = Math.max(0,attackAccuracy-(spiritAccuracy?0:resolveV39PerceptionDamage(adjusted.attacker)))*weatherAccuracy*(spiritAccuracy?(adjusted.attacker.restraintAppliedMultiplier||1):1)*attackerDiseaseScale;
  const chargeDebuff=target?.gachaChargeEvasion;
  const chargeEvasionMultiplier=chargeDebuff&&number(chargeDebuff.expiresAtTurn)>number(state?.timeline?.turnNumber,0)
    ?1-Math.max(0,Math.min(100,number(chargeDebuff.percent)))/100:1;
  const evasion = Math.max(1, (number(target?.status?.速度, 1)+number(target?.status?.回避)) * (target?.knockedDown ? 0.75 : 1)*targetDiseaseScale*chargeEvasionMultiplier);
  const surprise=landedAttack?landedAttack.detail.surprise:
    hasV39SkillEffect(adjusted.skillRow,"不意打ち")?resolveSurpriseAttack(adjusted.attacker,target,targetContext.rows,random):null;
  const guaranteedHit=(hasClassEffect(skillRow,'領域内必中')&&classFields(state,attacker,target).get('天界の領域')?.ally)||surprise?.success||hasV39SkillEffect(skillRow,"必中")||
    (['ブレス','吐息'].some(part=>hasAttackMethod(skillRow,part))&&v39BiteTarget(attacker,skillRow,state,fieldMap)?.id===target.id);
  const hitRate = guaranteedHit ? 1 : Math.max(V39_HIT_RATE_MIN, Math.min(V39_HIT_RATE_MAX, (accuracy / evasion) * 0.75));
  const hits = [];
  const disassemble=hasClassEffect(skillRow,'分解')&&isDisassemblyTarget(target);
  // Double the final integer loss, after resistance, guard and defense.
  const finalDamage=value=>disassemble?2*Math.round(value):deferRounding?value:Math.round(value);
  const hitResults = [];
  let barrierRemaining = Math.max(0, number(target?.barrier?.remaining));
  const barrierBefore = barrierRemaining;
  // Resistance reduces incoming power first; field/personal barriers and guard
  // then consume the remaining power before the defense/spirit stat applies.
  let shieldRemaining=Math.max(0,number(target?.shield?.remaining));
  const shieldBefore=shieldRemaining;
  let guardRemaining=Math.max(0,number(target?.guard));
  const guardBefore=guardRemaining;
  for (let index = 0; index < attackCount; index += 1) {
    const landedHit=landedAttack?.hitResults[index];
    const hitRoll = landedHit?.hitRoll ?? Math.max(0, Math.min(1, number(random(), 1)));
    if (landedHit ? !landedHit.hit : !guaranteedHit && hitRoll >= hitRate) {
      hits.push(0);
      hitResults.push({ hit:false, damage:0, hitRoll });
      continue;
    }
    const randomRate = landedHit?.randomRate ?? (0.4 + Math.max(0, Math.min(1, number(random(), 0.5))) * 0.1);
    const critical=landedHit ? landedHit.critical===true : criticalRate>0&&Math.max(0,Math.min(1,number(random(),1)))<criticalRate;
    const barrierAbsorbed = Math.min(barrierRemaining, resistedPower);
    barrierRemaining -= barrierAbsorbed;
    const afterBarrier=Math.max(0,resistedPower-barrierAbsorbed);
    const shieldAbsorbed=applyPowerGuard?Math.min(shieldRemaining,afterBarrier):0;
    shieldRemaining-=shieldAbsorbed;
    const afterShield=Math.max(0,afterBarrier-shieldAbsorbed);
    const guardAbsorbed=applyPowerGuard?Math.min(guardRemaining,afterShield):0;
    guardRemaining-=guardAbsorbed;
    const hitPower = Math.max(0, afterShield - guardAbsorbed);
    const damageAtPower=hitPower=>Math.max(0,resolveV39DefenseReducedPower(
      hitPower * randomRate
      * Math.max(0, number(scale, 1))
      * (friendly ? 0.5 : 1)
      * damageMultiplier
      * (critical?criticalMultiplier:1),defense
    ));
    const rawDamage=damageAtPower(hitPower);
    const unguarded=damageAtPower(afterShield);
    const damage = finalDamage(rawDamage);
    hits.push(damage);
    hitResults.push({ hit:true, damage, hitRoll, randomRate, barrierAbsorbed,shieldAbsorbed,guardAbsorbed,
      ...(resolvedGrants?{grants:hitGrantAmounts(resolvedGrants,resistedPower,rawDamage)}:{}),
      damageBeforeGuard:finalDamage(unguarded),critical });
  }
  return {
    total:hits.reduce((sum, value) => sum + value, 0),
    hits,
    hitResults,
    barrierRemaining,
    barrierAbsorbed:barrierBefore - barrierRemaining,
    guardAppliedAtPower:applyPowerGuard,guardBefore,guardRemaining,guardAbsorbed:guardBefore-guardRemaining,
    shieldRemaining,shieldAbsorbed:shieldBefore-shieldRemaining,
    missCount:hitResults.filter(row => !row.hit).length,
    criticalCount:hitResults.filter(row=>row.critical).length,
    detail:{
      power, basePower, stormShotPowerLoss, coldWaveShotPowerLoss, damageType:attackType, defenseKey, defense, resistanceKey, resistance, resistancePenetration, effectiveResistance, resistanceRate, targetLevel,
      levelReduction, rangedReduction, reducedPower, attackCount, scale, friendly, damageMultiplier, accuracyKey, accuracy, evasion, hitRate,criticalRate,criticalMultiplier,
      ...(surprise?{surprise}:{}),
      appliedPassiveSkillNames:adjusted.appliedPassiveSkillNames,
      passiveDiagnostics:adjusted.passiveDiagnostics,
      attackerTerrain:text(attacker?.terrainModifierSource),
      attackerTerrainModifiers:{ ...(attacker?.terrainModifiers || {}) },
      targetTerrain:text(target?.terrainModifierSource),
      targetTerrainModifiers:{ ...(target?.terrainModifiers || {}) }
    }
  };
}
