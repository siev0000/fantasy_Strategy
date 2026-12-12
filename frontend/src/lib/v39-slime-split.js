import {V39_SIZ_STATUS_BALANCE} from './v39-gameplay-balance.js';
import {applyV39SizChangeToDerived} from './v39-siz-status-rules.js';

const limits=new Map([['分裂',1],['多重分裂',2],['大量分裂',4],['独立分裂',1],['群体生成',2]]);
const hpOf=unit=>Math.floor(unit.hp??unit.currentHp);
const sizeOf=unit=>Math.floor(unit.status?.SIZ??unit.SIZ);
const minimum=V39_SIZ_STATUS_BALANCE.minimumSiz;
export const isV39SlimeSplit=row=>limits.has(row?.効果);
export const isV39SlimeFusion=row=>['融合','遠隔融合'].includes(row?.効果);
export const slimeFusionRange=row=>row.効果==='遠隔融合'?3:1;
export const V39_FORCED_SPLIT_DAMAGE_RATE=0.2;
export const V39_FORCED_SPLIT_EFFECT='分裂_被ダメージ_切断';

export function canV39Reabsorb(unit,target){
  const body=target?.splitBody;
  return Boolean(body?.generated&&!body.independent&&body.rootId===(unit.splitBody?.rootId??unit.id)
    &&unit.id!==target.id&&hpOf(target)>0&&target.state!=='死亡');
}

export function reabsorbV39SplitBody(unit,target){
  if(!canV39Reabsorb(unit,target))return null;
  const absorbed=target.splitBody;
  const hp=hpOf(unit)+hpOf(target);
  const siz=sizeOf(unit)+absorbed.siz;
  const maxHp=unit.maxHp+absorbed.maxHp;
  const splitBody={...unit.splitBody,siz,maxHp,divided:true};
  if(splitBody.recovery)splitBody.recovery={...splitBody.recovery,target:siz+splitBody.recovery.siz};
  return applyV39SplitBody({...unit,splitBody,hp,currentHp:hp,
    expRewardedHpDamage:(unit.expRewardedHpDamage||0)+(target.expRewardedHpDamage||0)});
}

export function splitCountLimit(unit,row){
  return Math.max(0,Math.min(limits.get(row?.効果)??0,hpOf(unit)-1,Math.floor(sizeOf(unit)/minimum)-1));
}

// Keep remainders on the original. At the minimum size boundary an odd
// HP total can still split evenly (151 -> 76 + 75).
export function planV39SlimeSplit(unit,row,shares){
  const hp=hpOf(unit),maxHp=Math.floor(unit.maxHp??unit.status?.HP),siz=sizeOf(unit);
  if(!isV39SlimeSplit(row)||![hp,maxHp,siz].every(Number.isSafeInteger)||maxHp<hp||
    !Array.isArray(shares)||!shares.length||shares.length>splitCountLimit(unit,row)||
    !shares.every(n=>Number.isSafeInteger(n)&&n>0&&n<hp))return null;
  const remaining=hp-shares.reduce((a,b)=>a+b,0);
  if(remaining<1)return null;
  const independent=['独立分裂','群体生成'].includes(row.効果);
  const values=[remaining,...shares];
  const even=Math.max(...values)-Math.min(...values)<=1;
  const parts=shares.map(value=>({hp:value,maxHp:Math.floor(maxHp*value/hp),
    siz:Math.floor(siz*value/hp)}));
  if(even&&(parts.some(p=>p.siz<minimum)||siz-parts.reduce((a,p)=>a+p.siz,0)<minimum)){
    for(const part of parts)part.siz=Math.floor(siz/values.length);
  }
  const main={hp:remaining,maxHp:independent?maxHp:maxHp-parts.reduce((a,p)=>a+p.maxHp,0),
    siz:siz-parts.reduce((a,p)=>a+p.siz,0)};
  if(main.maxHp<remaining||[main,...parts].some(p=>p.siz<minimum))return null;
  return {main,parts,independent};
}

export function applyV39SplitBody(unit){
  const body=unit.splitBody;
  if(!body)return unit;
  const {status,skillLevels}=applyV39SizChangeToDerived(unit.status,unit.skillLevels,unit.status.SIZ,body.siz);
  return {...unit,status:{...status,HP:body.maxHp},maxHp:body.maxHp,skillLevels};
}

