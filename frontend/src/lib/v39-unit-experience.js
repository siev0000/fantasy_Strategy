import { toFiniteNumber as number } from "./finite-number.js";
import { classData, factionData } from "./game-data-registry.js";
import { V39_UNIT_EXP_BALANCE, V39_UNIT_INITIAL_LEVEL_BALANCE, V39_CLASS_PROGRESSION_BALANCE } from "./v39-gameplay-balance.js";
import { applyV39DerivedCharacterData } from "../v39/unit/v39-character-derived-rules.js";
import { RACE_CLASS_NAME_MAP } from "../constants/unitCommon.js";
import { resolveV39FacilityClassGrowth } from "./v39-facility-growth-rules.js";
import fusionDefaults from '../../../config/v39-fusion-defaults.json';
import {isV39AnimalArmy,isV39OrdinaryAnimal,V39_ANIMAL_ARMY_SETTINGS} from './v39-animal-army-profile.js';

export const V39_UNIT_LEVEL_CAP = 120;
export const V39_UNIT_EXP_LEVEL_SPLIT = 15;

export function resolveV39ArmyExpMultiplier(unit={}){
  const count=isV39AnimalArmy(unit)?unit.animalArmy.members.length:Math.max(1,Math.floor(number(unit?.combatProfile?.memberCount,1)));
  return 1+(count-1)*Math.max(0,number(V39_UNIT_EXP_BALANCE.armyExpPerAdditionalMember));
}

function armyExpDisplay(unit,progress){
  const multiplier=resolveV39ArmyExpMultiplier(unit);
  if(multiplier===1)return progress;
  const need=Math.ceil(progress.need*multiplier),remainder=Math.max(0,number(unit.armyExpRemainder));
  const exp=Math.min(need,Math.floor(progress.exp*multiplier+remainder+1e-8));
  return {...progress,exp,need,totalExp:Math.floor(progress.totalExp*multiplier+remainder+1e-8),
    percent:progress.atLimit?100:need>0?Math.min(100,exp/need*100):0,armyMultiplier:multiplier};
}

export function resolveV39UnitLevelCap(unit) {
  if (isV39OrdinaryAnimal(unit) && !unit.fusionGrowth && !unit.strongAnimalClassName) return V39_ANIMAL_ARMY_SETTINGS.ordinaryLevelCap;
  const kind = {human:"人族",demi:"亜人",demon:"魔族"}[resolveV39UnitRaceCategory(unit)];
  return resolveV39FacilityClassGrowth(unit,kind)?.levelCap ?? V39_UNIT_LEVEL_CAP;
}

const text = value => String(value ?? "").trim();
const classByName = new Map((Array.isArray(classData) ? classData : []).map(row => [text(row?.名前), row]).filter(([name]) => name));

export function resolveV39UnitRaceCategory(unit = {}) {
  const raceName = text(unit?.race || unit?.raceName || unit?.種族);
  const faction = factionData.find(row => [row?.種族, row?.カナ,...(row?.旧名称||[])].some(value => text(value) === raceName));
  const row = classByName.get(RACE_CLASS_NAME_MAP[raceName] || text(faction?.カナ) || raceName) || null;
  const kind = text(row?.種類);
  if (kind === "人族") return "human";
  if (kind === "亜人") return "demi";
  if (kind === "魔族") return "demon";
  return "other";
}

export function resolveV39UnitInitialLevel(race, isArmy = false) {
  const category = resolveV39UnitRaceCategory({ race });
  const levels = V39_UNIT_INITIAL_LEVEL_BALANCE[category] || V39_UNIT_INITIAL_LEVEL_BALANCE.human;
  return levels[isArmy ? "army" : "normal"];
}

export function resolveV39UnitExpNeed(levelRaw, category = "other") {
  const level = Math.max(1, Math.floor(number(levelRaw, 1)));
  const early = level < V39_UNIT_EXP_LEVEL_SPLIT;
  if (category === "human") return early ? 175 + level*50 : 150 + level*80;
  if (category === "demi") return early ? 150 + level*50 : 150 + level*80;
  if (category === "demon") return early ? 100 + level*50 : 200 + level*100;
  const demiBase = early ? 150 + level*50 : 150 + level*80;
  return Math.max(1, Math.floor(demiBase*1.1));
}

