import {escapeHtml} from "../../lib/escape-html.js";
import {DAMAGE_TYPE_FIELDS} from "../../constants/unitCommon.js";
import {bodyEnhancementEntries,isBodyEnhancement,percentChange} from "../../lib/v39-body-enhancements.js";
import {isV39SupportSkill,isV39TimedWeaponEnhancement,isV39ElementalWeaponBuff,elementalWeaponGrants,resolveSkillTimedModifiers} from "../../lib/v39-combat-engine.js";
import {collectV39PassiveBonuses} from "../../lib/v39-passive-rules.js";
import {scaleV39SquadSupport,isV39SquadAction} from "../../lib/v39-squad-passive-context.js";
import {resolveScaleStatValue,resolveSkillAllPowerMultiplier} from "../../lib/skill-power.js";
import {resolveV39AttackCountSpec} from "../../lib/v39-attack-count-rules.mjs";

const round=n=>Math.round(n*100)/100;
const costs=new Set(["AP消費","HP消費","加速距離"]);
export function skillModifiers(row,unit,{actionOnly=false}={}){
  const passive=row.行動==="P";
  const body=isBodyEnhancement(row),weapon=isV39TimedWeaponEnhancement(row);
  const squad=isV39SquadAction(row);
  const effects=new Map();
  function add(key,amount,percent=false,mode="add"){
    const n=round(Number(amount));
    if(!n||!Number.isFinite(n))return;
    const label=key==="威力"&&row.攻撃手段?row.攻撃手段+"威力":key;
    const value=(mode==="multiply"?"×":mode==="fixed"?"＝":n>0?"+":"")+n+(percent?"%":"");
    const negative=mode==="multiply"?n<1:costs.has(key)?n>0:n<0;
    effects.set(label+(percent?"%":""),{label,value,negative});
  }
  const scaled=scaleV39SquadSupport(row,unit);
  if(passive){
    const bonus=collectV39PassiveBonuses([scaled]);
    add("威力",bonus.power);
    add("威力",bonus.powerPercent,true);
    if(!actionOnly)add("脚数",bonus.legCount);
    const groups=actionOnly?[bonus.action]:[bonus.status,bonus.skillLevels,bonus.resistances,bonus.action,bonus.bodyWeaponValues];
    for(const group of groups){
      for(const [key,n] of Object.entries(group))add(key,n,key==="回避低下軽減");
    }
  }else if(body||weapon||squad||row.効果時間&&isV39SupportSkill(row,unit)){
    const scale=1+resolveScaleStatValue(row.追加威力,unit)/500;
    const hits=resolveV39AttackCountSpec(row);
    if(body){
      for(const [key,value] of bodyEnhancementEntries(row)){
        if(key==="攻撃回数")continue;
        const pct=percentChange(value);
        const factor=["攻撃","命中","Cr率","Cr威力","耐性貫通","射程補正"].includes(key)?1:scale;
        if(pct&&key!=="威力"&&key!=="射程補正")add(key,pct,true);
        else add(key,Number(value)*factor);
      }
    }
    if(isV39ElementalWeaponBuff(row)){
      for(const {key,value} of elementalWeaponGrants(row,unit))add(key,value);
    }else if(weapon&&squad){
      for(const key of [...DAMAGE_TYPE_FIELDS,"威力"])add(key,scaled[key]);
    }else if(weapon){
      add("物理",Number(row.物理)*(1+resolveScaleStatValue(row.判定 || "HP",unit)/100));
      if(["add","fixed","multiply"].includes(hits.kind)){
        add("威力",Number(row.威力)*scale);
        const multiplier=resolveSkillAllPowerMultiplier(row);
        if(multiplier!==null)add("全威力",(multiplier-1)*100,true);
      }
    }
    if((body||weapon)&&["add","fixed","multiply"].includes(hits.kind))add("攻撃回数",hits.value,false,hits.kind);
    for(const [key,n] of Object.entries(resolveSkillTimedModifiers(row,unit))){
      const pct=percentChange(scaled[key]);
      add(key,n);
      if(pct&&effects.has(key))effects.get(key).value+=` (${pct>0?"+":""}${pct}%)`;
    }
  }
  return [...effects.values()];
}

export function renderSkillModifiers(effects,row,ct){
  if(!effects.length&&!row.効果時間&&!row.CT)return "";
  const duration=String(row.効果時間||"").replace(/^(\d+)t$/i,"$1T");
  const timing=[duration&&(duration==="持続"?duration:"持続 "+duration),row.CT&&ct?"CT "+ct+"T":""].filter(Boolean);
  return `<span class="technique-effects">${effects.map(({label,value,negative})=>
    `<span class="${negative?"skill-down":"skill-up"}">${escapeHtml(label)} ${escapeHtml(value)}</span>`).join("")}
    ${timing.map(label=>`<span>${escapeHtml(label)}</span>`).join("")}</span>`;
}
