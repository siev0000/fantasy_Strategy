import {controlActive,controlView,restoreControlPatch} from '../../lib/v39-mind-control.js';
import {getV39UnitMotion} from "../../lib/v39-unit-motion.js";
import {perceivedTarget} from '../../lib/v39-illusion.js';
import {AP_INTERVAL,AP_IDLE_WAIT,createGachaApOrder,recoverAp,settlePersonalCast,shiftPersonalTimers} from './v39-gacha-ap-order.js';
import {clearAttackPreparations} from "../../lib/v39-attack-preparation.js";
import {matchesGachaAltitude} from "../../lib/v39-attack-area.js";
import {resolveV39ChargeSpec,resolveV39RetreatPercent,v39MinimumChargeDistance} from "../../lib/v39-charge-rules.js";
import {attackMovementValue,planV39ChargePower,planV39Retreat} from "../../lib/v39-attack-movement.js";
import {resolveV39MountedPair,reconcileV39MountedPairs,releaseV39Mount} from "../../lib/v39-mount-rules.js";
import {getV39SummonEntries,isV39MountedSummonSkill,inspectV39Summon,summonV39Units} from "../../lib/v39-summon-rules.js";
import {applyV39GachaEquipment} from '../../lib/v39-gacha-equipment.js';
import {resetV39BloodCounters} from '../../lib/v39-skill-counters.js';
import {getV39NewSkillNames,grantV39UnitExperience,resolveV39GachaDefeatReward} from '../../lib/v39-unit-experience.js';

import {getV39UnitFootprint,getV39UnitFootprintDistance,isV39FootprintOnMap} from '../../lib/v39-unit-footprint.js';
import {resolveV39CurrentUnitAbilities} from '../../lib/v39-current-unit-abilities.js';
import {reconcileV39RestraintLinks,isV39GrappleMovementBlocked,requiresV39Grapple,v39GrappleAttackTarget} from '../../lib/v39-restraint.js';
import {isV39RevenantDown} from '../../lib/v39-revenant.js';
import {applyV39GuardToDamage,applyV39PassiveCombatSkills,computeAttackDamage,hasV39SkillWeapon,isV39SupportSkill,
  resolveAttackApCost,resolveAttackPower,wishChoices,resolveV39CombatCommands,resolveAttackRows,resolveSkillGuard,resolveSkillHealing,resolveSkillTimedModifiers,
  resolveV39StateInfliction} from '../../lib/v39-combat-engine.js';
import {describeV39Cast,resolveV39CastSelection,isV39CastAttackLocked,isV39CastingMagic,settleV39CarryAp,v39OpeningAp} from '../../lib/v39-casting-rules.js';
import {SKILL_STATE_KEYS} from '../../constants/unitCommon.js';
import {findGameDataRow} from '../../lib/game-data-registry.js';
import {getV39ActionBlock,isV39Frenzied,standUpV39Unit,charmSource} from '../../lib/v39-control-status.js';
import {isV39UnitWaiting} from '../../lib/v39-unit-action-rules.js';
import {resolveV39GrappleAction,v39GrappleActions} from '../../lib/v39-grapple-actions.js';
import {advanceV39FactionPersonalDefenses,createV39DefenseStructure,isV39EdgeDefense,v39DefenseNeighbors} from '../../lib/v39-defense-rules.js';
import {pruneV39DefenseStructures} from '../../lib/v39-wall-edges.js';
import {advanceV39Fog} from '../../lib/v39-fog-rules.js';
import {advanceV39PeriodZones} from '../../lib/v39-period-zones.js';
import {canUnitEnterV39Tile,resolveV39UnitMovementStepCost,resolveV39UnitMovementValue,resolveV39UnitFlightValue,resolveV39UnitWeatherMovement} from '../../lib/v39-terrain-traversal.js';
import {formatV39SkillTriggerLog} from '../../lib/v39-skill-triggers.js';
import {getV39SquadTargets,isV39SquadAction,scaleV39SquadSupport} from '../../lib/v39-squad-passive-context.js';
import {resolveSkillBasePower} from '../../lib/skill-power.js';
import {isV39CorpseTargetSkill,isV39ExplicitSelfTarget} from '../../lib/v39-unit-guarding.js';
import {cancelV39SustainedEffect} from '../../lib/v39-sustained-effects.js';
import {resolveV39SquadMovementGroup,applyV39SquadMovement,unitCurrentAp} from '../../lib/v39-squad-movement-rules.js';
import {buildReachablePlan,pathTo} from '../unit/v39-unit-movement.js';
import {restoreV39CombatUnitForTurn,settleV39CombatFactionTurn,settleV39SustainedEffectsForTurn} from '../core/v39-turn-system.js';
import {createV39CombatRuntime} from './v39-combat.js';
import {gachaWeatherChange,gachaWeatherCommand} from '../../lib/v39-gacha-weather-rules.js';
import {gachaFieldTiles,V39_GACHA_DEPLOY_LIMIT,V39_GACHA_FRONT_GAP,V39_GACHA_LAYERS,gachaVerticalGap,gachaBodySize,gachaFootprintLeftOffset} from '../../lib/v39-gacha-field-rules.js';
import {resolveV39UnitBodyShape} from '../../lib/v39-body-types.js';
import {resolveV39GachaLanding} from '../../lib/v39-gacha-landing.js';
import {resolveV39GachaFighterImageSize} from '../../lib/map-entity-size-rules.js';
import {V39_CAVE_BALANCE} from '../../lib/v39-gameplay-balance.js';
import {isV39SlimeSplit,isV39SlimeFusion,splitCountLimit,recoverV39SplitSize} from '../../lib/v39-slime-split.js';

const worldId='surface';
const bodyShapeVersion=2;
const reserveWorldId='gacha-reserve';
const playerKeys=['gacha-player','gacha-opponent'];
const terrainByField={山:'山岳',雪山:'雪原',海辺:'平地'};
const swapAp=40;
const opponentActionLimit=12;
const opponentBuffStats=['攻撃','魔力','防御','精神','命中','速度','移動','物理軽減','魔法軽減'];
const alive=unit=>Number(unit?.hp??unit?.currentHp)>0&&unit.state!=='死亡';
const setAp=(unit,ap)=>({...unit,ap,currentAp:ap,actionPoint:ap});
const bodyShape=unit=>resolveV39UnitBodyShape(unit)??unit.bodyShape;
const bodySize=(unit,siz)=>gachaBodySize(siz,bodyShape(unit));

function opponentLevelFromTier(unit){
  const derived=unit?.derivedCharacter;
  const tierOf=name=>Number(name?findGameDataRow('クラス','名前',name)?.Tire:0)||0;
  const tier=Math.max(1,
    Number(derived?.raceRow?.Tire)||tierOf(unit?.race),
    Number(derived?.classRow?.Tire)||tierOf(unit?.className),
    Number(derived?.secondClassRow?.Tire)||0,
    derived?.strongAnimalClassLevel>0?tierOf(derived.strongAnimalClassName):0,
    ...Object.entries(derived?.prerequisiteClassLevels??unit?.prerequisiteClassLevels??{})
      .filter(([,level])=>level>0).map(([name])=>tierOf(name)));
  return Math.min(5,Math.floor(tier));
}

function makePlayer(id,units,selectedId,start){
  const pair=resolveV39MountedPair({units},selectedId);
  const anchor=pair?start(pair.mount):null;
  return {id,isPlayer:true,factionState:{selectedUnitId:selectedId,combatRuntime:{},squads:[],units:units.map(unit=>{
    const {gachaChargeEvasion,preparationLosses,apDamageDebt,...member}=resetV39BloodCounters(applyV39GachaEquipment(clearAttackPreparations(structuredClone(unit))));
    const active=member.id===selectedId||pair&&[pair.rider.id,pair.mount.id].includes(member.id);
    const x=active?(anchor??start(member)):-1;
    return {...member,x,y:0,position:[x,0],worldId:active?worldId:reserveWorldId};
  })}};
}

