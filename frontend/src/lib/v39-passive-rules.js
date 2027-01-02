import {resolveV39DamageStack} from './v39-skill-counters.js';
import {normalizeScoutModifiers} from '../composables/unitCoreUtils.js';
import {collectAttackGrants} from './v39-attack-grants.js';
import {hasAttackMethod,matchesAttackMethod,isV39Shot} from './v39-attack-methods.js';
import {combineV39Resistance,mergeV39Resistances,normalizeV39ReductionKey,normalizeV39ReductionFields} from './v39-reduction-keys.js';
import { COMBAT_STATUS_FIELDS, SKILL_LEVEL_FIELDS, SKILL_FIELD_DEFS, RESISTANCE_FIELDS, DAMAGE_TYPE_FIELDS, SKILL_STATE_KEYS } from "../constants/unitCommon.js";
import { getGameDataRows } from "./game-data-registry.js";
import { resolveV39TerrainNameAt } from "./v39-terrain-location.js";
import {gachaWeatherAt,gachaWeatherCondition} from "./v39-gacha-weather-rules.js";
import {periodCondition,v39PeriodAt} from "./v39-period-zones.js";
import {isV39SquadPassive} from "./v39-squad-passive-context.js";
import {getV39UnitTestSkillRows} from './v39-test-skill-rules.js';

const text=value=>String(value??"").trim();
const numeric=value=>value!==null&&value!==""&&value!==undefined&&Number.isFinite(Number(value));
const powerPercentPattern=/^([+-]?\d+(?:\.\d+)?)[%％]$/u;
const aliases={魔防:"精神",移動速度:"移動",
  ...Object.fromEntries(SKILL_FIELD_DEFS.flatMap(field=>(field.aliases||[]).map(alias=>[alias,field.key])))};
const statusFields=new Set([...COMBAT_STATUS_FIELDS,"移動"]);
const skillFields=new Set(SKILL_LEVEL_FIELDS),resistanceFields=new Set(RESISTANCE_FIELDS);
const bodyFields=new Set(getGameDataRows("装備").filter(row=>["肉体","肉体防具"].includes(row.装備箇所)).map(row=>row.装備名));
const skillNames=new Set(getGameDataRows("スキル一覧").map(row=>row.名前));
const terrainNames=new Set(getGameDataRows("地形").map(row=>text(row.地形)));
const terrainGroups=new Map((getGameDataRows("地形グループ")||[]).map(row=>[text(row.グループ),new Set(row.地形)]));
const isTerrainCondition=condition=>terrainNames.has(condition)||terrainGroups.has(condition);
const matchesTerrainCondition=(condition,currentTerrain)=>terrainNames.has(currentTerrain)
  && (condition===currentTerrain||terrainGroups.get(condition)?.has(currentTerrain)===true);
const actionFields=new Set([...DAMAGE_TYPE_FIELDS,...SKILL_STATE_KEYS.filter(key=>key!=="精神"),
  "体幹","燃焼","ガード","回復","射程","射程補正","攻撃回数","AP消費","HP消費","炸裂","耐性貫通","加速距離","回避低下軽減"]);

const passiveStatusKinds=new Set(['狂乱']);
const hpThreshold=/^HP(\d+(?:\.\d+)?)%以下$/;
// 対象外の条件は null。A は発動時、P は能力の再計算時に判定する。
export function matchesV39HpThreshold(unit,condition){
  const hp=text(condition).match(hpThreshold);
  if(!hp)return null;
  return Number(unit?.hp??unit?.currentHp)<=Number(unit?.maxHp??unit?.status?.HP)*Number(hp[1])/100;
}
function passiveStatuses(row){
  if(!hpThreshold.test(text(row.条件))||row.発動||row.効果時間)return [];
  return text(row.効果).split(/[/／]/).filter(kind=>passiveStatusKinds.has(kind));
}

// Re-evaluate from current HP without changing the independent timed status.
export function resolveV39PassiveStatusCondition(unit,kind){
  if(!passiveStatusKinds.has(kind)||!(Number(unit?.hp??unit?.currentHp)>0))return '';
  for(const row of getV39PassiveRows(unit)){
    if(passiveStatuses(row).includes(kind)&&matchV39PassiveCondition(row,unit).matches)return text(row.条件);
  }
  return '';
}