export function resolveV39UnitTotalExpForLevel(levelRaw, category = "other") {
  const level = Math.max(1, Math.floor(number(levelRaw, 1)));
  let total = 0;
  for (let current = 1; current < level; current += 1) total += resolveV39UnitExpNeed(current, category);
  return total;
}

export function resolveV39UnitLevelFromTotalExp(totalExpRaw, category = "other", capRaw = V39_UNIT_LEVEL_CAP) {
  const totalExp = Math.max(0, Math.floor(number(totalExpRaw)));
  const cap = Math.max(1, Math.floor(number(capRaw, V39_UNIT_LEVEL_CAP)));
  let level = 1;
  let consumed = 0;
  while (level < cap) {
    const need = resolveV39UnitExpNeed(level, category);
    if (consumed + need > totalExp) break;
    consumed += need;
    level += 1;
  }
  return level;
}

export function resolveV39UnitExpProgress(totalExpRaw, levelRaw, category = "other") {
  const totalExp = Math.max(0, Math.floor(number(totalExpRaw)));
  const level = Math.max(1, Math.floor(number(levelRaw, 1)));
  const consumed = resolveV39UnitTotalExpForLevel(level, category);
  const nextNeed = resolveV39UnitExpNeed(level, category);
  return { exp:Math.max(0, Math.min(nextNeed, totalExp-consumed)), totalExp, need:nextNeed };
}

// Older species evolutions and catalog summons can have levels without separate EXP pools.
function fusionBaseProgress(unit,category) {
  const growth=unit.fusionGrowth;
  const baseLevel=growth.baseLevel??unit.level;
  const baseExp=Math.max(0,number(growth.baseExp??unit.exp??unit.status?.exp));
  const baseNeed=number(growth.baseNeed)>0?Number(growth.baseNeed):resolveV39UnitExpNeed(baseLevel,category);
  return {baseLevel,baseExp,baseNeed};
}

// Use the same class-specific caps as recipe allocation, not the unit's
// ordinary-animal classification. Former species retain levels but do not grow.
function fusionExpTargets(unit,growth){
  const levels=growth.levelsByClass;
  if(!levels)return {base:unit.className,held:['',...Object.keys(growth.classExp??{})],targets:['',...Object.keys(growth.classExp??{})]};
  const prior=new Set(growth.priorSpecies??[]);
  const names=Object.keys(levels).filter(name=>Number(levels[name])>0&&!prior.has(name)&&classByName.has(name));
  const base=[unit.race,RACE_CLASS_NAME_MAP[unit.race],unit.className,...names].find(name=>names.includes(name));
  if(!base)return {base:null,held:[],targets:[]};
  const held=['',...names.filter(name=>name!==base)];
  // Fusion EXP growth uses the normal class cap for every owned class, including animals/insects.
  const eligible=held.filter(name=>Number(levels[name||base])<V39_CLASS_PROGRESSION_BALANCE.classLevelLimit);
  // Only earned EXP can take the base past the normal cap.
  const {classLevelLimit,baseExpOverflowLimit}=V39_CLASS_PROGRESSION_BALANCE;
  if(!eligible.length&&levels[base]<classLevelLimit+baseExpOverflowLimit)eligible.push('');
  return {base,held,targets:eligible};
}

