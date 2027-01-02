import {resolveV39StatusResistance} from './v39-status-resistance.js';
import {classFields} from './v39-class-effects.js';
import {attackMethods,V39_ATTACK_METHOD_GROUPS} from "./v39-attack-methods.js";
import {addCombatEffect,applyUndeadHit,prepareUndeadAction,onHitCurse,undeadSupport,recordBlood} from './v39-undead-effects.js';
import {v39ConsumedGuardPatch,v39DefenseDamagePatch} from './v39-defense-rules.js';
import {V39_FORCED_MOVEMENT_DEFAULTS} from './v39-forced-movement.js';
import {applyV39SkillForcedMovement} from './v39-skill-forced-movement.js';
import {attachV39HitStatusPopups} from './v39-combat-popup-rules.js';
import {gainV39DamageStack} from './v39-skill-counters.js';
import {expandV39SkillHitEntries,aggregateV39CounterEvents,v39DamageByTarget} from './v39-hit-trigger-rules.js';
import {V39_CONTROL_STATUS_FIELDS,V39_ELEMENTAL_CONTROL_RESISTANCES,resolveV39ControlStatusPower,addV39ControlStatus,advanceV39ControlStatuses,thawV39Unit,getV39ActionBlock,applyV39ApDamage as applyApDamage} from './v39-control-status.js';
import {V39_NUMERIC_STATUSES,resolveV39NumericStatusPower,addV39NumericStatus,recoverV39NumericStatus,readV39NumericStatus,resolveV39MaxAp,clearV39WeakerStatuses} from './v39-control-status.js';
import {addV39Restraint,tickV39Restraint,inspectV39Restraint,reconcileV39RestraintLinks,v39GrappleUpkeep,releaseV39Grapple} from './v39-restraint.js';
import restraintConfig from '../../../config/v39-restraint.json';
import {resolveV39BodyWeaponAttackRows} from './v39-body-weapon-rules.js';
import {resolveV39CurrentUnitAbilities} from './v39-current-unit-abilities.js';
import {isV39RevenantDown,v39RevenantDownPatch,regenerateV39Revenant} from './v39-revenant.js';
import {addV39PeriodicStatus,tickV39PeriodicStatus,recoverV39PeriodicPoison,resolveV39PeriodicDamage} from './v39-periodic-status.js';
import {createV39GuardLink} from './v39-unit-guarding.js';
import {v39UnitTimedEffects} from './v39-timed-modifiers.js';
import {parseV39TurnCount,resolveV39DeadlineTurn} from './v39-turn-timing.js';
import {abilityDamageTarget,addAbilityDamage,addPreparationLoss,recoverAbilityDamage,reduceV39BlockedHealing} from './v39-ability-damage.js';
import {DAMAGE_TYPE_FIELDS} from '../constants/unitCommon.js';
import {getV39UnitTestTechniques} from './v39-test-skill-rules.js';
import config from '../../../config/v39-skill-triggers.json';
import { addV39Bleeding, reduceV39Bleeding, tickV39Bleeding } from './v39-bleeding.js';
import { applyV39PassiveCombatSkills, computeAttackDamage, isV39Riddle, resolveV39HarmfulEffectPower, resolveV39StateInfliction, resolveV39StaggerDamage, resolvesV39Knockdown, resolveAttackPower, resolveAttackRange, resolveSkillHealing, isV39FireSkill, isV39SupportSkill } from './v39-combat-engine.js';
import { resolveSkillBasePower, resolveSkillBurnPower } from './skill-power.js';
import {getV39UnitFootprintDistance,getV39AttackFootprint,v39MapHexDistance} from './v39-unit-footprint.js';
import {isV39FenceMelee,isV39MovementDebuff,isV39WeaponAttackMethod} from './v39-combat-engine.js';
import {traceV39AttackRay} from './v39-combat-ray.js';
import { resolveV39CorpseLifetimeTurns } from './v39-corpse-lifetime.js';
import {isV39CastAttackLocked} from './v39-casting-rules.js';

const text=value=>String(value??'').trim();
const hp=unit=>Math.max(0,Number(unit?.hp??unit?.currentHp)||0);
const alive=unit=>unit && hp(unit)>0 && unit.state!=='死亡';
export function resolveV39DrainRate(row){
  const token=text(row?.効果).split(/[\s/／,:：|]+/).find(value=>value==='ドレイン'||/^ドレイン_\d+(?:\.\d+)?$/.test(value));
  return token==='ドレイン'?1:token?Number(token.slice('ドレイン_'.length))/100:0;
}
export const V39_SKILL_TRIGGER_EVENTS=config.events;
export const V39_SKILL_TRIGGER_TARGETS=config.targets;
export function resolveV39SkillTriggerTarget(target,event){
  const key=text(target);
  if(!config.targets.includes(key))return null;
  if(key==='自身')return text(event.ownerId)||null;
  if(key==='発動元')return text(event.sourceId)||null;
  if(key==='攻撃者')return event.cause==='攻撃'?(text(event.attackerId)||null):null;
  return null;
}
export function getV39TriggeredSkills(unit){
  return [...new Map([...(unit?.techniques||[]),...getV39UnitTestTechniques(unit)].map(item=>{const row=item.source||item;return [text(row.名前),row];})).values()].filter(row=>text(row.行動).toUpperCase()==='P' && text(row.発動));
}

// Convert event references into ordinary damage fields before the shared calculation.
function counterEffect(row){
  return text(row.効果).split(/[\s/／,:：|]+/).find(effect=>effect==='反撃'||effect.startsWith('反撃_'));
}
export function resolveV39TriggeredAttack(row,event){
  const effect=counterEffect(row);
  if(!effect)return null;
  if(effect==='反撃')return {...row,行動:'A',発動:'',条件:'',AP消費:0};
  const parts=effect.split('_');
  if(parts.length!==3||parts[0]!=='反撃'||!DAMAGE_TYPE_FIELDS.includes(parts[2]))return null;
  const references={出血値:['出血付与','被出血付与'],被ダメージ:['被ダメージ'],今回回復量:['回復付与','被回復']};
  if(!references[parts[1]]?.includes(event.name))return null;
  const amount=Math.max(0,Number(event.amount)||0)*config.reaction.referenceMultiplier;
  if(!amount)return null;
  const action={...row,行動:'A',発動:'',条件:'',効果:text(row.効果).replace(effect,'反撃'),AP消費:0};
  delete action.全威力;
  for(const key of DAMAGE_TYPE_FIELDS)delete action[key];
  action[parts[2]]=amount;
  return action;
}