export function getV39PassiveRows(unit) {
  const rows=new Map();
  for (const technique of unit?.techniques || []) {
    const row=technique.source||technique;
    if (text(row.行動).toUpperCase()==="P") rows.set(text(row.名前||technique.name),row);
  }
  for(const row of getV39UnitTestSkillRows(unit)){
    if(row.行動==='P'&&(row.効果==='不意打ち無効'||row.条件==='検証・不意打ち'))rows.set(text(row.名前),row);
    if(row?.行動==='P'&&(row.条件==='限界無視'||['死者の指揮官','腐臭','災厄の腐臭','破滅の代償','破滅の上限','血の不滅','血の強欲','血の狂乱/狂乱'].includes(row.効果)))rows.set(text(row.名前),row);
    if(text(row?.行動).toUpperCase()==='P'&&(row.効果==='不滅（レヴナント）'||row.段階補正||passiveStatuses(row).length||text(row?.条件)==='変身中'||row.加算カウンター||row.撃破時カウンター||['念動武装','無刀'].includes(row.名前)))rows.set(text(row.名前),row);
  }
  return [...rows.values()];
}

export function isV39ConditionalPassive(row) {
  return !!text(row.発動)||isV39SquadPassive(row)||!!(text(row.条件属性)||text(row.条件)||text(row.条件系統)||text(row.攻撃手段)
    ||text(row.対象)&&text(row.対象)!=='自身');
}

export function matchV39PassiveCondition(row,unit,action,{isCounter=false,mapData,terrainName}={}) {
  if(text(row.発動))return {matches:false};
  if(text(row.対象)&&text(row.対象)!=='自身')return {matches:false,unsupportedCondition:`対象:${row.対象}`};
  if(!matchesAttackMethod(text(row.攻撃手段),action))return {matches:false};
  // 旧データの割合強化は対象の属性を「系統」に持つ。
  const system=text(row.条件系統)||(row.系統&&
    (powerPercentPattern.test(text(row.威力))||powerPercentPattern.test(text(row.全威力)))?text(row.系統):"");
  const condition=text(row.条件);
  const matchesSystem=!system||system===text(action?.系統)||Number(action?.[system])>0
    ||((system==="貫通"||system==="射撃")&&isV39Shot(action));
  if(condition==='搭乗')return {matches:!!unit?.boardingPilot&&matchesSystem};
  if(condition==='変身中')return {matches:!!text(unit?.activeTransformationSystem)&&(!system||system===text(unit.activeTransformationSystem))};
  if (!matchesSystem) return {matches:false};
  if (row.条件属性 && !(Number(action?.[row.条件属性])>0)) return {matches:false};
  if (condition==="杖使用時"||condition==="斧槍使用時"){
    const type=condition.slice(0,-3);
    const item=action?.装備元;
    return {matches:!!item && [item.name,item.source?.装備名,item.source?.武器分類].includes(type)};
  }
  if (!condition) return {matches:true};
  const period=periodCondition(condition);
  if(period)return {matches:(mapData?v39PeriodAt(mapData,unit):unit?.currentPeriod)===period};
  const weather=gachaWeatherCondition(condition);
  if(weather)return {matches:gachaWeatherAt(mapData)===weather};
  if (isTerrainCondition(condition)) {
    const currentTerrain=terrainName ?? resolveV39TerrainNameAt(mapData ?? globalThis.window?.__v39FieldRuntime?.mapData,unit?.x,unit?.y,unit);
    return {matches:matchesTerrainCondition(condition,currentTerrain)};
  }
  if (condition==="ガード時") return {matches:isCounter};
  if (condition===text(action?.名前)||hasAttackMethod(action,condition)) return {matches:true};
  const hp=matchesV39HpThreshold(unit,condition);
  if (hp!==null) return {matches:hp};
  if (skillNames.has(condition)||bodyFields.has(condition)) return {matches:false};
  // 未知の条件は無条件化しない。隣接・不意打ちは専用の状況判定が必要。
  return {matches:false,unsupportedCondition:condition};
}