export function resolveV39UnitExpDisplay(unit = {}) {
  const category = resolveV39UnitRaceCategory(unit);
  const level = Math.max(1, Math.floor(number(unit?.level, 1)));
  if (isV39AnimalArmy(unit)) {
    const progress=resolveV39AnimalArmyProgress(unit.animalArmy.members);
    const atLimit=unit.animalArmy.members.every(member=>member.level>=resolveV39UnitLevelCap(member));
    const exp=Math.min(progress.need,Math.floor(progress.exactExp+Math.max(0,number(unit.armyExpRemainder))+1e-8));
    return {...progress,exp,totalExp:progress.totalExp-progress.exp+exp,category,percent:atLimit?100:exp/progress.need*100,atLimit};
  }
  if(unit.fusionGrowth&&!unit.reincarnationGrowthStart){
    const growth=unit.fusionGrowth;
    const {targets}=fusionExpTargets(unit,growth);
    const target=targets[0];
    const base=fusionBaseProgress(unit,category);
    const exp=target?number(growth.classExp?.[target]):base.baseExp;
    const need=target?resolveV39UnitExpNeed(growth.levelsByClass[target],resolveV39UnitRaceCategory({race:target})):base.baseNeed;
    const atLimit=!targets.length||level>=V39_UNIT_LEVEL_CAP;
    return armyExpDisplay(unit,{exp:atLimit?0:exp,need:atLimit?0:need,totalExp:number(unit.totalExp),category,level,
      percent:atLimit?100:Math.min(100,exp/need*100),atLimit});
  }
  const baseline = resolveV39UnitTotalExpForLevel(level, category);
  const totalExp = Math.max(baseline, Math.floor(number(unit?.totalExp, number(unit?.status?.totalExp, baseline))));
  const progress = resolveV39UnitExpProgress(totalExp, level, category);
  if ((unit.classGrowthStart || isV39OrdinaryAnimal(unit)) && level >= resolveV39UnitLevelCap(unit)) {
    return {...progress,exp:0,need:0,category,level,percent:100,atLimit:true};
  }
  const percent = progress.need > 0 ? Math.max(0, Math.min(100, (progress.exp/progress.need)*100)) : 0;
  return armyExpDisplay(unit,{ ...progress, category, level, percent });
}

const clamp01 = value => Math.max(0, Math.min(1, number(value)));

export function resolveV39ExpProgressRate(completedRaw = 0, totalRaw = 1) {
  const total = Math.max(0, number(totalRaw));
  if (!(total > 0)) return 0;
  return clamp01(Math.max(0, number(completedRaw)) / total);
}

export function resolveV39ActionBaseExp(action) {
  return Math.max(0, number(V39_UNIT_EXP_BALANCE.baseExpByAction?.[text(action)]));
}

export function resolveV39StandardTurnDifficultyMultiplier(standardTurnsRaw = 1) {
  const standardTurns = Math.max(1, number(standardTurnsRaw, 1));
  return 1 + Math.max(0, standardTurns-1) * Math.max(0, number(V39_UNIT_EXP_BALANCE.standardTurnDifficultyPerExtraTurn));
}

export function resolveV39DevelopmentDifficultyMultiplier(difficultyRaw = 1) {
  const difficulty = Math.max(1, number(difficultyRaw, 1));
  return 1 + Math.max(0, difficulty-1) * Math.max(0, number(V39_UNIT_EXP_BALANCE.developmentDifficultyPerLevel));
}

export function resolveV39ThreatDifficultyMultiplier(threatRaw = 0) {
  const threat = Math.max(0, number(threatRaw));
  return 1 + threat * Math.max(0, number(V39_UNIT_EXP_BALANCE.threatDifficultyScale));
}

export function resolveV39AltitudeDifficultyMultiplier(heightLevelRaw = 0) {
  const heightLevel = Math.max(0, number(heightLevelRaw));
  return 1 + heightLevel * Math.max(0, number(V39_UNIT_EXP_BALANCE.altitudeDifficultyPerLevel));
}

export function resolveV39GenericDifficultyMultiplier(levelRaw = 1) {
  const level = Math.max(1, number(levelRaw, 1));
  return 1 + Math.max(0, level-1) * Math.max(0, number(V39_UNIT_EXP_BALANCE.genericDifficultyPerLevel));
}

export function resolveV39ResearchDifficultyMultiplier(researchLevelRaw = 1, requiredResearchExpRaw = null) {
  const researchLevel = Math.max(1, number(researchLevelRaw, 1));
  const reference = Math.max(1, number(V39_UNIT_EXP_BALANCE.researchExpReference, 100));
  const fallbackNeed = reference * (2 ** Math.max(0, researchLevel-1));
  const requiredResearchExp = Math.max(1, number(requiredResearchExpRaw, fallbackNeed));
  const needMultiplier = Math.max(1, requiredResearchExp/reference);
  const levelMultiplier = 1 + Math.max(0, researchLevel-1)
    * Math.max(0, number(V39_UNIT_EXP_BALANCE.researchLevelDifficultyPerLevel));
  return needMultiplier * levelMultiplier;
}