export function formatV39SkillTriggerLog(log){
  if(log.kind==='riddle-solved')return log.status+'：'+log.popupLabel;
  if(log.kind==='status-resisted')return log.status+'：0（耐性軽減）';
  if(log.kind==='grapple-upkeep')return log.cost?'組み付き維持：AP -'+log.cost:'組み付き解除：AP不足';
  if(log.kind==='passive-stack')return log.skill+'：'+log.count+'/'+log.limit;
  if(log.status==='狂乱')return '狂乱：'+log.amount+'T';
  if(log.kind==='elemental-status')return log.status+(log.amount>0?'：AP -'+log.amount:'：付与');
  if(log.kind==='movement')return log.skill+'：'+log.distance+'マス移動';
  if(log.kind==='collision')return log.skill+'：衝突 '+log.damage+'ダメージ';
  if(log.kind==='dispel')return '強化解除：−'+log.amount+'T';
  if(log.kind==='stagger')return '怯み：AP -'+log.amount;
  if(log.kind==='periodic-damage'||log.kind==='bleeding-damage'){
    const entries=(log.entries||[]).map(entry=>({...entry,damage:Math.round(entry.damage)}));
    const approximate=entries.reduce((sum,entry)=>sum+entry.damage,0)!==log.damage;
    const breakdown=entries.length>1||entries.length===1&&approximate
      ? `（${approximate?'内訳の目安 ':''}${entries.map(entry=>entry.kind+entry.damage).join('＋')}）`:'';
    return `${log.status||'出血'}：${log.damage}ダメージ${breakdown}`;
  }
  if(log.kind==='periodic-state')return log.status+'：+'+Math.round(log.amount);
  if(log.kind==='ability-damage')return (log.ability==='回復阻害'?'回復量':(log.poison?'毒':log.curse?'呪い':'能力ダメージ')+'：'+log.ability)+' -'+log.amount+(log.turns?'（'+log.turns+'T）':'');
  if(log.kind==='bleeding')return '出血：+'+log.amount;
  if(log.damage!==undefined)return log.skill+'：反撃威力'+log.power+' / '+log.damage+'ダメージ（'+log.event+'）';
  return log.skill+'：'+log.event+' / 回復'+(log.healing??0);
}

function context(state,map){
  const units=new Map(),turn=Number(state.timeline?.turnNumber)||1;
  const dispelTurns=new Map(),pendingEffects=new Map();
  for(const player of state.players||[])for(const unit of player.factionState?.units||[])units.set(text(unit.id),unit);
  for(const unit of state.enemies||[])units.set(text(unit.id),unit);
  for(const village of state.neutralVillages||[])for(const unit of village.defenseUnits||[])units.set(text(unit.id),unit);
  const logs=[];
  const setHp=(unit,value,cause)=>{
    const down=v39RevenantDownPatch(unit,value);
    if(down)return {...unit,...down};
    const next=Math.min(Number(unit.maxHp??unit.status?.HP)||hp(unit),Math.max(0,value));
    return {...unit,hp:next,currentHp:next,...(next<=0 && hp(unit)>0?{state:'死亡',regenerationRemainder:0,deathTurn:turn,
      deathPosition:{x:unit.x,y:unit.y},deathCause:cause,corpseRemainTurns:resolveV39CorpseLifetimeTurns(unit)}:{})};
  };
  const shortenEffects=byUnit=>Object.fromEntries(Object.entries(byUnit).map(([id,effects])=>[id,
    dispelTurns.has(id)?effects.map(effect=>effect.expiresAtTurn>turn
      ?{...effect,expiresAtTurn:Math.max(turn,effect.expiresAtTurn-dispelTurns.get(id))}:effect):effects]));
  const updateEffects=(byUnit={},members=[])=>{
    let next=dispelTurns.size?shortenEffects(byUnit):byUnit;
    if(!pendingEffects.size)return next;
    for(const member of members){
      const id=text(member.id),effects=pendingEffects.get(id);
      if(!effects||!alive(units.get(id)))continue;
      if(next===byUnit)next={...byUnit};
      next[id]=[...(next[id]||[]).filter(item=>!effects.has(item.skillName)),...effects.values()];
    }
    return next;
  };
  const finish=()=>({...state,
    players:(state.players||[]).map(player=>{
      const faction=player.factionState;
      const runtime=faction.combatRuntime;
      return {...player,factionState:{...faction,units:(faction.units||[]).map(unit=>units.get(text(unit.id))||unit),
        ...(pendingEffects.size||dispelTurns.size&&runtime?.activeEffectsByUnitId?{combatRuntime:{...runtime,activeEffectsByUnitId:updateEffects(runtime?.activeEffectsByUnitId,faction.units)}}:{})}};
    }),
    enemies:(state.enemies||[]).map(unit=>units.get(text(unit.id))||unit),
    ...(pendingEffects.size||dispelTurns.size&&state.enemyCombatRuntime?.activeEffectsByEnemyId?{enemyCombatRuntime:{
      ...state.enemyCombatRuntime,activeEffectsByEnemyId:updateEffects(state.enemyCombatRuntime?.activeEffectsByEnemyId,state.enemies)}}:{}),
    neutralVillages:(state.neutralVillages||[]).map(village=>({...village,defenseUnits:(village.defenseUnits||[]).map(unit=>units.get(text(unit.id))||unit)}))});
  return {units,turn,logs,setHp,finish,state,map,dispelTurns,pendingEffects};
}

function applyNumericStatusRecovery(unit,effects,amount){
  const recovers=kind=>effects.includes(kind+'回復')||(effects.includes('回復')&&effects.includes(kind));
  let next=unit;
  for(const kind of V39_NUMERIC_STATUSES){
    if(recovers(kind))next=recoverV39NumericStatus(next,kind,amount);
  }
  const frozen=next.controlStatuses?.凍結;
  if(frozen&&recovers('凍結')){
    const value=Math.max(0,frozen.value-amount);
    next=value?{...next,controlStatuses:{...next.controlStatuses,凍結:{...frozen,value}}}:thawV39Unit(next);
  }
  for(const [kind,key] of [['出血','bleeding'],['拘束','restraint']]){
    if(!recovers(kind)||!next[key])continue;
    const value=Math.max(0,next[key].value-amount);
    next={...next,[key]:value?{...next[key],value}:null};
  }
  return next;
}

function recordResistance(ctx,entry,status){
  ctx.logs.push({kind:'status-resisted',status,targetId:entry.targetId,hitIndex:entry.hitIndex,amount:0});
}

function applyImpactHit(ctx,after,attacker,target,row,entry,knockdown,random,event){
  const id=target.id;
  if(Number(row.怯み)>0){
    const receiver=resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map});
    const amount=resolveV39StaggerDamage(attacker,receiver,row,random,status=>recordResistance(ctx,entry,status));
    if(amount>0){
      target=applyApDamage(target,amount);
      target.staggeredTurn=target.ap===0?ctx.turn:null;
      ctx.logs.push({kind:'stagger',status:'怯み',targetId:id,amount,ap:target.ap,hitPopupType:'apDamage',hitIndex:entry.hitIndex});
      if(amount>=15){
        event?.('怯ませ',attacker.id,id,amount);
        event?.('被怯み',id,attacker.id,amount);
      }
    }
  }
  if(knockdown&&!target.knockedDown&&resolvesV39Knockdown(attacker,resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map}),row,random)){
    target={...target,knockedDown:true,guard:0};
    ctx.logs.push({kind:'periodic-state',status:'転倒',targetId:id,amount:1,hitPopupType:'state',hitIndex:entry.hitIndex});
  }
  return target;
}