export function createV39GachaMatch(roster,selectedId,enemy,report,{playEffect,onCombatLog,onMovement,gameSettings={},savedMatch,exploration=false,multiBattle=false,testMagic=null,apOrder=false}={}){
  const clock=(savedMatch?savedMatch.apOrder:apOrder)?createGachaApOrder(savedMatch?.apOrder):null;
  const opponents=Array.isArray(enemy)?enemy:[enemy];
  const map={w:gachaFieldTiles(multiBattle,savedMatch?.map?.w),h:1,worldWrapEnabled:false,defenseStructures:[],damageZones:[],
    gachaAltitudes:{},gachaBodyShape:bodyShape,gachaWeatherChange,
    gachaAltitude(unit){return unit?.illusionAltitude??this.gachaAltitudes[unit?.mountId||unit?.id]??0;},
    isGachaAirborne(unit){return this.gachaAltitude(unit)>0;},
    gachaVerticalGap(a,b,snapshot=state){
      const z1=this.gachaAltitude(a),z2=this.gachaAltitude(b);
      if(z1===z2)return 0;
      return gachaVerticalGap(z1,z1<z2?this.gachaBodyHeight(a,snapshot):1,
        z2,z2<z1?this.gachaBodyHeight(b,snapshot):1);
    },
    gachaMovementFlight(unit,snapshot){
      if(!this.isGachaAirborne(unit))return 0;
      return resolveV39UnitFlightValue(resolveV39CurrentUnitAbilities(unit,{state:snapshot,mapData:map}));
    },
    getGachaSquadState:()=>state,
    attackRangeMultiplier:V39_CAVE_BALANCE.attackRangeMultiplier,
    resolveUnitSiz(unit,snapshot=state){
      // Common combat callers can supply an attacker whose bonuses were already applied.
      const stored=snapshot?.players.find(player=>player.factionState.units.some(row=>row.id===unit.id))
        ?.factionState.units.find(row=>row.id===unit.id);
      const positioned=stored&&(stored.x!==unit.x||stored.y!==unit.y)?{...stored,x:unit.x,y:unit.y}:stored??unit;
      const current=resolveV39CurrentUnitAbilities(positioned,{state:snapshot,mapData:map});
      return current.status?.SIZ??current.SIZ;
    },
    canReachMeleeBody(attacker,target,snapshot){
      return getV39UnitFootprintDistance(attacker,target,map,snapshot)<=1;
    },
    // Combat coordinates stay on the horizontal map. The upper row shares the
    // same columns, so it must not add movement costs or duplicate a hit.
    gachaBodySize:bodySize,
    gachaBodyHeight(unit,snapshot=state){
      return bodySize(unit,this.resolveUnitSiz(unit,snapshot)).height;
    },
    resolveUnitFootprint(anchor,siz,unit=anchor){
      const {width}=bodySize(unit,siz),left=anchor.x-gachaFootprintLeftOffset(width);
      return Array.from({length:width},(_,i)=>({x:left+i,y:anchor.y}));
    }};
  const startWidth=unit=>bodySize(unit,unit.status?.SIZ??unit.SIZ).width;
  let state=savedMatch?.state??{timeline:{phase:'player',turnNumber:1},activePlayerId:playerKeys[0],activeWorldId:worldId,
    enemies:[],neutralVillages:[],settlements:[],gameSettings:{...gameSettings},worldEnvironment:{activeDisasters:[]},
    players:[makePlayer(playerKeys[0],roster,selectedId,unit=>1+gachaFootprintLeftOffset(startWidth(unit))),
      makePlayer(playerKeys[1],opponents,opponents[0].id,unit=>map.w-1-startWidth(unit)+gachaFootprintLeftOffset(startWidth(unit)))]};
  // Old saves also use team support. Movement squads stay independent of reserves.
  state={...state,gachaTeamSupport:true};
  const runtime={mapData:map};
  const initialIds=new Set(roster.map(unit=>unit.id));
  const originalOpponents=new Map(opponents.map(unit=>[unit.id,unit]));
  const rewardedDefeats=new Set(savedMatch?.rewardedDefeats??(savedMatch?.state.players[1].factionState.units??[])
    .filter(unit=>originalOpponents.has(unit.id)&&!alive(unit)&&!isV39RevenantDown(unit)).map(unit=>unit.id));
  const update=(patch,checkFlight=true)=>{
    const previous=state;
    const battleEnded=patch.players?.some(player=>!player.factionState.units.some(alive));
    if(patch.players)patch.players=patch.players.map((player,side)=>{
      const selected=player.factionState.units.find(unit=>unit.id===player.factionState.selectedUnitId);
      const formerPair=resolveV39MountedPair(state.players[side].factionState,selected?.id??state.players[side].factionState.selectedUnitId);
      const partnerId=formerPair?(formerPair.rider.id===selected?.id?formerPair.mount.id:formerPair.rider.id):null;
      const livePartner=player.factionState.units.find(unit=>unit.id===partnerId&&alive(unit));
      const nextFaction=reconcileV39MountedPairs(player.factionState);
      player={...player,factionState:!alive(selected)&&livePartner?{...nextFaction,selectedUnitId:livePartner.id}:nextFaction};
      const units=player.factionState.units;
      const clear=unit=>(unit.attackPreparations||unit.preparationLosses||unit.apDamageDebt)&&(battleEnded||!alive(unit));
      if(!units.some(unit=>unit.splitBody?.recovery||clear(unit)))return player;
      const previous=state.players[side].factionState.units;
      return {...player,factionState:{...player.factionState,units:units.map(unit=>{
        const next=unit.splitBody?.recovery?recoverV39SplitSize(unit,previous.find(old=>old.id===unit.id)):unit;
        if(!clear(next))return next;
        const {preparationLosses,apDamageDebt,...clean}=clearAttackPreparations(next);
        return clean;
      })}};
    });
    state={...state,...patch};
    if(patch.players)reconcileV39RestraintLinks(previous,state,map);
    if(exploration&&patch.players)awardDefeatExperience(previous);
    if(!issuingOrder&&multiBattle&&patch.players)for(const side of [0,1])refill(side,previous);
    if(patch.players&&checkFlight)settleFlight();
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
  function deployed(side,snapshot=state){
    if(!multiBattle)return [active(side,snapshot)];
    const owner=faction(side,snapshot);
    return owner.units.filter(unit=>{
      if(!alive(unit)||unit.worldId!==worldId)return false;
      const pair=resolveV39MountedPair(owner,unit.id);
      return !pair||unit.id===(owner.selectedUnitId===pair.mount.id?pair.mount.id:pair.rider.id);
    });
  }
  function selectUnit(side,id){
    const owner=faction(side);
    if(!multiBattle||!owner.units.some(unit=>unit.id===id&&unit.worldId===worldId&&alive(unit)))return false;
    writeFaction(side,{...owner,selectedUnitId:id});
    return true;
  }
  function targetsFor(side,snapshot=state){
    const actor=active(side,snapshot);
    const targets=deployed(1-side,snapshot).filter(alive).map(target=>perceivedTarget(map,actor,target,turn()));
    targets.sort((a,b)=>Math.abs(actor.x-a.x)-Math.abs(actor.x-b.x));
    return targets;
  }
  const turn=()=>state.timeline.turnNumber;
  const activation=()=>clock?.serial??turn();
  let issuingOrder=false;
  const isApActor=(side,id=active(side)?.id)=>issuingOrder||!clock||clock.actor?.side===side&&clock.actor.id===id;
  const apQueue=(preview=false)=>clock?.queue([0,1].map(side=>deployed(side).filter(alive)),preview)??[];
  const setField=name=>{map.grid=[Array(map.w).fill(terrainByField[name]||name)];};
  setField('平地');
  if(savedMatch?.map){
    const {gachaAirborneIds=[],gachaAltitudes, ...savedField}=savedMatch.map;
    Object.assign(map,savedField,{w:map.w,attackFromAnchor:false});
    // Old checkpoints only distinguished the ground from the first air layer.
    for(const unit of state.players.flatMap(player=>player.factionState.units)){
      const z=gachaAltitudes?.[unit.id]??(gachaAirborneIds.includes(unit.id)?1:0);
      if(Number.isInteger(z)&&z>0)map.gachaAltitudes[unit.id]=Math.min(z,V39_GACHA_LAYERS-map.gachaBodyHeight(unit));
    }
  }

  function flightStats(mover){
    const current=resolveV39CurrentUnitAbilities(mover,{state,mapData:map});
    const value=resolveV39UnitWeatherMovement(current,map).flight;
    const max=V39_GACHA_LAYERS-bodySize(mover,current.status?.SIZ??current.SIZ).height;
    const level=Math.min(max,map.gachaAltitude(mover));
    const up=value>0?Math.ceil(2000/value):0,down=value>0?Math.ceil(1000/value):0;
    return {value,level,max,up,down,upkeep:down*level};
  }

  function flightAction(side){
    const unit=active(side);
    const mover=resolveV39MountedPair(faction(side),unit?.id)?.mount??unit;
    if(!alive(unit)||!alive(mover)||mover.worldId!==worldId)return null;
    const stats=flightStats(mover);
    if(!stats.value)return null;
    const available=!isV39UnitWaiting(mover,turn())&&!getV39ActionBlock(mover,turn(),'move')&&!isV39GrappleMovementBlocked(unit,state,map);
    return {...stats,available,mover};
  }

  function changeFlight(side,ascend){
    const flight=flightAction(side);
    return !!flight&&move(side,flight.mover.x,flight.level+(ascend?1:-1));
  }

  // Only the post-recovery pass pays upkeep. Other state changes can end flight for free.
  function settleFlight(payingSide=null){
    // Settle lower units first when more than one flyer loses altitude together.
    const ids=Object.keys(map.gachaAltitudes).sort((a,b)=>map.gachaAltitudes[a]-map.gachaAltitudes[b]);
    for(const id of ids){
      const side=state.players.findIndex(p=>p.factionState.units.some(u=>String(u.id)===id));
      const owner=side<0?null:faction(side),unit=owner?.units.find(u=>String(u.id)===id);
      if(!unit||!alive(unit)||unit.worldId!==worldId||unit.mountId){
        delete map.gachaAltitudes[id];
        continue;
      }
      const fromLevel=map.gachaAltitudes[id];
      const pay=side===payingSide;
      const {value,level,upkeep}=flightStats(unit);
      const forced=!value||pay&&unitCurrentAp(unit)<upkeep;
      if(forced){
        report(`${unit.name}：${value?'維持AP不足':'飛行値0'}で強制着地`);
        delete map.gachaAltitudes[id];
      }else{
        map.gachaAltitudes[id]=level;
        if(pay)writeFaction(side,{...owner,units:owner.units.map(u=>u===unit?setAp(u,unitCurrentAp(u)-upkeep):u)});
      }
      if(multiBattle&&map.gachaAltitude(unit)<fromLevel){
        const hit=resolveV39GachaLanding(state,map,side,unit,fromLevel,reserveWorldId);
        if(!hit)continue;
        const current=withFaction(state,side,{...faction(side),units:hit.units});
        // Reconcile casualties and reserves without charging upkeep a second time.
        update({players:current.players},false);
        for(const member of hit.units){
          if(!alive(member)||member.worldId!==worldId)delete map.gachaAltitudes[member.id];
        }
        if(onCombatLog)onCombatLog({summary:hit.summary,entries:hit.entries},turn());
        else report(hit.summary);
      }
    }
  }
  const announcedSummaries=new Set();
  function awardDefeatExperience(previous){
    const opponents=faction(1).units;
    const wiped=!opponents.some(alive);
    const aliveBefore=new Set(faction(1,previous).units.filter(unit=>alive(unit)||isV39RevenantDown(unit)).map(enemy=>enemy.id));
    const defeated=opponents.filter(enemy=>originalOpponents.has(enemy.id)
      &&aliveBefore.has(enemy.id)&&!alive(enemy)&&(wiped||!isV39RevenantDown(enemy))&&!rewardedDefeats.has(enemy.id));
    if(!defeated.length)return;
    const party=faction(0);
    const baseRewards=defeated.map(enemy=>resolveV39GachaDefeatReward(originalOpponents.get(enemy.id)));
    const fighting=unit=>multiBattle?unit.worldId===worldId:unit.id===party.selectedUnitId;
    const reserveCount=party.units.filter(unit=>initialIds.has(unit.id)&&alive(unit)&&!fighting(unit)).length;
    const awards=[];
    const replacement=party.units.map(unit=>{
      if(!initialIds.has(unit.id)||!alive(unit))return unit;
      const share=fighting(unit)?1:0.5/Math.max(1,reserveCount);
      const level=Math.max(1,Math.floor(Number(unit.level??unit.Lv)||1));
      const amount=baseRewards.reduce((sum,reward)=>{
        const levelDiff=Math.max(0,level-reward.level-2);
        const correction=Math.max(0.01,Math.pow(0.8,levelDiff));
        return sum+Math.floor(reward.exp*share*correction);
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
    onV39AttackRetreat(id,path){
      const side=playerKeys.findIndex((_,i)=>active(i)?.id===id);
      if(side>=0)queueMicrotask(()=>onMovement?.(side,path.map(p=>p.x),path.at(-1).x,{retreat:true,unitId:id}));
    },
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
  const footprint=(unit,anchor=unit)=>getV39UnitFootprint(unit,map,state,anchor);
  const fighterImageSize=(unit,snapshot=state)=>resolveV39GachaFighterImageSize({SIZ:map.resolveUnitSiz(unit,snapshot)});

  // 残りAPや他ユニットによる停止制限とは別に、着地後の1歩の消費を表示する。
  function groundStepCosts(side){
    const unit=active(side);
    const mover=resolveV39MountedPair(faction(side),unit.id)?.mount??unit;
    const ground={...map,gachaAltitudes:{...map.gachaAltitudes,[mover.id]:0}};
    const cells=getV39UnitFootprint(mover,ground,state);
    const step=dx=>Math.max(...cells.map(({x,y})=>x+dx<0||x+dx>=map.w?Infinity:
      resolveV39UnitMovementStepCost(ground,x,y,x+dx,y,mover,state)));
    return {left:step(-1),right:step(1),mounted:mover.id!==unit.id};
  }

  function movement(side,snapshot=state,ascent=null){
    const unit=active(side,snapshot);
    const mover=resolveV39MountedPair(faction(side,snapshot),unit?.id)?.mount??unit;
    if(!alive(unit)||getV39ActionBlock(mover,turn(),'move')||isV39UnitWaiting(mover,turn())||isV39GrappleMovementBlocked(unit,snapshot,map))return null;
    const group=resolveV39SquadMovementGroup(faction(side,snapshot),unit.id,{followFormation:false});
    if(!group.ok)return null;
    // Manual enemy control must use the mover's side even before move() selects it.
    const movementState=snapshot.activePlayerId===playerKeys[side]?snapshot:{...snapshot,activePlayerId:playerKeys[side]};
    const field=ascent?{...map,gachaAltitudes:{...map.gachaAltitudes,[mover.id]:ascent.level}}:map;
    const plan=buildReachablePlan(field,group,group.moveAp-(ascent?.cost??0),{state:movementState,isVisible:()=>true});
    return {group,plan};
  }

  // Ascend at the origin and descend at the destination. Descents reuse the
  // current flight path, with their AP reserved before accepting a stop.
  function movementOptions(side,requestedLevel){
    const current=movement(side);
    if(!current?.plan.clickable)return null;
    const {group}=current;
    const start=map.gachaAltitude(group.leader);
    const height=map.gachaBodyHeight(group.leader);
    const allies=faction(side).units.filter(u=>u.id!==group.leader.id&&!u.mountId&&alive(u)&&u.worldId===worldId)
      .map(unit=>({level:map.gachaAltitude(unit),height:map.gachaBodyHeight(unit),columns:footprint(unit).map(t=>t.x)}));
    const offsets=footprint(group.leader).map(t=>t.x-group.x);
    // Vertical moves sweep every intermediate layer, including a descent after flight.
    const clearVertical=(x,level)=>allies.every(ally=>
      gachaVerticalGap(Math.min(start,level),height+Math.abs(level-start),ally.level,ally.height)>0
      ||!offsets.some(dx=>ally.columns.includes(x+dx)));
    const flight=flightAction(side);
    const levels=Array.from({length:V39_GACHA_LAYERS},()=>new Map());
    for(const [level,stops] of levels.entries()){
      if(requestedLevel!==undefined&&requestedLevel!==level)continue;
      const altitude=level-start;
      if(altitude&&(!flight?.available||level>flight.max))continue;
      const extra=altitude?Math.abs(altitude)*(altitude>0?flight.up:flight.down):0;
      if(extra>group.moveAp)continue;
      if(altitude>0&&!clearVertical(group.x,level))continue;
      const route=altitude>0?movement(side,state,{level,cost:extra}):current;
      for(const [cell,key] of route.plan.clickable){
        if(altitude<0&&!clearVertical(Number(key.split(',')[0]),level))continue;
        const cost=route.plan.costs.get(key)+extra;
        if(cost<=group.moveAp)stops.set(Number(cell.split(',')[0]),{route,key,cost,altitude,level,group});
      }
      if(altitude&&clearVertical(group.x,level))stops.set(group.x,{cost:extra,altitude,level,group});
    }
    return {levels,start,flight,group,height};
  }
  function prepareMove(side,{group,plan},key,snapshot,cost=plan.costs.get(key)){
    const x=Number(key.split(',')[0]);
    const frames=pathTo(plan,group,{x,y:0}).map(point=>plan.formations.get(point.x+','+point.y));
    const result=applyV39SquadMovement(faction(side,snapshot),group,{x,y:0,positions:plan.formations.get(key),frames},cost,snapshot);
    if(!result.ok)return null;
    const next={...result.faction,units:result.faction.units.map(unit=>unit.id===result.faction.selectedUnitId
      ?{...unit,position:[unit.x,unit.y],lastMovedTurn:turn()}:unit)};
    const path=frames.map(formation=>formation?.find(position=>position.id===group.leader.id)?.x).filter(Number.isFinite);
    return {next,cost,path,x};
  }

  function applyZoneHits(options){
    const next=combat.applyDamageZones(state,map,options);
    if(next!==state)update({players:next.players});
  }

  function move(side,tile,level=map.gachaAltitude(active(side))){
    if(!isApActor(side))return false;
    if(!Number.isInteger(level)||level<0||level>=V39_GACHA_LAYERS)return false;
    select(side);
    const option=movementOptions(side,level)?.levels[level].get(tile);
    if(!option)return false;
    const {group,altitude,cost}=option;
    const step=option.key?prepareMove(side,option.route,option.key,state,cost):null;
    if(option.key&&!step)return false;
    combat.clearPendingAction(playerKeys[side],active(side).id,'move');
    const previous=state,owner=faction(side);
    if(step)writeFaction(side,{...owner,units:step.next.units,squads:step.next.squads});
    else writeFaction(side,{...owner,units:owner.units.map(unit=>unit.id===group.leader.id
      ?setAp(unit,unitCurrentAp(unit)-cost):unit)});
    if(level)map.gachaAltitudes[group.leader.id]=level;
    else delete map.gachaAltitudes[group.leader.id];
    if(altitude)reconcileV39RestraintLinks(previous,state,map);
    onMovement?.(side,step?.path??[group.x],step?.x??group.x,{altitude});
    if(step){
      applyZoneHits({previous});
      refillAfterReposition();
    }
    const label=altitude>0?'上昇':altitude<0?level?'下降':'着地':level?'飛行':'移動';
    report(label+(level?' 高度'+level:'')+' AP-'+cost);
    return true;
  }
  // Project the victim only while resolving a command, then put it back without restoring its spent AP.
  function order(side,row,run,fallback){
    if(issuingOrder||!isApActor(side))return fallback;
    const caster=active(side),previous=state,owner=playerKeys[side];
    const view=controlView(state,owner),team=faction(side,view);
    const pawn=team.units.find(u=>u.id===row.pawnId&&u.mindControl?.caster===caster.id&&Object.hasOwn(u,'controlledFrom'));
    if(!pawn)return fallback;
    const command=row.orderName&&resolveV39CombatCommands(pawn).find(r=>r.名前===row.orderName);
    if(row.orderName&&!command)return fallback;
    issuingOrder=true;
    state=withFaction(view,side,{...team,selectedUnitId:pawn.id});
    try{return run(command,pawn);}
    finally{
      const restored=restoreControlPatch(previous,state);
      state=withFaction(restored,side,{...faction(side,restored),selectedUnitId:caster.id});
      issuingOrder=false;
    }
  }
  function actions(side,snapshot=state,currentUnit){
    const unit=active(side,snapshot);
    if(!alive(unit))return [];
    const pending=faction(side,snapshot).combatRuntime.pendingActionsByUnitId?.[unit.id];
    if(pending?.aimAfterCast)return describeV39Cast(pending,turn()).ready?[pending.skillRow]:[];
    if(isV39CastAttackLocked(snapshot,unit.id,turn()))return [];
    const adjusted=currentUnit??resolveV39CurrentUnitAbilities(unit,{state:snapshot,mapData:map});
    const summons=getV39SummonEntries(adjusted).map(entry=>entry.row).filter(isV39MountedSummonSkill);
    const commands=isV39Frenzied(adjusted,turn())?resolveAttackRows(adjusted):resolveV39CombatCommands(adjusted);
    const result=[...commands.filter(row=>hasV39SkillWeapon(adjusted,row)).map(gachaWeatherCommand),...summons];
    if(!issuingOrder){
      const pawn=faction(1-side,snapshot).units.find(u=>u.mindControl?.caster===unit.id&&controlActive(u,snapshot));
      if(pawn){
        result.push({名前:'支配・移動',行動:'A',対象:'地点',pawnId:pawn.id});
        for(const skill of resolveV39CombatCommands(pawn))result.push({...skill,名前:'支配・'+skill.名前,pawnId:pawn.id,orderName:skill.名前});
      }
    }
    return result;
  }

  const fusionTargets=(side,row)=>combat.fusionTargets(state,map,active(side),row);
  function canAim(side,row,snapshot=state){
    if(row.pawnId)return order(side,row,skill=>skill?canAim(side,skill):!!movement(side),false);
    if(!isApActor(side))return false;
    const owner=faction(side,snapshot),unit=active(side,snapshot);
    if(isV39SquadAction(row)&&!getV39SquadTargets(unit,row,snapshot).length)return false;
    if(isV39MountedSummonSkill(row)){
      if(getV39ActionBlock(unit,snapshot.timeline.turnNumber,'skill',row))return false;
      return inspectV39Summon({...snapshot,activePlayerId:playerKeys[side]},playerKeys[side],unit.id,row.名前,map).available;
    }
    if(isV39SlimeSplit(row)&&!splitCountLimit(unit,row))return false;
    if(isV39SlimeFusion(row)&&!fusionTargets(side,row).length)return false;
    if((isV39CorpseTargetSkill(row)||row.効果==='呪詛炸裂')&&!combat.targetableTiles(map,unit,row,snapshot).size)return false;
    const pending=owner.combatRuntime.pendingActionsByUnitId?.[unit.id];
    const {releaseCast}=resolveV39CastSelection(pending,row.名前,turn());
    if(testMagic?.has(row.__preparationSource??row)&&!releaseCast&&(pending?.aimAfterCast||isV39CastAttackLocked(snapshot,unit.id,turn())))return false;
    return combat.canPreviewAttack(owner,unit,row,snapshot,{releaseCast});
  }

  function carryPlan(side,row,snapshot=state){
    const unit=active(side,snapshot);
    if(!row||!unit||faction(side,snapshot).combatRuntime.pendingActionsByUnitId?.[unit.id])return null;
    const cost=resolveAttackApCost(row,unit),opening=v39OpeningAp(unit,cost);
    return cost>opening?{opening,remaining:cost-opening}:null;
  }
  function commandNamed(side,name){
    return actions(side).find(skill=>skill.名前===name)||
      (name?.startsWith('願い・')?wishChoices(active(side)).find(skill=>skill.名前===name):undefined);
  }
  function prepareSkill(side,row){
    const skillRow=testMagic?.has(row?.__preparationSource??row)?row:commandNamed(side,row?.名前);
    if(!carryPlan(side,skillRow)||!canAim(side,skillRow))return false;
    select(side);
    return combat.executeFactionAttack({playerId:playerKeys[side],attackerId:active(side).id,skillRow});
  }
  function cancelPreparation(side){
    if(!isApActor(side))return false;
    const id=active(side).id;
    if(faction(side).combatRuntime.pendingActionsByUnitId?.[id]?.apRemaining==null)return false;
    combat.clearPendingAction(playerKeys[side],id,'cast-user-cancelled');
    report('構えを解除しました（AP返還なし）');
    return true;
  }

  function chargeActions(side,snapshot=state){
    const unit=active(side,snapshot);
    return actions(side,snapshot).filter(row=>!resolveV39RetreatPercent(row)&&!isV39MountedSummonSkill(row)&&!isV39SlimeFusion(row)&&!isV39CorpseTargetSkill(row)&&!isV39ExplicitSelfTarget(row)&&!isV39CastingMagic(row)&&!isV39SupportSkill(row,unit)
      &&resolveV39ChargeSpec(row));
  }

  function chargePlans(side,rows,snapshot=state,targetUnitId){
    const unit=active(side,snapshot);
    rows=rows.filter(row=>resolveV39ChargeSpec(row)&&!requiresV39Grapple(row)&&!v39GrappleAttackTarget(unit,row,snapshot,map));
    const targets=(targetUnitId?[faction(1-side,snapshot).units.find(member=>member.id===targetUnitId)]
      .filter(member=>alive(member)&&member.worldId===worldId).map(target=>perceivedTarget(map,unit,target,turn()))
      :targetsFor(side,snapshot)).filter(t=>t.id!==charmSource(unit));
    const plans=new Map();
    if(!rows.length||!alive(unit)||!targets.length)return plans;
    const minimums=new Map(rows.map(row=>[row,v39MinimumChargeDistance(row)]));
    const targetCount=new Set(targets.flatMap(enemy=>rows.flatMap(row=>combat.attackTargetFootprint(map,unit,enemy,row,snapshot).map(tile=>tile.x)))).size;
    function inspect(position,step){
      const attacker=active(side,position);
      const travelled=step?Math.abs(step.x-unit.x):0;
      // 後ろへ離れたり、飛行で相手を通り越したりして助走を稼がない。
      const ahead=step?targets.filter(enemy=>(step.x-unit.x)*(enemy.x-step.x)>0):targets;
      if(!ahead.length)return;
      for(const row of rows){
        if(travelled<minimums.get(row)||!canAim(side,row,position))continue;
        const range=combat.targetableTiles(map,attacker,row,position);
        let charge;
        for(const enemy of ahead)for(const target of combat.attackTargetFootprint(map,attacker,enemy,row,position)){
          const key=target.x+','+target.y;
          if(plans.has(key)||!range.has(key)||!matchesGachaAltitude(row,map.gachaAltitude(enemy)))continue;
          const area=combat.buildAreaScaleMap(map,attacker,target,row,0,position);
          const fence=area.ray?.structure?.kind==='柵'?area.ray.structure:null;
          const scale=fence?area.structureScales.get(fence.id):area.footprintScale?.(enemy);
          if(area.has(key)&&scale!==undefined){
            charge??=planV39ChargePower(attacker,row,travelled,position,map);
            plans.set(key,{row,step,charge,position,scale,fence,enemy});
          }
        }
      }
    }
    inspect(snapshot,null);
    if(plans.size===targetCount)return plans;
    const mover=resolveV39MountedPair(faction(side,snapshot),unit.id)?.mount??unit;
    if(!attackMovementValue(mover,snapshot,map))return plans;
    const route=movement(side,snapshot);
    if(!route)return plans;
    const stops=[...route.plan.stops].filter(key=>key!==unit.x+','+unit.y)
      .sort((a,b)=>route.plan.costs.get(a)-route.plan.costs.get(b));
    // 攻撃前のAPで移動範囲を決め、突撃スキルの移動分は追加消費しない。
    function inspectStop(key){
      const step=prepareMove(side,route,key,snapshot,0);
      // The gacha field is a single row; each consecutive anchor must advance
      // exactly one tile in the direction of the selected destination.
      if(step){
        const beforeMount=resolveV39MountedPair(faction(side,snapshot),unit.id);
        const afterMount=resolveV39MountedPair(step.next,unit.id);
        if(beforeMount&&(!afterMount||getV39ActionBlock(afterMount.mount,turn(),'move')))return;
        const direction=Math.sign(step.x-unit.x);
        const path=step.path[0]===unit.x?step.path:[unit.x,...step.path];
        if(path.at(-1)===step.x&&path.every((x,index)=>!index||x-path[index-1]===direction))
          inspect(withFaction(snapshot,side,step.next),step);
      }
    }
    for(const key of stops){
      inspectStop(key);
      if(plans.size===targetCount)break;
    }
    return plans;
  }

  function chargeTargets(side,row,targetUnitId){
    const plans=chargePlans(side,chargeActions(side).filter(skill=>skill.名前===row.名前),state,targetUnitId);
    for(const plan of plans.values()){
      const attacker=resolveV39CurrentUnitAbilities(active(side,plan.position),{state:plan.position,mapData:map});
      const chargedRow={...plan.row,gachaChargePowerMultiplier:plan.charge.powerMultiplier};
      plan.attackPower=resolveAttackPower(chargedRow,attacker);
      plan.attackAp=faction(side).combatRuntime.pendingActionsByUnitId?.[attacker.id]?.aimAfterCast?0:resolveAttackApCost(plan.row,attacker);
    }
    return plans;
  }

  function charge(side,row,tile,shares,targetUnitId){
    if(!isApActor(side))return false;
    if(carryPlan(side,row))return prepareSkill(side,row);
    const plan=chargeTargets(side,row,targetUnitId).get(tile+',0');
    if(!plan)return false;
    const original=state;
    select(side);
    if(plan.step)writeFaction(side,plan.step.next);
    const attackerId=active(side).id;
    if(plan.step&&map.damageZones.length){
      applyZoneHits({previous:original});
      // A casualty or replacement cannot carry out the original unit's attack.
      if(active(side)?.id!==attackerId||!alive(active(side))){
        onMovement?.(side,plan.step.path,plan.step.x,{unitId:attackerId});
        return true;
      }
    }
    // Travel is a separate presentation phase; skill/method overrides belong to the attack.
    const motion=getV39UnitMotion("charge");
    const travel=!!plan.step;
    let success;
    chargeMotion={id:attackerId,travel};
    try{
      success=combat.executeFactionAttack({playerId:playerKeys[side],attackerId,
        skillRow:{...plan.row,gachaChargePowerMultiplier:plan.charge.powerMultiplier,chargeEvasionPercent:plan.charge.evasionPercent},target:{x:tile,y:0},
        targetUnitId});
    }finally{chargeMotion=null;}
    if(!success){
      state=original;
      return false;
    }
    if(plan.step)onMovement?.(side,plan.step.path,plan.step.x,{charge:travel?motion:null,unitId:attackerId});
    return true;
  }

  let firstSide=savedMatch?.firstSide??null;
  // Size a new battlefield once, using the actual footprints including mounts.
  function deployTeams(){
    const teams=[0,1].map(side=>{
      const owner=faction(side);
      const team=owner.units.filter(unit=>alive(unit)&&resolveV39MountedPair(owner,unit.id)?.mount.id!==unit.id)
        .slice(0,V39_GACHA_DEPLOY_LIMIT);
      const widths=team.map(unit=>footprint(resolveV39MountedPair(owner,unit.id)?.mount??unit).length);
      return {team,widths,total:widths.reduce((sum,width)=>sum+width,0)};
    });
    const [leftTeam,rightTeam]=teams;
    const width=gachaFieldTiles(true,savedMatch?.map?.w,leftTeam.total+rightTeam.total);
    if(width>map.w){
      map.w=width;
      map.grid[0]=Array(width).fill(map.grid[0][0]);
    }
    const boundary=Math.max(leftTeam.total+V39_GACHA_FRONT_GAP,
      Math.min(map.w/2,map.w-rightTeam.total-V39_GACHA_FRONT_GAP));
    for(const [side,{team,widths,total}] of teams.entries()){
      const owner=faction(side);
      const spare=(side?map.w-boundary:boundary)-total;
      const front=V39_GACHA_FRONT_GAP;
      const spacing=team.length>1&&!roster[0]?.illusionTest?Math.min(1,Math.floor((spare-front)/(team.length-1))):0;
      let distance=front;
      const anchors=new Map();
      team.forEach((unit,index)=>{
        const width=widths[index];
        const left=side?boundary+distance:boundary-distance-width;
        const x=left+gachaFootprintLeftOffset(width);
        anchors.set(unit.id,x);
        if(unit.mountId)anchors.set(unit.mountId,x);
        distance+=width+spacing;
      });
      writeFaction(side,{...owner,selectedUnitId:team[0]?.id??owner.selectedUnitId,units:owner.units.map(unit=>{
        const x=anchors.get(unit.id)??-1;
        return {...unit,x,y:0,position:[x,0],worldId:x<0?reserveWorldId:worldId};
      })});
    }
  }
  function prepareStart({randomTie=false}={}){
    if(firstSide!==null)return firstSide;
    if(multiBattle)deployTeams();
    if(roster[0]?.illusionTest){
      // 初手で双方から届く空きマスを中央に残し、隊列ごと移動。
      for(const side of [0,1]){
        const edge=footprint(active(side)).at(side?0:-1).x;
        const offset=Math.floor(map.w/2)+(side?1:-1)-edge;
        const owner=faction(side);
        writeFaction(side,{...owner,units:owner.units.map(unit=>{
          if(unit.worldId!==worldId)return unit;
          const x=unit.x+offset;
          return {...unit,x,position:[x,unit.y]};
        })});
      }
    }
    if(clock){
      for(const side of [0,1]){
        const owner=faction(side);
        writeFaction(side,{...owner,units:owner.units.map(unit=>alive(unit)?setAp(unit,AP_INTERVAL):unit)});
      }
      clock.begin(apQueue()[0]);
      firstSide=clock.actor.side;
      selectUnit(firstSide,clock.actor.id);
    }else{
      const speed=side=>resolveV39UnitMovementValue(resolveV39CurrentUnitAbilities(active(side),{state,mapData:map}));
      const difference=speed(1)-speed(0);
      firstSide=difference>0||(randomTie&&difference===0&&Math.random()<.5)?1:0;
    }
    select(firstSide);
    if(multiBattle||roster[0]?.illusionTest)return firstSide;
    const fighters=[active(0),active(1)];
    const widths=fighters.map(unit=>footprint(unit).length);
    const spare=map.w-widths[0]-widths[1];
    let fallback=null;
    for(let gap=spare;gap>=0;gap--){
      const left=Math.floor((spare-gap)/2);
      const anchors=[left+gachaFootprintLeftOffset(widths[0]),left+widths[0]+gap+gachaFootprintLeftOffset(widths[1])];
      if(fighters.some((unit,side)=>!getV39UnitFootprint(unit,map,state,{x:anchors[side],y:0})
        .every(tile=>canUnitEnterV39Tile(map,tile.x,tile.y,unit))))continue;
      let position=state;
      for(const [side,x] of anchors.entries()){
        const current=faction(side,position);
        const pair=resolveV39MountedPair(current,current.selectedUnitId);
        const ids=new Set(pair?[pair.rider.id,pair.mount.id]:[current.selectedUnitId]);
        position=withFaction(position,side,{...current,units:current.units.map(unit=>ids.has(unit.id)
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
    if(row.pawnId)return order(side,row,(skill,pawn)=>{
      if(skill)return range(side,skill);
      const z=map.gachaAltitude(pawn);
      return new Map([...(movementOptions(side,z)?.levels[z]?.keys()||[])].map(x=>[x+',0',{x,y:0}]));
    },new Map());
    if(row.行動==="Q"||isV39MountedSummonSkill(row)){
      const unit=active(side);
      return new Map(canAim(side,row)?[[`${unit.x},0`,{x:unit.x,y:0}]]:[]);
    }
    if(!requiresV39Grapple(row)&&resolveV39ChargeSpec(row))return chargeTargets(side,row);
    select(side);
    const unit=active(side),tiles=combat.targetableTiles(map,unit,row,state);
    if(isV39EdgeDefense(row)){
      // 一列の戦場では選択マスの敵側の辺に設置する。
      const direction=Math.sign((targetsFor(side)[0]??active(1-side)).x-unit.x);
      for(const [key,tile] of tiles){
        const facing=v39DefenseNeighbors(tile).findIndex(p=>p.y===0&&p.x===tile.x+direction);
        const structure=facing>=0&&createV39DefenseStructure(map,tile,row,unit,turn(),facing);
        if(!structure)tiles.delete(key);
        else tiles.set(key,{...tile,defenseFacing:facing,edge:structure.edge});
      }
    }
    if(resolveV39RetreatPercent(row)){
      const pending=faction(side).combatRuntime.pendingActionsByUnitId?.[unit.id];
      const attackAp=pending?.aimAfterCast&&pending.skillName===row.名前?0:resolveAttackApCost(row,unit);
      const attackPower=resolveAttackPower(row,resolveV39CurrentUnitAbilities(unit,{state,mapData:map}));
      const targets=new Set(targetsFor(side).flatMap(enemy=>combat.attackTargetFootprint(map,unit,enemy,row,state).map(t=>t.x)));
      for(const [key,tile] of tiles){
        if(!targets.has(tile.x)){tiles.delete(key);continue;}
        const move=planV39Retreat(state,map,unit,row,tile,attackAp);
        tiles.set(key,{...tile,attackAp,attackPower,retreat:true,step:{cost:move?.cost??0,path:move?.path.map(p=>p.x)??[unit.x]}});
      }
    }
    return tiles;
  }

  function cancelSustain(side,key,name){
    if(!isApActor(side))return false;
    const owner=state.players[side];
    const next=cancelV39SustainedEffect(owner,active(side).id,key,name,turn());
    if(!next)return false;
    writeFaction(side,next);
    return true;
  }
  const usesArea=(side,row)=>combat.isAreaAttack(row,active(side),state,map);
  function previewArea(side,row,x,z,segmentStart){
    return combat.buildAreaScaleMap(map,active(side),{x,y:0,z,segmentStart},row,0,state);
  }
  function attack(side,row,tile,shares,targetUnitId,z,segmentStart,weatherChoice){
    if(row.pawnId)return order(side,row,skill=>skill?attack(side,skill,tile,shares,targetUnitId,z,segmentStart,weatherChoice):move(side,tile),false);
    if(!isApActor(side))return false;
    // Test actions are selected explicitly. Never add the catalogue to AI or learned actions.
    const skillRow=testMagic?.has(row.__preparationSource??row)?(canAim(side,row)?row:null):commandNamed(side,row.名前);
    if(carryPlan(side,skillRow))return prepareSkill(side,skillRow);
    if(skillRow&&isV39MountedSummonSkill(skillRow)){
      if(tile!==active(side).x)return false;
      select(side);
      const result=summonV39Units(state,playerKeys[side],active(side).id,skillRow.名前,map);
      if(!result.ok)return false;
      update({players:result.state.players});
      void host.playV39MapEffect(result.effectRequest);
      report(result.message);
      return true;
    }
    if(skillRow&&resolveV39ChargeSpec(skillRow)&&!v39GrappleAttackTarget(active(side),skillRow,state,map))return charge(side,skillRow,tile,shares,targetUnitId);
    const aim=skillRow&&range(side,skillRow).get(`${tile},0`);
    if(!aim)return false;
    if(z!==undefined&&(!Number.isInteger(z)||z<0||z>=V39_GACHA_LAYERS||aim.targetLevels&&!aim.targetLevels.has(z)))return false;
    return combat.executeFactionAttack({playerId:playerKeys[side],attackerId:active(side).id,skillRow,target:{x:tile,y:0,z,segmentStart},shares,targetUnitId,defenseFacing:aim.defenseFacing,weatherChoice});
  }

  const swapCost=side=>alive(active(side))?swapAp:0;

  function freeAnchor(side,incoming,origin,exclude=[],nearbyOnly=false,restoredAltitude=null){
    const body=resolveV39MountedPair(faction(side),incoming.id)?.mount??incoming;
    const height=map.gachaBodyHeight(body);
    const overlaps=unit=>restoredAltitude===null?map.gachaAltitude(unit)<height
      :gachaVerticalGap(restoredAltitude,height,map.gachaAltitude(unit),map.gachaBodyHeight(unit))===0;
    const blocked=new Set([0,1].flatMap(index=>faction(index).units
      .filter(unit=>unit.worldId===worldId&&alive(unit)&&!exclude.includes(unit.id)
        &&(index!==side||!unit.mountId&&overlaps(unit)))
      .flatMap(unit=>footprint(unit).map(tile=>tile.x))));
    if(map.w-blocked.size<footprint(body).length)return null;
    const positions=Array.from({length:map.w},(_,x)=>x)
      .filter(x=>!nearbyOnly||Math.abs(x-origin)<=1)
      .sort((a,b)=>Math.abs(a-origin)-Math.abs(b-origin)||(side?b-a:a-b));
    for(const x of positions){
      const tiles=getV39UnitFootprint(body,map,state,{x,y:0});
      // Keep a valid checkpoint position even if terrain has changed since arrival.
      if(!isV39FootprintOnMap(tiles,map)||tiles.some(tile=>blocked.has(tile.x)))continue;
      if(x===origin&&restoredAltitude!==null)return x;
      if(tiles.some(tile=>!canUnitEnterV39Tile(map,tile.x,tile.y,body)))continue;
      if(map.defenseStructures.some(w=>w.hp>0&&w.edge&&tiles.some(t=>t.x===w.edge.from.x)&&tiles.some(t=>t.x===w.edge.to.x)))continue;
      return x;
    }
    return null;
  }

  // A changed footprint can cross an edge or overlap an airborne ally on resume.
  if(savedMatch?.state&&(savedMatch.bodyShapeVersion??0)<bodyShapeVersion){
    for(const side of [0,1])for(const member of deployed(side)){
      if(!alive(member))continue;
      const owner=faction(side);
      const pair=resolveV39MountedPair(owner,member.id);
      const body=pair?.mount??member;
      const ids=pair?[pair.rider.id,body.id]:[body.id];
      const x=freeAnchor(side,body,body.x,ids,false,map.gachaAltitude(body));
      if(x===null||x===body.x)continue;
      writeFaction(side,{...owner,units:owner.units.map(unit=>ids.includes(unit.id)
        ?{...unit,x,position:[x,unit.y]}:unit)});
    }
  }

  function refillAfterReposition(){
    if(multiBattle)for(const side of [0,1])refill(side,state);
  }

  function refill(side,previous){
    const before=deployed(side,previous);
    const origins=before.filter(unit=>!faction(side).units.some(next=>next.id===unit.id&&alive(next))).map(unit=>unit.x);
    const team=deployed(side);
    const waiting=team.length<V39_GACHA_DEPLOY_LIMIT&&faction(side).units.some(unit=>unit.worldId===reserveWorldId&&alive(unit));
    if(!waiting&&!origins.length&&team.length===before.length&&team.every(unit=>before.some(old=>old.id===unit.id))
      &&alive(active(side))&&active(side).worldId===worldId)return;
    // A revived unit cannot occupy a slot or tile already taken by a replacement.
    const priorIds=new Set(before.map(unit=>unit.id));
    for(const member of team){
      if(priorIds.has(member.id)||!isV39RevenantDown(faction(side,previous).units.find(unit=>unit.id===member.id)))continue;
      const x=deployed(side).length>V39_GACHA_DEPLOY_LIMIT?null:freeAnchor(side,member,member.x,[member.id]);
      const owner=faction(side);
      writeFaction(side,{...owner,units:owner.units.map(unit=>unit.id===member.id?
        {...unit,x:x??-1,position:[x??-1,0],worldId:x===null?reserveWorldId:worldId}:unit)});
    }
    let vacancies=V39_GACHA_DEPLOY_LIMIT-deployed(side).length;
    for(const candidate of faction(side).units){
      if(vacancies<=0)break;
      if(candidate.worldId!==reserveWorldId||!alive(candidate))continue;
      const owner=faction(side);
      const incoming=owner.units.find(unit=>unit.id===candidate.id);
      if(incoming.worldId!==reserveWorldId)continue;
      const x=freeAnchor(side,incoming,origins[0]??(side?map.w-1:0));
      if(x===null)continue;
      vacancies--;
      origins.shift();
      const pair=resolveV39MountedPair(owner,incoming.id);
      const ids=pair?[pair.rider.id,pair.mount.id]:[incoming.id];
      writeFaction(side,{...owner,units:owner.units.map(unit=>ids.includes(unit.id)
        ?{...unit,x,y:0,position:[x,0],worldId}:unit)});
    }
    if(!alive(active(side))||active(side).worldId!==worldId){
      const next=deployed(side)[0]??active(side)??faction(side).units[0];
      if(next)writeFaction(side,{...faction(side),selectedUnitId:next.id});
    }
  }

  function swapPosition(side,incoming){
    const outgoing=active(side),other=active(1-side);
    if(!incoming||incoming.id===outgoing.id||!alive(incoming))return null;
    const pair=resolveV39MountedPair(faction(side),outgoing.id);
    if(pair&&[pair.rider.id,pair.mount.id].includes(incoming.id))return outgoing.x;
    if((!clock||alive(outgoing))&&isV39GrappleMovementBlocked(outgoing,state,map))return null;
    if(multiBattle&&incoming.worldId===worldId)return null;
    if(alive(outgoing)&&(!isApActor(side)||unitCurrentAp(outgoing)<swapAp||faction(side).lastSwapTurn===activation()))return null;
    if(multiBattle)return freeAnchor(side,incoming,outgoing.x,pair?[pair.rider.id,pair.mount.id]:[outgoing.id],alive(outgoing));
    const blocked=new Set(alive(other)?footprint(other).map(tile=>tile.x):[]);
    const nearby=[outgoing.x,outgoing.x-1,outgoing.x+1];
    if(!alive(outgoing)){
      const alternatives=Array.from({length:map.w},(_,x)=>x)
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
    if((!clock||alive(active(side)))&&frenzied(side))return false;
    const before=faction(side),outgoing=active(side),incoming=before.units.find(unit=>unit.id===id);
    const x=swapPosition(side,incoming);
    if(x===null)return false;
    const pair=resolveV39MountedPair(before,outgoing.id);
    if(pair&&[pair.rider.id,pair.mount.id].includes(id)){
      select(side);
      writeFaction(side,{...before,selectedUnitId:id});
      clock?.switchActor(id);
      return true;
    }
    select(side);
    combat.clearPendingAction(playerKeys[side],outgoing.id,'gacha-swap');
    const cost=swapCost(side);
    const latest=faction(side);
    const incomingPair=resolveV39MountedPair(latest,id);
    const incomingIds=new Set(incomingPair?[incomingPair.rider.id,incomingPair.mount.id]:[id]);
    const outgoingIds=new Set(pair?[pair.rider.id,pair.mount.id]:[outgoing.id]);
    writeFaction(side,{...latest,selectedUnitId:id,lastSwapTurn:cost?activation():latest.lastSwapTurn,
      units:latest.units.map(unit=>incomingIds.has(unit.id)?{...unit,x,y:0,position:[x,0],worldId}
        :outgoingIds.has(unit.id)?setAp({...unit,x:-1,y:0,position:[-1,0],worldId:reserveWorldId},unitCurrentAp(unit)-(unit.id===outgoing.id?cost:0)):unit)});
    refillAfterReposition();
    settleFlight();
    report(`${incoming.name}が出撃${cost?` / AP-${cost}`:''}`);
    return true;
  }
  function grapple(side,key){
    if(!isApActor(side))return false;
    const result=resolveV39GrappleAction(state,map,playerKeys[side],active(side).id,key);
    if(!result)return false;
    update({players:result.players});
    report(result.message);
    return true;
  }

  function dismount(side){
    if(!isApActor(side))return false;
    const pair=resolveV39MountedPair(faction(side),active(side).id);
    if(!pair)return false;
    // Dismounting sends the horse to the reserves.
    const next=releaseV39Mount(faction(side),pair.rider.id);
    writeFaction(side,{...next,selectedUnitId:pair.rider.id,units:next.units.map(unit=>unit.id===pair.mount.id
      ?{...unit,x:-1,y:0,position:[-1,0],worldId:reserveWorldId}:unit)});
    settleFlight();
    return true;
  }

  let lastOpponentTurn=savedMatch?.lastOpponentTurn??0;
  const frenzyHandled=new Map(savedMatch?.frenzyHandled);
  const frenzied=side=>isV39Frenzied(active(side),turn());
  const pendingFrenzy=side=>deployed(side).filter(unit=>isApActor(side,unit.id)&&alive(unit)&&isV39Frenzied(unit,turn())&&frenzyHandled.get(unit.id)!==activation());
  const needsFrenzyTurn=side=>alive(active(1-side))&&pendingFrenzy(side).length>0;

  function* opponentActions(side,forced){
    if(forced){
      if(!needsFrenzyTurn(side))return;
    }else{
      if((clock&&clock.actor.side!==side)||lastOpponentTurn===activation()||!alive(active(0))||!alive(active(1)))return;
      lastOpponentTurn=activation();
    }
    const actors=forced?pendingFrenzy(side):deployed(side).filter(unit=>isApActor(side,unit.id));
    const initial=active(side).id;
    try{
      select(side);
      for(const actor of actors){
        if(multiBattle&&!selectUnit(side,actor.id))continue;
        if(forced)frenzyHandled.set(actor.id,activation());
        const freeActions=new Set(),supportActions=new Set(),visited=new Set();
        for(let step=0;step<opponentActionLimit&&alive(active(0))&&alive(active(1));step++){
          if(active(side).id!==actor.id||forced&&!frenzied(side))break;
          visited.add(active(side).x);
          if(!executeOpponentPlan({side,freeActions,supportActions,visited}))break;
          yield true;
        }
      }
    }finally{
      if(multiBattle)selectUnit(side,initial);
      select(0);
    }
  }

  function opponentTurn(afterAction,side=1,forced=false){
    const actions=opponentActions(side,forced);
    if(afterAction)return (async()=>{
      for(const acted of actions)if(await afterAction(acted)===false)break;
    })();
    let acted=false;
    for(const step of actions)acted=step;
    return acted;
  }

  function opponentAttackValue(attacker,target,row,scale,position){
    // Evaluate landed hits with a fixed roll. Planning never consumes combat RNG.
    const landed=computeAttackDamage({attacker,target,skillRow:row,scale,state:position,mapData:map,random:()=>0,deferRounding:true});
    const {hitRate,criticalRate,criticalMultiplier}=landed.detail;
    const criticalFactor=1+criticalRate*(criticalMultiplier-1);
    const hits=landed.hitResults.map(hit=>hit.damage*criticalFactor/(hit.critical?criticalMultiplier:1));
    const damage=applyV39GuardToDamage(target,{...landed,hits});
    const hp=target.hp??target.currentHp;
    const expected=damage.total*hitRate;
    const absorbed=damage.guardAbsorbed+damage.shieldAbsorbed+damage.barrierAbsorbed;
    const adjusted=applyV39PassiveCombatSkills(attacker,row,{mapData:map});
    const status=SKILL_STATE_KEYS.reduce((sum,key)=>sum+(Number(adjusted.skillRow[key])>0
      ?resolveV39StateInfliction(adjusted.attacker,target,adjusted.skillRow,key,{state:position,mapData:map}):0),0);
    const value=Math.min(hp,expected)+(damage.total>=hp?hp*.5*hitRate:0)
      +Math.min(hp,absorbed)*.2*hitRate+Math.min(hp*.35,status*.2)*hitRate;
    return isV39CastingMagic(row)?value*.65:value;
  }

  function opponentSkillChoices(position,{side,freeActions,supportActions},offenseOnly=false){
    const enemy=active(side,position);
    const owner=faction(side,position);
    const pending=owner.combatRuntime.pendingActionsByUnitId?.[enemy.id];
    const effects=owner.combatRuntime.activeEffectsByUnitId?.[enemy.id]??[];
    const adjusted=unit=>resolveV39CurrentUnitAbilities(unit,{state:position,mapData:map});
    const attacker=adjusted(enemy);
    const choices=[];
    const frenzy=isV39Frenzied(enemy,turn());
    const targets=targetsFor(side,position);
    if(frenzy)targets.splice(1);
    const defenders=new Map();
    function defender(target){
      if(!defenders.has(target.id))defenders.set(target.id,adjusted(target));
      return defenders.get(target.id);
    }
    for(const row of actions(side,position,attacker)){
      if(row.行動==="Q")continue;
      if(frenzy&&(isV39MountedSummonSkill(row)||isV39ExplicitSelfTarget(row)||resolveV39RetreatPercent(row)))continue;
      if(freeActions.has(row.名前)||isV39SlimeSplit(row)||isV39SlimeFusion(row)||!canAim(side,row,position))continue;
      if(isV39MountedSummonSkill(row)){
        if(position===state&&!offenseOnly&&!resolveV39MountedPair(owner,enemy.id))
          choices.push({row,tile:enemy.x,cost:resolveAttackApCost(row,enemy),support:true,value:Math.max(1,enemy.hp*.25)});
        continue;
      }
      if(!requiresV39Grapple(row)&&resolveV39ChargeSpec(row)){
        if(position!==state)continue;
        for(const [key,plan] of chargePlans(side,[row],position)){
          if(frenzy&&plan.enemy.id!==targets[0]?.id)continue;
          const movingAttacker=resolveV39CurrentUnitAbilities(active(side,plan.position),{state:plan.position,mapData:map});
          const chargeRow={...row,gachaChargePowerMultiplier:plan.charge.powerMultiplier};
          choices.push({row,tile:Number(key.split(",")[0]),cost:(pending?.aimAfterCast?0:resolveAttackApCost(row,movingAttacker))+(plan.step?.cost??0),
            charge:true,value:plan.fence?Math.min(plan.fence.hp,resolveAttackPower(chargeRow,movingAttacker)*plan.scale)
              :opponentAttackValue(movingAttacker,defender(plan.enemy),chargeRow,plan.scale,plan.position)});
        }
        continue;
      }
      const reachable=combat.targetableTiles(map,enemy,row,position);
      const support=isV39SupportSkill(row,attacker)||isV39ExplicitSelfTarget(row);
      const cost=pending?.aimAfterCast?0:resolveAttackApCost(row,enemy);
      if(support){
        if(offenseOnly||supportActions.has(row.名前)||!reachable.has(`${enemy.x},0`))continue;
        const missing=Math.max(0,(enemy.maxHp??enemy.status?.HP??enemy.hp)-enemy.hp);
        const heal=Math.min(missing,resolveSkillHealing(row,attacker));
        const guard=Math.max(0,resolveSkillGuard(row,attacker)-(enemy.guard??0));
        const modifiers=effects.some(effect=>effect.skillName===row.名前||effect.name===row.名前)
          ?{}:resolveSkillTimedModifiers(row,attacker);
        let buff=opponentBuffStats.reduce((sum,key)=>sum+Math.max(0,modifiers[key]??0),0);
        if(isV39SquadAction(row)){
          const activeById=owner.combatRuntime.activeEffectsByUnitId||{};
          const targets=getV39SquadTargets(enemy,row,position).filter(member=>
            !(activeById[member.id]||[]).some(effect=>effect.skillName===row.名前&&effect.expiresAtTurn>turn()));
          if(!targets.length)continue;
          if(row.攻撃手段==="武器"){
            const grant=scaleV39SquadSupport(row,attacker);
            buff=resolveSkillBasePower(grant)+(Number(grant.威力)||0);
          }
          buff*=targets.length;
        }
        choices.push({row,tile:enemy.x,cost,support,value:heal*(missing>enemy.hp?1.1:.65)+guard*.3+Math.min(buff*.2,(enemy.maxHp??enemy.hp)*.2)});
        continue;
      }
      for(const target of targets)for(const tile of combat.attackTargetFootprint(map,enemy,target,row,position)){
        if(!reachable.has(`${tile.x},${tile.y}`))continue;
        const z=map.gachaAltitude(target);
        if(!matchesGachaAltitude(row,z))continue;
        const area=combat.buildAreaScaleMap(map,enemy,{...tile,z},row,0,position);
        if(area.ray?.structure?.kind==='柵'){
          choices.push({row,tile:tile.x,cost,value:Math.min(area.ray.structure.hp,resolveAttackPower(row,attacker))});
          continue;
        }
        const scale=area.footprintScale?.(target);
        if(!(scale>0))continue;
        const retreat=resolveV39RetreatPercent(row)?planV39Retreat(position,map,enemy,row,tile,cost):null;
        const value=area.cells?targets.reduce((total,unit)=>{
          const hit=area.footprintScale(unit);
          return total+(hit>0?opponentAttackValue(attacker,defender(unit),row,hit,position):0);
        },0):opponentAttackValue(attacker,defender(target),row,scale,position);
        choices.push({row,tile:tile.x,z,cost:cost+(retreat?.cost??0),value});
      }
    }
    return choices;
  }

  function executeOpponentPlan(memory){
    const {side}=memory;
    const enemy=active(side),target=targetsFor(side)[0];
    if(!target)return false;
    if(enemy.knockedDown){
      const standing=standUpV39Unit(enemy,turn());
      if(standing===enemy)return false;
      writeFaction(side,{...faction(side),units:faction(side).units.map(unit=>unit.id===enemy.id?standing:unit)});
      return true;
    }
    const ap=unitCurrentAp(enemy);
    const score=(choice,moveCost=0)=>choice.value*(1+Math.max(0,ap-choice.cost-moveCost)/Math.max(1,enemy.maxAp??100))-.025*(choice.cost+moveCost);
    const direct=opponentSkillChoices(state,memory);
    const plans=direct.filter(choice=>choice.value>0).map(choice=>({...choice,score:score(choice)}));
    const pending=faction(side).combatRuntime.pendingActionsByUnitId?.[enemy.id];
    const moves=pending?null:movement(side);
    const approach=[];
    for(const key of new Set(moves?.plan.clickable.values()??[])){
      const x=Number(key.split(',')[0]);
      if(memory.visited.has(x)||isV39Frenzied(enemy,turn())&&Math.abs(x-target.x)>=Math.abs(enemy.x-target.x))continue;
      const step=prepareMove(side,moves,key,state);
      if(!step)continue;
      const position=withFaction(state,side,step.next);
      for(const choice of opponentSkillChoices(position,memory,true)){
        if(choice.value>0)plans.push({...choice,moveTo:x,score:score(choice,step.cost)*.95});
      }
      if(Math.abs(x-target.x)<Math.abs(enemy.x-target.x))approach.push(step);
    }
    plans.sort((left,right)=>right.score-left.score);
    for(const choice of plans){
      if(choice.moveTo!==undefined){
        if(move(side,choice.moveTo))return true;
        continue;
      }
      if(!attack(side,choice.row,choice.tile,undefined,undefined,choice.z))continue;
      if(choice.support)memory.supportActions.add(choice.row.名前);
      if(unitCurrentAp(active(side))>=ap)memory.freeActions.add(choice.row.名前);
      return true;
    }
    if(pending||direct.some(choice=>!choice.support))return false;
    const alreadyInRange=actions(side).some(row=>{
      if(!requiresV39Grapple(row)&&resolveV39ChargeSpec(row))return false;
      if(!matchesGachaAltitude(row,map.gachaAltitude(target)))return false;
      if(isV39SupportSkill(row,enemy)||isV39ExplicitSelfTarget(row)||isV39SlimeFusion(row))return false;
      const tiles=combat.targetableTiles(map,enemy,row,state);
      return combat.attackTargetFootprint(map,enemy,target,row,state).some(tile=>tiles.has(`${tile.x},${tile.y}`));
    });
    if(alreadyInRange)return false;
    approach.sort((left,right)=>Math.abs(left.x-target.x)-Math.abs(right.x-target.x)||left.cost-right.cost);
    const flight=flightAction(side);
    if(flight?.available){
      const choices=movementOptions(side);
      if(!choices)return false;
      const enemyHeight=map.gachaBodyHeight(target),targetLevel=map.gachaAltitude(target);
      const targetTiles=footprint(target),body=footprint(choices.group.leader);
      const distance=(x,level)=>Math.max(0,
        targetTiles[0].x-(body.at(-1).x+x-enemy.x),body[0].x+x-enemy.x-targetTiles.at(-1).x,
        gachaVerticalGap(level,choices.height,targetLevel,enemyHeight));
      let best=distance(approach[0]?.x??enemy.x,choices.start),alternate;
      for(const [level,stops] of choices.levels.entries()){
        if(level===choices.start)continue;
        for(const option of stops.values()){
          const x=option.key?Number(option.key.split(',')[0]):enemy.x;
          if(x!==enemy.x&&memory.visited.has(x))continue;
          const gap=distance(x,level);
          if(gap<best||alternate&&gap===best&&option.cost<alternate.cost){
            best=gap;
            alternate={x,level,cost:option.cost};
          }
        }
      }
      if(alternate)return move(side,alternate.x,alternate.level);
    }
    if(!approach.length)return false;
    return move(side,approach[0].x);
  }

  const settledTurns=new Map(savedMatch?.settledTurns);
  function endFactionTurn(side){
    const currentTurn=turn();
    if(settledTurns.get(side)===currentTurn)return;
    settledTurns.set(side,currentTurn);
    if(!clock)combat.turnMagic({ownerId:playerKeys[side],end:true});
    applyZoneHits({side,phase:"ターン終了"});
    writeFaction(side,settleV39CombatFactionTurn(faction(side),currentTurn,state.gameSettings,{personalCasting:!!clock}));
    update({timeline:{...state.timeline,gachaTurnSerial:(state.timeline.gachaTurnSerial??0)+1}});
  }

  // 初期配置と旧形式の中断データは両陣営とも回復済み。
  const startedTurns=new Map(savedMatch?.startedTurns??[[0,turn()],[1,turn()]]);
  function nextTurn(first=null){
    if(clock)return advanceApTurn();
    advanceWorld(first);
  }
  function advanceWorld(first=null){
    if([0,1].some(side=>!faction(side).units.some(alive)))return;
    const before=turn(),next=before+1;
    endFactionTurn(0);
    endFactionTurn(1);
    if([0,1].some(side=>!faction(side).units.some(alive)))return;
    combat.resolveSustainedTornadoTurn(before);
    advanceV39Fog(map,next);
    advanceV39PeriodZones(map,next);
    map.defenseStructures=pruneV39DefenseStructures(map.defenseStructures,next);
    map.damageZones=map.damageZones.filter(zone=>zone.expiresAtTurn>next);
    if(map.gachaWeather?.expiresAtTurn<=next)delete map.gachaWeather;
    if(clock)for(const side of [0,1])writeFaction(side,shiftPersonalTimers(faction(side),1));
    update({timeline:{...state.timeline,turnNumber:next}});
    // 手動検証は両側を同じ手番で操作する。
    for(const side of first==null?[0,1]:[first])startFactionTurn(side);
  }
  function startFactionTurn(side){
    const next=turn(),before=next-1,ownerId=playerKeys[side];
    if(startedTurns.get(side)===next||[0,1].some(i=>!faction(i).units.some(alive)))return;
    startedTurns.set(side,next);
    const isReserve=unit=>unit.worldId!==worldId;
    update({players:settleV39SustainedEffectsForTurn(state,before,{isReserve,ownerId})});
    update({players:state.players.map(player=>{
      if(player.id!==ownerId)return player;
      const factionState=player.factionState;
      const removed=factionState.units.filter(unit=>unit.summon?.riding&&(!alive(unit)||unit.summon.expiresAtTurn<=next));
      if(!removed.length)return player;
      const ids=new Set(removed.map(unit=>unit.id));
      return {...player,factionState:{...factionState,units:factionState.units.filter(unit=>!ids.has(unit.id)),
        squads:factionState.squads.map(squad=>({...squad,unitIds:squad.unitIds.filter(id=>!ids.has(id))}))}};
    })});
    const [protectedPlayer]=advanceV39FactionPersonalDefenses([state.players[side]],next);
    writeFaction(side,protectedPlayer.factionState);
    if(!clock)combat.resolvePendingActions(next,ownerId);
    if([0,1].some(side=>!faction(side).units.some(alive)))return;
    const owner=faction(side);
    const units=owner.units.map(unit=>{
      const restored=restoreV39CombatUnitForTurn(clock?{...unit,apDamageDebt:0}:unit,owner,ownerId,state,before,next,{reserve:isReserve(unit),naturalHpRecovery:false});
      if(clock&&alive(unit)){
        // AP has already accrued along the timeline. Only apply upkeep and
        // penalties here, without another refill or a second debt payment.
        const cost=isReserve(unit)?0:Math.max(0,AP_INTERVAL-unitCurrentAp(restored));
        return setAp({...restored,apDamageDebt:unit.apDamageDebt},Math.max(0,unitCurrentAp(unit)-cost));
      }
      if(restored.gachaChargeEvasion?.expiresAtTurn<=next){
        const {gachaChargeEvasion,...ready}=restored;
        return ready;
      }
      return restored;
    });
    const restored={...owner,units};
    update({players:withFaction(state,side,clock?restored:settleV39CarryAp(restored,next)).players});
    settleFlight(side);
    if(!clock)combat.turnMagic({ownerId});
    applyZoneHits({side,phase:"ターン開始"});
    if([0,1].some(side=>!faction(side).units.some(alive)))return;
    const triggered=combat.resolveTurnSkillTriggers(next,ownerId);
    for(const log of triggered?.logs??[])report(formatV39SkillTriggerLog(log));
    combat.pruneCombatRuntime(next,ownerId);
  }

  function replaceFallen(){
    if(multiBattle)return;
    for(const side of [0,1]){
      if(alive(active(side)))continue;
      const replacement=faction(side).units.find(unit=>swapPosition(side,unit)!==null);
      if(replacement)swap(side,replacement.id);
    }
  }

  function advanceApTurn(){
    const {side,id}=clock.actor;
    combat.turnMagic({ownerId:playerKeys[side],actorId:id,end:true});
    const owner=settlePersonalCast(faction(side),id,turn(),false);
    writeFaction(side,{...owner,units:owner.units.map(unit=>{
      if(unit.id!==id||!alive(unit))return unit;
      const ended=clearAttackPreparations(unit);
      return unitCurrentAp(ended)>=AP_INTERVAL?setAp(ended,AP_INTERVAL-AP_IDLE_WAIT):ended;
    })});
    // Stop at world boundaries. A unit that just reached 100 still gets its
    // turn after upkeep, unless it was killed or replaced during the tick.
    while([0,1].every(i=>faction(i).units.some(alive))){
      replaceFallen();
      const next=apQueue()[0];
      if(!next)return null;
      if(next.wait>0){
        const elapsed=Math.min(next.wait,AP_INTERVAL-clock.elapsed);
        for(const i of [0,1]){
          const team=faction(i);
          writeFaction(i,{...team,units:team.units.map(unit=>alive(unit)?recoverAp(unit,elapsed):unit)});
        }
        if(clock.advance(elapsed)){
          advanceWorld();
          if([0,1].some(i=>!faction(i).units.some(alive)))return null;
          replaceFallen();
          if(next.wait>elapsed||!deployed(next.side).some(unit=>unit.id===next.id&&alive(unit)))continue;
        }
      }
      clock.begin(next);
      selectUnit(next.side,next.id);
      select(next.side);
      const ready=shiftPersonalTimers(faction(next.side),-1,next.id);
      writeFaction(next.side,settlePersonalCast(ready,next.id,turn(),true));
      combat.turnMagic({ownerId:playerKeys[next.side],actorId:next.id});
      combat.resolvePendingActions(turn(),playerKeys[next.side]);
      return clock.actor;
    }
    return null;
  }

  function snapshot(){
    const mapData=Object.fromEntries(Object.entries(map).filter(([,value])=>typeof value!=='function'));
    return structuredClone({state,map:mapData,bodyShapeVersion,firstSide,lastOpponentTurn,frenzyHandled:[...frenzyHandled],settledTurns:[...settledTurns],startedTurns:[...startedTurns],
      ...(clock&&{apOrder:clock.snapshot()}),rewardedDefeats:[...rewardedDefeats]});
  }
  return {get state(){return state;},get opponentAiLevel(){return opponentLevelFromTier(active(1));},
    commandNamed,carryPlan,prepareSkill,cancelPreparation,startFactionTurn,isApActor,apQueue,get apActor(){return clock?.actor;},get elapsedAp(){return clock?.elapsed;},
    usesArea,previewArea,movementOptions,groundStepCosts,flightAction,changeFlight,flightUpkeep:unit=>map.gachaAltitudes[unit.id]?flightStats(unit).upkeep:0,
    grapple,grappleActions:side=>v39GrappleActions(state,active(side),map),
    frenzied,needsFrenzyTurn,frenzyTurn:(side,afterAction)=>opponentTurn(afterAction,side,true),
    map,active,deployed,selectUnit,faction,turn,setField,setNormalCounterattacks,prepareStart,footprint,fighterImageSize,movement,move,actions,canAim,range,attack,fusionTargets,cancelSustain,chargeActions,chargeTargets,charge,swapCost,swapPosition,swap,dismount,opponentTurn,endFactionTurn,nextTurn,snapshot};
}