function expResult(action, multipliers = {}, progressRateRaw = 1, baseExp = resolveV39ActionBaseExp(action)) {
  const progressRate = clamp01(progressRateRaw);
  const normalized = Object.fromEntries(Object.entries(multipliers).map(([key, value]) => [
    key,
    Math.max(0, number(value, 1))
  ]));
  const difficultyMultiplier = Object.values(normalized).reduce((product, value) => product * value, 1);
  const rawExp = baseExp * difficultyMultiplier * progressRate;
  return {
    action:text(action),
    baseExp,
    progressRate,
    difficultyMultiplier,
    rawExp,
    multipliers:normalized
  };
}

export function resolveV39ConstructionExpReward({
  standardTurns = 1,
  progressRate = 1,
  difficultyLevel = 1
} = {}) {
  return expResult("construction", {
    standardTurns:resolveV39StandardTurnDifficultyMultiplier(standardTurns),
    difficulty:resolveV39GenericDifficultyMultiplier(difficultyLevel)
  }, progressRate);
}

export function resolveV39SurveyExpReward({
  standardTurns = V39_UNIT_EXP_BALANCE.defaultSurveyStandardTurns,
  developmentDifficulty = 1,
  threat = 0,
  heightLevel = 0,
  progressRate = 1
} = {}) {
  return expResult("survey", {
    standardTurns:resolveV39StandardTurnDifficultyMultiplier(standardTurns),
    development:resolveV39DevelopmentDifficultyMultiplier(developmentDifficulty),
    threat:resolveV39ThreatDifficultyMultiplier(threat),
    altitude:resolveV39AltitudeDifficultyMultiplier(heightLevel)
  }, progressRate);
}

export function resolveV39TerritoryExpReward({
  developmentDifficulty = 1,
  threat = 0,
  heightLevel = 0,
  progressRate = 1
} = {}) {
  return expResult("territory", {
    development:resolveV39DevelopmentDifficultyMultiplier(developmentDifficulty),
    threat:resolveV39ThreatDifficultyMultiplier(threat),
    altitude:resolveV39AltitudeDifficultyMultiplier(heightLevel)
  }, progressRate);
}

export function resolveV39ResearchExpReward({
  researchLevel = 1,
  requiredResearchExp = null,
  progressRate = 1
} = {}) {
  return expResult("research", {
    research:resolveV39ResearchDifficultyMultiplier(researchLevel, requiredResearchExp)
  }, progressRate);
}

export function resolveV39DiplomacyExpReward({
  difficultyLevel = 1,
  progressRate = 1
} = {}) {
  return expResult("diplomacy", {
    difficulty:resolveV39GenericDifficultyMultiplier(difficultyLevel)
  }, progressRate);
}

export function resolveV39TrainingExpReward({
  difficultyLevel = 1,
  progressRate = 1
} = {}) {
  return expResult("training", {
    difficulty:resolveV39GenericDifficultyMultiplier(difficultyLevel)
  }, progressRate);
}

export function resolveV39CombatExpReward({
  targetLevel = 1,
  targetCategory = "other",
  threat = 0,
  hpDamageRate = 1
} = {}) {
  const level = Math.max(1, number(targetLevel, 1));
  const category = text(targetCategory) || "other";
  const raceMultiplier = Math.max(0, number(
    V39_UNIT_EXP_BALANCE.targetRaceMultipliers?.[category],
    V39_UNIT_EXP_BALANCE.targetRaceMultipliers?.other ?? 1
  ));
  const result = expResult("combat", {
    race:raceMultiplier,
    threat:resolveV39ThreatDifficultyMultiplier(threat)
  }, hpDamageRate, resolveV39UnitExpNeed(level, category) * V39_UNIT_EXP_BALANCE.combatLevelProgressRate);
  return { ...result, targetLevel:level, targetCategory:category };
}

