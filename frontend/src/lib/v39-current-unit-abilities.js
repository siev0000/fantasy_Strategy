import {undeadCombatEffects} from './v39-undead-effects.js';
import {applyV39RestraintPenalties} from './v39-restraint.js';
import {hasV39ControlStatus} from './v39-control-status.js';
import {applyV39ActiveCombatEffects} from './v39-combat-engine.js';
import {v39UnitTimedEffects} from './v39-timed-modifiers.js';
import {applyV39TerrainModifiers} from './v39-terrain-modifiers.js';
import {applyV39TransformationPassives,applyV39DamageStackBonuses} from './v39-passive-rules.js';
import {resolveV39BodyType,resolveV39UnitBaseBodyType} from './v39-body-types.js';
import {resolveV39Siz} from './v39-siz-status-rules.js';
const n=value=>Number(value)||0;
// Shared by combat and ability displays; never writes the stored base values.
export function resolveV39CurrentUnitAbilities(unit,options={}){
  if(!unit)return unit;
  const api=globalThis.window;
  const state=options.state===undefined?(typeof api?.getV39GameState==='function'?api.getV39GameState({includeWorlds:false}):undefined):options.state;
  const mapData=options.mapData===undefined?api?.__v39FieldRuntime?.mapData:options.mapData;
  const temporaryEffects=options.temporaryEffects!==false;
  const effects=v39UnitTimedEffects(state,unit.id);
  const turn=n(state?.timeline?.turnNumber);
  const currentEffects=temporaryEffects?effects.filter(effect=>!effect.expiresAtTurn||effect.expiresAtTurn>turn):[];
  if(temporaryEffects&&hasV39ControlStatus(unit,'狂乱',turn)){
    const delta=(key,percent)=>Math.round(n(unit.status?.[key])*percent/100);
    currentEffects.push({stackGroup:'狂乱',modifiers:{
      攻撃:delta('攻撃',10),速度:delta('速度',10),命中:-delta('命中',15),物理軽減:10,魔法軽減:10
    }});
  }
  if(temporaryEffects&&hasV39ControlStatus(unit,'恐怖',turn)){
    currentEffects.push({stackGroup:'恐怖',modifiers:{
      命中:-Math.round(n(unit.status?.命中)*.2),精神:-Math.round(n(unit.status?.精神)*.2)
    }});
  }
  if(temporaryEffects)undeadCombatEffects(unit,state,mapData,currentEffects);
  const active=applyV39ActiveCombatEffects(unit,currentEffects);
  active.releaseHit=!!currentEffects.find(effect=>effect.skillName==='限界無視')?.releaseHit;
  const transformation=temporaryEffects?effects.find(effect=>effect?.stackGroup==='transformation'&&Number(effect?.expiresAtTurn)>turn):null;
  active.activeTransformationSystem=transformation?.system||'';
  active.bodyType=resolveV39BodyType(transformation?.bodyType)??resolveV39UnitBaseBodyType(unit);
  active.timedWeaponEnhancements=temporaryEffects?effects.filter(effect=>effect?.skillRow&&(!effect.expiresAtTurn||effect.expiresAtTurn>turn)):[];
  const transformed=temporaryEffects?applyV39DamageStackBonuses(applyV39TransformationPassives(active)):active;
  const penalty=Math.max(0,Math.min(1,n(transformed.starvationPenaltyRate)));
  const current=penalty>0?{...transformed,
    status:Object.fromEntries(Object.entries(transformed.status||{}).map(([key,value])=>[key,key==='HP'?value:Math.floor(n(value)*(1-penalty))])),
    skillLevels:Object.fromEntries(Object.entries(transformed.skillLevels||{}).map(([key,value])=>[key,Math.floor(n(value)*(1-penalty))]))}:transformed;
  const environmental=applyV39TerrainModifiers(current,mapData,state);
  const effective=temporaryEffects?applyV39RestraintPenalties(environmental,state):environmental;
  const siz=effective.status?.SIZ??effective.SIZ;
  return siz==null?effective:{...effective,status:{...effective.status,SIZ:resolveV39Siz(siz)}};
}

export function resolveV39UnitAbilityDisplay(unit,options={}){
  const restored={...unit};
  for(const bucket of ['status','skillLevels']){
    restored[bucket]={...unit?.[bucket]};
    const applied=unit?.abilityDamageAppliedDeltas?.[bucket];
    for(const key of Object.keys(restored[bucket])){
      const loss=applied?n(applied[key]):-(n(unit?.abilityDamage?.[key])+n(unit?.abilityCurses?.[key])+n(unit?.abilityPoison?.[key]));
      restored[bucket][key]=n(restored[bucket][key])-loss;
    }
  }
  const current=resolveV39CurrentUnitAbilities(unit,options),baseline=resolveV39CurrentUnitAbilities(options.compareUnit??restored,{...options,temporaryEffects:false}),deltas={};
  for(const bucket of ['status','skillLevels','resistances']){
    deltas[bucket]={};
    for(const key of new Set([...Object.keys(current?.[bucket]||{}),...Object.keys(baseline?.[bucket]||{})]))deltas[bucket][key]=n(current?.[bucket]?.[key])-n(baseline?.[bucket]?.[key]);
  }
  return {current,baseline,deltas};
}