function executeEvents(ctx, events, random, {map,allowCounters=true}={}){
  const fired=new Set(), impactEvents=[];
  const received=v39DamageByTarget(events);
  for(const [id,lost] of received){
    let unit=ctx.units.get(id);
    if(!alive(unit))continue;
    for(const row of getV39TriggeredSkills(unit)){
      if(!row.段階補正||getV39ActionBlock(unit,ctx.turn,'passive',row))continue;
      const previous=unit.skillCounters?.[row.名前]?.count??0;
      unit=gainV39DamageStack(unit,row,lost,ctx.turn);
      const count=unit.skillCounters?.[row.名前]?.count;
      if(count>previous)ctx.logs.push({kind:'passive-stack',event:row.発動,skill:row.名前,actorId:id,targetId:id,count,limit:row.カウンター});
    }
    ctx.units.set(id,unit);
  }
  for(const counterPhase of (allowCounters?[false,true]:[false]))for(const event of counterPhase?aggregateV39CounterEvents(events):events){
    const owner=ctx.units.get(text(event.ownerId));
    if(!alive(owner))continue;
    let count=0;
    for(const row of getV39TriggeredSkills(owner)){
      if(row.段階補正||text(row.発動)!==event.name || !config.events.includes(event.name))continue;
      const counter=!!counterEffect(row);
      const reactionKey=JSON.stringify([owner.id,row.名前]);
      if(counter!==counterPhase||fired.has(reactionKey))continue;
      const condition=text(row.条件);
      const threshold=/^被ダメージ_([1-9]\d?|100)$/.exec(condition);
      const lost=received.get(text(event.ownerId))||0;
      if(threshold){
        const maxHp=Number(owner.maxHp??owner.status?.HP);
        if(event.cause!=='攻撃'||!['被弾','被ダメージ'].includes(event.name)||!(maxHp>0)||lost*100<maxHp*Number(threshold[1]))continue;
      }else if(condition && condition!==`原因_${event.cause}` && !(condition==='出血中' && Number(owner.bleeding?.value)>0))continue;
      if(count++>=config.reaction.maximumPerEvent)break;
      let actor=ctx.units.get(text(owner.id));
      if(!alive(actor))break;
      if(getV39ActionBlock(actor,ctx.turn,'passive',row))continue;
      const apCost=Math.max(0,Number(row.AP消費)||0),ap=Number(actor.ap??actor.currentAp??100);
      if(ap<apCost)continue;
      const targetId=resolveV39SkillTriggerTarget(row.対象,event);
      if(!targetId)continue;
      let target=ctx.units.get(text(targetId));
      if(!alive(target) || (actor.worldId||'surface')!==(target.worldId||'surface'))continue;
      const range=resolveAttackRange(row,actor);
      if(Number.isFinite(actor.x) && Number.isFinite(target.x) && getV39UnitFootprintDistance(actor,target,map,ctx.state)>range)continue;
      const effect=text(row.効果);
      const triggeredAttack=effect==='回復'?null:resolveV39TriggeredAttack(row,event);
      if(effect!=='回復'&&!triggeredAttack)continue;
      if(triggeredAttack&&isV39CastAttackLocked(ctx.state,actor.id,ctx.turn))continue;
      if(triggeredAttack&&map?.defenseStructures?.some(w=>w.kind==='柵'&&w.hp>0)&&isV39FenceMelee(triggeredAttack,actor,map,ctx.state)){
        const origins=getV39AttackFootprint(actor,map,ctx.state),targets=getV39AttackFootprint(target,map,ctx.state);
        if(!origins.some(from=>targets.some(to=>v39MapHexDistance(map,from,to)<=range
          &&traceV39AttackRay(map,from,to,[],{melee:true}).reason!=='柵')))continue;
      }
      const reference=text(row.追加威力);
      const extra=threshold&&reference==='今回ダメージ'?lost
        :reference==='今回付与量'||reference==='今回ダメージ'||reference==='今回回復量'?Number(event.amount)||0
        :reference==='現在出血値'?Number(actor.bleeding?.value)||0:0;
      if(counter||threshold)fired.add(reactionKey);
      actor={...actor,ap:ap-apCost,currentAp:ap-apCost};ctx.units.set(text(actor.id),actor);
      target=ctx.units.get(text(targetId));
      if(effect==='回復'){
        const curseHealing=text(row.効果).includes('呪い回復');
        const power=resolveSkillHealing(row,actor)+extra*config.reaction.referenceMultiplier;
        const amount=reduceV39BlockedHealing(target,power,ctx.state);
        const before=hp(target),healed=ctx.setHp(target,before+amount,row.名前);
        const recovered=reduceV39Bleeding(recoverAbilityDamage(healed,curseHealing?power:amount,{curse:curseHealing}),hp(healed)-before);
        ctx.units.set(text(target.id),applyNumericStatusRecovery(recovered,text(row.効果).split(/[\s/／,:：|]+/),power));
        ctx.logs.push({kind:'trigger',event:event.name,skill:row.名前,actorId:actor.id,targetId:target.id,healing:hp(healed)-before});
      }else{
        const action={...triggeredAttack,追加威力:extra?'':row.追加威力,
          ...(extra?{全威力:Math.max(0,resolveSkillBasePower(row))+extra*config.reaction.referenceMultiplier}:{}),AP消費:0};
        const damage=computeAttackDamage({attacker:actor,target,skillRow:action,isCounter:true,random,state:ctx.state,mapData:map});
        const fire=isV39FireSkill(action,actor);
        if(fire)ctx.units.set(text(actor.id),thawV39Unit(actor));
        const damaged={...ctx.setHp(target,hp(target)-damage.total,row.名前),...v39ConsumedGuardPatch(target,damage),...v39DefenseDamagePatch(target,damage)};
        ctx.units.set(text(target.id),fire&&damage.hitCount>0?thawV39Unit(damaged):damaged);
        const entry={...damage,targetId:target.id,targetName:target.name,x:target.x,y:target.y,beforeHp:hp(target),afterHp:hp(damaged)};
        ctx.logs.push({kind:'trigger',event:event.name,skill:row.名前,actorId:actor.id,targetId:target.id,
          amount:event.amount,power:damage.detail.power,damage:damage.total,skillRow:action,attacker:{...actor},entry});
        const effects=text(action.効果).split(/[\s/／,:：|]+/);
        const knockdown=effects.includes('転倒')||effects.includes('打ち倒し');
        if(map && effects.some(effect=>V39_FORCED_MOVEMENT_DEFAULTS.effects[effect])){
          const moved=applyV39SkillForcedMovement(ctx.finish(),map,actor,action,[entry],random);
          for(const unit of [...moved.enemies,...moved.players.flatMap(p=>p.factionState.units),...moved.neutralVillages.flatMap(v=>v.defenseUnits||[])])
            ctx.units.set(text(unit.id),unit);
          for(const move of moved.entries)ctx.logs.push({kind:'movement',skill:row.名前,targetId:move.unitId,distance:move.distance});
          for(const hit of moved.damageEntries)ctx.logs.push({kind:'collision',skill:row.名前,targetId:hit.unitId,damage:hit.damage});
        }
        const impact=applyV39PassiveCombatSkills(actor,action,{isCounter:true,mapData:map});
        const impactRow={...impact.skillRow,__resolvedTriggerContext:true};
        if(Number(impactRow.怯み)>0 || knockdown){
          const after=ctx.finish(), firstLog=ctx.logs.length;
          let receiver=ctx.units.get(text(target.id));
          if(alive(receiver))for(const hit of expandV39SkillHitEntries([entry])){
            if(hit.hitCount>0 && hit.afterHp>0)receiver=applyImpactHit(ctx,after,impact.attacker,receiver,impactRow,hit,knockdown,random,
              (name,ownerId,sourceId,amount)=>impactEvents.push({name,ownerId,sourceId,amount,cause:'攻撃',attackerId:actor.id}));
          }
          ctx.units.set(text(target.id),receiver);
          const impactLogs=ctx.logs.slice(firstLog);
          attachV39HitStatusPopups([entry],impactLogs);
          for(const log of impactLogs)log.reactionHit=true;
        }
      }

    }
  }
  if(impactEvents.length){
    executeEvents(ctx,impactEvents,random,{map,allowCounters:false});
    events.push(...impactEvents);
  }
}