export function resolveV39TargetFullExpReward(target = {}, options = {}) {
  const level = Math.max(1, Math.floor(number(target?.level, target?.Lv || 1)));
  const category = resolveV39UnitRaceCategory(target);
  const threat = Math.max(0, number(options?.threat));
  const resolved = resolveV39CombatExpReward({
    targetLevel:level,
    targetCategory:category,
    threat,
    hpDamageRate:1
  });
  return {
    level,
    category,
    multiplier:resolved.multipliers.race,
    threatMultiplier:resolved.multipliers.threat,
    exp:resolved.rawExp*(target.splitBody?.rewardHp==null?1:
      target.splitBody.rewardHp>0?target.splitBody.maxHp/target.splitBody.rewardHp:0)
  };
}

// Active summon-battle reward before party sharing and level difference.
export function resolveV39GachaDefeatReward(target){
  const {level,exp}=resolveV39TargetFullExpReward(target);
  return {level,exp:exp*2};
}

export function resolveV39DamageExpReward(target = {}, beforeHpRaw = 0, afterHpRaw = 0) {
  const maxHp = Math.max(1, number(target?.maxHp, target?.status?.HP || beforeHpRaw || 1));
  const beforeHp = Math.max(0, Math.min(maxHp, number(beforeHpRaw)));
  const afterHp = Math.max(0, Math.min(beforeHp, number(afterHpRaw)));
  const actualDamage = Math.max(0, beforeHp-afterHp);
  const alreadyRewarded = Math.max(0, Math.min(maxHp, number(target?.expRewardedHpDamage)));
  const remainingRewardable = V39_UNIT_EXP_BALANCE.capRewardedDamageAtMaxHp
    ? Math.max(0, maxHp-alreadyRewarded)
    : actualDamage;
  const rewardedDamage = Math.min(actualDamage, remainingRewardable);
  const full = resolveV39TargetFullExpReward(target);
  return {
    ...full,
    maxHp,
    actualDamage,
    rewardedDamage,
    damageRate:rewardedDamage/maxHp,
    rawExp:full.exp*(rewardedDamage/maxHp),
    nextRewardedHpDamage:Math.min(maxHp, alreadyRewarded+rewardedDamage)
  };
}

function isAlive(unit) {
  return text(unit?.state) !== "死亡" && number(unit?.hp, unit?.currentHp ?? 1) > 0;
}

export function resolveV39ExperienceRecipientIds(factionState = {}, attackerIdRaw = "") {
  const attackerId = text(attackerIdRaw);
  const units = Array.isArray(factionState?.units) ? factionState.units : [];
  const attacker = units.find(unit => text(unit?.id) === attackerId) || null;
  if (!attacker || !isAlive(attacker)) return [];
  if (!V39_UNIT_EXP_BALANCE.splitAmongLivingSquadMembers) return [attackerId];

  const squads = Array.isArray(factionState?.squads) ? factionState.squads : [];
  const squad = squads.find(row => (Array.isArray(row?.unitIds) ? row.unitIds : []).map(text).includes(attackerId)) || null;
  const squadId = text(squad?.id || attacker?.squadId);
  if (!squad || squadId === "solo" || squadId === "単独") return [attackerId];

  const ids = new Set((Array.isArray(squad.unitIds) ? squad.unitIds : []).map(text).filter(Boolean));
  const recipients = units.filter(unit => ids.has(text(unit?.id)) && isAlive(unit) && (unit.worldId || "surface") === (attacker.worldId || "surface")).map(unit => text(unit.id));
  return recipients.length ? recipients : [attackerId];
}

export function grantV39UnitExperience(unit = {}, amountRaw = 0) {
  if(unit.golemBuild)return {unit,amount:0,fromLevel:unit.level,toLevel:unit.level,leveledUp:false};
  if(isV39AnimalArmy(unit))return grantAnimalArmyExperience(unit,amountRaw);
  const multiplier=resolveV39ArmyExpMultiplier(unit);
  if(multiplier===1)return grantUnitExperienceBase(unit,amountRaw);
  // Keep the existing single-person EXP ledger, so old saves retain their level/progress.
  const requested=Math.max(0,Math.floor(number(amountRaw))),previous=Math.max(0,number(unit.armyExpRemainder));
  const available=requested+previous,normalized=Math.floor((available+1e-8)/multiplier);
  const result=grantUnitExperienceBase(unit,normalized);
  const atLimit=(unit.classGrowthStart||isV39OrdinaryAnimal(unit))&&result.unit.level>=resolveV39UnitLevelCap(result.unit);
  const remainder=atLimit?0:Math.max(0,Math.round((available-normalized*multiplier)*1e8)/1e8);
  const amount=atLimit?Math.min(requested,Math.max(0,Math.ceil(result.amount*multiplier-previous))):requested;
  return {...result,amount,unit:{...result.unit,armyExpRemainder:remainder}};
}

