import {getHexDistance} from './hex-grid.js';
import {v39UnitTimedEffects,isV39EffectActive} from './v39-timed-modifiers.js';

const turn=s=>Number(s?.timeline?.turnNumber)||0;
const world=u=>u.worldId||'surface';
export const hasClassEffect=(row,key)=>String(row?.効果||'').split('/').includes(key);
export const classPassive=(unit,name)=>(unit?.techniques||[]).map(t=>t.source||t).find(r=>r.行動==='P'&&r.名前===name);
export const isClassField=row=>['守護領域','悪臭','転移禁止領域'].some(k=>hasClassEffect(row,k));
export const currentClassEffects=(state,u)=>v39UnitTimedEffects(state,u.id).filter(e=>isV39EffectActive(e,turn(state)));
export const shadowActive=(state,u)=>currentClassEffects(state,u).some(e=>e.stackGroup==='transformation'&&e.form==='影');
export const spatialActive=(state,u)=>u?.spatialConnection||currentClassEffects(state,u).some(e=>e.skillName==='空間接続');
export function createClassField(row,unit,expiresAtTurn,modifiers,sequence){
  const fixed=hasClassEffect(row,'転移禁止領域');
  return {skillName:row.名前,skillRow:row,stackGroup:fixed?'seal':row.効果==='悪臭'?'odor':'guardian',
    field:{radius:Number(row.炸裂)/10,origin:fixed?{x:unit.x,y:unit.y,worldId:world(unit)}:null,
      modifiers,token:[unit.id,row.名前,expiresAtTurn,sequence].join(':')},expiresAtTurn,modifiers:{}};
}

// Resolve against live positions so entering, leaving and recasting require no recipient cleanup.
export function classFields(state,unit,position=unit){
  const result=new Map();
  if(!unit)return result;
  for(const player of state?.players||[]){
    const faction=player.factionState,byId=faction?.combatRuntime?.activeEffectsByUnitId;
    if(!byId)continue;
    const ally=faction.units?.some(u=>u.id===unit.id);
    for(const [id,effects] of Object.entries(byId))for(const e of effects||[]){
      if(!e.field||!isV39EffectActive(e,turn(state)))continue;
      const caster=faction.units?.find(u=>String(u.id)===id);
      const center=e.field.origin||caster;
      if(!center||(!e.field.origin&&!(Number(caster.hp??caster.currentHp)>0))
        ||world(center)!==world(unit)||getHexDistance(center,position)>e.field.radius)continue;
      const key=!ally&&e.stackGroup==='guardian'?'enemy:'+e.skillName:e.skillName;
      if(e.stackGroup==='guardian'&&!ally&&!hasClassEffect(e.skillRow,'敵転移禁止'))continue;
      if(e.stackGroup==='odor'&&ally)continue;
      const current=result.get(key);
      const modifiers=ally===(e.stackGroup==='guardian')?e.field.modifiers:{};
      if(!current)result.set(key,{...e,ally,modifiers:{...modifiers},tokens:[e.field.token]});
      else{
        current.tokens.push(e.field.token);
        for(const [k,v] of Object.entries(modifiers))if(Math.abs(v)>Math.abs(current.modifiers[k]||0))current.modifiers[k]=v;
      }
    }
  }
  return result;
}

export function classModifiers(state,u,effects){
  const extra=[];
  const add=row=>{
    if(row)extra.push({stackGroup:'linked',modifiers:Object.fromEntries(Object.entries(row)
      .filter(([k])=>['魔力','索敵','看破','物理軽減','拘束耐性','体幹耐性','速度','隠密','攻撃','精神'].includes(k)))});
  };
  for(const e of classFields(state,u).values())extra.push({stackGroup:'linked',modifiers:e.modifiers});
  if(effects.some(e=>e.skillName==='天界の領域'))add(classPassive(u,'天の支配者'));
  if(effects.some(e=>e.form==='影')){
    add(classPassive(u,'影潜み（シャドウ）'));
    add(classPassive(u,'影の肉体'));
  }
  if(u.soulKills&&classPassive(u,'飽くなき食欲')){
    const v=5*Math.min(5,u.soulKills);
    add({攻撃:v,魔力:v,精神:v});
  }
  return extra;
}

export function teleportBlocked(state,u,to){
  if(u.spaceLockUntil>turn(state))return true;
  return [u,to].some(p=>p&&[...classFields(state,u,p).values()].some(e=>
    e.stackGroup==='seal'||(!e.ally&&hasClassEffect(e.skillRow,'敵転移禁止'))));
}
export function reducedMovement(state,u){
  return u?.spaceLockUntil>turn(state)||[...classFields(state,u).values()].some(e=>e.stackGroup==='seal'&&!e.ally);
}

export function surviveClassHit(state,u,row,remaining){
  if(remaining>0||!(Number(u.hp??u.currentHp)>0))return {};
  const field=classFields(state,u).get('天上の場');
  if(field?.ally&&!field.tokens.some(t=>u.guardianUses?.includes(t)))return {hp:1,guardianUses:[...(u.guardianUses||[]),...field.tokens]};
  if(hasClassEffect(row,'蘇生無効2'))return {revivalBlockedUntil:turn(state)+2};
  if(!u.transcendenceSpent&&!(u.revivalBlockedUntil>turn(state))&&currentClassEffects(state,u).some(e=>hasClassEffect(e.skillRow,'存在超越'))){
    return {hp:Math.max(1,Math.round(Number(u.maxHp??u.status?.HP)/2)),transcendenceSpent:true};
  }
  return {};
}

export function rewardSoulKills(u,count){
  if(!count||!(Number(u.hp??u.currentHp)>0))return u;
  if(classPassive(u,'飽くなき食欲'))u={...u,soulKills:Math.min(5,(u.soulKills||0)+count)};
  if(classPassive(u,'魂の滋養')){
    const max=Number(u.maxHp??u.status?.HP);
    const hp=Math.min(max,Number(u.hp??u.currentHp)+count*Math.round(max/10));
    u={...u,hp,currentHp:hp};
  }
  return u;
}