function dischargeShield(ctx,defender,attacker,row,map,random){
  const shield=defender?.shield;
  if(!shield?.contactLightning||shield.expiresAtTurn<=ctx.turn)return;
  const target=ctx.units.get(text(attacker.id));
  const methods=attackMethods(row.攻撃手段);
  const physical=row.装備攻撃||row.身体武器||isV39WeaponAttackMethod(row.攻撃手段)
    ||methods.some(method=>method==='肉体'||V39_ATTACK_METHOD_GROUPS.肉体.includes(method));
  if(!physical||!alive(target)||!isV39FenceMelee(row,attacker,map,ctx.state)
    ||methods.includes('投擲')||getV39UnitFootprintDistance(defender,attacker,map,ctx.state)>1)return;
  const action={名前:shield.skillName,行動:'A',攻撃タイプ:'魔法',攻撃手段:'魔法',判定:'魔力',雷:shield.contactLightning,
    対象:'敵',効果:'必中',AP消費:0,__singleHit:true,__automaticAttack:true};
  const damage=computeAttackDamage({attacker:defender,target,skillRow:action,isCounter:true,random,state:ctx.state,mapData:map});
  const damaged={...ctx.setHp(target,hp(target)-damage.total,action.名前),
    ...v39ConsumedGuardPatch(target,damage),...v39DefenseDamagePatch(target,damage)};
  ctx.units.set(text(target.id),damaged);
  const entry={...damage,targetId:target.id,targetName:target.name,x:target.x,y:target.y,beforeHp:hp(target),afterHp:hp(damaged)};
  ctx.logs.push({kind:'trigger',event:'被弾',skill:action.名前,actorId:defender.id,targetId:target.id,
    damage:damage.total,skillRow:action,attacker:defender,entry});
}

