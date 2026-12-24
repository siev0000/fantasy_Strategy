import {getV39UnitMonsterSkills} from '../../lib/v39-monster-skills.js';
import {isV39RevenantDown} from '../../lib/v39-revenant.js';
import {combineV39Resistance,isV39FlatReduction,mergeV39Resistances,normalizeV39ReductionFields} from '../../lib/v39-reduction-keys.js';
import {applyAbilityDamage} from '../../lib/v39-ability-damage.js';
import { getGameDataRows, classData as classDb, skillData as skillDb, testClassData as testClassDb, testSkillData as testSkillDb } from "../../lib/game-data-registry.js";
import { getV39NamedUnitTestRewards, isV39TestSkillModeEnabled } from "../../lib/v39-test-skill-rules.js";
import { COMBAT_STATUS_FIELDS, RACE_CLASS_NAME_MAP, RESISTANCE_FIELDS, SKILL_LEVEL_FIELDS, STATUS_GROWTH_FIELDS } from "../../constants/unitCommon.js";
import { buildCharacterStatusFromRules, buildUnitResistances, buildUnitSkillLevelsFromRules, rowStatusVector } from "../../composables/unitStatusUtils.js";
import { applyMilitaryProfileToStatus } from "../../composables/militaryUnitUtils.js";
import { buildV39EquipmentResistanceBonus, getV39EquipmentCategory, normalizeV39EquipmentItem } from "../../lib/v39-equipment-rules.js";
import {applyV39EquipmentModifiers} from "../../lib/v39-equipment-modifiers.js";
import {getV39EffectiveEquipment,getV39GeneratedWeapon} from "../../lib/v39-generated-weapon.js";
import { resolveV39MovementStatFromStatus, V39_BODY_WEAPON_BALANCE, V39_CLASS_SKILL_UNLOCK_LEVELS } from "../../lib/v39-gameplay-balance.js";
import {applyV39SizStatusModifiers,resolveV39Siz} from '../../lib/v39-siz-status-rules.js';
import {applyV39SplitBody} from '../../lib/v39-slime-split.js';
import { isV39InvalidDataToken } from "../../lib/v39-class-rules.js";
import { deriveV39BodyWeaponLevels } from "../../lib/v39-body-weapon-rules.js";
import { getV39PassiveRows, isV39ConditionalPassive, collectV39PassiveBonuses, addV39PassiveValues } from "../../lib/v39-passive-rules.js";
import { resolveV39FacilityClassGrowth } from "../../lib/v39-facility-growth-rules.js";
import {getV39NamedUnitDefinition} from "../../lib/v39-named-unit-definitions.js";

const INITIAL_RACE_BONUS_LEVEL = 5;
const STATUS_GROWTH_DIVISOR = 10;

