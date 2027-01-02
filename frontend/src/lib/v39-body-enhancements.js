import {attackMethods,matchesAttackMethod} from "./v39-attack-methods.js";
import {resolveV39SkillAttackCount,resolveV39AttackCountSpec} from './v39-attack-count-rules.mjs';
import {DAMAGE_TYPE_FIELDS} from '../constants/unitCommon.js';
import {isV39ExplicitSelfTarget} from './v39-unit-guarding.js';
import {resolveScaleStatValue,resolveSkillBasePower} from './skill-power.js';

const methods=new Set(['素手','牙','爪','角','翼','尾','針','肉体','眼','蹴り','毛皮','装甲','接触']);
const actionStats=['攻撃','命中','Cr率','Cr威力','耐性貫通'];
const stateFields=['拘束','出血','体幹','怯み'];
const bonuses=[...DAMAGE_TYPE_FIELDS,...stateFields];
const keys=[...actionStats,...bonuses,'攻撃回数','射程補正','威力'];
export const isBodyEnhancement=row=>isV39ExplicitSelfTarget(row)&&attackMethods(row.攻撃手段).some(part=>methods.has(part))
  &&!!row.効果時間&&keys.some(key=>row[key]!=null);
export const isMethodStat=(row,key)=>actionStats.includes(key)&&isBodyEnhancement(row);
export const percentChange=value=>typeof value==='string'&&/^[+-]?\d+(?:\.\d+)?%$/.test(value)?Number(value.slice(0,-1)):0;

export function bodyEnhancementEntries(row){
  return isBodyEnhancement(row)?keys.filter(key=>row[key]!=null).map(key=>[key,row[key]]):[];
}

// Only modify attacks using this body part. The stored skill, unit and AP costs stay unchanged.
function matchingRows(unit,action,state){
  if(!attackMethods(action?.攻撃手段).some(part=>methods.has(part))||isV39ExplicitSelfTarget(action)||action.対象==='味方')return [];
  const effects=unit?.timedWeaponEnhancements??state?.players?.find(p=>p.factionState?.combatRuntime?.activeEffectsByUnitId?.[unit?.id])
    ?.factionState.combatRuntime.activeEffectsByUnitId[unit.id]??[];
  const rows=effects.filter(effect=>!effect.expiresAtTurn||!state||effect.expiresAtTurn>state.timeline?.turnNumber)
    .map(effect=>effect.skillRow).filter(row=>isBodyEnhancement(row)&&attackMethods(row.攻撃手段).some(part=>methods.has(part)&&matchesAttackMethod(part,action)));
  return rows.filter(r=>!rows.some(other=>other.重複不可&&other.重複不可===r.名前));

}

export function bodyRangeBonus(unit,action,state){
  return matchingRows(unit,action,state).reduce((sum,row)=>sum+(Number(row.射程補正)||0)+(Number(row[action.攻撃手段+"リーチ"])||0),0);
}

export function enhanceBodyAttack(unit,action,state){
  const rows=matchingRows(unit,action,state);
  if(!rows.length)return {unit,action};
  const status={...unit.status},skill={...action};
  let power=0;
  for(const row of rows){
    if(row.効果==='速度ダメージ')skill.__bodySource=action;
    if(['速度ダメージ','麻痺'].includes(row.効果))skill.効果=[...new Set([skill.効果,row.効果].filter(Boolean))].join('/');
    const scale=1+resolveScaleStatValue(row.追加威力,unit)/500;
    for(const key of actionStats){
      if(row[key]==null)continue;
      status[key]=Math.max(0,(Number(status[key])||0)*(1+percentChange(row[key])/100)+(Number(row[key])||0));
    }
    if(["add","fixed","multiply"].includes(resolveV39AttackCountSpec(row).kind)){
      skill.攻撃回数=resolveV39SkillAttackCount(row,skill.攻撃回数);
    }
    power+=(Number(row.威力)||0)*scale;
    for(const key of bonuses){
      if(row[key]==null)continue;
      const base=Number(skill[key])||0;
      const change=base*percentChange(row[key])/100+(Number(row[key])||0)*scale;
      skill[key]=Math.max(0,base+change);
      if(DAMAGE_TYPE_FIELDS.includes(key)&&key!=='毒'&&action.全威力!=null&&Number.isFinite(Number(action.全威力)))power+=skill[key]-base;
    }
  }
  if(power)skill.全威力=Math.max(0,resolveSkillBasePower({...skill,毒:0})+power);
  return {unit:{...unit,status},action:skill};
}
