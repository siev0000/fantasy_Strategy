import {getV39UnitMotion} from "../../lib/v39-unit-motion.js";
import {applyV39GachaEquipment} from '../../lib/v39-gacha-equipment.js';
import {getV39NewSkillNames,grantV39UnitExperience,resolveV39TargetFullExpReward} from '../../lib/v39-unit-experience.js';

import {getV39UnitFootprint,isV39FootprintOnMap} from '../../lib/v39-unit-footprint.js';
import {resolveV39CurrentUnitAbilities} from '../../lib/v39-current-unit-abilities.js';
import {hasV39SkillWeapon,isV39SupportSkill,isV39WeaponAttackMethod,resolveAttackRows} from '../../lib/v39-combat-engine.js';
import {describeV39Cast,isV39CastAttackLocked,isV39CastingMagic} from '../../lib/v39-casting-rules.js';
import {planNextEnemyAction} from '../../lib/v39-enemy-ai-planner.js';
import {getV39ActionBlock,standUpV39Unit} from '../../lib/v39-control-status.js';
import {isV39UnitWaiting} from '../../lib/v39-unit-action-rules.js';
import {advanceV39FactionPersonalDefenses} from '../../lib/v39-defense-rules.js';
import {pruneV39DefenseStructures} from '../../lib/v39-wall-edges.js';
import {advanceV39Fog} from '../../lib/v39-fog-rules.js';
import {canUnitEnterV39Tile,resolveV39UnitMovementValue} from '../../lib/v39-terrain-traversal.js';
import {formatV39SkillTriggerLog} from '../../lib/v39-skill-triggers.js';
import {isV39ExplicitSelfTarget} from '../../lib/v39-unit-guarding.js';
import {cancelV39SustainedEffect} from '../../lib/v39-sustained-effects.js';
import {resolveV39SquadMovementGroup,applyV39SquadMovement,unitCurrentAp} from '../../lib/v39-squad-movement-rules.js';
import {buildReachablePlan,pathTo} from '../unit/v39-unit-movement.js';
import {restoreV39CombatUnitForTurn,settleV39CombatFactionTurn,settleV39SustainedEffectsForTurn} from '../core/v39-turn-system.js';
import {createV39CombatRuntime} from './v39-combat.js';
import {V39_GACHA_FIELD_TILES,canV39GachaReachBody,gachaFootprint,gachaFootprintLeftOffset} from '../../lib/v39-gacha-field-rules.js';
import {resolveV39GachaFighterImageSize} from '../../lib/map-entity-size-rules.js';
import {V39_CAVE_BALANCE} from '../../lib/v39-gameplay-balance.js';
import {isV39SlimeSplit,isV39SlimeFusion,splitCountLimit,recoverV39SplitSize} from '../../lib/v39-slime-split.js';

const worldId='surface';
const reserveWorldId='gacha-reserve';
const playerKeys=['gacha-player','gacha-opponent'];
const terrainByField={山:'山岳',雪山:'雪原',海辺:'平地'};
const swapAp=40;
const bodyAttackMethods=new Set(['肉体','素手','角','牙','爪','尾','翼','針']);
const alive=unit=>Number(unit?.hp??unit?.currentHp)>0&&unit.state!=='死亡';
const setAp=(unit,ap)=>({...unit,ap,currentAp:ap,actionPoint:ap});

function makePlayer(id,units,selectedId,start){
  return {id,isPlayer:true,factionState:{selectedUnitId:selectedId,combatRuntime:{},squads:[],units:units.map(unit=>{
    const member=applyV39GachaEquipment(structuredClone(unit));
    const active=member.id===selectedId;
    const x=active?start(member):-1;
    return {...member,x,y:0,position:[x,0],worldId:active?worldId:reserveWorldId};
  })}};
}

