import {attackMethods,hasAttackMethod} from "./v39-attack-methods.js";
import config from '../../../config/v39-restraint.json';
import {getV39UnitFootprintDistance} from './v39-unit-footprint.js';
import {resolveV39TransformedUnitSiz} from './v39-transformation.js';

const n=value=>Math.max(0,Number(value)||0);
const living=unit=>unit&&n(unit.hp??unit.currentHp)>0&&unit.state!=='死亡';
const units=state=>[...(state?.players||[]).flatMap(p=>p.factionState?.units||[]),...(state?.enemies||[]),...(state?.neutralVillages||[]).flatMap(v=>v.defenseUnits||[])];
const world=unit=>unit?.worldId||'surface';
export function inspectV39Restraint(unit){
  const cap=Math.max(1,n(unit?.level??unit?.status?.Lv)||1)*config.capPerLevel;
  const value=Math.min(cap,n(unit?.restraint?.value)),ratio=value/cap;
  let stage=0,penalty=0;
  config.stages.forEach((rule,index)=>{if(ratio>=rule.ratio){stage=index+1;penalty=rule.penalty;}});
  return {value,cap,ratio,stage,penalty};
}
export function applyV39RestraintApPenalty(unit,ap){
  const {penalty}=inspectV39Restraint(unit);
  return penalty ? Math.floor(ap*(1-penalty)) : ap;
}
function linked(target,actor,state,map=globalThis.window?.__v39FieldRuntime?.mapData){
  return living(target)&&living(actor)&&target.id!==actor.id&&world(target)===world(actor)&&
    getV39UnitFootprintDistance(target,actor,map,state)===1&&inspectV39Restraint(target).stage>0;
}
export function isV39GrappleMovementBlocked(unit,state,map){
  const id=unit?.restraint?.grapplerId;
  return !!id&&linked(unit,units(state).find(actor=>actor.id===id),state,map);
}
export function v39GrappleTarget(actor,state,map){
  if(!actor?.id||!state)return;
  return units(state).find(target=>target.restraint?.grapplerId===actor.id&&linked(target,actor,state,map));
}
export function v39BiteTarget(actor,row,state,map){
  if(!['牙','ブレス','吐息'].some(part=>hasAttackMethod(row,part))||['自身','自分','味方'].includes(row.対象))return;
  const target=v39GrappleTarget(actor,state,map);
  if(attackMethods(target?.restraint.grappleMethod).includes('牙'))return target;
}
export const requiresV39Grapple=row=>row?.条件==='組み付き中';
// 対象の制限と牙ブレスの必中を分ける。派生攻撃は維持部位を問わない。
export function v39GrappleAttackTarget(actor,row,state,map){
  return requiresV39Grapple(row)?v39GrappleTarget(actor,state,map):v39BiteTarget(actor,row,state,map);
}
export function canV39UseGrappleAttack(actor,row,state,map,targetId){
  if(!requiresV39Grapple(row))return true;
  const held=v39GrappleTarget(actor,state,map);
  return !!held&&(targetId==null||targetId===''||held.id===targetId);
}
function grappleSizeScale(unit,opponent,state){
  const size=unit=>Math.max(1,resolveV39TransformedUnitSiz(unit,state));
  return Math.sqrt(size(unit)/size(opponent));
}
export function v39GrappleUpkeep(actor,target,state){
  const {baseAp,minAp,maxAp}=config.grapple;
  return Math.min(maxAp,Math.max(minAp,Math.round(baseAp*grappleSizeScale(target,actor,state))));
}
export function v39GrappleEscapePower(unit,state,status){
  const actor=units(state).find(candidate=>candidate.id===unit.restraint?.grapplerId);
  if(!actor)return 0;
  const {escapeRate,escapeMinScale,escapeMaxScale}=config.grapple;
  const scale=Math.min(escapeMaxScale,Math.max(escapeMinScale,grappleSizeScale(unit,actor,state)));
  return Math.max(n(status.攻撃),n(status.防御))*escapeRate*scale;
}
export function releaseV39Grapple(unit){
  const hold=unit.restraint;
  if(!hold?.grapplerId)return unit;
  const value=Math.max(0,n(hold.value)-n(hold.grappleValue));
  return {...unit,restraint:value?{value,lastResistanceTurn:hold.lastResistanceTurn}:null};
}
// 同じラウンド内でも手番が替われば、未成立時の命中・速度補正だけを失効させる。
function restraintPhase(state,turn){
  const timeline=state?.timeline;
  return [turn,timeline?.phase,timeline?.activeTurnPlayerId,timeline?.gachaTurnSerial].join(':');
}
export function getV39RestraintPenalty(unit,state,map){
  const info=inspectV39Restraint(unit),hold=unit?.restraint;
  let penalty=info.penalty;
  if(!info.stage&&hold?.pendingPhase&&hold.pendingPhase===restraintPhase(state,state?.timeline?.turnNumber??hold.lastResistanceTurn)){
    penalty=info.ratio/2;
  }
  for(const target of units(state))if(target.restraint?.grapplerId===unit?.id&&linked(target,unit,state,map))penalty=Math.max(penalty,inspectV39Restraint(target).penalty*config.grapplerPenaltyMultiplier);
  return penalty;
}
export function addV39Restraint(unit,amount,turn,grapplerId=null,grappleMethod,state){
  const info=inspectV39Restraint(unit),added=Math.min(info.cap-info.value,n(amount));
  if(!added)return unit;
  const old=unit.restraint||{};
  const restraint={...old,value:info.value+added,lastResistanceTurn:turn};
  const next={...unit,restraint};
  const established=inspectV39Restraint(next).stage>0;
  if(established)delete restraint.pendingPhase;
  if(grapplerId){
    restraint.grappleValue=n(old.grappleValue)+added;
    if(!established){
      restraint.pendingPhase=restraintPhase(state,turn);
    }else{
      Object.assign(restraint,{grapplerId,grappleMethod,
        lastUpkeepTurn:old.grapplerId===grapplerId?old.lastUpkeepTurn:turn});
    }
  }
  return next;
}
export function resolveV39RestraintRecovery(status){
  return Math.max(config.minimumRecovery,Math.max(n(status?.攻撃),n(status?.防御))/config.recoveryDivisor);
}
export function tickV39Restraint(unit,turn,status=unit?.status){
  if(!unit?.restraint||n(unit.restraint.lastResistanceTurn)>=turn)return unit;
  const info=inspectV39Restraint(unit),recovery=resolveV39RestraintRecovery(status);
  const value=Math.max(0,info.value-recovery);
  const {pendingPhase,...hold}=unit.restraint;
  return {...unit,restraint:value?{...hold,value,grappleValue:n(hold.grappleValue)*(value/(info.value||1)),lastResistanceTurn:turn}:null};
}
// Keep non-grapple bindings when a hold breaks; never mutate shared state units.
export function reconcileV39RestraintLinks(before,after,map){
  const list=units(after);
  if(!list.some(unit=>unit.restraint?.grapplerId))return after;
  const previous=new Map(units(before).map(unit=>[unit.id,unit])),current=new Map(list.map(unit=>[unit.id,unit]));
  const clean=unit=>{
    const hold=unit.restraint;if(!hold?.grapplerId)return unit;
    const actor=current.get(hold.grapplerId),old=previous.get(hold.grapplerId);
    if(linked(unit,actor,after,map)&&(!old||(old.x===actor.x&&old.y===actor.y&&world(old)===world(actor))))return unit;
    return releaseV39Grapple(unit);
  };
  after.players=(after.players||[]).map(p=>({...p,factionState:{...p.factionState,units:(p.factionState?.units||[]).map(clean)}}));
  after.enemies=(after.enemies||[]).map(clean);
  after.neutralVillages=(after.neutralVillages||[]).map(v=>({...v,defenseUnits:(v.defenseUnits||[]).map(clean)}));
  return after;
}
export function applyV39RestraintPenalties(unit,state,map){
  if(!unit)return unit;
  const multiplier=1-getV39RestraintPenalty(unit,state,map),previous=Number(unit.restraintAppliedMultiplier)||1;
  if(multiplier===1&&previous===1)return unit;
  return {...unit,restraintAppliedMultiplier:multiplier,status:{...unit.status,
    命中:n(unit.status?.命中)/previous*multiplier,
    速度:n(unit.status?.速度)/previous*multiplier}};
}