function grantUnitExperienceBase(unit = {}, amountRaw = 0) {
  if(unit.fusionGrowth?.levelsByClass&&!unit.reincarnationGrowthStart)return grantFusionExperience(unit,amountRaw);
  const requestedAmount = Math.max(0, Math.floor(number(amountRaw)));
  const category = resolveV39UnitRaceCategory(unit);
  const fromLevel = Math.max(1, Math.floor(number(unit?.level, 1)));
  const fallbackTotal = resolveV39UnitTotalExpForLevel(fromLevel, category);
  const cap = resolveV39UnitLevelCap(unit);
  const maxTotal = unit.classGrowthStart || isV39OrdinaryAnimal(unit) ? Math.max(fallbackTotal,resolveV39UnitTotalExpForLevel(cap,category)) : Infinity;
  const previousTotal = Math.min(maxTotal,Math.max(fallbackTotal, Math.floor(number(unit?.totalExp, number(unit?.status?.totalExp, fallbackTotal)))));
  const totalExp = Math.min(maxTotal,previousTotal + requestedAmount);
  const amount = totalExp - previousTotal;
  const level = Math.max(fromLevel,resolveV39UnitLevelFromTotalExp(totalExp, category,cap));
  const consumed = resolveV39UnitTotalExpForLevel(level, category);
  const exp = Math.max(0, totalExp-consumed);
  const oldMaxHp = Math.max(1, number(unit?.maxHp, unit?.status?.HP || 1));
  const oldHp = Math.max(0, number(unit?.hp, number(unit?.currentHp, oldMaxHp)));
  const hpRate = oldHp/oldMaxHp;
  const recalculated = level === fromLevel ? { ...unit } : applyV39DerivedCharacterData({ ...unit, level });
  const maxHp = Math.max(1, Math.floor(number(recalculated?.maxHp, recalculated?.status?.HP || oldMaxHp)));
  const hp = level === fromLevel ? Math.min(maxHp, oldHp) : Math.max(0, Math.min(maxHp, Math.floor(maxHp*hpRate)));
  return {
    unit:{
      ...recalculated,
      level,
      exp,
      totalExp,
      expPeakLevel:Math.max(level, Math.floor(number(unit?.expPeakLevel, fromLevel))),
      status:{ ...(recalculated?.status || {}), exp, totalExp },
      maxHp,
      hp,
      currentHp:hp
    },
    amount,
    fromLevel,
    toLevel:level,
    leveledUp:level > fromLevel
  };
}

export function resolveV39AnimalArmyProgress(members) {
  const values=members.map(member=>{
    const progress=resolveV39UnitExpDisplay(member);
    return member.level+(progress.atLimit?0:progress.exp/Math.max(1,progress.need));
  });
  const average=values.reduce((n,v)=>n+v,0)/Math.max(1,values.length);
  const level=Math.max(1,Math.floor(average+1e-9)),category=resolveV39UnitRaceCategory(members[0]);
  const multiplier=resolveV39ArmyExpMultiplier({animalArmy:{members}});
  const baseNeed=resolveV39UnitExpNeed(level,category),need=Math.ceil(baseNeed*multiplier),exactExp=(average-level)*baseNeed*multiplier,exp=Math.floor(exactExp+1e-8);
  return {level,exp,need,exactExp,totalExp:Math.floor(resolveV39UnitTotalExpForLevel(level,category)*multiplier)+exp,average,armyMultiplier:multiplier};
}