export function applyV39SkillTriggerCombat(before, after, attacker, row, entries, {random=Math.random,primaryId,spentHp=0,supportTargetIds=[],map,allowCounters=true,isCounter=false}={}){
  // Resolve the offensive context once, before checking whether any status can be applied.
  // Use the same actor and row for gates, scaling and effects; do not apply P twice.
  if(entries.length&&!["自身","自分","味方"].includes(text(row.対象))){
    if(attacker.skillCounters||v39UnitTimedEffects(before,attacker.id).length)attacker=resolveV39CurrentUnitAbilities(attacker,{state:before,mapData:map});
    const adjusted=applyV39PassiveCombatSkills(attacker,row,{isCounter,mapData:map});
    attacker=adjusted.attacker;
    row={...adjusted.skillRow,__resolvedTriggerContext:true};
  }
  const effects=text(row.効果).split(/[\s/／,:：|]+/);
  if(effects.includes('怯み')&&!row.怯み)row={...row,怯み:row.打撃||row.精神攻撃};
  const knockdown=effects.includes('転倒')||effects.includes('打ち倒し');
  const controlPowers=Object.keys(V39_CONTROL_STATUS_FIELDS)
    .map(kind=>[kind,resolveV39ControlStatusPower(row,effects,kind)])
    .filter(([,power])=>power>0);
  const riddle=isV39Riddle(row);
  const numericPowers=V39_NUMERIC_STATUSES
    .map(kind=>[kind,resolveV39NumericStatusPower(row,effects,kind)]).filter(([,power])=>power>0);
  const dispelRow={
    ...row,
    判定:text(row.判定)||'魔力',
    全威力:Math.max(0,Number(row.魔法)||0),
    装備攻撃:true
  };
  const dispelPower=effects.includes('強化解除')?resolveAttackPower(dispelRow,attacker):0;
  const all=[...(after.enemies||[]),...(after.players||[]).flatMap(p=>p.factionState?.units||[]),...(after.neutralVillages||[]).flatMap(v=>v.defenseUnits||[])];
  const blocksHealing=effects.includes('回復阻害')&&Number(row.呪い)>0;
  const slowTurns=isV39MovementDebuff(row)?parseV39TurnCount(row.効果時間):0;
  const fire=isV39FireSkill(row,attacker),purifies=effects.includes('浄化');
  const canThaw=(fire||purifies)&&all.some(unit=>unit.controlStatuses?.凍結);
  const cursePower=onHitCurse(attacker,row,before);
  const preparedCurse=row.__attackGrants?.find(item=>item.key==="呪い")?.power??0;
  const apDamage=effects.includes('APダメージ')&&['精神攻撃','呪い','力場'].find(key=>Number(row[key])>0);
  const preparations=row.__preparationLosses??[];
  const durationForEffect=token=>parseV39TurnCount(preparations.find(({row:q})=>
    q.効果時間&&text(q.効果).split(/[/／]/).includes(token))?.row.効果時間);
  const baseAbility=abilityDamageTarget(row.__preparationSource??row);
  const abilities=new Set(baseAbility?[baseAbility]:[]);
  if(row.__preparationSource)for(const token of effects){
    const ability=abilityDamageTarget({効果:token});
    if(ability)abilities.add(ability);
  }
  const special=undeadSupport(row)!==undefined||row.名前==='限界無視'||row.系統==='血'||spentHp||row.__nextEffects?.length||row.__releaseHit||cursePower||row.__doomCurse||preparedCurse;
  const domination=effects.includes('精神支配')||effects.includes('支配');
  if(!domination&&!row.時空&&!preparations.length && !special && !slowTurns && !effects.includes('狂乱') && !canThaw && !knockdown && !blocksHealing && !controlPowers.length && !numericPowers.length && !dispelPower && !effects.includes('守護') && !abilities.size && !apDamage && !Number(row.回復) && !String(row.効果||'').includes('呪い回復') && !String(row.効果||'').includes('毒回復') && !resolveV39DrainRate(row) && !effects.includes('吸血') && !effects.includes('燃焼') && !(Number(row.毒)>0) && !(Number(row.燃焼)>0) && !(Number(row.拘束)>0) && !(Number(row.出血)>0) && !(Number(row.怯み)>0) && !all.some(unit=>unit.bleeding || unit.shield?.contactLightning || getV39TriggeredSkills(unit).length))return {state:after,logs:[],events:[]};
  const ctx=context(after,map),old=context(before,map).units,events=[];
  if(special)prepareUndeadAction(ctx,before,attacker,row,primaryId,spentHp);
  const affected=new Set();
  const event=(name,ownerId,sourceId,amount=0,cause='攻撃')=>events.push({name,ownerId,sourceId,amount,cause,...(cause==='攻撃'?{attackerId:attacker.id}:{})});
  const thaw=unit=>{
    const next=thawV39Unit(unit);
    if(next!==unit){
      event('被状態解除',unit.id,attacker.id,0,'解除');
      event('状態解除',attacker.id,unit.id,0,'解除');
    }
    return next;
  };
  if(canThaw){
    const ids=new Set([...(fire?[text(attacker.id)]:[]),...(purifies?supportTargetIds:[])]);
    for(const id of ids){
      const unit=ctx.units.get(id);
      if(alive(unit))ctx.units.set(id,thaw(unit));
    }
  }
  if(!isV39SupportSkill(row,attacker))event('攻撃',attacker.id,attacker.id);
  if(/壁|結界|防御|ガード/.test(text(row.効果)) || Number(row.ガード)>0)event('防御',attacker.id,attacker.id);
  if(String(row.効果||'').split(/[\s/／,:：]+/).includes('守護'))for(const id of supportTargetIds){
    const unit=ctx.units.get(id);
    if(alive(unit)&&id!==attacker.id)ctx.units.set(id,{...unit,guardedBy:createV39GuardLink(attacker,row,ctx.turn,parseV39TurnCount(row.効果時間,0))});
  }
  const frenzyTurns=effects.includes('狂乱')?parseV39TurnCount(row.効果時間):0;
  const frenzyTargets=frenzyTurns?new Set(supportTargetIds.map(text)):null;
  if(frenzyTargets&&['自身','自分'].includes(text(row.対象)))frenzyTargets.add(text(attacker.id));
  let drainDamage=0,bloodRecovery=0,inflictedBleeding=false;
  let absorbed=false;
  let controlled=false;
  const controller=domination&&before.players.find(p=>p.factionState.units.some(u=>u.id===attacker.id));
  const tested=new Set();
  for(const entry of expandV39SkillHitEntries(entries)){
    const id=text(entry.targetId),committed=ctx.units.get(id);if(!committed)continue;
    const intermediate=Number(entry.afterHp)>0;
    let target=intermediate?{...committed,hp:Number(entry.afterHp),currentHp:Number(entry.afterHp),state:old.get(id)?.state}:committed;
    const storeTarget=unit=>ctx.units.set(id,{...unit,hp:committed.hp,currentHp:committed.currentHp,state:committed.state});
    const hit=entry.hitCount>0 || entry.hitResults?.some(hit=>hit.hit) || Number(entry.total)>0;
    if(!hit){event('回避成功',id,attacker.id);continue;}
    event('攻撃命中',attacker.id,id);event('被弾',id,attacker.id);
    const lost=Math.max(0,Number(entry.beforeHp)-Math.max(0,Number(entry.afterHp)));
    if(lost){event('被ダメージ',id,attacker.id,lost);event('ダメージ付与',attacker.id,id,lost);}
    const chainDamageType=entry.hitResults?.[0]?.chainDamageType;
    if(id!==attacker.id)drainDamage+=lost;
    const direct=!chainDamageType&&!entry.forcedMovementCollision&&!entry.friendly&&id!==text(attacker.id);
    if(direct)dischargeShield(ctx,old.get(id),attacker,row,map,random);
    if(direct&&effects.includes('生命力吸収'))absorbed=true;
    if(Number(entry.afterHp)<=0){
      if(!alive(committed)&&!isV39RevenantDown(committed))event('撃破',attacker.id,id);
      continue;
    }
    if(chainDamageType){
      if(chainDamageType==="炎" && target.controlStatuses?.凍結)storeTarget(thaw(target));
      continue;
    }
    if(controller&&direct&&!tested.has(id)){
      tested.add(id);
      const check=resolveV39StatusResistance({attacker,target,skillRow:row,valueKey:'精神攻撃',resistanceKey:'支配耐性',mapData:map,random});
      const until=ctx.turn+parseV39TurnCount(row.効果時間,1);
      if(!controlled&&check.effectivePower>=50&&check.applied){
        for(const [key,other] of ctx.units)if(other.mindControl?.caster===attacker.id)ctx.units.set(key,{...other,mindControl:null});
        target={...target,mindControl:{caster:attacker.id,owner:controller.id,until}};
        controlled=true;
      }else if(effects.includes('朦朧化')&&resolveV39StatusResistance({attacker,target,skillRow:row,valueKey:'精神攻撃',resistanceKey:'精神耐性',mapData:map,random}).applied){
        target={...target,stunnedUntil:until};
      }
      storeTarget(target);
    }
    if(row.時空&&entry.spaceResult?.applied){
      const deadline=ctx.turn+parseV39TurnCount(row.効果時間,1);
      if(effects.includes('転倒'))target={...target,knockedDown:true};
      if(effects.includes('転移禁止'))target={...target,spaceLockUntil:deadline};
      if(effects.includes('時間停止'))target={...target,timeStopUntil:deadline};
      if(effects.includes('魂封印'))target={...target,sealedUntil:deadline};
      storeTarget(target);
    }
    const first=direct&&!affected.has(id);
    const onResisted=status=>recordResistance(ctx,entry,status);
    const harmfulPower=(receiver,base,key,options={})=>
      resolveV39HarmfulEffectPower(attacker,receiver,row,base,key,{onResisted,...options});
    if(first&&special){
      affected.add(id);
      target=applyUndeadHit(ctx,attacker,row,target);
      if(row.__doomCurse){
        const amount=harmfulPower(target,row.__doomCurse,'呪い');
        if(amount>0)target={...target,abilityCurses:{...target.abilityCurses,呪い:(Number(target.abilityCurses?.呪い)||0)+amount}};
      }
      if(cursePower>0){
        const loss=harmfulPower(target,cursePower,'呪い');
        target=addAbilityDamage(target,'防御',loss,{curse:true});
      }
      storeTarget(target);
    }
    if(direct&&preparedCurse>0){
      const amount=harmfulPower(target,preparedCurse,'呪い');
      if(amount>0){
        target={...target,abilityCurses:{...target.abilityCurses,呪い:(Number(target.abilityCurses?.呪い)||0)+amount}};
        storeTarget(target);
        ctx.logs.push({kind:'periodic-state',status:'呪い',targetId:id,amount,hitPopupType:'curse',hitIndex:entry.hitIndex});
      }
    }
    if(slowTurns&&!entry.forcedMovementCollision&&id!==text(attacker.id)&&!entry.friendly){
      addCombatEffect(ctx,id,text(row.名前),slowTurns,{移動:Number(row.移動)},{stackGroup:slowTurns===1?'oneTurn':'persistent'});
    }
    if(frenzyTargets&&!entry.forcedMovementCollision&&!['自身','自分','味方'].includes(text(row.対象)))frenzyTargets.add(id);
    let restraintPower=0;
    for(const [status,base] of entry.forcedMovementCollision?[]:numericPowers){
      const receiver=resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map});
      const stat=key=>Number(receiver.skillLevels?.[key]??receiver.status?.[key])||0;
      const defense=status==='盲目'?stat('反応'):status==='幻覚'?stat('精神')+stat('看破'):undefined;
      const amount=harmfulPower(receiver,base,status,{defense,onRiddleSolved:skill=>{
        ctx.logs.push({kind:'riddle-solved',status:skill,targetId:id,hitIndex:entry.hitIndex,
          hitPopupType:'riddleSolved',popupLabel:skill==='知識'?'謎を解いた！':'仕掛けを見破った！',amount:0});
      }});
      if(amount<=0)continue;
      if(riddle&&status==='幻覚')restraintPower=amount;
      const previous=target;
      target=addV39NumericStatus(target,status,amount);
      storeTarget(target);
      ctx.logs.push({kind:'periodic-state',status,targetId:id,amount,hitPopupType:'state',hitIndex:entry.hitIndex,
        apLoss:status==='麻痺'?Number(previous.ap??previous.currentAp??100)-Number(target.ap??target.currentAp??100):0,
        maxApLoss:status==='疲労'?resolveV39MaxAp(previous)-resolveV39MaxAp(target):0});
    }
    if(dispelPower>0&&!entry.forcedMovementCollision){
      const total=(Number(target.dispelRemainder)||0)+dispelPower;
      const turns=Math.floor(total/100);
      target={...target,dispelRemainder:total%100};
      if(turns){
        const already=ctx.dispelTurns.get(id)||0;
        const effects=v39UnitTimedEffects(after,id);
        let shortened=Math.max(0,...effects.map(effect=>Math.min(turns,Number(effect.expiresAtTurn||0)-ctx.turn-already)));
        ctx.dispelTurns.set(id,already+turns);
        for(const key of ['shield','barrier','guardedBy']){
          const effect=target[key];
          if(effect?.expiresAtTurn>ctx.turn){
            shortened=Math.max(shortened,Math.min(turns,effect.expiresAtTurn-ctx.turn));
            const expiresAtTurn=effect.expiresAtTurn-turns;
            target[key]=expiresAtTurn>ctx.turn?{...effect,expiresAtTurn}:null;
          }
        }
        if(target.guardExpiresAtTurn>ctx.turn){
          shortened=Math.max(shortened,Math.min(turns,target.guardExpiresAtTurn-ctx.turn));
          target.guardExpiresAtTurn=Math.max(ctx.turn,target.guardExpiresAtTurn-turns);
          if(target.guardExpiresAtTurn===ctx.turn)target.guard=0;
        }
        if(shortened>0)ctx.logs.push({kind:'dispel',status:'強化解除',targetId:id,amount:shortened,hitPopupType:'durationDamage',hitIndex:entry.hitIndex});
      }
      storeTarget(target);
    }
    if((fire||purifies)&&!entry.forcedMovementCollision&&target.controlStatuses?.凍結){
      target=thaw(target);
      storeTarget(target);
    }
    if(blocksHealing&&!entry.forcedMovementCollision){
      const receiver=resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map});
      const amount=harmfulPower(receiver,Number(row.呪い),'呪い',{onResisted:()=>onResisted('回復阻害')});
      if(amount>0){
        const turns=durationForEffect('回復阻害');
        target=turns?addPreparationLoss(target,'回復阻害',amount,turns):addAbilityDamage(target,'回復阻害',amount,{curse:true});
        storeTarget(target);
        ctx.logs.push({kind:'periodic-state',status:'回復阻害',targetId:id,amount,hitPopupType:'curse',hitIndex:entry.hitIndex});
      }
    }
    for(const [status,base] of entry.forcedMovementCollision?[]:controlPowers){
      const receiver=resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map});
      const amount=harmfulPower(receiver,base,['睡眠','恐怖','魅了'].includes(status)?'精神攻撃':status,{onResisted:()=>onResisted(status)});
      if(amount<=0)continue;
      const beforeAp=Number(target.ap??target.currentAp??100);
      target=addV39ControlStatus(target,status,amount,ctx.turn,attacker.id);
      storeTarget(target);
      const apLoss=beforeAp-Number(target.ap??target.currentAp??100);
      if(V39_ELEMENTAL_CONTROL_RESISTANCES[status]){
        ctx.logs.push({kind:'elemental-status',status,targetId:id,amount:apLoss,hitPopupType:'apDamage',hitIndex:entry.hitIndex});
      }else{
        ctx.logs.push({kind:'periodic-state',status,targetId:id,amount,hitPopupType:'state',hitIndex:entry.hitIndex,apLoss});
      }
    }
    if(!entry.forcedMovementCollision && (Number(row.怯み)>0 || knockdown)){
      target=applyImpactHit(ctx,after,attacker,target,row,entry,knockdown&&!row.時空,random,event);
      storeTarget(target);
    }
    if(apDamage&&direct){
      const receiver=resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map});
      const amount=harmfulPower(receiver,Number(row[apDamage]),apDamage,{onResisted:()=>onResisted('APダメージ')});
      if(amount){
        target=applyApDamage(target,amount);
        storeTarget(target);
        ctx.logs.push({kind:'elemental-status',status:'APダメージ',targetId:id,amount,hitPopupType:'apDamage',hitIndex:entry.hitIndex});
      }
    }
    // Qの配分済み固定値は、元の攻撃威力や呪いの倍率で再計算しない。
    if(direct)for(const {row:q,losses} of preparations){
      const turns=parseV39TurnCount(q.効果時間,["凍える指先","壊死の傷痕"].includes(q.効果)?2:0);
      const applyLoss=(ability,amount)=>{
        target=addPreparationLoss(target,ability,Number(amount),turns);
        storeTarget(target);
        ctx.logs.push({kind:'ability-damage',targetId:id,ability,amount,turns,hitPopupType:'abilityDamage',popupLabel:ability,hitIndex:entry.hitIndex});
      };
      for(const [key,value] of losses)applyLoss(key.slice(0,-4),value);
      if(Number(q.回復量低下)>0)applyLoss('回復阻害',q.回復量低下);
    }
    for(const ability of abilities){
      const added=ability!==baseAbility;
      if(added&&!direct)continue;
      const curse=Number(row.呪い)>0,poison=!curse&&Number(row.毒)>0;
      const mental=added&&!curse&&!poison&&Number(row.精神攻撃)>0;
      const receiver=poison||mental?resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map}):target;
      const key=curse?'呪い':poison?'毒':mental?'精神攻撃':null;
      const amount=harmfulPower(receiver,key?Number(row[key]):resolveSkillBasePower(row),key??ability+'ダメージ');
      const turns=added?durationForEffect(ability+'ダメージ'):0;
      target=turns?addPreparationLoss(target,ability,amount,turns)
        :addAbilityDamage(target,ability,amount,{curse,poison});
      storeTarget(target);
      if(amount)ctx.logs.push({kind:'ability-damage',targetId:id,ability,amount,curse,poison,turns,
        hitPopupType:curse?'curse':'abilityDamage',popupLabel:poison?ability+'（毒）':ability,hitIndex:entry.hitIndex});
    }
    const statePower=resolveV39StateInfliction(attacker,target,row,'出血',{onResisted});
    if(statePower>0 && alive(target)){
      target=addV39Bleeding(target,statePower,ctx.turn);storeTarget(target);
      ctx.logs.push({kind:'bleeding',status:'出血',targetId:id,amount:statePower,value:target.bleeding.value,hitPopupType:'state',hitIndex:entry.hitIndex});
      event('被出血付与',id,attacker.id,statePower);event('出血付与',attacker.id,id,statePower);
      if(direct){
        inflictedBleeding=true;
        if(effects.includes('吸血'))bloodRecovery+=statePower;
      }
    }
    const grapple=!riddle&&effects.includes('組み付き');
    const otherHold=[...ctx.units.values()].some(unit=>unit.id!==id&&unit.restraint?.grapplerId===attacker.id&&inspectV39Restraint(unit).stage);
    const occupied=target.restraint?.grapplerId&&target.restraint.grapplerId!==attacker.id;
    if(!riddle&&Number(row.拘束)>0&&(!grapple||(!otherHold&&!occupied&&getV39UnitFootprintDistance(attacker,target,map,after)===1))){
      const source=row.__resolvedTriggerContext?attacker:resolveV39CurrentUnitAbilities(attacker,{state:after,mapData:ctx.map});
      const receiver=resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map});
      const resistance={...receiver,status:{...receiver.status,防御:Math.max(Number(receiver.status?.攻撃)||0,Number(receiver.status?.防御)||0)}};
      restraintPower=resolveV39StateInfliction(source,resistance,row,'拘束',{judgement:'最大_攻撃_防御',onResisted});
    }
    if(restraintPower>0){
      const prior=inspectV39Restraint(target).value;
      target=addV39Restraint(target,restraintPower,ctx.turn,grapple?attacker.id:null,row.攻撃手段,after);
      if(target.restraint&&effects.includes('拘束ダメージ'))target={...target,restraint:{...target.restraint,
        barbs:{damage:Math.round(restraintPower),until:ctx.turn+parseV39TurnCount(row.効果時間,4)}}};
      storeTarget(target);
      const info=inspectV39Restraint(target),amount=info.value-prior;
      if(amount>0){
        ctx.logs.push({kind:'periodic-state',status:grapple&&info.stage?'組み付き':'拘束',targetId:id,amount,hitPopupType:'state',hitIndex:entry.hitIndex});
        if(info.stage){event('拘束',attacker.id,id,amount);event('被拘束',id,attacker.id,amount);}
      }
    }
    const duration=parseV39TurnCount(row.効果時間,config.periodic.defaultDurationTurns);
    const poisonBonus=first?(row.__nextEffects??[]).reduce((sum,key)=>sum+(Number(attacker.skillCounters[key].ready.毒)||0),0):0;
    for(const [status,base]of [
      ['毒',poisonBonus+(effects.includes('毒')||(!baseAbility&&!effects.includes('麻痺'))?Number(row.毒)||0:0)],
      ['燃焼',resolveSkillBurnPower(row,effects)]
    ]){
      if(!(base>0))continue;
      const receiver=status==='毒'?resolveV39CurrentUnitAbilities(target,{state:after,mapData:ctx.map}):target;
      const amount=harmfulPower(receiver,base,status,{unrounded:true});
      if(amount>0){
        target=addV39PeriodicStatus(target,status,amount,duration,ctx.turn);
        storeTarget(target);
        ctx.logs.push({kind:'periodic-state',status,targetId:id,amount:resolveV39PeriodicDamage({kind:status,value:amount},receiver),
          hitPopupType:'state',hitIndex:entry.hitIndex});
      }
    }
  }
  for(const [id,unit] of ctx.units){
    const previous=old.get(id);if(!previous || !alive(unit))continue;
    const actualHealing=Number(row.回復)>0?Math.max(0,hp(unit)-hp(previous)):0;
    const targeted=supportTargetIds.includes(id)||actualHealing>0||(id===text(attacker.id)&&text(row.対象)==='自身');
    const healing=targeted?resolveSkillHealing(row,attacker):0;
    if(effects.includes('状態解除')){
      const reduced=clearV39WeakerStatuses(unit,healing);
      if(reduced!==unit){
        ctx.units.set(id,reduced);
        event('被状態解除',id,attacker.id,healing,'解除');
        event('状態解除',attacker.id,id,healing,'解除');
      }
      continue;
    }
    const curseHealing=effects.includes('呪い回復')||effects.includes('呪い')&&effects.includes('回復');
    const poisonHealing=effects.includes('毒回復')||effects.includes('毒')&&effects.includes('回復');
    if(healing>0){
      let reduced=unit;
      if(effects.includes('肉体安定')){
        reduced=recoverV39NumericStatus(reduced,'麻痺',Number.MAX_SAFE_INTEGER);
        reduced=recoverAbilityDamage(reduced,Number.MAX_SAFE_INTEGER,{poison:true});
        reduced=recoverV39PeriodicPoison(reduced,Number.MAX_SAFE_INTEGER);
      }
      if(effects.includes('全浄化'))reduced={...clearV39WeakerStatuses(reduced,Number.MAX_SAFE_INTEGER),
        controlStatuses:{},numericStatuses:{},mindControl:null,stunnedUntil:0,spaceLockUntil:0,timeStopUntil:0,
        preparationLosses:{},periodicDamage:[],knockedDown:false,healingBlockedUntil:0};
      if(effects.includes('全浄化')||effects.includes('浄化の波動')){
        reduced=recoverAbilityDamage(reduced,Number.MAX_SAFE_INTEGER,{curse:true});
        reduced=recoverAbilityDamage(reduced,Number.MAX_SAFE_INTEGER,{poison:true});
        reduced=recoverV39PeriodicPoison(reduced,Number.MAX_SAFE_INTEGER);
      }
      if(poisonHealing)reduced=recoverV39PeriodicPoison(recoverAbilityDamage(reduced,healing,{poison:true}),healing);
      if(curseHealing)reduced=recoverAbilityDamage(reduced,healing,{curse:true});
      if(!poisonHealing&&!curseHealing){
        reduced=recoverAbilityDamage(reduced,reduceV39BlockedHealing(reduced,healing,after));
        if(!effects.includes('出血回復')&&!(effects.includes('出血')&&effects.includes('回復')))reduced=reduceV39Bleeding(reduced,actualHealing);
      }
      reduced=applyNumericStatusRecovery(reduced,effects,healing);
      ctx.units.set(id,reduced);
      const healed=actualHealing;
      event('被回復',id,attacker.id,healed,'回復');event('回復付与',attacker.id,id,healed,'回復');
      const cleared=unit.bleeding&&!reduced.bleeding||unit.restraint&&!reduced.restraint
        || unit.controlStatuses?.凍結&&!reduced.controlStatuses?.凍結
        || V39_NUMERIC_STATUSES.some(kind=>readV39NumericStatus(unit,kind)>0&&!readV39NumericStatus(reduced,kind));
      if(cleared){event('被状態解除',id,attacker.id,0,'回復');event('状態解除',attacker.id,id,0,'回復');}
    }
  }
  if(inflictedBleeding)recordBlood(ctx,attacker,bloodRecovery>0);
  const recoveries=effects.includes('生命力吸収')?[[ '生命力吸収',absorbed?resolveSkillHealing(row,attacker):0 ]]
    :[['ドレイン',Math.round(drainDamage*resolveV39DrainRate(row))],['吸血',bloodRecovery]];
  for(const [eventName,amount]of recoveries){
    const actor=ctx.units.get(text(attacker.id));
    if(amount<=0||!alive(actor))continue;
    const effectiveHealing=reduceV39BlockedHealing(actor,amount,after);
    const healed=ctx.setHp(actor,hp(actor)+effectiveHealing,row.名前),actual=hp(healed)-hp(actor);
    ctx.units.set(text(actor.id),reduceV39Bleeding(recoverAbilityDamage(healed,effectiveHealing),actual));
    ctx.logs.push({kind:'trigger',event:eventName,skill:row.名前,actorId:actor.id,targetId:actor.id,healing:actual});
  }
  if(frenzyTargets)for(const id of frenzyTargets){
    const unit=ctx.units.get(id);
    if(!unit||!alive(unit))continue;
    const expiresAtTurn=resolveV39DeadlineTurn(ctx.turn,frenzyTurns);
    if(unit.controlStatuses?.狂乱?.expiresAtTurn>=expiresAtTurn)continue;
    ctx.units.set(id,{...unit,controlStatuses:{...unit.controlStatuses,狂乱:{expiresAtTurn}}});
    ctx.logs.push({kind:'periodic-state',status:'狂乱',targetId:id,amount:frenzyTurns,hitPopupType:'state'});
  }
  executeEvents(ctx,events,random,{map,allowCounters});
  return {state:reconcileV39RestraintLinks(before,ctx.finish(),map),logs:ctx.logs,events};
}