export function collectV39PassiveBonuses(rows) {
  const result={status:{},skillLevels:{},resistances:{},bodyWeaponValues:{},action:{},legCount:0,power:0,powerPercent:0,unsupported:[]};
  for (const row of rows.filter(row=>!text(row.発動))) for (const [raw,value] of Object.entries(normalizeV39ReductionFields(normalizeScoutModifiers(row)))) {
    if(raw==="威力"||raw==="全威力"){
      const percent=text(value).match(powerPercentPattern);
      if(percent)result.powerPercent+=Number(percent[1]);
      else if(numeric(value))result.power+=Number(value);
      continue;
    }
    const amount=raw==="回避低下軽減"?text(value).replace(/[%％]$/u,""):value;
    if (!numeric(amount)||["Lv"].includes(raw)) continue;
    const key=normalizeV39ReductionKey(aliases[raw]||raw),n=Number(amount);
    if(raw==="脚数"){result.legCount+=n;continue;}
    let bucket;
    if (statusFields.has(key)) bucket=result.status;
    else if (skillFields.has(key)) bucket=result.skillLevels;
    else if (resistanceFields.has(key)) bucket=result.resistances;
    else if (bodyFields.has(key)) bucket=result.bodyWeaponValues;
    else if (actionFields.has(key)) bucket=result.action;
    if(bucket===result.resistances)bucket[key]=combineV39Resistance(key,bucket[key],n);
    else if (bucket) bucket[key]=(bucket[key]||0)+n;
    else result.unsupported.push({skillName:row.名前,field:raw,value:n});
  }
  return result;
}

export function addV39PassiveValues(base,bonus) {
  const result=normalizeV39ReductionFields(base);
  for (const [key,value] of Object.entries(bonus)) if (value) result[key]=(Number(result[key])||0)+value;
  return result;
}

function transformationPassiveRows(unit,system){
  if(!text(system))return [];
  const transformed={...unit,activeTransformationSystem:system};
  return getV39PassiveRows(unit).filter(row=>text(row.条件)==='変身中'&&matchV39PassiveCondition(row,transformed,null).matches);
}

export function resolveV39TransformationPassiveSiz(unit,system){
  return collectV39PassiveBonuses(transformationPassiveRows(unit,system)).status.SIZ||0;
}

export function applyV39DamageStackBonuses(unit, passives){
  if(!unit?.skillCounters)return unit;
  const baked=new Set(unit.passiveContextSkillNames||[]);
  let status=unit.status;
  for(const row of passives??getV39PassiveRows(unit)){
    if(baked.has(row.名前))continue;
    const stage=resolveV39DamageStack(unit,row);
    if(!stage)continue;
    status=addV39PassiveValues(status,stage);
    baked.add(row.名前);
  }
  return status===unit.status?unit:{...unit,status,passiveContextSkillNames:[...baked]};
}

export function applyV39TransformationPassives(unit){
  const rows=transformationPassiveRows(unit,unit?.activeTransformationSystem);
  if(!rows.length)return unit;
  const bonuses=collectV39PassiveBonuses(rows);
  const status={...bonuses.status};
  delete status.SIZ; // The active-effect calculation applies SIZ before its dependent stats.
  return {...unit,status:addV39PassiveValues(unit.status,status),
    skillLevels:addV39PassiveValues(unit.skillLevels,bonuses.skillLevels),
    resistances:mergeV39Resistances(unit.resistances,bonuses.resistances),
    passiveContextSkillNames:[...(unit.passiveContextSkillNames||[]),...rows.map(row=>row.名前)]};
}