function grantAnimalArmyExperience(unit,amountRaw) {
  const requested=Math.max(0,Math.floor(number(amountRaw))),count=unit.animalArmy.members.length;
  const multiplier=resolveV39ArmyExpMultiplier(unit),available=requested+Math.max(0,number(unit.armyExpRemainder));
  const pool=Math.floor(available*count/multiplier+1e-8);
  const pending=Math.max(0,Math.round((available-pool*multiplier/count)*1e8)/1e8);
  const cursor=number(unit.animalArmy.expRemainderIndex)%count,base=Math.floor(pool/count),remainder=pool%count;
  const awards=unit.animalArmy.members.map((member,index)=>grantV39UnitExperience(member,base+(((index-cursor+count)%count)<remainder?1:0)));
  const members=awards.map(row=>row.unit),progress=resolveV39AnimalArmyProgress(members),fromLevel=unit.level;
  const next=applyV39DerivedCharacterData({...unit,level:progress.level,exp:progress.exp,totalExp:progress.totalExp,armyExpRemainder:pending,
    animalArmy:{...unit.animalArmy,members,expRemainderIndex:(cursor+remainder)%count}});
  const hp=Math.min(next.maxHp,Math.floor(next.maxHp*Math.max(0,number(unit.hp??unit.currentHp))/Math.max(1,unit.maxHp)));
  return {unit:{...next,hp,currentHp:hp,status:{...next.status,exp:progress.exp,totalExp:progress.totalExp}},
    amount:Math.min(requested,Math.ceil(awards.reduce((n,row)=>n+row.amount,0)*multiplier/count)),fromLevel,toLevel:progress.level,leveledUp:progress.level>fromLevel};
}

// Fusion fractions belong to separate growth pools; never silently discard or add them twice.
function grantFusionExperience(unit,amountRaw) {
  const amount=Math.max(0,Math.floor(number(amountRaw))),fromLevel=unit.level;
  const growth=structuredClone(unit.fusionGrowth),levels=growth.levelsByClass;
  Object.assign(growth,fusionBaseProgress(unit,resolveV39UnitRaceCategory(unit)));
  growth.classExp??={};
  const initial=fusionExpTargets(unit,growth);
  const {base,held}=initial;
  if(!initial.targets.length||fromLevel>=V39_UNIT_LEVEL_CAP)return {unit,amount:0,fromLevel,toLevel:fromLevel,leveledUp:false};
  const baseWeight=Math.max(1,Number(fusionDefaults.experienceBaseWeight)||1),classWeight=Math.max(1,Number(fusionDefaults.experienceAcquiredClassWeight)||1);
  const read=name=>Math.max(0,number(name?growth.classExp[name]:growth.baseExp));
  const write=(name,value)=>{if(name)growth.classExp[name]=value;else growth.baseExp=value;};
  // A historical class pool may also name the base. Consume it exactly once.
  if(Object.hasOwn(growth.classExp,base)){
    growth.baseExp+=Math.max(0,number(growth.classExp[base]));
    delete growth.classExp[base];
  }
  function distribute(pool,targets){
    const weight=targets.reduce((sum,name)=>sum+(name?classWeight:baseWeight),0);
    for(const name of targets)write(name,read(name)+pool*(name?classWeight:baseWeight)/weight);
  }
  let pending=amount,level=fromLevel;
  while(level<V39_UNIT_LEVEL_CAP){
    const {targets}=fusionExpTargets(unit,growth);
    if(!targets.length)break;
    // Redirect unspent EXP from capped classes, including old saves. Re-evaluate
    // after each round so a large award cannot bypass a newly reached cap.
    for(const name of held)if(!targets.includes(name)){
      pending+=read(name);write(name,0);
    }
    if(pending){distribute(pending,targets);pending=0;}
    let changed=false;
    for(const name of targets){
      if(level>=V39_UNIT_LEVEL_CAP)break;
      const target=name||base;
      const need=name?resolveV39UnitExpNeed(levels[target],resolveV39UnitRaceCategory({race:target})):growth.baseNeed;
      const exp=read(name);
      if(exp+1e-9<need)continue;
      levels[target]++;level++;changed=true;
      write(name,Math.max(0,exp-need));
      if(!name){growth.baseLevel++;growth.baseNeed=resolveV39UnitExpNeed(growth.baseLevel,resolveV39UnitRaceCategory(unit));}
    }
    if(!changed)break;
  }
  const prerequisiteClassLevels=Object.fromEntries(Object.entries(levels).filter(([name])=>name!==unit.race&&name!==unit.className));
  const next=applyV39DerivedCharacterData({...unit,level,fusionGrowth:growth,prerequisiteClassLevels});
  const hp=Math.min(next.maxHp,Math.floor(next.maxHp*Math.max(0,number(unit.hp??unit.currentHp))/Math.max(1,unit.maxHp)));
  const exp=growth.baseExp,totalExp=resolveV39UnitTotalExpForLevel(level,resolveV39UnitRaceCategory(unit))+exp;
  return {unit:{...next,hp,currentHp:hp,exp,totalExp,status:{...next.status,exp,totalExp}},amount,fromLevel,toLevel:level,leveledUp:level>fromLevel};
}