// 召喚戦は両陣営ともplayers。通常戦の敵は敵フェーズでAPを回復してから維持する。
export function advanceV39Grapples(state,turn,actors,{map,random=Math.random}={}){
  if(!(state.players??[]).some(p=>p.factionState.units.some(u=>u.restraint?.grapplerId))
    &&!state.enemies?.some(u=>u.restraint?.grapplerId)
    &&!state.neutralVillages?.some(v=>v.defenseUnits?.some(u=>u.restraint?.grapplerId)))return {state,logs:[]};
  const ids=new Set(actors.map(unit=>unit.id));
  const ctx=context(state,map);
  for(const [id,unit] of ctx.units){
    const hold=unit.restraint;
    if(!hold?.grapplerId||!ids.has(hold.grapplerId)||hold.lastUpkeepTurn>=turn)continue;
    const actor=ctx.units.get(text(hold.grapplerId));
    if(!alive(actor)||!alive(unit)||!inspectV39Restraint(unit).stage||
        (actor.worldId||'surface')!==(unit.worldId||'surface')||getV39UnitFootprintDistance(actor,unit,map,state)!==1)continue;
    const ap=Number(actor.ap??actor.currentAp??actor.actionPoint)||0;
    const cost=v39GrappleUpkeep(actor,unit,state);
    ctx.logs.push({kind:'grapple-upkeep',actorId:actor.id,targetId:id,cost:ap>=cost?cost:0});
    if(ap<cost){
      ctx.units.set(id,releaseV39Grapple(unit));
      continue;
    }
    ctx.units.set(text(actor.id),{...actor,ap:ap-cost,currentAp:ap-cost,actionPoint:ap-cost});
    let target={...unit,restraint:{...hold,lastUpkeepTurn:turn}};
    const bite=attackMethods(hold.grappleMethod).includes('牙')&&resolveV39BodyWeaponAttackRows(actor).find(row=>row.攻撃手段==='牙');
    if(bite){
      const attacker=resolveV39CurrentUnitAbilities(actor,{state,mapData:map});
      const receiver=resolveV39CurrentUnitAbilities(target,{state,mapData:map});
      const damage=computeAttackDamage({attacker,target:receiver,skillRow:{...bite,効果:'必中'},
        powerScale:restraintConfig.grapple.bitePower,state,mapData:map,random});
      const beforeHp=hp(target);
      target={...ctx.setHp(target,beforeHp-damage.total,'牙の組み付き'),
        ...v39ConsumedGuardPatch(target,damage),...v39DefenseDamagePatch(target,damage)};
      ctx.logs.push({kind:'periodic-damage',status:'牙の組み付き',actorId:actor.id,targetId:id,
        beforeHp,afterHp:hp(target),damage:beforeHp-hp(target)});
    }
    ctx.units.set(id,target);
  }
  return {state:ctx.logs.length?reconcileV39RestraintLinks(state,ctx.finish(),map):state,logs:ctx.logs};
}