export function createV39GachaMatch(roster,selectedId,enemy,report,{playEffect,onCombatLog,onMovement,gameSettings={},savedMatch,exploration=false}={}){
  const opponents=Array.isArray(enemy)?enemy:[enemy];
  const map={w:V39_GACHA_FIELD_TILES,h:1,worldWrapEnabled:false,defenseStructures:[],
    attackRangeMultiplier:V39_CAVE_BALANCE.attackRangeMultiplier,attackFromAnchor:true,
    resolveUnitSiz(unit,snapshot=state){
      // Common combat callers can supply an attacker whose bonuses were already applied.
      const stored=snapshot?.players.find(player=>player.factionState.units.some(row=>row.id===unit.id))
        ?.factionState.units.find(row=>row.id===unit.id);
      const positioned=stored&&(stored.x!==unit.x||stored.y!==unit.y)?{...stored,x:unit.x,y:unit.y}:stored??unit;
      const current=resolveV39CurrentUnitAbilities(positioned,{state:snapshot,mapData:map});
      return current.status?.SIZ??current.SIZ;
    },
    canReachMeleeBody(attacker,target,snapshot){
      const body=unit=>({tiles:getV39UnitFootprint(unit,map,snapshot),imageSize:fighterImageSize(unit,snapshot)});
      return canV39GachaReachBody(body(attacker),body(target));
    },
    resolveUnitFootprint(anchor,siz){
      const width=gachaFootprint(siz),left=anchor.x-gachaFootprintLeftOffset(width);
      return Array.from({length:width},(_,i)=>({x:left+i,y:anchor.y}));
    }};
  const startWidth=unit=>gachaFootprint(unit.status?.SIZ??unit.SIZ);
  let state=savedMatch?.state??{timeline:{phase:'player',turnNumber:1},activePlayerId:playerKeys[0],activeWorldId:worldId,
    enemies:[],neutralVillages:[],settlements:[],gameSettings:{...gameSettings},worldEnvironment:{activeDisasters:[]},
    players:[makePlayer(playerKeys[0],roster,selectedId,unit=>1+gachaFootprintLeftOffset(startWidth(unit))),
      makePlayer(playerKeys[1],opponents,opponents[0].id,unit=>V39_GACHA_FIELD_TILES-1-startWidth(unit)+gachaFootprintLeftOffset(startWidth(unit)))]};
  const runtime={mapData:map};
  const initialIds=new Set(roster.map(unit=>unit.id));
  const originalOpponents=new Map(opponents.map(unit=>[unit.id,unit]));
  const rewardedDefeats=new Set(savedMatch?.rewardedDefeats??(savedMatch?.state.players[1].factionState.units??[])
    .filter(unit=>originalOpponents.has(unit.id)&&!alive(unit)).map(unit=>unit.id));
  const update=patch=>{
    const previous=state;
    if(patch.players)patch.players=patch.players.map((player,side)=>{
      const units=player.factionState.units;
      if(!units.some(unit=>unit.splitBody?.recovery))return player;
      const previous=state.players[side].factionState.units;
      return {...player,factionState:{...player.factionState,units:units.map(unit=>
        unit.splitBody?.recovery?recoverV39SplitSize(unit,previous.find(old=>old.id===unit.id)):unit)}};
    });
    state={...state,...patch};
    if(exploration&&patch.players)awardDefeatExperience(previous);
    return state;
  };
  const setNormalCounterattacks=enabled=>update({gameSettings:{...state.gameSettings,normalCounterattacksEnabled:enabled===true}});
  const select=side=>update({activePlayerId:playerKeys[side]});
  const faction=(side,snapshot=state)=>snapshot.players[side].factionState;
  const active=(side,snapshot=state)=>{
    const current=faction(side,snapshot);
    return current.units.find(unit=>unit.id===current.selectedUnitId);
  };
  const withFaction=(snapshot,side,replacement)=>({...snapshot,
    players:snapshot.players.map((player,i)=>i===side?{...player,factionState:replacement}:player)});
  const writeFaction=(side,replacement)=>{state=withFaction(state,side,replacement);};
  const turn=()=>state.timeline.turnNumber;
  const setField=name=>{map.grid=[Array(V39_GACHA_FIELD_TILES).fill(terrainByField[name]||name)];};
  setField('平地');
  if(savedMatch?.map)Object.assign(map,savedMatch.map);
  const announcedSummaries=new Set();
  function awardDefeatExperience(previous){
    const aliveBefore=new Set(faction(1,previous).units.filter(alive).map(enemy=>enemy.id));
    const defeated=faction(1).units.filter(enemy=>originalOpponents.has(enemy.id)
      &&aliveBefore.has(enemy.id)&&!alive(enemy)&&!rewardedDefeats.has(enemy.id));
    if(!defeated.length)return;
    const party=faction(0);
    const baseRewards=defeated.map(enemy=>resolveV39TargetFullExpReward(originalOpponents.get(enemy.id)));
    const reserveCount=party.units.filter(unit=>initialIds.has(unit.id)&&alive(unit)&&unit.id!==party.selectedUnitId).length;
    const awards=[];
    const replacement=party.units.map(unit=>{
      if(!initialIds.has(unit.id)||!alive(unit))return unit;
      const share=unit.id===party.selectedUnitId?1:0.5/Math.max(1,reserveCount);
      const level=Math.max(1,Math.floor(Number(unit.level??unit.Lv)||1));
      const amount=baseRewards.reduce((sum,reward)=>{
        const levelDiff=Math.max(0,level-reward.level-2);
        const correction=Math.max(0.01,Math.pow(0.8,levelDiff));
        return sum+Math.floor(reward.exp*2*share*correction);
      },0);
      const result=grantV39UnitExperience(unit,amount);
      if(result.amount>0)awards.push({unitName:unit.name,amount:result.amount,leveledUp:result.leveledUp,
        newSkillNames:result.leveledUp?getV39NewSkillNames(unit,result.unit):[]});
      return result.unit;
    });
    for(const enemy of defeated)rewardedDefeats.add(enemy.id);
    if(!awards.length)return;
    writeFaction(0,{...party,units:replacement});
    const summary=defeated.map(enemy=>enemy.name).join('、')+' 撃破 / '+awards.map(award=>award.unitName+' EXP+'+award.amount).join('、');
    const experience={levelUps:awards.filter(award=>award.leveledUp)};
    if(onCombatLog){
      const atTurn=turn();
      queueMicrotask(()=>onCombatLog({summary,entries:[],experience},atTurn));
    }else report(summary);
  }
  let chargeMotion=null;
  const host={getV39CombatMap:()=>map,getV39GameState:()=>state,getV39ActiveFactionState:()=>faction(playerKeys.indexOf(state.activePlayerId)),
    setV39GameState:update,canV39AttackFaction:(a,b)=>a!==b,
    reportCombatMessage:message=>{if(!announcedSummaries.has(message))report(message);},
    __v39FieldRuntime:runtime,splitReserveWorld:reserveWorldId,
    __v39BackgroundWorldTurn:true,__v39SuppressCombatEffects:!playEffect,combatExperienceEnabled:false,
    playV39MapEffect:request=>playEffect?.(chargeMotion&&chargeMotion.id===request.attacker?.id
      ? {...request,motionCharge:true,motionTravel:chargeMotion.travel,motionAfterCharge:true} : request,{mapData:map,state}),
    updateV39FieldData(next){Object.assign(map,next);return true;},
    dispatchEvent(event){
      if(event.type==='v39:attack-resolved')combat.handleCounter(event);
      if(event.type==='v39:combat-log'&&event.detail?.summary){
        const {summary}=event.detail;
        if(onCombatLog){
          // The common runtime also sends the result as a toast. The battle presents it at impact.
          announcedSummaries.add(summary);
          queueMicrotask(()=>announcedSummaries.delete(summary));
          onCombatLog(event.detail,state.timeline.turnNumber);
        }else{
          report(summary);
        }
      }
    }};
  const combat=createV39CombatRuntime(host,{getElementById:()=>null});
  const footprint=unit=>getV39UnitFootprint(unit,map,state);
  const fighterImageSize=(unit,snapshot=state)=>resolveV39GachaFighterImageSize({SIZ:map.resolveUnitSiz(unit,snapshot)});

  function movement(side,snapshot=state){
    const unit=active(side,snapshot);
    if(!alive(unit)||getV39ActionBlock(unit,turn(),'move')||isV39UnitWaiting(unit,turn()))return null;
    const group=resolveV39SquadMovementGroup(faction(side,snapshot),unit.id,{followFormation:false});
    if(!group.ok)return null;
    const plan=buildReachablePlan(map,group,group.moveAp,{state:snapshot,isVisible:()=>true});
    return {group,plan};
  }

  function prepareMove(side,{group,plan},key,snapshot){
    const x=Number(key.split(',')[0]);
    const frames=pathTo(plan,group,{x,y:0}).map(point=>plan.formations.get(point.x+','+point.y));
    const cost=plan.costs.get(key);
    const result=applyV39SquadMovement(faction(side,snapshot),group,{x,y:0,positions:plan.formations.get(key),frames},cost,snapshot);
    if(!result.ok)return null;
    const next={...result.faction,units:result.faction.units.map(unit=>unit.id===result.faction.selectedUnitId
      ?{...unit,position:[unit.x,unit.y],lastMovedTurn:turn()}:unit)};
    const path=frames.map(formation=>formation?.find(position=>position.id===next.selectedUnitId)?.x).filter(Number.isFinite);
    return {next,cost,path,x};
  }

  function move(side,tile){
    select(side);
    const movementPlan=movement(side);
    const key=movementPlan?.plan.clickable.get(tile+',0');
    const step=key&&prepareMove(side,movementPlan,key,state);
    if(!step)return false;
    combat.clearPendingAction(playerKeys[side],active(side).id,'move');
    writeFaction(side,{...faction(side),units:step.next.units,squads:step.next.squads});
    onMovement?.(side,step.path,step.x);
    report('移動 AP-'+step.cost);
    return true;
  }

  function actions(side,snapshot=state){
    const unit=active(side,snapshot);
    if(!alive(unit))return [];
    const pending=faction(side,snapshot).combatRuntime.pendingActionsByUnitId?.[unit.id];
    if(pending?.aimAfterCast)return describeV39Cast(pending,turn()).ready?[pending.skillRow]:[];
    if(isV39CastAttackLocked(snapshot,unit.id,turn()))return [];
    const adjusted=resolveV39CurrentUnitAbilities(unit,{state:snapshot,mapData:map});
    return resolveAttackRows(adjusted).filter(row=>hasV39SkillWeapon(adjusted,row));
  }

  const fusionTargets=(side,row)=>combat.fusionTargets(state,map,active(side),row);
  function canAim(side,row){
    const owner=faction(side),unit=active(side);
    if(isV39SlimeSplit(row)&&!splitCountLimit(unit,row))return false;
    if(isV39SlimeFusion(row)&&!fusionTargets(side,row).length)return false;
    const pending=owner.combatRuntime.pendingActionsByUnitId?.[unit.id];
    const releaseCast=pending?.aimAfterCast&&pending.skillName===row.名前&&describeV39Cast(pending,turn()).ready;
    return combat.canPreviewAttack(owner,unit,row,state,{releaseCast});
  }

  function chargeActions(side,snapshot=state){
    const unit=active(side,snapshot);
    return actions(side,snapshot).filter(row=>!isV39SlimeFusion(row)&&!isV39ExplicitSelfTarget(row)&&!isV39CastingMagic(row)&&!isV39SupportSkill(row,unit)
      &&(row.装備攻撃===true||row.身体武器===true||isV39WeaponAttackMethod(row.攻撃手段)||bodyAttackMethods.has(row.攻撃手段)));
  }

  function chargePlans(side,rows,snapshot=state){
    const unit=active(side,snapshot),enemy=active(1-side,snapshot);
    const plans=new Map();
    if(!rows.length||!alive(unit)||!alive(enemy))return plans;
    const targetCount=new Set(rows.flatMap(row=>combat.attackTargetFootprint(map,unit,enemy,row,snapshot).map(tile=>tile.x))).size;
    function inspect(position,step){
      const attacker=active(side,position),owner=faction(side,position);
      for(const row of rows){
        if(!combat.canPreviewAttack(owner,attacker,row,position))continue;
        const range=combat.targetableTiles(map,attacker,row,position);
        for(const target of combat.attackTargetFootprint(map,attacker,enemy,row,position)){
          const key=target.x+','+target.y;
          if(plans.has(key)||!range.has(key))continue;
          const area=combat.buildAreaScaleMap(map,attacker,target,row,0,position);
          if(area.has(key)&&area.footprintScale?.(enemy)!==undefined)plans.set(key,{row,step});
        }
      }
    }
    inspect(snapshot,null);
    if(plans.size===targetCount)return plans;
    const route=movement(side,snapshot);
    if(!route)return plans;
    const stops=[...route.plan.stops].filter(key=>key!==unit.x+','+unit.y)
      .sort((a,b)=>route.plan.costs.get(a)-route.plan.costs.get(b));
    for(const key of stops){
      const step=prepareMove(side,route,key,snapshot);
      if(step)inspect(withFaction(snapshot,side,step.next),step);
      if(plans.size===targetCount)break;
    }
    return plans;
  }

  function chargeTargets(side,row){
    return chargePlans(side,chargeActions(side).filter(skill=>skill.名前===row.名前));
  }

  function charge(side,row,tile){
    const plan=chargeTargets(side,row).get(tile+',0');
    if(!plan)return false;
    const original=state;
    select(side);
    if(plan.step)writeFaction(side,plan.step.next);
    const attackerId=active(side).id;
    // Travel is a separate presentation phase; skill/method overrides belong to the attack.
    const motion=getV39UnitMotion("charge");
    const travel=!!plan.step;
    let success;
    chargeMotion={id:attackerId,travel};
    try{
      success=combat.executeFactionAttack({playerId:playerKeys[side],attackerId,
        skillRow:plan.row,target:{x:tile,y:0}});
    }finally{chargeMotion=null;}
    if(!success){
      state=original;
      return false;
    }
    if(plan.step)onMovement?.(side,plan.step.path,plan.step.x,{charge:travel?motion:null});
    return true;
  }

  let firstSide=savedMatch?.firstSide??null;
  function prepareStart({randomTie=false}={}){
    if(firstSide!==null)return firstSide;
    const speed=side=>resolveV39UnitMovementValue(resolveV39CurrentUnitAbilities(active(side),{state,mapData:map}));
    const difference=speed(1)-speed(0);
    firstSide=difference>0||(randomTie&&difference===0&&Math.random()<.5)?1:0;
    select(firstSide);
    const fighters=[active(0),active(1)];
    const widths=fighters.map(unit=>footprint(unit).length);
    const spare=V39_GACHA_FIELD_TILES-widths[0]-widths[1];
    let fallback=null;
    for(let gap=spare;gap>=0;gap--){
      const left=Math.floor((spare-gap)/2);
      const anchors=[left+gachaFootprintLeftOffset(widths[0]),left+widths[0]+gap+gachaFootprintLeftOffset(widths[1])];
      if(fighters.some((unit,side)=>!getV39UnitFootprint(unit,map,state,{x:anchors[side],y:0})
        .every(tile=>canUnitEnterV39Tile(map,tile.x,tile.y,unit))))continue;
      let position=state;
      for(const [side,x] of anchors.entries()){
        const current=faction(side,position);
        position=withFaction(position,side,{...current,units:current.units.map(unit=>unit.id===current.selectedUnitId
          ?{...unit,x,position:[x,0]}:unit)});
      }
      fallback??=position;
      if(chargePlans(firstSide,chargeActions(firstSide,position),position).size){
        state=position;
        return firstSide;
      }
    }
    if(fallback)state=fallback;
    return firstSide;
  }

  function range(side,row){
    select(side);
    return combat.targetableTiles(map,active(side),row,state);
  }

  function cancelSustain(side,key,name){
    const owner=state.players[side];
    const next=cancelV39SustainedEffect(owner,active(side).id,key,name,turn());
    if(!next)return false;
    writeFaction(side,next);
    return true;
  }
  function attack(side,row,tile,shares,targetUnitId){
    const skillRow=actions(side).find(skill=>skill.名前===row.名前);
    if(!skillRow||!range(side,skillRow).has(`${tile},0`))return false;
    return combat.executeFactionAttack({playerId:playerKeys[side],attackerId:active(side).id,skillRow,target:{x:tile,y:0},shares,targetUnitId});
  }

  const swapCost=side=>alive(active(side))?swapAp:0;

  function swapPosition(side,incoming){
    const outgoing=active(side),other=active(1-side);
    if(!incoming||incoming.id===outgoing.id||!alive(incoming))return null;
    if(alive(outgoing)&&(unitCurrentAp(outgoing)<swapAp||faction(side).lastSwapTurn===turn()))return null;
    const blocked=new Set(alive(other)?footprint(other).map(tile=>tile.x):[]);
    const nearby=[outgoing.x,outgoing.x-1,outgoing.x+1];
    if(!alive(outgoing)){
      const alternatives=Array.from({length:V39_GACHA_FIELD_TILES},(_,x)=>x)
        .filter(x=>!nearby.includes(x)).sort((a,b)=>Math.abs(a-outgoing.x)-Math.abs(b-outgoing.x));
      nearby.push(...alternatives);
    }
    for(const x of nearby){
      const tiles=getV39UnitFootprint(incoming,map,state,{x,y:0});
      if(isV39FootprintOnMap(tiles,map)&&tiles.every(tile=>!blocked.has(tile.x)&&canUnitEnterV39Tile(map,tile.x,tile.y,incoming)))return x;
    }
    return null;
  }

  function swap(side,id){
    const before=faction(side),outgoing=active(side),incoming=before.units.find(unit=>unit.id===id);
    const x=swapPosition(side,incoming);
    if(x===null)return false;
    select(side);
    combat.clearPendingAction(playerKeys[side],outgoing.id,'gacha-swap');
    const cost=swapCost(side);
    const latest=faction(side);
    writeFaction(side,{...latest,selectedUnitId:id,lastSwapTurn:cost?turn():latest.lastSwapTurn,
      units:latest.units.map(unit=>unit.id===id?{...unit,x,y:0,position:[x,0],worldId}
        :unit.id===outgoing.id?setAp({...unit,x:-1,y:0,position:[-1,0],worldId:reserveWorldId},unitCurrentAp(unit)-cost):unit)});
    report(`${incoming.name}が出撃${cost?` / AP-${cost}`:''}`);
    return true;
  }

  let lastOpponentTurn=savedMatch?.lastOpponentTurn??0;

  function* opponentActions(){
    if(lastOpponentTurn===turn()||!alive(active(0))||!alive(active(1)))return;
    lastOpponentTurn=turn();
    const freeActions=new Set();
    try{
      while(alive(active(0))&&alive(active(1))&&executeOpponentPlan(freeActions))yield true;
    }finally{
      select(0);
    }
  }

  function opponentTurn(afterAction){
    const actions=opponentActions();
    if(afterAction)return (async()=>{
      for(const acted of actions)if(await afterAction(acted)===false)break;
    })();
    let acted=false;
    for(const step of actions)acted=step;
    return acted;
  }

  function executeOpponentPlan(freeActions){
    const enemy=active(1),target=active(0);
    const planningState={...state,players:[state.players[0]],enemies:[{
      ...enemy,ap:unitCurrentAp(enemy),neverFlee:true,aggroTargetUnitId:target.id
    }]};
    const plan=planNextEnemyAction(planningState,map,turn());
    if(plan?.type==='stand-up'){
      writeFaction(1,{...faction(1),units:faction(1).units.map(unit=>unit.id===enemy.id?standUpV39Unit(unit,turn()):unit)});
      return true;
    }
    const skills=actions(1).filter(row=>!freeActions.has(row.名前)&&!isV39SupportSkill(row,enemy)&&canAim(1,row));
    const preferred=skills.find(row=>row.名前===plan?.skillName);
    const ordered=preferred?[preferred,...skills.filter(row=>row!==preferred)]:skills;
    const targetTiles=[target.x,...footprint(target).map(tile=>tile.x).filter(x=>x!==target.x)];
    for(const row of ordered){
      const reachable=range(1,row);
      const tile=targetTiles.find(x=>reachable.has(`${x},0`));
      if(tile!==undefined&&attack(1,row,tile)){
        if(unitCurrentAp(active(1))>=unitCurrentAp(enemy))freeActions.add(row.名前);
        return true;
      }
    }
    if(faction(1).combatRuntime.pendingActionsByUnitId?.[enemy.id])return false;
    const moves=movement(1);
    if(!moves)return false;
    const distance=Math.abs(enemy.x-target.x);
    const choices=[...moves.plan.clickable.values()].map(key=>({x:Number(key.split(',')[0]),cost:moves.plan.costs.get(key)}))
      .filter(({x})=>Math.abs(x-target.x)<distance)
      .sort((left,right)=>Math.abs(left.x-target.x)-Math.abs(right.x-target.x)||left.cost-right.cost);
    const destination=choices.find(({x})=>plan?.type==='move'&&plan.to.x===x)??choices[0];
    return !!destination&&move(1,destination.x);
  }

  const settledTurns=new Map(savedMatch?.settledTurns);
  function endFactionTurn(side){
    const currentTurn=turn();
    if(settledTurns.get(side)===currentTurn)return;
    settledTurns.set(side,currentTurn);
    writeFaction(side,settleV39CombatFactionTurn(faction(side),currentTurn,state.gameSettings));
  }

  function nextTurn(){
    const before=turn(),next=before+1;
    endFactionTurn(0);
    endFactionTurn(1);
    const isReserve=unit=>unit.worldId!==worldId;
    update({players:settleV39SustainedEffectsForTurn(state,before,{isReserve})});
    combat.resolveSustainedTornadoTurn(before);
    advanceV39Fog(map,next);
    map.defenseStructures=pruneV39DefenseStructures(map.defenseStructures,next);
    update({players:advanceV39FactionPersonalDefenses(state.players,next)});
    combat.resolvePendingActions(next);
    update({players:state.players.map(player=>({...player,factionState:{...player.factionState,units:player.factionState.units.map(unit=>
      restoreV39CombatUnitForTurn(unit,player.factionState,player.id,state,before,next,{reserve:isReserve(unit)})
    )}})),timeline:{...state.timeline,turnNumber:next}});
    const triggered=combat.resolveTurnSkillTriggers(next);
    for(const log of triggered?.logs??[])report(formatV39SkillTriggerLog(log));
    combat.pruneCombatRuntime(next);
  }

  function snapshot(){
    const mapData=Object.fromEntries(Object.entries(map).filter(([,value])=>typeof value!=='function'));
    return structuredClone({state,map:mapData,firstSide,lastOpponentTurn,settledTurns:[...settledTurns],
      rewardedDefeats:[...rewardedDefeats]});
  }
  return {get state(){return state;},map,active,faction,turn,setField,setNormalCounterattacks,prepareStart,footprint,fighterImageSize,movement,move,actions,canAim,range,attack,fusionTargets,cancelSustain,chargeActions,chargeTargets,charge,swapCost,swapPosition,swap,opponentTurn,endFactionTurn,nextTurn,snapshot};
}