// Track actual healing, not current HP relative to the split. Later damage
// must not shrink the caster or allow ordinary healing to create extra mass.
export function recoverV39SplitSize(unit,previous){
  const body=unit.splitBody;
  if(!body?.recovery||!previous)return unit;
  const restored=hpOf(unit)-hpOf(previous);
  if(!(restored>0))return unit;
  const {hp,siz,target}=body.recovery;
  const left=Math.max(0,hp-restored);
  const next={...body,siz:target-Math.round(siz*left/hp),recovery:null};
  if(left)next.recovery={hp:left,siz:target-next.siz,target};
  const recovered=applyV39SplitBody({...unit,splitBody:next});
  if(!left&&!body.generated&&!body.divided)delete recovered.splitBody;
  return recovered;
}

export function createV39SplitBodies(unit,plan,ids,turn){
  const {main,parts,independent}=plan;
  const previous=unit.splitBody;
  const rootId=previous?.rootId??unit.id;
  // Splitting must not multiply the XP available to an attacker.
  const bodyTotal=unit.maxHp??unit.status.HP;
  const rewardHp=previous?.rewardHp??bodyTotal;
  const body={...previous,rootId,siz:main.siz,maxHp:main.maxHp,rewardHp};
  if(independent){
    const target=previous?.recovery?.target??sizeOf(unit);
    body.recovery={hp:(previous?.recovery?.hp??0)+hpOf(unit)-main.hp,siz:target-main.siz,target};
  }else if(previous?.recovery){
    body.recovery={...previous.recovery,target:main.siz+previous.recovery.siz};
  }
  if(!independent)body.divided=true;
  const parent=applyV39SplitBody({...unit,splitBody:body,hp:main.hp,currentHp:main.hp});
  // Copy character identity and learned skills only, never possessions or action resources.
  const inherited={};
  for(const key of ['race','className','secondClassName','raceOnly','unitType','isMob','isNamed','level',
    'prerequisiteClassLevels','classGrowthStart','fusionGrowth','fusionAppearanceClass','combatProfile',
    'reincarnationInheritedSkillNames','reincarnationSecondClassName','strongAnimalClassName','strongAnimalClassLevel',
    'testOnly','testSkillNames','baseBodyType','maxAp','status','skillLevels','techniques','acquiredSkillNames',
    'bodyWeaponLevels','resistances','movement','passiveBaseSkillNames','worldId']){
    if(unit[key]!==undefined)inherited[key]=unit[key];
  }
  if(inherited.fusionGrowth)inherited.fusionGrowth={...inherited.fusionGrowth,baseExp:0,classExp:{}};
  const children=parts.map(({hp,maxHp,siz},index)=>{
    const id=ids[index];
    const rewarded=independent?0:Math.floor((unit.expRewardedHpDamage||0)*maxHp/bodyTotal);
    if(rewarded)parent.expRewardedHpDamage-=rewarded;
    return applyV39SplitBody({...structuredClone(inherited),id,name:unit.name+'・分裂体'+(index+1),
      splitBody:{rootId:independent?id:rootId,independent,generated:true,siz,maxHp,createdTurn:turn,rewardHp:independent?0:rewardHp},
      expRewardedHpDamage:rewarded,
      hp,currentHp:hp,maxHp,ap:0,currentAp:0,actionPoint:0,equipment:[],squadId:'solo',state:'生存'});
  });
  return {parent,children};
}

// Only survivors of the original lineage rejoin. Independent offspring and
// their descendants never enter the player's permanent roster.
export function settleV39BattleSplits(units,originals){
  if(!units.some(unit=>unit.splitBody))return units;
  const pooled=new Map();
  for(const unit of units){
    if(unit.state==='死亡'||!(hpOf(unit)>0))continue;
    const id=unit.splitBody?.rootId??unit.id;
    pooled.set(id,(pooled.get(id)||0)+hpOf(unit));
  }
  return units.filter(unit=>!unit.splitBody?.generated).map(unit=>{
    if(!unit.splitBody)return unit;
    const original=originals.find(member=>member.id===unit.id);
    const {splitBody,...base}=unit;
    const maxHp=original?.maxHp??unit.maxHp;
    const hp=Math.min(maxHp,pooled.get(unit.id)||0);
    return {...base,maxHp,hp,currentHp:hp,state:hp?'生存':'死亡',
      status:{...base.status,HP:maxHp,SIZ:original?.status?.SIZ??base.status.SIZ}};
  });
}