export function advanceV39SkillTriggerTurn(state,turn,{random=Math.random,map,ownerId}={}){
  const actingIds=ownerId==null?null:new Set(state.players.find(p=>p.id===ownerId).factionState.units.map(u=>text(u.id)));
  const ctx=context({...state,timeline:{...state.timeline,turnNumber:turn}},map),events=[];
  const timedRegeneration=new Set();
  for(const effectsByUnit of [...(state.players??[]).map(player=>player.factionState?.combatRuntime?.activeEffectsByUnitId),
    state.enemyCombatRuntime?.activeEffectsByEnemyId]){
    for(const [id,effects] of Object.entries(effectsByUnit??{})){
      if(effects.some(effect=>Number(effect.modifiers?.再生)>0))timedRegeneration.add(id);
    }
  }
  let changed=false;
  for(const [id,unit] of ctx.units){
    if(actingIds&&!actingIds.has(id)||unit.timeStopUntil>turn)continue;
    const down=isV39RevenantDown(unit);
    if((!alive(unit)&&!down)||Number(unit.lastSkillTriggerTurn)>=turn)continue;
    const inBattle=(unit.worldId||'surface')===(state.activeWorldId||'surface')||(down&&unit.worldId==='gacha-reserve');
    // Dynamically assigned passives are not included in the class's base status.
    const extraRegen=unit.testOnly?getV39UnitTestTechniques(unit).reduce((sum,{source})=>
      source.行動==='P'&&!source.発動&&!source.条件&&!unit.passiveBaseSkillNames?.includes(source.名前)
        ?sum+(Number(source.再生)||0):sum,0):0;
    const canRegenerate=inBattle&&Number(unit.starvationStage||0)<3
      &&(down||extraRegen||unit.status?.再生||timedRegeneration.has(id)||classFields(state,unit).get("天上の場")?.ally||unit.techniques?.some(row=>Number((row.source??row).再生)>0));
    const current=canRegenerate||unit.restraint||unit.periodicDamage?.some(effect=>effect.kind==='毒')
      ?resolveV39CurrentUnitAbilities(unit,{state:ctx.state,mapData:map}):unit;
    const loss=canRegenerate?v39UnitTimedEffects(state,id).reduce((sum,e)=>sum+(e.expiresAtTurn>turn?Number(e.regenLoss)||0:0),0):0;
    const regeneration=canRegenerate?Math.max(0,(Number(current.status?.再生)||0)+extraRegen-loss):0;
    if(!regeneration&&!unit.controlStatuses?.凍結&&!unit.controlStatuses?.狂乱&&!(unit.controlStatuses?.感電?.expiresAtTurn>turn)
      &&!unit.restraint&&!unit.bleeding&&!unit.periodicDamage?.length
      &&!getV39TriggeredSkills(unit).some(row=>['ターン開始','ターン終了'].includes(row.発動)))continue;
    changed=true;let next={...unit,lastSkillTriggerTurn:turn};
    if(down){
      ctx.units.set(id,regenerate(advanceV39ControlStatuses(next,turn),regeneration));
      continue;
    }
    events.push({name:'ターン終了',ownerId:id,sourceId:id,cause:'ターン'});
    const barbs=next.restraint?.barbs;
    next=tickV39Restraint(next,turn,current.status);
    next=advanceV39ControlStatuses(next,turn);
    const tick=tickV39Bleeding(next,turn);next=tick.unit;
    const periodic=tickV39PeriodicStatus(next,turn,current);next=periodic.unit;
    const entries=[{kind:'出血',damage:tick.damage},...periodic.entries].filter(entry=>entry.damage>0);
    if(barbs&&next.restraint&&turn<=barbs.until)entries.push({kind:'拘束ダメージ',damage:barbs.damage});
    const beforeHp=hp(next), damage=Math.round(entries.reduce((sum,entry)=>sum+entry.damage,0));
    if(damage>0){
      const status=[...new Set(entries.map(entry=>entry.kind))].join('・');
      next=ctx.setHp(next,beforeHp-damage,status);
      ctx.logs.push({kind:status==='出血'?'bleeding-damage':'periodic-damage',status,targetId:id,
        damage:beforeHp-hp(next),beforeHp,afterHp:hp(next),entries,...(status==='出血'?{value:next.bleeding?.value||0}:{})});
    }
    if(alive(next))next=regenerate(next,regeneration);
    ctx.units.set(id,next);
    events.push({name:'ターン開始',ownerId:id,sourceId:id,cause:'ターン'});
  }
  executeEvents(ctx,events,random,{map});
  const next=reconcileV39RestraintLinks(state,ctx.finish(),map);
  const actors=next.players.filter(p=>ownerId==null||p.id===ownerId).flatMap(p=>p.factionState.units);
  const upkeep=advanceV39Grapples(next,turn,actors,{map,random});
  return {state:upkeep.state,logs:[...ctx.logs,...upkeep.logs],events,changed:changed||!!upkeep.logs.length};

  function regenerate(unit,power){
    const before=Number(unit.hp??unit.currentHp);
    if(!(power>0)||before>=Number(unit.maxHp??unit.status?.HP))return unit;
    // Carry the same 1/30 HP remainder across the zero boundary.
    const points=power+(unit.regenerationRemainder??0);
    const healing=reduceV39BlockedHealing(unit,Math.floor(points/30));
    const next=isV39RevenantDown(unit)?regenerateV39Revenant(unit,healing):ctx.setHp(unit,before+healing,'再生');
    if(next.hp>before)ctx.logs.push({kind:'trigger',event:'ターン開始',skill:'再生',actorId:unit.id,targetId:unit.id,healing:next.hp-before});
    return {...next,regenerationRemainder:points%30};
  }
}

export function dispatchV39SkillTriggerEvents(state,events,{random=Math.random,map}={}){
  const ctx=context(state,map);executeEvents(ctx,events,random,{map});return {state:ctx.finish(),logs:ctx.logs,events};
}
