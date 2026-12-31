import {attackMethods} from "./v39-attack-methods.js";
import {toFiniteNumber} from './finite-number.js';
import {getV39PassiveRows,resolveV39PassiveStatusCondition} from './v39-passive-rules.js';
import {V39_BLOOD_HP,V39_BLOOD_CAP,v39BloodCount} from './v39-skill-counters.js';
import {getV39UnitFootprintDistance} from './v39-unit-footprint.js';
import {isV39Undead} from './v39-corpse-types.js';
import {isV39VillageHostileToPlayer} from './v39-village-hostility.js';
import {v39UnitTimedEffects} from './v39-timed-modifiers.js';
import {parseV39TurnCount,resolveV39DeadlineTurn} from './v39-turn-timing.js';

const n=value=>Number(value)||0;
const living=unit=>n(unit.hp??unit.currentHp)>0;
const findPassive=(rows,effect)=>rows.find(row=>row.効果===effect||row.名前===effect);
const passive=(unit,effect)=>findPassive(getV39PassiveRows(unit),effect);
const pending=new Set(['凍える指先','壊死の傷痕','腐敗促進','毒性強化','限界突破','神祖の再生力']);
const support=new Set([...pending,'腐臭拡散','破滅解放','破滅の武装']);
const hostile=new Set(['生命力吸収','生命枯渇','死者への誘い','破滅の刻印','呪詛炸裂']);
export const undeadSupport=row=>support.has(row?.効果)?true:hostile.has(row?.効果)?false:undefined;
export const hasV39Curse=unit=>Object.values(unit?.abilityCurses??{}).some(value=>value>0);
export const matchesV39CurseTarget=(row,target)=>row.効果!=='呪詛炸裂'||hasV39Curse(target);
export const activeLimit=(state,id)=>v39UnitTimedEffects(state,id).find(effect=>
  effect.skillName==='限界無視'&&effect.expiresAtTurn>n(state?.timeline?.turnNumber));

export function undeadActionBlock(unit,row,state){
  if(row?.効果==='腐臭拡散'&&!passive(unit,'腐臭'))return '腐臭未習得';
  if(row?.条件==='限界無視'&&!activeLimit(state,unit.id))return '限界無視が必要です';
  return '';
}

export function bloodCost(unit,row){
  if(row?.系統!=='血'||unit.bloodPaymentPriority==='HP')return 0;
  return Math.min(v39BloodCount(unit),Math.floor(Math.max(0,n(row.HP消費))/V39_BLOOD_HP));
}

export function combatHpCost(unit,row){
  const cost=Math.max(0,n(row?.HP消費));
  if(row?.系統==='血')return cost-bloodCost(unit,row)*V39_BLOOD_HP;
  if(row?.行動==="Q")return cost;
  if(row?.名前!=='限界無視'&&row?.系統!=='破滅')return row?.効果時間==='持続'?cost:0;
  const rows=getV39PassiveRows(unit);
  const discount=Math.abs(n(findPassive(rows,'破滅の上限')?.消費HP));
  if(row.名前==='限界無視')return cost+Math.max(0,n(findPassive(rows,'破滅の力')?.HP消費)-discount);
  return Math.max(0,cost-discount);
}

// 支払い後にHPが1以上残ること。実行時も判定に使った消費量をそのまま使う。
export function resolveV39CombatPayment(unit,row,state,hp=toFiniteNumber(unit.hp,unit.currentHp)){
  const requirement=undeadActionBlock(unit,row,state);
  const hpCost=combatHpCost(unit,row);
  return {hpCost,requirement,block:requirement||(hp<=hpCost?'HPが不足しています':'')};
}