// 作業EXPは担当者本人へ付与し、小数を行動別に持ち越す。戦闘の部隊分配とは分離する。
export function grantV39ActionExperience(unit, action, rawExp) {
  const remainders = { ...(unit.actionExpRemainders || {}) };
  const available = Math.max(0, number(rawExp)) + Math.max(0, number(remainders[action]));
  const amount = Math.floor(available + 1e-9);
  remainders[action] = Math.max(0, available - amount);
  const result = grantV39UnitExperience(unit, amount);
  return { ...result, unit:{ ...result.unit, actionExpRemainders:remainders } };
}

export function getV39NewSkillNames(before, after) {
  if (!before || !after) return [];
  const names = unit => (Array.isArray(unit.techniques) ? unit.techniques : [])
    .map(row => text(row?.name ?? row?.名前 ?? row?.source?.名前)).filter(Boolean);
  const known = new Set(names(before));
  return [...new Set(names(after))].filter(name => !known.has(name));
}

export function distributeV39CombatExperience(factionState = {}, attackerIdRaw = "", expPoolRaw = 0, options = {}) {
  const carriedRemainder = Math.max(0, number(factionState?.combatExpRemainder));
  const availableExp = Math.max(0, number(expPoolRaw)) + carriedRemainder;
  const expPool = Math.floor(availableExp);
  const combatExpRemainder = availableExp-expPool;
  const recipientIds = options.recipientIds ?? resolveV39ExperienceRecipientIds(factionState, attackerIdRaw);
  if (expPool <= 0 || !recipientIds.length) return {
    factionState:{ ...factionState, combatExpRemainder },
    expPool:0,
    awards:[],
    levelUps:[]
  };

  const divide = options.divide ?? V39_UNIT_EXP_BALANCE.divideCombatExpAmongRecipients;
  const baseShare = divide ? Math.floor(expPool/recipientIds.length) : expPool;
  let remainder = divide ? expPool-(baseShare*recipientIds.length) : 0;
  const awardById = new Map(recipientIds.map(id => {
    const amount = baseShare + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    return [id, amount];
  }));
  const awards = [];
  const units = (Array.isArray(factionState?.units) ? factionState.units : []).map(unit => {
    const id = text(unit?.id);
    if (!awardById.has(id)) return unit;
    const result = grantV39UnitExperience(unit, awardById.get(id));
    awards.push({
      unitId:id,
      unitName:text(unit?.name, id),
      amount:result.amount,
      fromLevel:result.fromLevel,
      toLevel:result.toLevel,
      leveledUp:result.leveledUp,
      ...(result.leveledUp ? {newSkillNames:getV39NewSkillNames(unit,result.unit)} : {})
    });
    return result.unit;
  });
  return {
    factionState:{ ...factionState, units, combatExpRemainder },
    expPool,
    awards,
    levelUps:awards.filter(row => row.leveledUp)
  };
}

if (typeof window !== "undefined") {
  window.grantV39UnitExperience = grantV39UnitExperience;
  window.resolveV39UnitExpDisplay = resolveV39UnitExpDisplay;
  window.resolveV39DamageExpReward = resolveV39DamageExpReward;
}