function text(value) {
  return String(value ?? "").trim();
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isPlaceholder(value) {
  return isV39InvalidDataToken(value);
}

const classRows = Array.isArray(classDb) ? classDb : [];
const skillRows = Array.isArray(skillDb) ? skillDb : [];
const testClassRows = Array.isArray(testClassDb) ? testClassDb : [];
const testSkillRows = Array.isArray(testSkillDb) ? testSkillDb : [];
const classByName = new Map(classRows.map(row => [text(row?.名前), row]).filter(([name]) => name));
const skillByName = new Map(skillRows.map(row => [text(row?.名前), row]).filter(([name]) => name));
const golemAdditionByName = new Map(getGameDataRows("ゴーレム追加スキル").map(row=>[row.名前,row]));
const testClassByName = new Map(testClassRows.map(row => [text(row?.名前), row]).filter(([name]) => name));
const testSkillByName = new Map(testSkillRows.map(row => [text(row?.名前), row]).filter(([name]) => name));

function resolveRaceName(unit = {}) {
  return text(unit.race ?? unit.raceName ?? unit.種族);
}

function resolveClassName(unit = {}) {
  return text(unit.className ?? unit.class ?? unit.クラス);
}

function resolveSecondClassName(unit = {}) {
  return text(unit.secondClassName ?? unit.subClassName ?? unit.第二クラス);
}

function resolveLevel(unit = {}) {
  return Math.max(1, Math.round(number(unit.level ?? unit.lv ?? unit.Lv, 1)));
}

function resolveRaceRow(raceName) {
  const mappedName = RACE_CLASS_NAME_MAP[raceName] || raceName;
  return classByName.get(mappedName) || null;
}

function internalLevels(level, isHumanRace) {
  if (isHumanRace) return { raceLevels: 0, classLevels: level };
  return {
    raceLevels: Math.ceil(level / 2),
    classLevels: Math.floor(level / 2)
  };
}

function skillNameAt(row, level) {
  const index = Math.max(1, Math.round(number(level, 1)));
  const candidates = [row?.[`Skill${index}`], row?.[`スキル${index}`]];
  for (const candidate of candidates) {
    if (!isPlaceholder(candidate)) return text(candidate);
  }
  return "";
}

const golemSkillUnlockLevels=[1,3,6,9,12,15,18,21,24,27];

// A retained species still uses its original skill schedule after evolution.
function prerequisiteUnlockLevels(unit,name) {
  return unit.fusionGrowth?.priorSpecies?.includes(name)?null:classSkillUnlockLevels(unit);
}

function classSkillUnlockLevels(unit) {
  if (unit.namedUnit?.name || unit.unitType === "ネームド") return V39_CLASS_SKILL_UNLOCK_LEVELS.named;
  const profile = unit.combatProfile;
  const isArmy = text(unit.unitType).includes("軍隊") ||
    text(profile?.unitTypeLabel).includes("軍隊") ||
    ["army", "elite_army", "territory_guard"].includes(profile?.mode) ||
    Number(profile?.memberCount) > 1;
  return isArmy ? V39_CLASS_SKILL_UNLOCK_LEVELS.army : V39_CLASS_SKILL_UNLOCK_LEVELS.hero;
}

function skillSchedule(row, count, unlockLevels) {
  const skills = [];
  for (let level = 1; level <= count; level += 1) {
    if (unlockLevels && !unlockLevels.includes(level)) continue;
    const name = skillNameAt(row, level);
    if (name) skills.push({name, level});
  }
  return skills;
}

function collectSkills(row, levels, unlockLevels = null) {
  return skillSchedule(row, Math.max(0, Math.round(number(levels, 0))), unlockLevels).map(skill => skill.name);
}

export function getV39GrowthSkillSchedule(unit, name, {race = false, level = 0} = {}) {
  const allowTest = unit.testOnly === true || isV39TestSkillModeEnabled();
  const row = race ? resolveRaceRow(name) : classByName.get(name) || (allowTest ? testClassByName.get(name) : null);
  if (race && unit.golemBuild) {
    return skillSchedule(row, golemSkillUnlockLevels.length)
      .map(skill => ({...skill, level:golemSkillUnlockLevels[skill.level - 1]}));
  }
  return skillSchedule(row, Math.max(10, level), race ? null : prerequisiteUnlockLevels(unit,name));
}

function techniqueFromName(name, { allowTest = false, golemAddition = false } = {}) {
  const row = (golemAddition?golemAdditionByName.get(name):null) || skillByName.get(name) || (allowTest ? testSkillByName.get(name) : null) || null;
  return techniqueFromRow(name,row);
}

export function techniqueFromRow(name,row){
  if (!row) return { name, apCost: null, hpCost: null, range: null, area: null, target: null, detail: "", action: "", source: null };
  return {
    name,
    apCost: Number.isFinite(Number(row.AP消費)) ? Number(row.AP消費) : null,
    hpCost: Number.isFinite(Number(row.HP消費)) ? Number(row.HP消費) : null,
    range: row.射程 ?? null,
    area: row.範囲 ?? row.炸裂 ?? null,
    target: row.対象 ?? null,
    detail: text(row.詳細),
    action: text(row.行動),
    source: row
  };
}

const namedUnitStatusFields = new Set([...COMBAT_STATUS_FIELDS,"移動"]);
function namedUnitPassive(definition) {
  const bonuses = Object.entries(definition?.statusBonus ?? {}).filter(([key,value])=>
    namedUnitStatusFields.has(key) && Number.isFinite(value) && value > 0
  );
  if (!bonuses.length) return null;
  return {
    名前:`${definition.name}の名を持つ者`,
    行動:"P",
    詳細:bonuses.map(([key,value])=>`${key}+${value}`).join("、"),
    ...Object.fromEntries(bonuses)
  };
}

export function deriveV39CharacterFromRaceClass(unit = {}) {
  const race = resolveRaceName(unit);
  const className = resolveClassName(unit);
  const secondClassName = resolveSecondClassName(unit);
  let level = resolveLevel(unit);
  const raceRow = resolveRaceRow(race);
  const testMode = unit.testOnly === true || isV39TestSkillModeEnabled();
  const classRow = classByName.get(className) || (testMode ? testClassByName.get(className) : null) || null;

  if (!race || !className || !raceRow || !classRow) {
    return {
      ok: false,
      race,
      className,
      level,
      missing: {
        race: !race,
        className: !className,
        raceRow: !!race && !raceRow,
        classRow: !!className && !classRow
      }
    };
  }

  const isHumanRace = text(raceRow.種類) === "人族";
  const raceOnly = unit.raceOnly === true && raceRow === classRow;
  const facilityGrowth = unit.summonGrowth||unit.fusionGrowth||unit.promotionGrowthStart||unit.undeadGrowthStart||unit.reincarnationGrowthStart?null:resolveV39FacilityClassGrowth({...unit,level},raceRow.種類);
  if (facilityGrowth) level = Math.min(level,facilityGrowth.levelCap);
  const strongAnimalClassName = text(unit.strongAnimalClassName);
  const strongAnimalClassRow = classByName.get(strongAnimalClassName) || null;
  const strongAnimalClassLevel = strongAnimalClassRow
    ? Math.max(0, Math.min(level - 1, Math.round(number(unit.strongAnimalClassLevel)))) : 0;
  const baseLevel = level - strongAnimalClassLevel;
  let { raceLevels, classLevels:totalClassLevels } = raceOnly
    ? {raceLevels:baseLevel,classLevels:0}
    : internalLevels(baseLevel, isHumanRace);
  const prerequisiteClasses = Object.entries(unit.prerequisiteClassLevels || {})
    .filter(([name,levels]) => name !== className && (!(unit.summonGrowth||unit.fusionGrowth)||name!==race) && (classByName.has(name)||(testMode&&testClassByName.has(name))) && Number(levels) > 0)
    .map(([name,levels]) => ({name,levels:Math.floor(Number(levels)),row:classByName.get(name)||(testMode?testClassByName.get(name):null)}));
  let classLevels = Math.max(0,totalClassLevels - prerequisiteClasses.reduce((sum,item) => sum + item.levels,0));
  // 施設徴兵の初期配分を保持し、その後に得たLvだけ通常の成長配分へ渡す。
  const initialClassGrowth = unit.enemyClassGrowthStart || (prerequisiteClasses.length ? unit.classGrowthStart : null);
  if (initialClassGrowth) {
    const start = initialClassGrowth;
    const extra = Math.max(0,baseLevel - number(start.level,baseLevel));
    const gained = raceOnly?{raceLevels:extra,classLevels:0}:internalLevels(extra,isHumanRace);
    raceLevels = Math.max(0,number(start.raceLevels)) + gained.raceLevels;
    classLevels = Math.max(0,number(start.classLevels)) + gained.classLevels;
  }
  if (facilityGrowth) {
    raceLevels = facilityGrowth.raceLevels;
    classLevels = facilityGrowth.classLevels;
  }
  if(unit.promotionGrowthStart) {
    const start=unit.promotionGrowthStart;
    const gained=internalLevels(Math.max(0,baseLevel-number(start.level,baseLevel)),isHumanRace);
    raceLevels=Math.max(0,number(start.raceLevels))+gained.raceLevels;
    classLevels=Math.max(0,number(start.classLevels))+gained.classLevels;
  }
  if(unit.undeadGrowthStart) {
    const start=unit.undeadGrowthStart;
    const gained=internalLevels(Math.max(0,baseLevel-number(start.level,baseLevel)),isHumanRace);
    raceLevels=Math.max(0,number(start.raceLevels))+gained.raceLevels;
    classLevels=Math.max(0,number(start.classLevels))+gained.classLevels;
  }

  if(unit.fusionGrowth?.levelsByClass) {
    raceLevels=Math.max(0,number(unit.fusionGrowth.levelsByClass[race]??unit.fusionGrowth.levelsByClass[raceRow.名前]));
    classLevels=race===className?0:Math.max(0,number(unit.fusionGrowth.levelsByClass[className]));
  }
  if(unit.summonGrowth?.levelsByClass) {
    raceLevels=Math.max(0,number(unit.summonGrowth.levelsByClass[race]));
    classLevels=race===className?0:Math.max(0,number(unit.summonGrowth.levelsByClass[className]));
  }
  if(unit.reincarnationGrowthStart){
    const start=unit.reincarnationGrowthStart;
    const gained=internalLevels(Math.max(0,baseLevel-number(start.level,baseLevel)),isHumanRace);
    raceLevels=Math.max(0,number(start.raceLevels))+gained.raceLevels;
    classLevels=Math.max(0,number(start.classLevels))+gained.classLevels;
  }

  const statusResult = buildCharacterStatusFromRules({
    raceRow,
    classRow,
    level,
    raceLevels,
    classLevels,
    isHumanRace,
    statusGrowthFields: STATUS_GROWTH_FIELDS,
    statusGrowthDivisor: STATUS_GROWTH_DIVISOR,
    raceLevelBaseOffset: INITIAL_RACE_BONUS_LEVEL,
    defaultSizBase: 100
  });

  const skillLevels = buildUnitSkillLevelsFromRules({
    raceRow,
    classRow,
    raceLevels,
    classLevels,
    raceLevelBaseOffset: INITIAL_RACE_BONUS_LEVEL,
    skillLevelFields: SKILL_LEVEL_FIELDS,
    statusGrowthDivisor: STATUS_GROWTH_DIVISOR
  });
  const resistanceClassRows = [
    raceOnly ? null : classRow,
    ...prerequisiteClasses.map(prior => prior.row),
    strongAnimalClassLevel > 0 ? strongAnimalClassRow : null
  ];
  const resistances = buildUnitResistances(raceRow, resistanceClassRows, { resistanceFields:RESISTANCE_FIELDS });

  for (const prior of prerequisiteClasses) {
    const growth = rowStatusVector(prior.row,{statusGrowthFields:STATUS_GROWTH_FIELDS,statusGrowthDivisor:STATUS_GROWTH_DIVISOR});
    for (const key of STATUS_GROWTH_FIELDS) statusResult.status[key] += growth[key] * prior.levels;
    const skills = buildUnitSkillLevelsFromRules({classRow:prior.row,classLevels:prior.levels,
      skillLevelFields:SKILL_LEVEL_FIELDS,statusGrowthDivisor:STATUS_GROWTH_DIVISOR});
    for (const key of SKILL_LEVEL_FIELDS) skillLevels[key] += skills[key];
  }

  if (strongAnimalClassRow && strongAnimalClassLevel > 0) {
    const growth = rowStatusVector(strongAnimalClassRow, {statusGrowthFields:STATUS_GROWTH_FIELDS,statusGrowthDivisor:STATUS_GROWTH_DIVISOR});
    for (const key of STATUS_GROWTH_FIELDS) statusResult.status[key] += growth[key] * strongAnimalClassLevel;
    const skills = buildUnitSkillLevelsFromRules({classRow:strongAnimalClassRow,classLevels:strongAnimalClassLevel,
      skillLevelFields:SKILL_LEVEL_FIELDS,statusGrowthDivisor:STATUS_GROWTH_DIVISOR});
    for (const key of SKILL_LEVEL_FIELDS) skillLevels[key] += skills[key];
  }

  const classUnlockLevels = classSkillUnlockLevels(unit);
  const acquiredNames = [
    ...prerequisiteClasses.flatMap(prior => collectSkills(prior.row, prior.levels, prerequisiteUnlockLevels(unit,prior.name))),
    ...(unit.golemBuild
      ? collectSkills(raceRow,golemSkillUnlockLevels.filter(required=>required<=level).length)
      : [...collectSkills(raceRow, raceLevels), ...collectSkills(classRow, classLevels, classUnlockLevels)])
  ];
  if (strongAnimalClassRow) acquiredNames.push(...collectSkills(strongAnimalClassRow, strongAnimalClassLevel, classUnlockLevels));
  // Direct fusion rewards are permanent, independent of class skill unlock levels.
  const fusionSkillNames = Array.isArray(unit.fusionGrowth?.acquiredSkillNames)
    ? unit.fusionGrowth.acquiredSkillNames.filter(name => typeof name === 'string' && !isPlaceholder(name)).map(text) : [];
  fusionSkillNames.push(...getV39UnitMonsterSkills(unit));
  acquiredNames.push(...fusionSkillNames);
  const golemAdditions=new Set(unit.golemBuild?.additionalSkillNames||[]);
  acquiredNames.push(...golemAdditions);
  acquiredNames.push(...(unit.reincarnationInheritedSkillNames||[]));
  const namedDefinition=getV39NamedUnitDefinition(unit.namedUnit?.name);
  const testRewards = getV39NamedUnitTestRewards(unit);
  const namedSkillRows = new Map();
  for (const name of namedDefinition?.grantedSkills ?? []) {
    if (skillByName.has(name)) namedSkillRows.set(name, skillByName.get(name));
  }
  for (const name of testRewards?.grantedSkills ?? []) {
    const row = testSkillByName.get(name);
    if (row?.テスト専用 === true && !namedSkillRows.has(name)) namedSkillRows.set(name, row);
  }
  acquiredNames.push(...namedSkillRows.keys());
  const titlePassive = namedUnitPassive(testRewards ? {
    name: unit.namedUnit.name,
    statusBonus: {...testRewards.statusBonus, ...namedDefinition?.statusBonus}
  } : namedDefinition);
  if(titlePassive)acquiredNames.push(titlePassive.名前);

  let secondClassRow = null;
  if ((isHumanRace && level >= 10 || unit.reincarnationSecondClassName===secondClassName) && secondClassName && secondClassName !== className) {
    secondClassRow = classByName.get(secondClassName) || null;
    if (secondClassRow) acquiredNames.push(...collectSkills(secondClassRow, 1, classUnlockLevels));
  }

  const uniqueNames = [...new Set(acquiredNames.filter(Boolean))];
  const techniques = uniqueNames.map(name => {
    if (name === titlePassive?.名前) return techniqueFromRow(name,titlePassive);
    if (namedSkillRows.has(name)) return techniqueFromRow(name,namedSkillRows.get(name));
    const technique = techniqueFromName(name, { allowTest:testMode,golemAddition:golemAdditions.has(name) });
    return !technique.source && fusionSkillNames.includes(name)
      ? {...technique, detail:'スキル一覧に未登録のため、名前のみ保持しています。効果はありません。'} : technique;
  });
  const pilot=unit.boardingPilot?applyV39DerivedCharacterData({...unit.boardingPilot,boardingPilot:null}):null;
  const pilotPassives=getV39PassiveRows(pilot);
  const allPilotActions=pilotPassives.some(row=>row.条件==='搭乗'&&row.効果==='搭乗中全スキル');
  const names=new Set(uniqueNames);
  for(const technique of pilot?.techniques||[]){
    const row=technique.source||technique;
    const name=text(row.名前||technique.name);
    const transferable=row.行動==='P'||row.行動==='A'&&(row.条件==='搭乗'||allPilotActions);
    if(transferable&&!names.has(name)){
      techniques.push(technique);
      names.add(name);
    }
  }
  // Learned unarmed skills also grant the existing basic unarmed attack passive.
  if (!names.has("素手") && techniques.some(technique => text((technique.source || technique).攻撃手段) === "素手")) {
    const unarmed = skillByName.get("素手");
    if (unarmed && text(unarmed.行動).toUpperCase() === "P") {
      techniques.push(techniqueFromRow("素手", unarmed));
      names.add("素手");
    }
  }
  const basePassives=getV39PassiveRows({techniques}).filter(row=>!isV39ConditionalPassive(row)
    ||pilot&&row.条件==='搭乗'&&!row.条件系統&&!row.攻撃手段&&!row.発動);
  const passiveBonuses=collectV39PassiveBonuses(basePassives);
  const rawStatus=statusResult.status||{};
  const fixedSiz=Number(unit.golemBuild?.siz);
  const golemBonuses=unit.golemBuild?.bonuses;
  const {SIZ:passiveSiz,...passiveStatus}=passiveBonuses.status;
  const {SIZ:golemSiz,...golemStatus}=golemBonuses?.status||{};
  const siz=(fixedSiz>0?fixedSiz:number(rawStatus.SIZ))+number(passiveSiz)+number(golemSiz);
  const sized=applyV39SizStatusModifiers({...rawStatus,SIZ:siz},skillLevels);
  const pilotBase=collectV39PassiveBonuses(pilotPassives.filter(row=>!isV39ConditionalPassive(row)));
  // The stored rider already has personal passives in its effective stats.
  const pilotMagic=pilot?{
    魔力:number(pilot.status?.魔力)-number(pilotBase.status.魔力),
    精神:number(pilot.status?.精神)-number(pilotBase.status.精神)
  }:{};
  const baseSkills=pilot?Object.fromEntries(SKILL_LEVEL_FIELDS.map(key=>[
    key,number(pilot.skillLevels?.[key])-number(pilotBase.skillLevels[key])
  ])):sized.skillLevels;
  const status = addV39PassiveValues(
    addV39PassiveValues(applyMilitaryProfileToStatus({...sized.status,...pilotMagic}, unit?.combatProfile),passiveStatus),
    golemStatus
  );
  status.SIZ=resolveV39Siz(status.SIZ);
  const bodyWeaponLevels=deriveV39BodyWeaponLevels([raceRow,classRow,secondClassRow,strongAnimalClassRow,...prerequisiteClasses.map(prior=>prior.row)]);
  for (const [key,value] of Object.entries(addV39PassiveValues(passiveBonuses.bodyWeaponValues,golemBonuses?.bodyWeaponValues||{}))) {
    bodyWeaponLevels[key]=(bodyWeaponLevels[key]||0)+value/V39_BODY_WEAPON_BALANCE.levelDivisor;
  }

  return {
    ok: true,
    race,
    className,
    secondClassName: secondClassRow ? secondClassName : "",
    level,
    isHumanRace,
    raceLevels,
    classLevels,
    prerequisiteClassLevels:Object.fromEntries(prerequisiteClasses.map(prior => [prior.name,prior.levels])),
    growthCaps:facilityGrowth?.caps || null,
    baseLevel,
    strongAnimalClassName:strongAnimalClassRow ? strongAnimalClassName : "",
    strongAnimalClassLevel,
    initialRaceBonusLevel: INITIAL_RACE_BONUS_LEVEL,
    status,
    skillLevels:addV39PassiveValues(addV39PassiveValues(baseSkills,passiveBonuses.skillLevels),golemBonuses?.skillLevels||{}),
    sizModifiers:sized.modifiers,
    resistances:mergeV39Resistances(resistances,passiveBonuses.resistances,golemBonuses?.resistances),
    passiveBaseSkillNames:basePassives.map(row=>row.名前),
    passiveDiagnostics:passiveBonuses.unsupported,
    passiveBonuses,
    acquiredSkillNames: [...names],
    techniques,
    bodyWeaponLevels,
    uiStats: {
      atk: number(status.攻撃),
      def: number(status.防御),
      matk: number(status.魔力),
      mdef: number(status.精神),
      spd: number(status.速度),
      hit: number(status.命中),
      siz: number(status.SIZ, 100)
    },
    maxHp: number(status.HP),
    raceRow,
    classRow,
    secondClassRow
  };
}

export function applyV39DerivedCharacterData(unit = {}) {
  if (unit.generatedWeapon && !getV39GeneratedWeapon(unit)) unit={...unit,generatedWeapon:null};
  const derived = deriveV39CharacterFromRaceClass(unit);
  if (!derived.ok) return { ...unit, derivedCharacter: derived };
  const equipment = (Array.isArray(unit?.equipment) ? unit.equipment : [])
    .map(normalizeV39EquipmentItem)
    .filter(Boolean);
  const effectiveEquipment = getV39EffectiveEquipment({...unit,equipment});
  const equipmentResistances = buildV39EquipmentResistanceBonus(effectiveEquipment);
  const resistances=mergeV39Resistances(derived.resistances,equipmentResistances,unit.golemBuild?.enchantment?.resistanceBonus);
  for(const [key,value] of Object.entries(normalizeV39ReductionFields(unit.resistanceOverrides))){
    resistances[key]=isV39FlatReduction(key)?value:combineV39Resistance(key,resistances[key],value);
  }
  const status = { ...derived.status };
  for (const [key, value] of Object.entries(unit.golemBuild?.enchantment?.statusBonus || {})) {
    if (Object.hasOwn(status,key)) status[key] = number(status[key]) + number(value);
  }
  for (const item of effectiveEquipment) {
    for (const [key, value] of Object.entries(item?.statusBonus || {})) {
      if (Object.prototype.hasOwnProperty.call(status, key)) status[key] = number(status[key]) + number(value);
    }
    for (const [key, value] of Object.entries(item?.enchantBonus || {})) {
      if (Object.prototype.hasOwnProperty.call(status, key)) status[key] = number(status[key]) + number(value);
    }
  }
  // 武器の命中は実際に使用した攻撃に限定。盾は武器枠でも防具扱い。
  status.命中=applyV39EquipmentModifiers(number(status.命中),effectiveEquipment
    .filter(item=>!item.generated&&getV39EquipmentCategory(item.source)!=="武器").map(item=>item.accuracyModifier));
  status.速度=applyV39EquipmentModifiers(number(status.速度),effectiveEquipment.map(item=>item.speedModifier));
  if(unit.splitBody){
    const split=applyV39SplitBody({...unit,status,skillLevels:derived.skillLevels});
    Object.assign(status,split.status);
    derived.skillLevels=split.skillLevels;
  }
  const movement = resolveV39MovementStatFromStatus(status, {
    legCount: number(derived.raceRow?.脚数)+number(derived.passiveBonuses?.legCount)
  });
  status.移動 = movement + number(derived.passiveBonuses?.status?.移動);
  if(unit.testOnly===true)status.移動=Math.max(status.移動,number(unit.testMovementMinimum));
  const skillLevels={...derived.skillLevels};
  for(const item of effectiveEquipment){
    for(const key of SKILL_LEVEL_FIELDS)skillLevels[key]=number(skillLevels[key])+number(item.enchantBonus?.[key]);
  }
  if(unit.testOnly===true){
    skillLevels.飛行=Math.max(number(skillLevels.飛行),number(unit.testFlightMinimum));
    for(const [key,min] of Object.entries(unit.testSkillMinimum||{})){
      skillLevels[key]=Math.max(number(skillLevels[key]),number(min));
    }
  }
  const damaged=applyAbilityDamage({...unit,status,skillLevels});
  Object.assign(status,damaged.status);
  if(unit.summon?.kind==='clone-test'&&number(unit.summon.generatedHp)>0)status.HP=number(unit.summon.generatedHp);
  if(unit.summonGrowth?.hpMultiplier>0)status.HP=Math.max(1,Math.round(number(status.HP)*unit.summonGrowth.hpMultiplier));
  const maxHp=number(status.HP,derived.maxHp),oldMax=Number(unit.maxHp??unit.status?.HP),currentHp=Number(unit.hp??unit.currentHp);
  let hpPatch={};
  if(oldMax>0&&Number.isFinite(currentHp)&&oldMax!==maxHp&&!isV39RevenantDown(unit)){
    const hp=currentHp<=0||unit.state==='死亡'?0:Math.max(0,Math.min(maxHp,Math.round(maxHp*Math.min(1,currentHp/oldMax))));
    hpPatch={hp,currentHp:hp};
  }
  return {
    ...unit,
    ...hpPatch,
    race: derived.race,
    className: derived.className,
    level: derived.level,
    movement:status.移動,
    status,
    squadSupportModifiers:{},
    squadSupportSkillModifiers:{},
    squadSupportResistanceModifiers:{},
    skillLevels: { ...damaged.skillLevels },
    abilityDamageAppliedDeltas:damaged.abilityDamageAppliedDeltas,
    resistances,
    equipment,
    acquiredSkillNames: [...derived.acquiredSkillNames],
    passiveBaseSkillNames:[...derived.passiveBaseSkillNames],
    passiveDiagnostics:[...derived.passiveDiagnostics],
    techniques: derived.techniques.map(row => ({ ...row })),
    bodyWeaponLevels: { ...derived.bodyWeaponLevels },
    derivedCharacter: derived,
    maxHp
  };
}

if(typeof window!=='undefined'){
  window.deriveV39CharacterFromRaceClass = deriveV39CharacterFromRaceClass;
  window.applyV39DerivedCharacterData = applyV39DerivedCharacterData;
}