const auraFields={死者の指揮官:['防御','精神'],腐臭:['命中','速度'],災厄の腐臭:['防御','精神']};
function opposingSides(state,left,right){
  if(left===right)return false;
  if(state.gachaTeamSupport||left===state.enemies||right===state.enemies)return true;
  const owner=side=>state.players?.find(player=>player.factionState?.units===side);
  const a=owner(left),b=owner(right);
  if(a&&b)return globalThis.window?.canV39AttackFaction?.(a.id,b.id)===true;
  const village=state.neutralVillages?.find(v=>v.defenseUnits===(a?right:left));
  return !!(village&&(a||b)&&isV39VillageHostileToPlayer(village,(a??b).id));
}
const stats=(row,keys)=>Object.fromEntries(keys.filter(key=>n(row[key])).map(key=>[key,n(row[key])]));
export function undeadCombatEffects(unit,state,map,effects,limit=effects.find(effect=>effect.skillName==='限界無視')){
  if(limit){
    for(const row of getV39PassiveRows(unit)){
      if(row.条件==='限界無視')effects.push({stackGroup:'linked',modifiers:stats(row,['攻撃','速度','命中','威圧'])});
    }
    if(limit.breakthrough)effects.push({stackGroup:'linked',modifiers:limit.breakthrough});
  }
  if(!state||!map||!living(unit)||!Number.isFinite(unit.x)||unit.worldId==='gacha-reserve')return;
  const sides=[...(state.players??[]).map(p=>p.factionState?.units??[]),state.enemies??[],
    ...(state.neutralVillages??[]).map(v=>v.defenseUnits??[])];
  const own=sides.find(side=>side.some(member=>member.id===unit.id));
  if(!own)return;
  const seen=new Set();
  // The gacha map's resolveUnitSiz itself reads current abilities. Use the
  // footprint helper's transformation-aware size without re-entering auras.
  const geometry=map.resolveUnitSiz?{resolveUnitFootprint:map.resolveUnitFootprint}:map;
  for(const side of sides)for(const source of side){
    if(source.id===unit.id||!living(source)||(source.worldId||'surface')!==(unit.worldId||'surface')
      ||!Number.isFinite(source.x))continue;
    if(!map.worldWrapEnabled&&!map.resolveUnitFootprint&&
      (Math.abs(source.x-unit.x)>4||Math.abs(source.y-unit.y)>4))continue;
    if(!source.testOnly&&!source.testSkillNames&&!source.techniques?.some(t=>Object.hasOwn(auraFields,(t.source??t).効果)))continue;
    for(const row of getV39PassiveRows(source)){
      const key=row.効果;
      if(!Object.hasOwn(auraFields,key)||seen.has(key))continue;
      if(key==='死者の指揮官'?side!==own||!isV39Undead(unit):!opposingSides(state,side,own))continue;
      const expanded=key==='腐臭'&&v39UnitTimedEffects(state,source.id).some(e=>
        e.skillName==='腐臭拡散'&&e.expiresAtTurn>state.timeline.turnNumber);
      const distance=getV39UnitFootprintDistance(source,unit,geometry,state);
      if(distance<1||distance>(expanded?2:1))continue;
      seen.add(key);
      effects.push({stackGroup:'linked',modifiers:stats(row,auraFields[key])});
    }
  }
}

// Queued skills are consumed by the matching attack, even if every hit misses.
export function nextAttackEffects(unit,row){
  if(['自身','自分','味方'].includes(row.対象))return [];
  const methods=attackMethods(row.攻撃手段);
  const body=row.身体武器||row.無刀元||methods.some(method=>['素手','蹴り','爪','牙'].includes(method)||Object.hasOwn(unit?.bodyWeaponLevels??unit?.derivedCharacter?.bodyWeaponLevels??{},method));
  const keys=[];
  if(methods.includes('素手'))keys.push('凍える指先');
  if(methods.includes('爪'))keys.push('壊死の傷痕');
  if(body)keys.push('腐敗促進');
  if(n(row.毒)>0)keys.push('毒性強化');
  return keys.filter(key=>unit?.skillCounters?.[key]?.ready);
}

export function addCombatEffect(ctx,id,skillName,turns,modifiers={},extra={}){
  const effects=ctx.pendingEffects.get(id)??new Map();
  effects.set(skillName,{skillName,stackGroup:'linked',expiresAtTurn:resolveV39DeadlineTurn(ctx.turn,turns),modifiers,...extra});
  ctx.pendingEffects.set(id,effects);
}

export function doomMultiplier(state,target,row){
  if(row?.系統!=='破滅')return 1;
  const mark=v39UnitTimedEffects(state,target.id).find(effect=>
    effect.skillName==='破滅の刻印'&&effect.expiresAtTurn>state.timeline.turnNumber);
  return 1+n(mark?.damagePercent)/100;
}

export function applyUndeadHit(ctx,actor,row,target){
  const id=String(target.id),duration=parseV39TurnCount(row.効果時間,2);
  const afflict=(key,source,turns)=>addCombatEffect(ctx,id,key,turns,
    source.速度低下?{速度:-n(source.速度低下)}:source.防御低下?{防御:-n(source.防御低下)}:{},
    {healingLoss:n(source.回復量低下),regenLoss:n(source.再生低下)});
  if(row.効果==='生命枯渇')afflict(row.効果,row,duration);
  if(row.効果==='破滅の刻印')addCombatEffect(ctx,id,row.効果,duration,{},{damagePercent:n(row.破滅被ダメージ)});
  if(row.効果==='死者への誘い'){
    const expiresAtTurn=Math.max(n(target.controlStatuses?.恐怖?.expiresAtTurn),resolveV39DeadlineTurn(ctx.turn,duration));
    target={...target,controlStatuses:{...target.controlStatuses,恐怖:{...target.controlStatuses?.恐怖,expiresAtTurn,sourceId:actor.id}}};
  }
  for(const key of row.__nextEffects??[]){
    if(key==='毒性強化')continue;
    const source=actor.skillCounters[key].ready;
    afflict(key,source,parseV39TurnCount(source.効果時間,2));
  }
  return target;
}