export function applyV39TerrainPassiveBonuses(unit, terrainName, mapData) {
  const rows=getV39PassiveRows(unit).filter(row=>(isTerrainCondition(text(row.条件))||gachaWeatherCondition(text(row.条件))||periodCondition(text(row.条件)))
    && !text(row.攻撃手段) && !text(row.条件系統)
    && matchV39PassiveCondition(row,unit,null,{terrainName,mapData}).matches);
  const bonuses=collectV39PassiveBonuses(rows);
  return {...unit,currentPeriod:v39PeriodAt(mapData,unit),status:addV39PassiveValues(unit.status,bonuses.status),
    skillLevels:addV39PassiveValues(unit.skillLevels,bonuses.skillLevels),
    resistances:mergeV39Resistances(unit.resistances,bonuses.resistances),
    passiveContextSkillNames:[...(unit.passiveContextSkillNames||[]),...rows.map(row=>row.名前)]};
}

export function applyV39PassiveActionBonuses(action,bonuses) {
  const result=addV39PassiveValues(action,bonuses.action);
  if(bonuses.powerPercent)result.__passivePowerMultiplier=Math.max(0,1+bonuses.powerPercent/100);
  return result;
}

export function resolveV39PassiveContext(unit,action,options={}) {
  const rows=[],statRows=[],unsupported=[];
  const passives=getV39PassiveRows(unit);
  unit=applyV39DamageStackBonuses(unit,passives);
  const baked=new Set([...(unit?.passiveBaseSkillNames||[]),...(unit?.passiveContextSkillNames||[])]);
  for (const row of passives) {
    // 部隊補正は共通の部隊集計で適用済み。個人の戦闘文脈で二重適用しない。
    if(isV39SquadPassive(row))continue;
    const match=matchV39PassiveCondition(row,unit,action,options);
    if (match.unsupportedCondition) unsupported.push({skillName:row.名前,condition:match.unsupportedCondition});
    if (!match.matches) continue;
    rows.push(row);
    if (!baked.has(row.名前)) statRows.push(row);
  }
  let timedPhysical=0;
  for (const effect of unit?.timedWeaponEnhancements||[]) {
    const row=effect?.skillRow;
    if (!hasAttackMethod(row,'武器') || !(Number(row.物理)>0) || !matchV39PassiveCondition({...row,対象:'自身'},unit,action,options).matches) continue;
    const scaled=Number(row.物理)*(1+(Number(effect.judgeValue)||0)/100);
    timedPhysical+=scaled;
  }
  const stats=collectV39PassiveBonuses(statRows),bonuses=collectV39PassiveBonuses(rows);
  const adjusted={...unit,status:addV39PassiveValues(unit?.status,stats.status),
    skillLevels:addV39PassiveValues(unit?.skillLevels,stats.skillLevels),resistances:mergeV39Resistances(unit?.resistances,stats.resistances)};
  const grants=collectAttackGrants(action,rows,adjusted);
  // Pのダメージ成分はAの判定から分離。状態の負補正は従来どおり残す。
  for(const key of DAMAGE_TYPE_FIELDS)if(key!=="毒")delete bonuses.action[key];
  for(const {key,damage,flat} of grants)if(!damage&&!flat){
    bonuses.action[key]=rows.reduce((sum,row)=>sum+Math.min(0,Number(row[key])||0),0);
  }
  const boostedAction=applyV39PassiveActionBonuses(action,bonuses);
  return {unit:adjusted,
    action:timedPhysical?{...boostedAction,__timedWeaponFlatPower:(Number(boostedAction.__timedWeaponFlatPower)||0)+timedPhysical}:boostedAction,rows,grants,unsupported:[...unsupported,...bonuses.unsupported]};
}

export function inspectV39Passive(row) {
  const bonuses=collectV39PassiveBonuses([row]);
  const scoped=isV39SquadPassive(row),condition=text(row.条件),target=text(row.対象);
  const validCondition=!condition||condition==='部隊統治者'||/^部隊(?:クラス|種族)_.+/.test(condition);
  const match=scoped?(validCondition?{}:{unsupportedCondition:condition}):matchV39PassiveCondition(row,{}, {名前:"",攻撃手段:row.攻撃手段,系統:row.条件系統});
  if(scoped&&target&&!['自身','他部隊員','部隊全員'].includes(target))bonuses.unsupported.push({field:`対象:${target}`});
  return [...bonuses.unsupported.map(entry=>entry.field),...(match.unsupportedCondition?[`条件:${match.unsupportedCondition}`]:[])];
}