export function onHitCurse(actor,row,state){
  if(!activeLimit(state,actor.id))return 0;
  return n(passive(actor,'朽ちる力')?.['呪い/防御']);
}

export function payBloodCost(actor,row,turn){
  const paid=bloodCost(actor,row);
  return paid?{...actor,skillCounters:{...actor.skillCounters,血:{count:v39BloodCount(actor)-paid,lastCombatTurn:turn}}}:actor;
}

export function prepareUndeadAction(ctx,before,actor,row,primaryId,spentHp){
  const id=String(actor.id),unit=ctx.units.get(id);
  if(!unit)return;
  const counters={...unit.skillCounters};
  const payment=payBloodCost(actor,row,ctx.turn);
  const paid=payment!==actor;
  if(paid)counters.血=payment.skillCounters.血;
  const effect=row.効果;
  if(pending.has(effect))counters[effect]={count:1,ready:row,lastCombatTurn:ctx.turn};
  for(const key of row.__nextEffects??[])delete counters[key];
  if(paid||pending.has(effect)||row.__nextEffects?.length||row.名前==='限界無視'){
    if(row.名前==='限界無視'){
      const limit=activeLimit(ctx.state,id),boost=counters.限界突破?.ready;
      if(limit&&boost){
        addCombatEffect(ctx,id,limit.skillName,0,limit.modifiers,{...limit,breakthrough:stats(boost,['速度','命中'])});
        delete counters.限界突破;
      }
    }
    ctx.units.set(id,{...unit,skillCounters:counters});
  }
  if(effect==='腐臭拡散')addCombatEffect(ctx,id,effect,parseV39TurnCount(row.効果時間));
  if(effect==='破滅解放'||row.__releaseHit){
    const limit=activeLimit(before,id);
    if(limit)addCombatEffect(ctx,id,limit.skillName,0,limit.modifiers,{...limit,
      expiresAtTurn:limit.expiresAtTurn+(effect==='破滅解放'?1:0),releaseHit:effect==='破滅解放'});
  }
  if(spentHp>0){
    const reward=passive(actor,'破滅の代償');
    if(reward)addCombatEffect(ctx,id,reward.名前,parseV39TurnCount(reward.効果時間),stats(reward,['攻撃']));
  }
  if(effect==='呪詛炸裂'&&primaryId){
    const target=ctx.units.get(primaryId);
    if(hasV39Curse(target))ctx.units.set(primaryId,{...target,abilityCurses:{}});
  }
}

// Aggregate actual bleeding across all hits and targets before awarding each source once.
export function recordBlood(ctx,actor,absorbed){
  const id=String(actor.id),unit=ctx.units.get(id);
  if(!unit||!living(unit))return;
  const counters={...unit.skillCounters},turn=ctx.turn;
  const passives=getV39PassiveRows(actor);
  const collect=passives.some(p=>p.発動==='出血付与'&&p.対象==='自身'&&p.加算カウンター==='血_1');
  const gain=(collect?1:0)+(absorbed?(passives.some(p=>p.効果==='血の強欲')?2:1):0);
  if(!gain)return;
  counters.血={count:Math.min(V39_BLOOD_CAP,v39BloodCount(unit)+gain),lastCombatTurn:turn};
  let controlStatuses=unit.controlStatuses;
  const frenzy=absorbed&&passive(actor,'血の狂乱');
  if(frenzy&&!(controlStatuses?.狂乱?.expiresAtTurn>turn)&&!resolveV39PassiveStatusCondition(unit,'狂乱')){
    const count=n(counters.吸血成功?.count)+1;
    if(count<3)counters.吸血成功={count,lastCombatTurn:turn};
    else{
      delete counters.吸血成功;
      const turns=parseV39TurnCount(frenzy.効果時間);
      controlStatuses={...controlStatuses,狂乱:{expiresAtTurn:resolveV39DeadlineTurn(turn,turns)}};
      addCombatEffect(ctx,id,frenzy.名前,turns,stats(frenzy,['攻撃','速度','防御']));
    }
  }
  ctx.units.set(id,{...unit,skillCounters:counters,controlStatuses});
}
