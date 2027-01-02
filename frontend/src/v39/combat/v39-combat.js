import {hasAttackMethod} from "../../lib/v39-attack-methods.js";
import {hasV39Curse,matchesV39CurseTarget,payBloodCost,resolveV39CombatPayment} from '../../lib/v39-undead-effects.js';
import {resolveScaleStatValue} from '../../lib/skill-power.js';
import { toFiniteNumber as number } from "../../lib/finite-number.js";
import {readV39SkillSelection,skillBlockLabel} from "../unit/v39-skill-selection.js";
import {selectV39BaseGarrisons,isV39GarrisonAtHome} from '../../lib/v39-npc-garrison.js';
import {resolveV39CurrentUnitAbilities} from '../../lib/v39-current-unit-abilities.js';
import {isBodyEnhancement} from '../../lib/v39-body-enhancements.js';
import {getV39SquadTargets,isV39SquadAction,scaleV39SquadSupport} from '../../lib/v39-squad-passive-context.js';
import {isV39CorpseTargetSkill,isV39ExplicitSelfTarget,isV39SelfTargetSkill,resolveV39GuardAssignments} from '../../lib/v39-unit-guarding.js';
import {playV39TriggerEffect} from './v39-trigger-presentation.js';
import {applyV39SkillTriggerCombat,advanceV39SkillTriggerTurn,advanceV39Grapples,formatV39SkillTriggerLog} from '../../lib/v39-skill-triggers.js';
import {applyV39RestraintApPenalty,canV39UseGrappleAttack,requiresV39Grapple,v39GrappleAttackTarget,v39GrappleTarget} from '../../lib/v39-restraint.js';
import {isV39VillageHostileToPlayer,v39VillageHostilePlayerUnits} from '../../lib/v39-village-hostility.js';
import {recordV39CombatAchievements} from '../../lib/v39-unit-achievements.js';
import {applyV39SkillForcedMovement} from '../../lib/v39-skill-forced-movement.js';
import {collectV39JoinedWallPairs,resolveV39JoinedWallDamageScales,resolveV39SmoothedFootprintOutline} from '../../lib/v39-wall-edges.js';

import {applyV39ControlTurnAp,getV39ActionBlock,isV39Frenzied,resolveV39MaxAp,standUpV39Unit,V39_STAND_UP_AP_COST,charmSource} from '../../lib/v39-control-status.js';
import {reduceV39BlockedHealing} from '../../lib/v39-ability-damage.js';
import {runV39ChainAttacks} from '../../lib/v39-chain-attacks.js';
import {attachV39HitStatusPopups} from '../../lib/v39-combat-popup-rules.js';
import {resolveV39StatusResistance} from '../../lib/v39-status-resistance.js';
import {teleportBlocked,classPassive,createClassField,hasClassEffect,isClassField,rewardSoulKills,surviveClassHit,spatialActive} from '../../lib/v39-class-effects.js';
import {resolveV39TransformationSpec,replaceV39TransformationEffect,resolveV39TransformationMaxHp,resolveV39TransformedSiz,resolveV39TransformationSizeBonus,scaleV39TransformationHp} from '../../lib/v39-transformation.js';
import {cancelV39SustainedEffect,isV39SustainedSkill,isV39SustainedTornado,moveV39SustainedTornado,v39TornadoTiles} from '../../lib/v39-sustained-effects.js';
import {applyV39ForcedMovement} from '../../lib/v39-forced-movement.js';
import {resolveV39SkillForcedMovement} from '../../lib/v39-skill-forced-movement.js';
import {getV39AttackFootprint,getV39UnitFootprint,getV39UnitFootprintDistance,isV39FootprintOnMap,v39FootprintAreaScale,v39UnitOccupiesTile,v39FootprintForSiz,v39MapHexDistance} from '../../lib/v39-unit-footprint.js';
import {collectV39MovementOccupancy} from '../../lib/v39-movement-occupancy-rules.js';
import {canUnitEnterV39Tile,resolveV39FootprintStepCost} from '../../lib/v39-terrain-traversal.js';
import {resolveV39BodyType} from '../../lib/v39-body-types.js';
import {buildV39UnitEntity} from '../../lib/v39-unit-creation-rules.js';
import {resolveV39SummonPlacements} from '../../lib/v39-summon-rules.js';
import {isV39SlimeSplit,planV39SlimeSplit,createV39SplitBodies,splitCountLimit,
  isV39SlimeFusion,slimeFusionRange,canV39Reabsorb,reabsorbV39SplitBody,
  V39_FORCED_SPLIT_DAMAGE_RATE,V39_FORCED_SPLIT_EFFECT} from '../../lib/v39-slime-split.js';
import {getV39PassiveRows} from '../../lib/v39-passive-rules.js';
import {isV39RevenantDown,v39RevenantDownPatch} from '../../lib/v39-revenant.js';
import {getV39UnitTestSkillRows} from '../../lib/v39-test-skill-rules.js';
import {applyV39DerivedCharacterData} from '../unit/v39-character-derived-rules.js';
import {openV39SplitDialog} from '../ui/v39-split-dialog.js';
import {resolveV39MountedPair} from '../../lib/v39-mount-rules.js';
import {resolveV39ChargeSpec,resolveV39RetreatPercent,v39MinimumChargeDistance,v39ChargeUnavailableMessage} from '../../lib/v39-charge-rules.js';
import {planV39FieldCharge,planV39ChargeAgainstUnit,planV39ChargePower,planV39Retreat} from '../../lib/v39-attack-movement.js';
import {
  V39_GENERATED_WEAPON_SLOTS,buildV39GeneratedWeaponFollowUp,canV39PlaceGeneratedWeapon,
  createV39GeneratedWeapon,getV39GeneratedWeapon,isV39WeaponGeneration
} from '../../lib/v39-generated-weapon.js';
import {applyV39SkillCounters,getV39SkillCounterBlock,markV39SkillCounterCombat} from '../../lib/v39-skill-counters.js';

import {isV39CastingMagic,describeV39Cast,resolveV39CastSelection,isV39PaidCastRelease,isV39CastAttackLocked,hasCastAttackLock,replaceV39CastOnAction,V39_CAST_ATTACK_LOCK,V39_CAST_MAINTENANCE_AP,v39OpeningAp} from '../../lib/v39-casting-rules.js';
import { HEX_TILE_CONFIG } from "../../lib/phaser-map-panel-config.js";
import {canV39UnitLeaveOrganicCorpse} from '../../lib/v39-corpse-types.js';
import {v39HazardRecoveryMultiplier} from '../../lib/v39-hazard-zones.js';
import {isV39DamagePlacement,placeV39DamageZone,touchesV39DamageZone} from '../../lib/v39-gacha-damage-zones.js';
import {isAutomaticAttack,isHallucinationZone,registerTurnMagic,resolveTurnMagic} from '../../lib/v39-turn-magic.js';
import {perceivedTarget,exposeIllusion} from '../../lib/v39-illusion.js';
import {resolveV39CorpseLifetimeTurns} from '../../lib/v39-corpse-lifetime.js';
import { placeV39SkillFog } from "../../lib/v39-fog-rules.js";
import {placeV39PeriodZone} from "../../lib/v39-period-zones.js";
import {applyV39AttackGroundDamage,applyV39AttackIgnition,commitV39AttackFacilityDamage,applyV39ForestHealing} from '../world/v39-terrain-destruction.js';
import {applyV39DeathBlade} from "../../lib/v39-purification-rules.js";
import {convertV39CorpsesInDeathFog,selectV39SkillUndeadTargets} from '../../lib/v39-corpse-undead-rules.js';
import {inspectV39SoulCollection,collectV39Soul} from '../../lib/v39-soul-storage.js';
import {resolveVillageIncidentCasualties} from '../../lib/v39-village-incidents.js';
import villageIncidentTest from '../../../../config/v39-village-incident-test.json';
import npcDefense from '../../../../config/v39-npc-defense.json';
import {markV39AbandonedVillage} from '../../lib/v39-abandoned-villages.js';

import {createV39EventEnemy} from '../ai/v39-enemy-spawn.js';
import { isV39PlacedDefense, resolveV39DefenseKind, grantV39PersonalDefense, v39DefenseDamagePatch,
  createV39DefenseStructure, isV39LineWall, placeV39Defense, v39DefenseCovers, resolveV39DefenseFootprint } from "../../lib/v39-defense-rules.js";
import { hasV39CaveLineOfSight, isV39UnitInWorld } from "../../lib/v39-cave-spatial-rules.js";
import { hasV39SkillEffect, traceV39AttackRay, v39HexRay,resolveV39ArcDeadZone } from "../../lib/v39-combat-ray.js";
import {squareAttackEffectGeometry,areaCellKey,areaConfirmationKey,areaConfirmationMessage,areaPreviewColor,buildV39AttackCells,pillarBaseLevel,gachaTargetAltitude,matchesGachaAltitude} from "../../lib/v39-attack-area.js";
import {V39_GACHA_LAYERS} from "../../lib/v39-gacha-field-rules.js";
import { V39_DEFENSE_BALANCE, V39_SIZ_STATUS_BALANCE } from "../../lib/v39-gameplay-balance.js";
import { isV39UnitWaiting } from "../../lib/v39-unit-action-rules.js";
import {
  computeAttackDamage,
  applyV39GuardToDamage,
  formatV39CombatHit,
  canTriggerMeleeCounter,
  isV39SupportSkill,
  isV39ElementalWeaponBuff,elementalWeaponGrants,
  isV39TimedWeaponEnhancement,
  resolveAreaType,resolveV39GachaAreaType,
  resolveV39AttackChain,
  resolveAttackApCost,
  resolveAttackPower,
  resolveAttackRange as readV39AttackRange,
  resolveAttackRangeScale,
  resolveAttackRawRange,
  isV39FenceMelee,
  resolveActionSkillRows,
  hasV39SkillWeapon,
  resolveV39CounterPassives,
  resolveAttackRows,resolveV39CombatCommands,prepareV39AttackRow,wishChoices,
  resolveCounterAttackRow,
  resolveV39InstantDeath,
  resolveSkillHealing,
  resolveSkillGuard,
  resolveSkillTimedModifiers,
  resolveSplashSpec,
  resolveV39RevivalSpec
} from "../../lib/v39-combat-engine.js";
import { showV39Feedback } from "../ui/v39-feedback.js";
import { getHexDistance, getHexNeighborCoords } from "../../lib/hex-grid.js";
import {
  DEFAULT_MAGIC_CAST_TURNS,
  currentV39TurnNumber as readV39TurnNumber,
  parseV39TurnCount,
  remainingV39Turns,
  resolveV39SkillCooldownTurns,
  resolveV39DeadlineTurn
} from "../../lib/v39-turn-timing.js";
import { getGameDataRows } from "../../lib/game-data-registry.js";
import {bodyAttackTurnCooldown,resolveV39AttackCooldownDeadline} from "../../lib/v39-body-weapon-rules.js";
import { getFactionSettlements, replaceFactionSettlement } from "../../lib/settlement-state.js";
import { isV39TestInstantDeathSkill } from "../../lib/v39-test-skill-rules.js";
import {
  distributeV39CombatExperience,
  resolveV39DamageExpReward
} from "../../lib/v39-unit-experience.js";
import {
  applyV39TileTransformEffect,
  isV39GachaForestTransform,
  resolveV39TileTransformEffect,
  validateV39TileTransformEffect
} from "../../lib/v39-tile-transform.js";

export function createV39CombatRuntime(window,document) {
const awardCombatExperience=(faction,attackerId,pool)=>window.combatExperienceEnabled===false
  ? {factionState:faction,expPool:0,awards:[],levelUps:[]}
  : window.distributeCombatExperience?.(faction,attackerId,pool)??distributeV39CombatExperience(faction,attackerId,pool);
const currentV39TurnNumber=state=>readV39TurnNumber(state??(window.getV39CombatMap?window.getV39GameState():undefined));
const resolveAttackRange=(row,unit,map,state)=>readV39AttackRange(row,unit,map,state??(window.getV39CombatMap?window.getV39GameState():undefined));

function mapCombatUnits(units, transform) {
  const next = units.map(transform);
  return next.some((unit, index) => unit !== units[index]) ? next : units;
}

function settleCombatSkillCounters(before, after, attacker, row, entries, {support, isCounter, ongoing} = {}) {
  const turn = currentV39TurnNumber(before);
  const targets = new Set();
  const defeated = new Set();
  if (!support) for (const entry of entries) {
    if (entry.friendly || !entry.targetId || entry.targetId === attacker.id) continue;
    targets.add(entry.targetId);
    if (entry.beforeHp > 0 && entry.afterHp === 0 && !entry.revenantDown) defeated.add(entry.targetId);
  }
  const committed=combatRayUnits(after).find(unit=>unit.id===attacker.id)??attacker;
  const actor = ongoing ? committed : applyV39SkillCounters(committed,row,resolveV39CounterPassives(attacker,row,isCounter),defeated.size,turn);
  const actorCounters = (support ? actor : markV39SkillCounterCombat(actor,turn)).skillCounters;
  if (!targets.size && actorCounters === attacker.skillCounters) return after;
  const update = unit => {
    if (unit.id === attacker.id && actorCounters !== attacker.skillCounters) return {...unit,skillCounters:actorCounters};
    return targets.has(unit.id) ? markV39SkillCounterCombat(unit,turn) : unit;
  };
  return {
    ...after,
    players:after.players.map(player=>{
      const units=mapCombatUnits(player.factionState.units,update);
      return units===player.factionState.units ? player : {...player,factionState:{...player.factionState,units}};
    }),
    enemies:mapCombatUnits(after.enemies,update),
    neutralVillages:after.neutralVillages.map(village=>{
      if (!village.defenseUnits?.length) return village;
      const defenseUnits=mapCombatUnits(village.defenseUnits,update);
      return defenseUnits===village.defenseUnits ? village : {...village,defenseUnits};
    })
  };
}

function spendSupportSkillCounters(unit, attacker, row, turn) {
  return applyV39SkillCounters(unit,row,resolveV39CounterPassives(attacker,row),0,turn);
}

function withSkillForcedMovement(state,patch,map,attacker,skillRow,combatLog,achievementInfo={}){
  const chain=achievementInfo.support?null:resolveV39AttackChain(skillRow,attacker,achievementInfo);
  if(chain)patch=applyChainAttacks(state,patch,map,attacker,skillRow,combatLog,chain,achievementInfo.isCounter);
  if(skillRow.時空){
    const units=[...patch.enemies??state.enemies??[],...(patch.players??state.players).flatMap(p=>p.factionState.units)];
    for(const hit of combatLog){
      const target=units.find(u=>u.id===hit.targetId);
      if(!target||!(hit.hitCount||hit.hitResults?.some(h=>h.hit)))continue;
      hit.spaceResult=resolveV39StatusResistance({attacker:terrainAdjusted(attacker),target:terrainAdjusted(target),
        skillRow,valueKey:'時空',resistanceKey:'時空耐性',mapData:map});
    }
  }
  const result=applyV39SkillForcedMovement({...state,...patch},map,attacker,skillRow,combatLog);
  for(const entry of result.damageEntries)combatLog.push({...entry,targetId:entry.unitId,targetName:entry.name,hitCount:1,hitResults:[{hit:true,damage:entry.damage}],friendly:false,forcedMovementCollision:true});
  for(const entry of result.entries)window.appendV39ActivityLog?.([state.activePlayerId],'戦闘',`${entry.name}: ${entry.source}で${entry.distance}マス移動 (${entry.to.x},${entry.to.y})`,entry);
  let after={...state,...patch,players:result.players,enemies:result.enemies,neutralVillages:result.neutralVillages};
  if(result.entries.length)after=applyDamageZones(after,map,{previous:state});
  // 攻撃AP支払い後、スキル反撃・通常反撃の射程判定より前に攻撃者を移す。
  if(!achievementInfo.isCounter&&!achievementInfo.support){
    if(skillRow.chargeEvasionPercent!=null){
      const mark=u=>u.id!==attacker.id?u:{...u,gachaChargeEvasion:{
        percent:skillRow.chargeEvasionPercent,expiresAtTurn:currentV39TurnNumber(state)+1}};
      after={...after,enemies:after.enemies.map(mark),players:after.players.map(p=>({...p,
        factionState:{...p.factionState,units:p.factionState.units.map(mark)}}))};
    }
    if(resolveV39RetreatPercent(skillRow)){
      const actor=combatRayUnits(after).find(u=>u.id===attacker.id);
      const move=planV39Retreat(after,map,actor,skillRow,achievementInfo.target);
      if(move){
        after=applyDamageZones(move.state,map,{previous:after});
        window.onV39AttackRetreat?.(attacker.id,move.path);
      }
    }
  }
  const triggered=applyV39SkillTriggerCombat(state,after,attacker,skillRow,combatLog,{map,primaryId:achievementInfo.primaryId,spentHp:achievementInfo.spentHp,isCounter:!!achievementInfo.isCounter,allowCounters:!achievementInfo.isCounter,supportTargetIds:achievementInfo.supportTargetIds||[]});
  attachV39HitStatusPopups(combatLog,triggered.logs.filter(log=>!log.reactionHit));
  for(const entry of combatLog)if(entry.guardProtectedIds?.length)window.appendV39ActivityLog?.([state.activePlayerId],'戦闘',entry.targetName+'が守護で攻撃を肩代わり', {targetId:entry.targetId,protectedIds:entry.guardProtectedIds});
  for(const log of triggered.logs){
    if(log.entry&&!window.__v39SuppressCombatEffects)queueMicrotask(()=>playV39TriggerEffect(log,window));
    if(log.entry)queueMicrotask(()=>window.dispatchEvent(new CustomEvent('v39:combat-log',{detail:{
      summary:formatV39SkillTriggerLog(log),attackerId:log.actorId,skillName:log.skill,entries:[log.entry]}})));

    window.appendV39ActivityLog?.([state.activePlayerId],'スキル',formatV39SkillTriggerLog(log),log);
  }
  const followed=applyGeneratedWeaponFollowUp(triggered.state,attacker,skillRow,combatLog,achievementInfo.target);
  const splitState=applyForcedSlimeSplits(followed,map,combatLog);
  const counterState=settleCombatSkillCounters(state,splitState,attacker,skillRow,combatLog,achievementInfo);
  const kills=new Set(combatLog.filter(h=>!h.friendly&&h.beforeHp>0&&h.afterHp<=0&&h.targetId!==attacker.id).map(h=>h.targetId));
  if(kills.size){
    const all=combatRayUnits(counterState);
    for(const u of all)if(u.hp>0||isV39RevenantDown(u))kills.delete(u.id);
    const reward=u=>u.id===attacker.id?rewardSoulKills(u,kills.size):u;
    counterState.players=counterState.players.map(p=>({...p,factionState:{...p.factionState,units:p.factionState.units.map(reward)}}));
    counterState.enemies=counterState.enemies.map(reward);
  }
  const recorded=recordV39CombatAchievements(state,counterState,attacker,
    [...combatLog,...(achievementInfo.wallEntries||[])],{...achievementInfo,skillRow});
  return {...patch,players:recorded.players,enemies:recorded.enemies,neutralVillages:recorded.neutralVillages,
    ...(recorded.enemyCombatRuntime!== (patch.enemyCombatRuntime??state.enemyCombatRuntime)?{enemyCombatRuntime:recorded.enemyCombatRuntime}:{})};
}
function commitVillageCombatState(patch, options) {
  options={...options,hitStatusPopups:true};
  const state=window.getV39GameState({includeWorlds:false});
  if(patch.neutralVillages){
    const villages=patch.neutralVillages.map(village=>markV39AbandonedVillage(village,state.timeline.turnNumber));
    const byId=new Map(villages.map(village=>[village.id,village]));
    patch={...patch,neutralVillages:villages,settlements:(patch.settlements||state.settlements).map(row=>byId.get(row.id)||row)};
  }
  if(!state.neutralVillages.some(village=>Object.values(village.incidentByPlayerId||{}).some(row=>row.status==='battle'))) {
    window.setV39GameState(patch,options);return;
  }
  // 死体の通常処理へ渡す前に、村事件の敗北者だけ捕虜/死体の保管へ移す。
  const next=resolveVillageIncidentCasualties({...state,...patch},villageIncidentTest.balance);
  window.setV39GameState({...patch,players:next.players,neutralVillages:next.neutralVillages,settlements:next.settlements},options);
}
const TERRAIN_DATA_ROWS = getGameDataRows("地形");

const RANGE_DEPTH = 10;
const AREA_DEPTH = 12;
let selectedSkillName = "";
let attackSession = null;
let rangeGraphics = null;
let areaGraphics = null;
let hoverFrame = 0;

const text = (value, fallback = "") => String(value ?? "").trim() || fallback;
const integer = (value, fallback = 0) => Math.floor(number(value, fallback));
const coordKey = (x, y) => `${integer(x)},${integer(y)}`;

function activeRuntime() {
  const isolatedMap = window.getV39CombatMap?.();
  if (isolatedMap) return {scene:null,data:isolatedMap};
  const runtime = window.__v39FieldRuntime;
  const scene = runtime?.game?.scene?.getScenes?.(true)?.[0] || null;
  return scene && runtime?.mapData ? { scene, data:runtime.mapData } : null;
}

function activeFaction() {
  return window.getV39ActiveFactionState?.() || null;
}

function terrainAdjusted(unit) {
  if (!window.getV39CombatMap) return resolveV39CurrentUnitAbilities(unit);
  return resolveV39CurrentUnitAbilities(unit,{mapData:window.getV39CombatMap(),state:window.getV39GameState({includeWorlds:false})});
}

function selectedUnit(faction = activeFaction()) {
  const units = Array.isArray(faction?.units) ? faction.units : [];
  return units.find((unit) => text(unit?.id) === text(faction?.selectedUnitId)) || units[0] || null;
}

function currentAp(unit) {
  return Math.max(0, integer(unit?.ap, integer(unit?.currentAp, 0)));
}

function guardStatePatch(unit, damage, grantedGuard = 0, turnNumber = currentV39TurnNumber()) {
  const pilotDamage=damage?.boardingPilotDamage;
  const pilot=unit.boardingPilot;
  const pilotPatch=pilot&&pilotDamage ? {boardingPilot:applyDirectDamage(
    {...pilot,x:unit.x,y:unit.y,worldId:unit.worldId},pilotDamage,{名前:pilotDamage.skillName})} : {};
  if (unit.knockedDown) return {guard:0,guardExpiresAtTurn:0,...v39DefenseDamagePatch(unit,damage),...pilotPatch};
  const remaining = Math.max(0, number(damage?.guardRemaining, number(unit?.guard, 0)));
  const granted = Math.max(0, integer(grantedGuard, 0));
  const guard = Math.max(remaining, granted);
  const refresh = granted > 0 && granted >= remaining;
  const patch = guard > 0
    ? { guard, guardExpiresAtTurn:refresh ? resolveV39DeadlineTurn(turnNumber, 1) : integer(unit?.guardExpiresAtTurn, turnNumber) }
    : { guard:0, guardExpiresAtTurn:0 };
  return { ...patch, ...v39DefenseDamagePatch(unit, damage), ...pilotPatch };
}

function postHitHp(beforeHp,damage){
  return damage.revenantDown?.hp>0?damage.revenantDown.hp:Math.max(0,beforeHp-damage.total);
}

function resolveAppliedAttackDamage(options) {
  const damage=resolveHitDamage(options);
  const {target}=options;
  const down=v39RevenantDownPatch(target,number(target.hp,target.currentHp)-damage.total);
  return down?{...damage,revenantDown:down}:damage;
}

function resolveHitDamage({ attacker, target, skillRow, scale = 1, powerScale = 1, friendly = false, isCounter = false, onlyDamageType = "" }) {
  if(Array.isArray(scale)){
    let current=target,merged=null;
    for(const hit of scale){
      const damage=resolveHitDamage({attacker,target:current,skillRow,scale:hit.scale,powerScale,friendly,isCounter,onlyDamageType});
      const protectedIds=hit.protectedId?[hit.protectedId]:[];
      if(!merged)merged={...damage,guardProtectedIds:protectedIds};
      else {
        const previousPilotDamage=merged.boardingPilotDamage;
        const pilotDamage=damage.boardingPilotDamage;
        merged={...damage,total:merged.total+damage.total,hits:[...merged.hits,...damage.hits],hitResults:[...merged.hitResults,...damage.hitResults],
        hitCount:merged.hitCount+damage.hitCount,missCount:merged.missCount+damage.missCount,
        guardProtectedIds:[...merged.guardProtectedIds,...protectedIds],
        detail:{...damage.detail,attackCount:merged.detail.attackCount+damage.detail.attackCount},
        boardingPilotDamage:pilotDamage&&previousPilotDamage
          ? {...pilotDamage,total:previousPilotDamage.total+pilotDamage.total} : pilotDamage||previousPilotDamage};
      }
      current={...current,hp:Math.max(0,number(current.hp,current.currentHp)-damage.total),...guardStatePatch(current,damage)};
    }
    return merged;
  }
  const state = window.getV39GameState?.({ includeWorlds:false });
  const owner = state?.players?.find(player => player.factionState.units.some(unit => unit.id === target.id))?.id
    || (state?.enemies?.some(unit => unit.id === target.id) ? `nest:${target.nestId || target.id}` : "");
  const mapData=activeRuntime()?.data??null;
  const fields = (mapData?.defenseStructures || []).filter(structure =>
    structure.kind === "結界" && structure.ownerId === owner && v39DefenseCovers(structure, target)
    && !v39DefenseCovers(structure, attacker));
  const personalBarrier = Math.max(0, number(target?.barrier?.remaining));
  const fieldValue = fields.reduce((sum, field) => sum + field.hp, 0);
  const adjustedAttacker=terrainAdjusted(attacker);
  const adjustedTarget=terrainAdjusted(fieldValue ? { ...target, barrier:{ remaining:personalBarrier + fieldValue } } : target);
  const baseDamage = computeAttackDamage({
    attacker:adjustedAttacker,
    target:adjustedTarget,
    skillRow,
    scale,
    powerScale,
    onlyDamageType,
    state,
    mapData,
    deferRounding:true,
    friendly,
    isCounter
  });
  if (onlyDamageType || !isV39TestInstantDeathSkill(skillRow)) {
    const death=!onlyDamageType&&(hasClassEffect(skillRow,'昇天')||(Number(skillRow?.呪い)>0||baseDamage.detail.damageType==='力場')&&hasV39SkillEffect(skillRow,'即死'))
      ?resolveV39InstantDeath(adjustedAttacker,adjustedTarget,skillRow,applyV39GuardToDamage(target,baseDamage),powerScale)
      :null;
    if(death){
      baseDamage.hits=baseDamage.hits.slice(0,death.index+1);
      baseDamage.hitResults=baseDamage.hitResults.slice(0,death.index+1);
      baseDamage.barrierAbsorbed=baseDamage.hitResults.reduce((sum,hit)=>sum+number(hit.barrierAbsorbed),0);
      baseDamage.missCount=baseDamage.hitResults.filter(hit=>!hit.hit).length;
      baseDamage.criticalCount=baseDamage.hitResults.filter(hit=>hit.critical).length;
    }
    // Protect the covered unit with the field before using its personal barrier.
    let consumed = Math.min(fieldValue,baseDamage.barrierAbsorbed);
    const personalConsumed = Math.min(personalBarrier,Math.max(0,baseDamage.barrierAbsorbed-consumed));
    baseDamage.fieldBarrierAbsorbed = consumed;
    for (const field of fields) {
      const amount = Math.min(field.hp, consumed);
      field.hp -= amount;
      consumed -= amount;
    }
    baseDamage.barrierRemaining = personalBarrier - personalConsumed;
    baseDamage.barrierAbsorbed = personalConsumed;
    const damage=applyV39GuardToDamage(target,baseDamage);
    if(death){
      const hit=damage.hitResults[death.index];
      damage.total+=death.beforeHp-hit.damage;
      damage.hits[death.index]=death.beforeHp;
      const source=death.curseDamage!=null?{curseDamage:death.curseDamage}:{forceFieldDamage:death.forceFieldDamage};
      damage.hitResults[death.index]={...hit,damage:death.beforeHp,instantDeath:true,...source};
    }
    const pilot=target.boardingPilot;
    if(!onlyDamageType && number(pilot?.hp,pilot?.currentHp)>0 && hasV39SkillEffect(skillRow,'貫通') && damage.hitResults.some(hit=>hit.hit)){
      const pilotTarget=terrainAdjusted({...pilot,x:target.x,y:target.y,worldId:target.worldId});
      const pilotDamage=computeAttackDamage({attacker:adjustedAttacker,target:pilotTarget,skillRow,
        scale,powerScale,friendly,isCounter,state,mapData,deferRounding:true,landedAttack:damage});
      damage.boardingPilotDamage={...applyV39GuardToDamage(pilotTarget,pilotDamage),skillName:text(skillRow?.名前)};
    }
    return damage;
  }

  const hp = Math.max(0, Math.floor(number(target?.hp, target?.currentHp)));
  const guardBefore = Math.max(0, Math.floor(number(target?.guard)));
  return {
    ...baseDamage,
    total:hp,
    hits:[hp],
    hitResults:[{ hit:true, damage:hp, hitRoll:0, randomRate:1, testInstantDeath:true }],
    missCount:0,
    hitsBeforeGuard:[hp],
    guardBefore,
    guardAbsorbed:0,
    guardRemaining:guardBefore,
    shieldRemaining:target.shield?.remaining,
    barrierRemaining:target.barrier?.remaining,
    detail:{ ...baseDamage.detail, testInstantDeath:true }
  };
}

function clearDestroyedWallFacilities(state, map, players = state.players) {
  const destroyed = (map.defenseStructures || []).filter(row => row.hp <= 0 && row.facilityName);
  if (!destroyed.length) return { players };
  map.defenseStructures = (map.defenseStructures || []).filter(row => !destroyed.includes(row));
  const facilitiesByTile = { ...state.facilitiesByTile };
  for (const wall of destroyed) {
    const key = coordKey(wall.x,wall.y);
    facilitiesByTile[key] = (facilitiesByTile[key] || []).filter(name => name !== wall.facilityName);
  }
  const remove = settlement => {
    let changed = settlement;
    for (const wall of destroyed.filter(wall => wall.settlementId === text(settlement?.settlementId || settlement?.id))) {
      const key = coordKey(wall.x,wall.y);
      changed = { ...changed, buildings:(changed.buildings || []).filter(name => name !== wall.facilityName),
        tileFacilityMap:{ ...changed.tileFacilityMap, [key]:(changed.tileFacilityMap?.[key] || []).filter(name => name !== wall.facilityName) } };
    }
    return changed;
  };
  return { facilitiesByTile, settlements:(state.settlements || []).map(remove),
    players:players.map(player => {
      let factionState = player.factionState;
      for (const settlement of getFactionSettlements(factionState)) {
        const next = remove(settlement);
        if (next !== settlement) factionState = replaceFactionSettlement(factionState,next,{ownerPlayerId:player.id});
      }
      return { ...player, factionState };
    }) };
}

function damagePlacedWalls(map, area, attacker, row, log) {
  if(area.grappleTargetId)return;
  const scales=resolveV39JoinedWallDamageScales(map.defenseStructures||[],area);
  const pairById=new Map(collectV39JoinedWallPairs(map.defenseStructures||[]).flatMap(pair=>pair.map(w=>[w.id,pair.map(p=>p.id).sort().join('|')])));
  const rolls=new Map();
  for (const wall of map.defenseStructures || []) {
    if (wall.hp <= 0 || (wall.kind !== "壁" && wall.kind !== "岩壁" && !area.blockingStructures?.has(wall.id))) continue;
    const scale=scales.get(wall.id)||0;
    if (!scale) continue;
    const rollKey=pairById.get(wall.id)||wall.id;
    let damage = rolls.get(rollKey)||computeAttackDamage({ attacker:terrainAdjusted(attacker),
      target:{ level:1, structureKind:wall.kind, status:{ 防御:0, 精神:0, 速度:1 } }, skillRow:row, scale,
      state:window.getV39GameState?.({includeWorlds:false}),mapData:map });
    rolls.set(rollKey,damage);
    if (wall.kind==="結界") {
      const power=Math.floor(resolveAttackPower(row,terrainAdjusted(attacker))*scale);
      const hits=damage.hitResults.map(hit=>hit.hit ? power : 0);
      damage={...damage,hits,total:hits.reduce((sum,value)=>sum+value,0)};
    }
    const beforeHp = wall.hp;
    wall.hp = Math.max(0, beforeHp - damage.total);
    log.push({ ...damage, structureKind:wall.kind, targetId:wall.id, targetName:wall.name, x:wall.x, y:wall.y,
      beforeHp, afterHp:wall.hp, maxHp:wall.maxHp });
  }
}

function neutralVillageGuards(state) {
  return (state?.neutralVillages || []).flatMap(village => (village?.defenseUnits || []).map(unit => ({
    ...unit,
    neutralVillageId:text(village?.id),
    ownerNeutralVillageId:text(village?.id)
  })));
}

function replaceNeutralVillageGuards(state, transform) {
  return (state?.neutralVillages || []).map(village => ({
    ...village,
    defenseUnits:(village?.defenseUnits || []).map(unit => transform(unit, village))
  }));
}

function applyDamageZones(snapshot,map,{previous,side,placed,log,phase="通過"}={}){
  if(!map?.damageZones?.length)return snapshot;
  const currentTurn=currentV39TurnNumber(snapshot);
  const units=new Map(snapshot.players.flatMap(p=>p.factionState.units.map(unit=>[unit.id,unit])));
  const zones=placed?[placed]:map.damageZones;
  let changed=false;
  for(const zone of zones){
    if(zone.expiresAtTurn<=currentTurn)continue;
    const attacker=units.get(zone.sourceId)??{id:zone.sourceId,name:zone.sourceName,status:zone.sourceStatus};
    const skillRow={...zone.skillRow,効果:"必中",__singleHit:true,__automaticAttack:true};
    const entries=[];
    for(const [index,player] of snapshot.players.entries()){
      if(side!=null&&index!==side)continue;
      for(const member of player.factionState.units){
        const target=units.get(member.id);
        if(!isV39UnitInWorld(target,snapshot.activeWorldId)||number(target.hp,target.currentHp)<=0)continue;
        const before=previous?.players[index].factionState.units.find(u=>u.id===member.id);
        if(previous&&(!before||before.worldId!==target.worldId||before.x===target.x))continue;
        if(!touchesV39DamageZone(zone,target,map,snapshot,before))continue;
        const damage=resolveAppliedAttackDamage({attacker,target,skillRow,scale:side==null?1:1.5});
        const next=applyDirectDamage(target,damage,skillRow);
        units.set(target.id,next);
        entries.push({...damage,targetId:target.id,targetName:target.name,x:target.x,y:target.y,
          beforeHp:target.hp,afterHp:next.hp,maxHp:target.maxHp});
      }
    }
    if(!entries.length)continue;
    changed=true;
    if(log)log.push(...entries);
    else window.dispatchEvent(new CustomEvent("v39:combat-log",{detail:{
      summary:`${zone.name}（${phase}） ${entries.map(e=>e.targetName+" "+e.total).join("、")}`,
      attackerId:attacker.id,attackerName:attacker.name,skillName:zone.name,entries
    }}));
  }
  if(!changed)return snapshot;
  return {...snapshot,players:snapshot.players.map(player=>({...player,factionState:{
    ...player.factionState,units:player.factionState.units.map(unit=>units.get(unit.id))
  }}))};
}

function healingMagicPurification(unit,row){
  if(!(Number(row.回復)>0&&(row.Rank||String(row.攻撃手段).includes('魔法'))))return '';
  const active=row.healingPreparations??unit.attackPreparations??[];
  if(active.some(q=>q.効果==='全浄化'))return '全浄化';
  return active.some(q=>q.効果==='浄化の波動')?'浄化の波動':'';
}

function applyDirectDamage(unit, damage, skillRow, { directTarget = false } = {}) {
  if (!damage) return unit;
  const rawRemaining=number(unit?.hp, unit?.currentHp)-damage.total;
  const protection=rawRemaining<=0?surviveClassHit(window.getV39GameState?.({includeWorlds:false}),unit,skillRow,rawRemaining):{};
  const remaining=protection.hp??rawRemaining;
  const down = damage.revenantDown ?? v39RevenantDownPatch(unit,remaining);
  const hp = Math.max(0, remaining);
  const newlyDead = !down && hp <= 0 && text(unit?.state) !== "死亡";
  const deathTurn = currentV39TurnNumber();
  return {
    ...unit,
    ...protection,
    hp,
    currentHp:hp,
    state:hp <= 0 ? "死亡" : text(unit?.state, "生存"),
    ...(hp<=0&&unit.attackPreparations?{attackPreparations:[]}:{}),
    ...down,
    ...(newlyDead?{regenerationRemainder:0}:{}),
    ...guardStatePatch(unit, damage),
    ...(directTarget ? { lastStealthBreakTurn:deathTurn, lastStealthBreakReason:"direct-target" } : {}),
    ...(newlyDead ? {
      diedAtTurn:deathTurn,
      deadExpireTurn:resolveV39DeadlineTurn(deathTurn, resolveV39CorpseLifetimeTurns(unit)),
      deathPosition:{ x:integer(unit?.x), y:integer(unit?.y) },
      deathCause:text(skillRow?.名前),
      deathTurn
    } : {})
  };
}

function applyChainAttacks(state,patch,map,attacker,skillRow,combatLog,{depth,attribute},isCounter){
  const current={...state,...patch};
  const player=current.players.find(row=>row.factionState.units.some(unit=>unit.id===attacker.id));
  const village=current.neutralVillages.find(row=>row.defenseUnits?.some(unit=>unit.id===attacker.id));
  const targets=[
    ...current.enemies.filter(unit=>unit.id!==attacker.id&&(!attacker.nestId||unit.nestId!==attacker.nestId)),
    ...current.players.filter(row=>player
      ?row.id!==player.id&&window.canV39AttackFaction?.(player.id,row.id)===true
      :!village||isV39VillageHostileToPlayer(village,row.id)).flatMap(row=>row.factionState.units),
    ...neutralVillageGuards(current).filter(unit=>!village&&(!player||isV39VillageHostileToPlayer(
      current.neutralVillages.find(row=>row.id===unit.neutralVillageId),player.id)))
  ].filter(unit=>isV39UnitInWorld(unit,state.activeWorldId));
  const byId=new Map(targets.map(unit=>[text(unit.id),unit]));
  const updates=new Map();
  const entriesById=new Map(combatLog.filter(entry=>entry.targetId).map(entry=>[text(entry.targetId),entry]));
  const newHits=[];
  let expPool=0;
  const turn=currentV39TurnNumber(state);
  const chainAttacker={...attacker,combatProfile:{...attacker.combatProfile,attackCount:1}};
  runV39ChainAttacks({depth,entries:combatLog,targets,
    canSpread(origin,target){
      const source=byId.get(origin.targetId??origin.id)||origin;
      if(map?.gachaVerticalGap?.(source,target,state)>1)return false;
      return getV39AttackFootprint(source,map,state).some(from=>getV39AttackFootprint(target,map,state)
        .some(to=>v39MapHexDistance(map,from,to)===1&&!traceV39AttackRay(map,from,to,targets,{turn,ignoreUnits:true,melee:isV39FenceMelee(skillRow,attacker,map,state)}).reason));
    },
    strike(id,scale,stage,followUp){
      const target=updates.get(id)||byId.get(id);
      const beforeHp=number(target?.hp,target?.currentHp);
      if(beforeHp<=0)return false;
      const row={...skillRow,__singleHit:true,効果:followUp?`${skillRow.効果}/必中`:skillRow.効果};
      const damage=resolveAppliedAttackDamage({attacker:chainAttacker,target,skillRow:row,powerScale:scale,onlyDamageType:attribute,isCounter:attribute&&isCounter});
      const afterHp=postHitHp(beforeHp,damage);
      let next={...applyDirectDamage(target,damage,row),lastCombatTurn:turn};
      if(player){
        const reward=resolveV39DamageExpReward(target,beforeHp,afterHp);
        expPool+=reward.rawExp;
        next={...next,expRewardedHpDamage:reward.nextRewardedHpDamage};
      }
      updates.set(id,next);
      const hits=damage.hitResults.map(hit=>({...hit,chainStage:stage,...(attribute?{chainDamageType:attribute}:{})}));
      const hitCount=hits.filter(hit=>hit.hit).length;
      const entry=entriesById.get(id);
      if(entry){
        entry.hitCount=entry.hitResults.filter(hit=>hit.hit).length+hitCount;
        entry.afterHp=afterHp;
        if(damage.revenantDown)entry.revenantDown=damage.revenantDown;
        entry.total+=damage.total;
        entry.missCount+=damage.missCount;
        entry.criticalCount=(entry.criticalCount||0)+damage.criticalCount;
        entry.hits.push(...damage.hits);
        entry.hitResults.push(...hits);
      }else{
        combatLog.push({...damage,hitCount,hitResults:hits,targetId:id,targetName:target.name,x:target.x,y:target.y,
          beforeHp,afterHp,maxHp:target.maxHp,friendly:false,chainStage:stage});
      }
      newHits.push({x:target.x,y:target.y,beforeHp,afterHp,total:damage.total,revenantDown:damage.revenantDown});
      logDamage(attacker,target,row,damage);
      return hitCount>0;
    }
  });
  if(!updates.size)return patch;
  const update=unit=>updates.get(text(unit.id))||unit;
  const players=current.players.map(row=>{
    const factionState={...row.factionState,units:row.factionState.units.map(update)};
    if(row.id!==player?.id||!expPool)return {...row,factionState};
    const experience=awardCombatExperience(factionState,text(attacker.id),expPool);
    for(const detail of experience.levelUps)queueMicrotask(()=>window.dispatchEvent(new CustomEvent('v39:unit-level-up',{detail})));
    return {...row,factionState:experience.factionState};
  });
  applyV39DeathBlade(map,attacker,newHits);
  return {...patch,players,enemies:current.enemies.map(update),neutralVillages:replaceNeutralVillageGuards(current,update)};
}

function applyGeneratedWeaponFollowUp(state, attacker, skill, entries, point) {
  const row=buildV39GeneratedWeaponFollowUp(attacker,skill);
  if (!row || !point) return state;
  const targets=[...state.enemies,...state.players.flatMap(player=>player.factionState.units),...neutralVillageGuards(state)];
  const map=activeRuntime()?.data;
  const entry=entries.find(hit=>!hit.friendly&&hit.targetId&&hit.targetId!==attacker.id&&
    targets.some(unit=>unit.id===hit.targetId&&v39UnitOccupiesTile(unit,point,map,state)));
  if (!entry) return state;
  const target=targets.find(unit=>unit.id===entry.targetId);
  const caster=targets.find(unit=>unit.id===attacker.id);
  if (!target || !getV39GeneratedWeapon(caster) || getV39GeneratedWeapon(caster).slot) return state;
  const beforeHp=number(target.hp,target.currentHp);
  if (beforeHp<=0) return state;
  const damage=resolveAppliedAttackDamage({attacker:caster,target,skillRow:row});
  const afterHp=postHitHp(beforeHp,damage);
  const reward=resolveV39DamageExpReward(target,beforeHp,afterHp);
  const next={...applyDirectDamage(target,damage,row),expRewardedHpDamage:reward.nextRewardedHpDamage,
    lastCombatTurn:currentV39TurnNumber(state)};
  const update=unit=>unit.id===target.id?next:unit;
  const players=state.players.map(player=>{
    const faction=player.factionState;
    const units=mapCombatUnits(faction.units,update);
    if (reward.rawExp && faction.units.some(unit=>unit.id===caster.id)) {
      const experience=awardCombatExperience({...faction,units},caster.id,reward.rawExp);
      for(const detail of experience.levelUps)queueMicrotask(()=>window.dispatchEvent(new CustomEvent("v39:unit-level-up",{detail})));
      return {...player,factionState:experience.factionState};
    }
    return units===faction.units?player:{...player,factionState:{...faction,units}};
  });
  entries.push({...damage,targetId:target.id,targetName:target.name,x:target.x,y:target.y,beforeHp,afterHp,
    maxHp:target.maxHp,friendly:false,generatedWeaponFollowUp:true});
  logDamage(caster,target,row,damage);
  return {...state,players,enemies:mapCombatUnits(state.enemies,update),neutralVillages:replaceNeutralVillageGuards(state,update)};
}

function castDurationTurns(skillRow) {
  const configured = parseV39TurnCount(skillRow?.待機, 0);
  return isV39CastingMagic(skillRow) ? Math.max(DEFAULT_MAGIC_CAST_TURNS, configured) : configured;
}

const cooldownDurationTurns = resolveV39SkillCooldownTurns;
const effectDurationTurns = skillRow => isV39SustainedSkill(skillRow) ? 2 : parseV39TurnCount(skillRow?.効果時間, 0);

function unitRuntimeState(faction, unit, skillRow = null, turnNumber = currentV39TurnNumber()) {
  const unitKey = text(unit?.id);
  const runtime = faction?.combatRuntime || {};
  const cooldowns = runtime?.cooldownsByUnitId?.[unitKey] || {};
  const pending = runtime?.pendingActionsByUnitId?.[unitKey] || null;
  const cooldownRemainingTurns = remainingV39Turns(resolveV39AttackCooldownDeadline(cooldowns,skillRow), turnNumber);
  return { pending, cooldownRemainingTurns };
}

function tileMetrics() {
  const width = number(HEX_TILE_CONFIG?.width, 40);
  const height = number(HEX_TILE_CONFIG?.height, 48);
  const rowStep = number(HEX_TILE_CONFIG?.rowStep, 36);
  const oddRowOffsetX = number(HEX_TILE_CONFIG?.oddRowOffsetX, width / 2);
  return { width, height, rowStep, oddRowOffsetX };
}

function hexPoints(x, y) {
  const { width, height, rowStep, oddRowOffsetX } = tileMetrics();
  const left = x * width + (y % 2 ? oddRowOffsetX : 0);
  const top = y * rowStep;
  return [
    { x:left + width / 2, y:top }, { x:left + width, y:top + height - rowStep },
    { x:left + width, y:top + rowStep }, { x:left + width / 2, y:top + height },
    { x:left, y:top + rowStep }, { x:left, y:top + height - rowStep }
  ];
}

function tileCenter(x, y) {
  const { width, height, rowStep, oddRowOffsetX } = tileMetrics();
  return {
    x:x * width + (y % 2 ? oddRowOffsetX : 0) + width / 2,
    y:y * rowStep + height / 2
  };
}

function neighbors(data, x, y) {
  const wrap = data.worldWrapEnabled ?? (window.__v39FieldRuntime?.settings?.islandCustomSettings?.worldWrapEnabled !== false);
  return getHexNeighborCoords(data.w, data.h, x, y, wrap);
}

function tilesWithin(data, origin, radius, {ignoreOcclusion=false}={}) {
  const found = new Map([[coordKey(origin.x, origin.y), { x:origin.x, y:origin.y, distance:0 }]]);
  let frontier = [{ x:origin.x, y:origin.y }];
  for (let distance = 1; distance <= radius; distance += 1) {
    const next = [];
    for (const tile of frontier) {
      for (const neighbor of neighbors(data, tile.x, tile.y)) {
        if (found.has(neighbor.key)) continue;
        if (!ignoreOcclusion && !hasV39CaveLineOfSight(data, origin, neighbor, {ignorePlacedWalls:true,showWall:true})) continue;
        const value = { x:neighbor.x, y:neighbor.y, distance };
        found.set(neighbor.key, value);
        next.push(value);
      }
    }
    frontier = next;
  }
  return found;
}

function usesContactRange(data,attacker,row,state) {
  return typeof data?.canReachMeleeBody === "function"&&resolveAttackRawRange(row,attacker,state)<=0
    &&!isV39CastingMagic(row)&&!isV39SupportSkill(row,attacker);
}

function attackTargetFootprint(data,attacker,target,row,state) {
  return usesContactRange(data,attacker,row,state)
    ?getV39UnitFootprint(target,data,state)
    :getV39AttackFootprint(target,data,state);
}

function meleeBodyTargets(data,attacker,row,state) {
  if(!data?.canReachMeleeBody||!usesContactRange(data,attacker,row,state))return [];
  const targets=[];
  for(const real of combatRayUnits(state)){
    const unit=perceivedTarget(data,attacker,real,currentV39TurnNumber(state));
    if(unit.id===attacker.id||unit.y!==attacker.y||number(unit.hp,unit.currentHp)<=0||!data.canReachMeleeBody(attacker,unit,state))continue;
    const towardRight=attacker.x<unit.x;
    const origin=getV39UnitFootprint(attacker,data,state).at(towardRight?-1:0);
    const edge=getV39UnitFootprint(unit,data,state).at(towardRight?0:-1);
    if(v39MapHexDistance(data,origin,edge)<=1)continue;
    if(!hasV39CaveLineOfSight(data,origin,edge,{ignorePlacedWalls:true,showWall:true}))continue;
    targets.push({...edge,origin,distance:1,bodyContact:true});
  }
  return targets;
}

// Summon battles forbid stacking, so each occupied column has one target height.
function columnHeightGaps(data,attacker,state){
  if(!data?.gachaVerticalGap||!Object.keys(data.gachaAltitudes).length&&!data.hallucinationZones?.length)return null;
  const gaps=new Map();
  for(const real of combatRayUnits(state)){
    const unit=perceivedTarget(data,attacker,real,currentV39TurnNumber(state));
    if(number(unit.hp,unit.currentHp)<=0)continue;
    const gap=data.gachaVerticalGap(attacker,unit,state);
    // A column is selectable if its nearest layer is in reach. Resolve each occupant below.
    for(const p of getV39UnitFootprint(unit,data,state))gaps.set(p.x,Math.min(gap,gaps.get(p.x)??Infinity));
  }
  return gaps;
}

// 密着時は相手の占有マスだけを狙う。上下に重なる別ユニットを巻き込まない。
function grappleTiles(data,actor,held,state){
  const origins=getV39UnitFootprint(actor,data,state);
  const levels=data.gachaAltitude?new Set(Array.from({length:data.gachaBodyHeight(held,state)},(_,i)=>data.gachaAltitude(held)+i)):null;
  const tiles=new Map();
  for(const tile of getV39UnitFootprint(held,data,state)){
    const origin=origins.find(point=>v39MapHexDistance(data,point,tile)<=1);
    if(origin)tiles.set(coordKey(tile.x,tile.y),{...tile,origin,distance:1,targetLevels:levels});
  }
  return tiles;
}

function attackRangeTiles(data,unit,row,state,gaps=columnHeightGaps(data,unit,state)) {
  const protectedId=charmSource(unit);
  const restricted=protectedId!=null&&!isV39SupportSkill(row,unit)&&!isAreaAttack(row,unit,state,data);
  const held=v39GrappleAttackTarget(unit,row,state,data);
  if(restricted&&held?.id===protectedId)return new Map();
  if(held)return grappleTiles(data,unit,held,state);
  if(requiresV39Grapple(row))return new Map();
  if(data.gachaAltitude&&gaps&&isAreaAttack(row,unit,state,data))gaps=null; // A free height remains targetable even with a distant occupant.
  const range=resolveAttackRange(row,unit,data,state),arc=hasV39SkillEffect(row,'曲射');
  const deadZone=arc?resolveV39ArcDeadZone(row,range):-1;
  const rangeTiles=new Map();
  for(const origin of attackTargetFootprint(data,unit,unit,row,state)){
    for(const [key,tile] of tilesWithin(data,origin,range,{ignoreOcclusion:arc})){
      const distance=Math.max(tile.distance,gaps?.get(tile.x)??0);
      if(distance<=deadZone||distance>range)continue;
      if(!rangeTiles.has(key)||distance<rangeTiles.get(key).distance)rangeTiles.set(key,{...tile,origin,distance});
    }
  }
  if(!data.gachaVerticalGap&&range>=1&&deadZone<1)for(const tile of meleeBodyTargets(data,unit,row,state)){
    const key=coordKey(tile.x,tile.y);
    if(!rangeTiles.has(key))rangeTiles.set(key,tile);
  }
  if(restricted){
    const source=combatRayUnits(state).find(u=>u.id===protectedId&&number(u.hp,u.currentHp)>0&&isV39UnitInWorld(u,state.activeWorldId));
    if(source)for(const p of getV39UnitFootprint(source,data,state))rangeTiles.delete(coordKey(p.x,p.y));
  }
  return rangeTiles;
}

function attackTargetTile(data,attacker,target,row,state) {
  if(charmSource(attacker)===target.id&&!isV39SupportSkill(row,attacker))return;
  const held=v39GrappleAttackTarget(attacker,row,state,data);
  if(held)return held.id===target.id?grappleTiles(data,attacker,held,state).values().next().value:undefined;
  if(requiresV39Grapple(row))return;
  if(!isV39SupportSkill(row,attacker))target=perceivedTarget(data,attacker,target,currentV39TurnNumber(state));
  if(data.gachaAltitude&&!matchesGachaAltitude(row,data.gachaAltitude(target)))return;
  const range=resolveAttackRange(row,attacker,data,state);
  if(data.gachaVerticalGap?.(attacker,target,state)>range)return;
  const tile=attackTargetFootprint(data,attacker,target,row,state).map(point=>attackPointInRange(data,attacker,point,row,state,range))
    .filter(Boolean).sort((a,b)=>a.distance-b.distance)[0];
  return tile&&data.gachaAltitude?{...tile,z:data.gachaAltitude(target)}:tile;
}

function attackPointInRange(data,attacker,target,row,state,range,gaps=columnHeightGaps(data,attacker,state)) {
  const arc=hasV39SkillEffect(row,'曲射'),deadZone=arc?resolveV39ArcDeadZone(row,range):-1;
  const gap=gaps?.get(target.x)??0;
  if(gap>range)return null;
  let result;
  for(const origin of attackTargetFootprint(data,attacker,attacker,row,state)){
    const distance=Math.max(gap,v39MapHexDistance(data,origin,target));
    if(distance<=deadZone||distance>range||result&&distance>=result.distance)continue;
    if(!arc&&!hasV39CaveLineOfSight(data,origin,target,{ignorePlacedWalls:true,showWall:true}))continue;
    result={...target,distance,origin};
  }
  if(result||data.gachaVerticalGap||range<1||deadZone>=1)return result;
  return meleeBodyTargets(data,attacker,row,state).find(tile=>tile.x===target.x&&tile.y===target.y);
}

function directionLine(data, from, target, length,ignoreOcclusion=false) {
  return v39HexRay(data,from,target,length).filter(tile=>ignoreOcclusion||hasV39CaveLineOfSight(data,from,tile,{ignorePlacedWalls:true,showWall:true}))
    .map(tile=>({...tile,key:coordKey(tile.x,tile.y)}));
}

function buildUnblockedAreaScaleMap(data, attacker, target, skillRow, facing = 0, origin = attacker, rangeTiles, visualRange) {
  if (isV39PlacedDefense(resolveV39DefenseKind(skillRow)) || isV39SustainedTornado(skillRow)) return new Map(
    resolveV39DefenseFootprint(data, target, skillRow, facing).map(tile => [coordKey(tile.x, tile.y), 1]));
  const arc=hasV39SkillEffect(skillRow,'曲射');
  const visual=visualRange!==undefined;
  const range=()=>visualRange??resolveAttackRange(skillRow,attacker,data);
  const type = resolveAreaType(skillRow);
  const result = new Map([[coordKey(target.x, target.y), 1]]);
  if (type === "circle") {
    for (const [key] of tilesWithin(data,target,1,{ignoreOcclusion:visual})) result.set(key,1);
  } else if (type === "around") {
    result.clear();
    for (const [key, tile] of rangeTiles) {
      if (tile.distance > 0) result.set(key, 1);
    }
  } else if (type === "line") {
    result.clear();
    for (const tile of directionLine(data,origin,target,range(),arc||visual)) result.set(tile.key,1);
  } else if (type === "fan" || type === "front") {
    for (const tile of directionLine(data,origin,target,range(),visual)) {
      result.set(tile.key, 1);
      for (const adjacent of neighbors(data, tile.x, tile.y)) {
        if(visual||arc||hasV39CaveLineOfSight(data,origin,adjacent))result.set(adjacent.key,1);
      }
    }
  } else if (type === "all") {
    result.clear();
    for (const [key, tile] of rangeTiles) {
      if (tile.distance > 0) result.set(key, 1);
    }
  }
  const splash = resolveSplashSpec(skillRow);
  if (splash.fullRadius > 0 || splash.fractionalRadius > 0) {
    const radius = Math.max(splash.fullRadius, splash.fractionalRadius);
    for (const [key,tile] of tilesWithin(data,target,radius,{ignoreOcclusion:visual})) {
      if (tile.distance <= splash.fullRadius) result.set(key, 1);
      else if (tile.distance === splash.fractionalRadius) result.set(key, splash.fractionalRatio);
    }
  }
  return result;
}

function isAreaAttack(row,unit,state,map){
  if(isV39LineWall(row))return true;
  if(requiresV39Grapple(row)||['牙','ブレス','吐息'].some(part=>hasAttackMethod(row,part))&&v39GrappleAttackTarget(unit,row,
    state??window.getV39GameState?.({includeWorlds:false}),map??activeRuntime()?.data))return false;
  return !!row&&(resolveAreaType(row)!=="single"||resolveSplashSpec(row).value>0||hasV39SkillEffect(row,"貫通"))
    &&!isV39SustainedTornado(row)&&!isV39DamagePlacement(row)&&!isV39SupportSkill(row,unit)
    &&!resolveV39TileTransformEffect(row,TERRAIN_DATA_ROWS);
}

function attackEffectGeometry(data,attacker,row,area,aim,state) {
  if(area.grappleTargetId)return {aimedTile:area.impact,effectRangeEnd:area.impact};
  if(area.cells)return squareAttackEffectGeometry(area);
  if(isV39SupportSkill(row,attacker)||!isV39CastingMagic(row)&&!hasAttackMethod(row,"ブレス")&&!hasAttackMethod(row,"吐息"))return {};
  const aimedTile={x:aim.x,y:aim.y};
  const type=resolveAreaType(row);
  if(type==="single"&&resolveSplashSpec(row).value<=0)return {aimedTile};
  const range=resolveAttackRange(row,attacker,data,state);
  const origin=area.origin;
  const reach=["around","all"].includes(type)?tilesWithin(data,origin,range,{ignoreOcclusion:true}):undefined;
  const tiles=buildUnblockedAreaScaleMap(data,attacker,aim,row,0,origin,reach,range);
  return {
    aimedTile,
    effectAreaTiles:[...tiles.keys()].map(key=>{const [x,y]=key.split(",").map(Number);return {x,y};}),
    effectRangeEnd:["line","fan","front"].includes(type)?v39HexRay(data,origin,aim,range).at(-1):undefined
  };
}

function combatRayUnits(state) {
  return [...(state?.players || []).flatMap(player=>player.factionState?.units || []),
    ...(state?.enemies || []),...neutralVillageGuards(state)]
    .filter(unit=>isV39UnitInWorld(unit,state.activeWorldId));
}

function battlefieldCorpses(state){
  return combatRayUnits(state).filter(unit=>!isV39RevenantDown(unit)&&Number.isInteger(unit.x)&&Number.isInteger(unit.y)
    &&(['死亡','死体'].includes(text(unit.state))||Number(unit.hp??unit.currentHp)<=0));
}

function lineWallArea(data,attacker,target,row,state,units,turn,levels){
  const tiles=resolveV39DefenseFootprint(data,target,row);
  if(!tiles.length)return new Map();
  const altitude=data.gachaAltitude?.(attacker)??0;
  if(altitude>resolveAttackRange(row,attacker,data,state))return new Map();
  const range=attackRangeTiles(data,attacker,row,state);
  const area=new Map(),cells=new Map();
  const aim={x:target.x,y:target.y,...(data.gachaAltitude?{z:0}:{})};
  for(const tile of tiles){
    const key=coordKey(tile.x,tile.y);
    const origin=range.get(key)?.origin;
    if(!origin)return new Map();
    const ray=traceV39AttackRay(data,{...origin,id:attacker.id},tile,units,{
      turn,ignoreUnits:true,occupiesRay:data.gachaAltitude
        ?(unit,p)=>levels(unit).includes(Math.round(altitude*(tile.x-p.x)/(tile.x-origin.x)))
        :undefined
    });
    if(ray.impact.x!==tile.x||ray.impact.y!==tile.y)return new Map();
    area.set(key,1);
    cells.set(key,{...tile,scale:1,...(data.gachaAltitude?{z:0}:{})});
  }
  return Object.assign(area,{aim,impact:aim,origin:range.get(coordKey(aim.x,aim.y)).origin,
    cells,wallTiles:tiles,footprintScale:()=>undefined});
}

function buildAreaScaleMap(data, attacker, target, skillRow, facing = 0, state = window.getV39GameState?.({includeWorlds:false})) {
  const held=v39GrappleAttackTarget(attacker,skillRow,state,data);
  if(!held&&requiresV39Grapple(skillRow))return new Map();
  if(held){
    const key=coordKey(target.x,target.y);
    const tile=grappleTiles(data,attacker,held,state).get(key);
    if(!tile||tile.targetLevels&&target.z!=null&&!tile.targetLevels.has(target.z))return new Map();
    const impact={x:tile.x,y:tile.y,z:target.z??data.gachaAltitude?.(held)};
    return Object.assign(new Map([[key,1]]),{grappleTargetId:held.id,impact,origin:tile.origin,
      ray:{impact,tiles:[tile.origin,impact]},footprintScale:unit=>unit.id===held.id?1:undefined});
  }
  const attackRange=resolveAttackRange(skillRow,attacker,data,state);
  const type=data.gachaAltitude?resolveV39GachaAreaType(skillRow):resolveAreaType(skillRow);
  const altitude=data.gachaAltitude&&gachaTargetAltitude(skillRow);
  const radial=['around','all','ground'].includes(type);
  const shared=isAreaAttack(skillRow,attacker,state,data);
  const vertical=shared&&!!data.gachaAltitude;
  const gaps=vertical?null:columnHeightGaps(data,attacker,state);
  const range=radial&&!shared?attackRangeTiles(data,attacker,skillRow,state,gaps):null;
  const targetTile=range?.get(coordKey(target.x,target.y))||attackPointInRange(data,attacker,target,skillRow,state,attackRange,gaps);
  if(!targetTile||hasV39SkillEffect(skillRow,'組み付き')&&targetTile.distance!==1)return new Map();
  let origin={...targetTile.origin,id:attacker.id};
  if(skillRow.名前==="春雷" && hasV39SkillEffect(skillRow,"森_変換")){
    const forest=resolveV39TileTransformEffect({効果:"森_変換"},TERRAIN_DATA_ROWS);
    const area=new Map(),cells=new Map();
    for(const [key,{x,y}] of tilesWithin(data,target,Math.floor(skillRow.炸裂/10),{ignoreOcclusion:true})){
      if(!validateV39TileTransformEffect(data,x,y,forest,TERRAIN_DATA_ROWS).ok)continue;
      area.set(key,1);
      cells.set(key,{x,y,z:data.gachaAltitude?0:undefined,scale:1});
    }
    // The highlighted tiles are the forest only. Rain strikes all enemies in this world.
    return Object.assign(area,{forest,origin,cells,aim:target,impact:target,
      footprintScale:unit=>isV39UnitInWorld(unit,state.activeWorldId)?1:undefined});
  }
  const rangeDistance=point=>targetTile.bodyContact&&point.x===targetTile.x&&point.y===targetTile.y
    ?targetTile.distance:Math.max(v39MapHexDistance(data,origin,point),gaps?.get(point.x)??0);
  const rayLength=targetTile.bodyContact?Math.max(attackRange,v39MapHexDistance(data,origin,target)):attackRange;
  const units=new Map(),turn=currentV39TurnNumber(state);
  const owner=state?.players?.find(player=>player.factionState?.units?.some(unit=>unit.id===attacker.id));
  const village=state?.neutralVillages?.find(row=>row.defenseUnits?.some(unit=>unit.id===attacker.id));
  const friendlyIds=new Set((owner?.factionState?.units || village?.defenseUnits || []).map(unit=>unit.id));
  const ignoreFriendly=unit=>friendlyIds.has(unit.id) || (!!attacker.nestId && unit.nestId===attacker.nestId);
  // 幻影は単体の照準だけを引き受ける。射線を塞がず、範囲内の実体も移動しない。
  const direct=!shared&&data.hallucinationZones?.length&&!isV39SupportSkill(skillRow,attacker)
    &&!isHallucinationZone(skillRow)&&!isV39DamagePlacement(skillRow)&&!resolveV39DefenseKind(skillRow);
  const concealed=new Set();
  let decoy;
  for (const unit of combatRayUnits(state)) {
    if(direct){
      const apparent=perceivedTarget(data,attacker,unit,turn);
      if(apparent!==unit){
        concealed.add(unit.id);
        if(charmSource(attacker)!==unit.id&&(!altitude||matchesGachaAltitude(skillRow,data.gachaAltitude(apparent)))
          &&attackTargetFootprint(data,attacker,apparent,skillRow,state).some(p=>p.x===target.x&&p.y===target.y)){
          decoy=data.hallucinationZones.find(zone=>zone.id===apparent.illusionId);
        }
        continue;
      }
    }
    if(altitude&&number(unit.hp,unit.currentHp)<=0)continue;
    if(gaps&&data.gachaVerticalGap(attacker,unit,state)>attackRange)continue;
    for(const tile of attackTargetFootprint(data,attacker,unit,skillRow,state)){
      const key=coordKey(tile.x,tile.y);
      if (!units.has(key)) units.set(key,[]);
      units.get(key).push(unit);
    }
  }
  const support=isV39SupportSkill(skillRow,attacker)||!!resolveV39TileTransformEffect(skillRow,TERRAIN_DATA_ROWS);
  const groundLine=type==="line"&&skillRow.高度==="地上";
  const piercing=(hasV39SkillEffect(skillRow,"貫通")||groundLine&&skillRow.名前==="氷流の一撃")&&!support;
  // Only ordinary intervening units are transparent. The ray still checks 遮断 and structures.
  const passUnits=type==="single"&&attackRange>1&&!support&&hasV39SkillEffect(skillRow,"すり抜け");
  const splash=resolveSplashSpec(skillRow).value>0;
  const arcDeadZone=resolveV39ArcDeadZone(skillRow,resolveAttackRange(skillRow,attacker,data,state));
  const melee=!support&&data.defenseStructures?.some(w=>w.kind==='柵'&&w.hp>0)&&isV39FenceMelee(skillRow,attacker,data,state);
  const traceOptions={turn,melee,ignoreFirstTiles:arcDeadZone,ignoreUnit:passUnits?unit=>!(Number(unit.shield?.remaining)>0):ignoreFriendly,
    ignoreUnits:support||piercing||splash||["all","ground","column","row","segment"].includes(type)};
  const body=shared?attackTargetFootprint(data,attacker,attacker,skillRow,state):[];
  const heights=new Map();
  function levels(unit){
    if(!heights.has(unit.id)){
      const base=data.gachaAltitude(unit);
      heights.set(unit.id,Array.from({length:data.gachaBodyHeight(unit,state)},(_,i)=>base+i));
    }
    return heights.get(unit.id);
  }
  if(isV39LineWall(skillRow))return lineWallArea(data,attacker,target,skillRow,state,units,turn,levels);
  if(vertical){
    const own=levels(attacker);
    const recipient=units.get(coordKey(target.x,0))?.find(unit=>unit.id!==attacker.id);
    const z=target.z??(recipient?levels(recipient)[0]:own[0]);
    if(!Number.isInteger(z)||z<0||z>=V39_GACHA_LAYERS)return new Map();
    origin.z=Math.max(own[0],Math.min(z,own.at(-1)));
    if((type==="ground"||skillRow.範囲==="円")&&z!==0)return new Map();
    if(type==="segment"){
      const start=target.segmentStart;
      if(!Number.isInteger(start?.x)||start.x<0||start.x>=data.w||start.y!==0||
        !Number.isInteger(start.z)||start.z<0||start.z>=V39_GACHA_LAYERS||
        (start.x===target.x&&start.z===z)||!attackPointInRange(data,attacker,start,skillRow,state,attackRange,gaps)||
        !own.some(level=>Math.abs(start.z-level)<=attackRange))return new Map();
    }
    if(Math.abs(z-origin.z)>attackRange||
      (target.x===origin.x&&origin.z===z&&!canTargetOwnTile(skillRow,attacker,data)))return new Map();
    // Resolve reach before projecting a ground path, so a high caster cannot
    // gain reach. An airborne aim picks the direction, never a sloping ray.
    if(groundLine)origin.z=0;
    target={...target,z:groundLine?0:z};
    traceOptions.occupiesRay=(unit,point,from,to)=>{
      const t=(point.x-from.x)/(to.x-from.x);
      return levels(unit).includes(Math.round(from.z+(to.z-from.z)*t));
    };
  }
  if(altitude&&!shared&&!decoy&&!units.get(coordKey(target.x,target.y))?.some(unit=>
    (support||!ignoreFriendly(unit))&&matchesGachaAltitude(skillRow,data.gachaAltitude(unit))))return new Map();
  let ray=traceV39AttackRay(data,origin,target,units,{...traceOptions,length:piercing?rayLength:null});
  if(!vertical&&coordKey(ray.impact.x,ray.impact.y)!==coordKey(target.x,target.y)){
    for(const candidate of attackTargetFootprint(data,attacker,attacker,skillRow,state)){
      if(candidate.x===origin.x&&candidate.y===origin.y)continue;
      const distance=Math.max(v39MapHexDistance(data,candidate,target),gaps?.get(target.x)??0);
      if(distance>attackRange||hasV39SkillEffect(skillRow,'曲射')&&distance<=arcDeadZone)continue;
      const alternateOrigin={...candidate,id:attacker.id};
      const alternate=traceV39AttackRay(data,alternateOrigin,target,units,traceOptions);
      if(alternate.impact.x!==target.x||alternate.impact.y!==target.y)continue;
      origin=alternateOrigin;
      ray=piercing?traceV39AttackRay(data,origin,target,units,{...traceOptions,length:attackRange}):alternate;
      break;
    }
  }
  let result;
  if(shared){
    result=new Map();
    result.aim={x:target.x,y:target.y,z:target.z};
    result.radial=radial;
    result.directional=["line","fan","front"].includes(type)||piercing;
    result.cells=buildV39AttackCells({
      map:data,origin,aim:result.aim,segmentStart:target.segmentStart,range:attackRange,type:piercing&&type==="single"?"line":type,
      body:vertical?body.flatMap(tile=>levels(attacker).map(z=>({...tile,z}))):body,
      splash:resolveSplashSpec(skillRow),height:skillRow.高さ,pillarBase:pillarBaseLevel(skillRow,result.aim),
      deadZone:hasV39SkillEffect(skillRow,"曲射")?arcDeadZone:-1,
      edgeScale:resolveAttackRangeScale(skillRow,attacker,attackRange,data,state),
      neighbors:tile=>neighbors(data,tile.x,tile.y),
      within:(from,radius)=>tilesWithin(data,from,radius,{ignoreOcclusion:true})
    });
    // 範囲と射線を作ってから対象を限定する。大型の体があるマスはその足元を参照。
    if(altitude)for(const [key,cell] of result.cells){
      const occupant=units.get(coordKey(cell.x,cell.y))?.find(unit=>levels(unit).includes(cell.z));
      if(!matchesGachaAltitude(skillRow,occupant?data.gachaAltitude(occupant):cell.z))result.cells.delete(key);
    }
  }else if (support) {
    result=coordKey(ray.impact.x,ray.impact.y)===coordKey(target.x,target.y)
      ? buildUnblockedAreaScaleMap(data,attacker,target,skillRow,facing,origin,range) : new Map();
  } else if (piercing) result=new Map(ray.tiles.map(tile=>[coordKey(tile.x,tile.y),
    resolveAttackRangeScale(skillRow,attacker,rangeDistance(tile),data,state)]));
  else {
    result=buildUnblockedAreaScaleMap(data,attacker,ray.impact,skillRow,facing,origin,range);
    const rangeScale=resolveAttackRangeScale(skillRow,attacker,rangeDistance(ray.impact),data,state);
    for (const [key,scale] of result) result.set(key,scale*rangeScale);
  }
  const blastCenter=piercing && v39MapHexDistance(data,origin,ray.impact)>=v39MapHexDistance(data,origin,target) ? target : ray.impact;
  if (!shared && piercing && splash) for (const [key,scale] of buildUnblockedAreaScaleMap(data,attacker,blastCenter,{...skillRow,範囲:"単体"},facing,origin)) {
    const rangeScale=resolveAttackRangeScale(skillRow,attacker,rangeDistance(blastCenter),data,state);
    result.set(key,Math.max(result.get(key)||0,scale*rangeScale));
  }
  if(hasV39SkillEffect(skillRow,'曲射'))for(const key of [...result.keys()]){
    const [x,y]=key.split(',').map(Number);
    if(v39MapHexDistance(data,range?.get(key)?.origin||origin,{x,y})<=arcDeadZone)result.delete(key);
  }
  result.blockingStructures=new Set();
  result.structureScales=new Map();
  result.blockedUnitKeys=new Set();
  const candidates=result.cells??[...result].map(([key,scale])=>{
    const [x,y]=key.split(",").map(Number);
    return {x,y,scale,from:origin};
  });
  if (!support) for (const point of candidates.values()) {
    const key=coordKey(point.x,point.y);
    const contactOrigin={...point.from,id:attacker.id};
    const check=traceV39AttackRay(data,contactOrigin,point,units,traceOptions);
    if (coordKey(check.impact.x,check.impact.y)!==key) {
      point.blocked=true;
      if(!shared)result.delete(key);
      continue;
    }
    if(['瓦礫','地形'].includes(check.reason)){point.blocked=true;result.blockedUnitKeys.add(key);}
    const structures=[check.structure];
    // 爆心からの広がりも壁・結界・遮断を回り込まない。
    if (splash && key!==coordKey(blastCenter.x,blastCenter.y)) {
      const spreadOrigin=['地形','瓦礫'].includes(ray.reason)?ray.tiles.at(-2)||origin:blastCenter;
      const spread=traceV39AttackRay(data,spreadOrigin,point,units,{turn,melee,ignoreUnits:true});
      if (coordKey(spread.impact.x,spread.impact.y)!==key) {
        point.blocked=true;
        if(!shared)result.delete(key);
        continue;
      }
      structures.push(spread.structure);
    }
    result.set(key,Math.max(result.get(key)||0,point.scale));
    if(point.axis&&!point.blocked)result.end={x:point.x,y:point.y,z:point.z};
    for (const structure of structures.filter(Boolean)) {
      point.blocked=true;
      point.structure=true;
      result.blockingStructures.add(structure.id); result.blockedUnitKeys.add(key);
      result.structureScales.set(structure.id,Math.max(result.structureScales.get(structure.id)||0,result.get(key)||0));
    }
  }
  result.impact=ray.impact;
  result.ray=ray;
  result.origin=origin;
  if(decoy&&ray.impact.x===target.x&&ray.impact.y===target.y&&!ray.structure){
    result.illusion=decoy;
    result.footprintScale=unit=>unit.illusionId===decoy.id?1:undefined;
    return result;
  }
  const contactRange=usesContactRange(data,attacker,skillRow,state);
  const footprintScale=unit=>{
    if(altitude&&!matchesGachaAltitude(skillRow,data.gachaAltitude(unit)))return undefined;
    if(vertical){
      let best;
      for(const tile of attackTargetFootprint(data,attacker,unit,skillRow,state))for(const z of levels(unit)){
        const cell=result.cells.get(areaCellKey({...tile,z}));
        if(cell&&!cell.blocked)best=Math.max(best??0,cell.scale);
      }
      return best;
    }
    const scale=v39FootprintAreaScale(unit,result,data,state,
      contactRange?getV39UnitFootprint(unit,data,state):undefined);
    if(scale!==undefined&&gaps&&data.gachaVerticalGap(attacker,unit,state)>attackRange)return undefined;
    return scale;
  };
  // 霧だけを設置する。範囲内のマスは残し、命中や反撃の対象を作らない。
  if(skillRow.名前==="覆い隠す霧"&&skillRow.効果==="霧"){
    result.footprintScale=()=>undefined;
    return result;
  }
  result.footprintScale=unit=>{
    if(concealed.has(unit.id))return undefined;
    if(!support&&charmSource(attacker)===unit.id)return undefined;
    const own=footprintScale(unit);
    if(support||!unit.mountId&&!unit.riderId)return own;
    const faction=state.players?.find(player=>player.factionState.units.some(member=>member.id===unit.id))?.factionState;
    const pair=resolveV39MountedPair(faction,unit.id);
    if(!pair)return own;
    const other=footprintScale(unit.id===pair.rider.id?pair.mount:pair.rider);
    return own===undefined?other:other===undefined?own:Math.max(own,other);
  };
  if(!support)result.guardAssignments=resolveV39GuardAssignments(state,data,result,attacker,resolveAttackRange);
  if(charmSource(attacker)!=null&&!support)result.guardAssignments?.delete(charmSource(attacker));
  return result;
}

function unitAreaScale(area, unit) {
  if(unit.sealedUntil>currentV39TurnNumber())return undefined;
  if(area.guardAssignments){const hits=area.guardAssignments.get(unit.id)||[];return hits.length?hits:undefined;}
  return area.footprintScale?.(unit);
}

function destroyGraphics() {
  rangeGraphics?.destroy?.();
  areaGraphics?.destroy?.();
  rangeGraphics = null;
  areaGraphics = null;
}

function drawTiles(map, color, alpha, depth, existing) {
  const ctx = activeRuntime();
  existing?.destroy?.();
  if (!ctx) return null;
  const graphics = ctx.scene.add.graphics().setDepth(depth);
  for (const [key,tile] of map) {
    const [x, y] = key.split(",").map(Number);
    const points = hexPoints(x, y);
    const tint=tile.rangeScale<1&&color===0xf3d84a?areaPreviewColor(tile.rangeScale):color;
    graphics.fillStyle(tint,alpha).fillPoints(points,true);
    graphics.lineStyle(2,tint,color===0x909ba5 ? .35 : .95).strokePoints(points,true);
  }
  return graphics;
}

function drawAttackArea(areaScale) {
  if(window.__v39BackgroundWorldTurn)return;
  const ctx = activeRuntime();
  areaGraphics?.destroy?.();
  areaGraphics = null;
  if (!ctx || !(areaScale instanceof Map)) return;
  areaGraphics = ctx.scene.add.graphics().setDepth(AREA_DEPTH);
  const fieldOutline=resolveV39DefenseKind(attackSession?.skillRow)==='結界';
  if(areaScale.cells&&attackSession&&!attackSession.rangeDimmed){
    attackSession.rangeDimmed=true;
    rangeGraphics=drawTiles(attackSession.rangeTiles,0x909ba5,.09,RANGE_DEPTH,rangeGraphics);
  }
  for (const [key, value] of areaScale.cells??areaScale) {
    const scale=areaScale.cells?value.scale:value;
    const [x, y] = areaScale.cells?[value.x,value.y]:key.split(",").map(Number);
    const points = hexPoints(x, y);
    const color = resolveV39DefenseKind(attackSession?.skillRow) ? 0x73e0ff : areaPreviewColor(scale,value.blocked);
    areaGraphics.fillStyle(color, 0.25).fillPoints(points, true);
    if(!fieldOutline)areaGraphics.lineStyle(2, color, 0.98).strokePoints(points, true);
  }
  if(fieldOutline){
    const tiles=[...areaScale.keys()].map(key=>{const [x,y]=key.split(',').map(Number);return {x,y};});
    areaGraphics.lineStyle(2,0x73e0ff,.98).fillStyle(0x73e0ff,.98);
    for(const [a,b] of resolveV39SmoothedFootprintOutline(tiles,tileCenter,tileMetrics())){
      areaGraphics.lineBetween(a.x,a.y,b.x,b.y).fillCircle(a.x,a.y,1).fillCircle(b.x,b.y,1);
    }
  }
  if(isV39SustainedTornado(attackSession?.skillRow)
    && String(attackSession.skillRow.効果).includes('毎ターン移動_1')
    && attackSession.previewTarget){
    let area={center:{x:attackSession.previewTarget.x,y:attackSession.previewTarget.y},facing:attackSession.defenseFacing||0,moving:true};
    const path=[area.center];
    for(let turn=0;turn<3;turn++){
      const next=moveV39SustainedTornado(ctx.data,area);
      if(next===area)break;
      path.push(next.center);area=next;
    }
    const color=0x70edff,outline=0x102d38;
    areaGraphics.setData('tornadoMovePreview',path.map(point=>({...point})));
    for(let index=1;index<path.length;index++){
      const a=tileCenter(path[index-1].x,path[index-1].y),b=tileCenter(path[index].x,path[index].y);
      areaGraphics.lineStyle(7,outline,.95).lineBetween(a.x,a.y,b.x,b.y);
      areaGraphics.lineStyle(4,color,1).lineBetween(a.x,a.y,b.x,b.y);
      const angle=Math.atan2(b.y-a.y,b.x-a.x),x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      const dx=Math.cos(angle)*7,dy=Math.sin(angle)*7,px=-Math.sin(angle)*5,py=Math.cos(angle)*5;
      areaGraphics.fillStyle(color,1).fillTriangle(x+dx,y+dy,x-dx+px,y-dy+py,x-dx-px,y-dy-py);
      areaGraphics.lineStyle(2,outline,1).strokeTriangle(x+dx,y+dy,x-dx+px,y-dy+py,x-dx-px,y-dy-py);
      areaGraphics.fillStyle(color,1).fillCircle(b.x,b.y,3);
    }
  }
}

function previewAttackArea(target) {
  if (!attackSession || !target || !attackSession.rangeTiles.has(coordKey(target.x, target.y))) {
    if(attackSession?.rangeDimmed){
      attackSession.rangeDimmed=false;
      rangeGraphics=drawTiles(attackSession.rangeTiles,0xf3d84a,.20,RANGE_DEPTH,rangeGraphics);
    }
    areaGraphics?.destroy?.();
    areaGraphics = null;
    return false;
  }
  const ctx = activeRuntime();
  const unit = selectedUnit();
  if (!ctx || !unit) return false;
  attackSession.previewTarget = target;
  if(attackSession.skillRow.検証分身===true||attackSession.shares){
    const key=coordKey(target.x,target.y);
    areaGraphics=drawTiles(new Map([[key,target]]),0x73e0ff,0.3,AREA_DEPTH,areaGraphics);
    return true;
  }
  if(attackSession.movementAttack){
    const state=window.getV39GameState({includeWorlds:false});
    const preview=movementPreview(state,ctx.data,unit,attackSession.skillRow,target);
    if(!preview)return false;
    drawAttackArea(buildAreaScaleMap(ctx.data,preview.actor,target,attackSession.skillRow,0,preview.snapshot));
    for(const point of preview.path.slice(1)){
      const end=point===preview.path.at(-1);
      areaGraphics?.lineStyle(end?4:2,end?0xf4d57b:0x73e0ff,1).strokePoints(hexPoints(point.x,point.y),true);
    }
    setBanner(preview.label+' / 同じマスをもう一度選択で発動');
    return true;
  }
  if(isV39LineWall(attackSession.skillRow)){
    const start=attackSession.segmentStart;
    if(!start||start.x===target.x&&start.y===target.y){
      areaGraphics=drawTiles(new Map([[coordKey(target.x,target.y),target]]),0x73e0ff,.3,AREA_DEPTH,areaGraphics);
      return true;
    }
    target={...target,segmentStart:start};
  }
  drawAttackArea(buildAreaScaleMap(ctx.data, unit, target, attackSession.skillRow, attackSession.defenseFacing || 0));
  if (["壁","柵"].includes(resolveV39DefenseKind(attackSession.skillRow)) && attackSession.skillRow.範囲 === "辺") {
    const wall = createV39DefenseStructure(ctx.data,target,attackSession.skillRow,unit,
      currentV39TurnNumber(),attackSession.defenseFacing || 0);
    if (wall?.edge) {
      const a=tileCenter(wall.edge.from.x,wall.edge.from.y),b=tileCenter(wall.edge.to.x,wall.edge.to.y);
      const points=hexPoints(target.x,target.y),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      const edges=points.map((p,index)=>[p,points[(index+1)%6]]).sort((aa,bb)=>
        Math.hypot((aa[0].x+aa[1].x)/2-mid.x,(aa[0].y+aa[1].y)/2-mid.y)
        -Math.hypot((bb[0].x+bb[1].x)/2-mid.x,(bb[0].y+bb[1].y)/2-mid.y));
      areaGraphics.lineStyle(6,0x73e0ff,1).lineBetween(edges[0][0].x,edges[0][0].y,edges[0][1].x,edges[0][1].y);
    }
  }
  return true;
}

function tileAtPointer(event) {
  const ctx = activeRuntime();
  const host = document.getElementById("v39-phaser-field");
  if (!ctx || !(host instanceof HTMLElement) || !host.contains(event.target)) return null;
  const rect = host.getBoundingClientRect();
  const camera = ctx.scene.cameras.main;
  const screenX = (event.clientX - rect.left) * (camera.width / Math.max(1, rect.width));
  const screenY = (event.clientY - rect.top) * (camera.height / Math.max(1, rect.height));
  const world = camera.getWorldPoint(screenX, screenY);
  const { width, height, rowStep, oddRowOffsetX } = tileMetrics();
  const estimatedY = Math.round((world.y - height / 2) / rowStep);
  let best = null;
  for (let y = estimatedY - 1; y <= estimatedY + 1; y += 1) {
    if (y < 0 || y >= ctx.data.h) continue;
    const estimatedX = Math.round((world.x - (y % 2 ? oddRowOffsetX : 0) - width / 2) / width);
    for (let x = estimatedX - 1; x <= estimatedX + 1; x += 1) {
      if (x < 0 || x >= ctx.data.w) continue;
      const center = tileCenter(x, y);
      const distance = Math.hypot(world.x - center.x, world.y - center.y);
      if (!best || distance < best.distance) best = { x, y, distance };
    }
  }
  return best;
}

function setBanner(message = "") {
  const banner = document.getElementById("modeBanner");
  if (!banner) return;
  banner.textContent = message;
  banner.classList.toggle("show", !!message);
}

function showToast(message, options = {}) {
  if (window.reportCombatMessage) window.reportCombatMessage(message);
  else showV39Feedback(message, options);
}

function cancelAttack(reason = "attack-cancelled") {
  const hadSession = !!attackSession;
  attackSession = null;
  destroyGraphics();
  setBanner("");
  renderActionPanel();
  if (hadSession) window.dispatchEvent(new CustomEvent("v39:attack-cancelled", { detail:{ reason } }));
}

function selectedAttackRow(unit) {
  const rows = resolveV39CombatCommands(unit);
  return rows.find((row) => text(row?.名前) === selectedSkillName) || rows[0] || null;
}

function resolveRevivalTarget(player, target, revivalSpec) {
  if (!revivalSpec) return { ok:false, reason:"蘇生効果が設定されていません" };
  const unit = (player?.factionState?.units || []).find((candidate) =>
    isV39UnitInWorld(candidate,window.getV39GameState?.({ includeWorlds:false })?.activeWorldId)
      && !isV39RevenantDown(candidate) && (text(candidate?.state) === "死亡" || number(candidate?.hp, candidate?.currentHp) <= 0)
      && integer(candidate?.x) === integer(target?.x)
      && integer(candidate?.y) === integer(target?.y)
  );
  if (!unit) return { ok:false, reason:"対象位置に死亡した味方がいません" };
  if(!canV39UnitLeaveOrganicCorpse(unit))return {ok:false,reason:'アンデッドの残骸は通常の蘇生対象にできません'};
  if(unit.revivalBlockedUntil>currentV39TurnNumber())return {ok:false,reason:'蘇生無効の効果中です'};
  if(unit.soulCollected)return {ok:false,reason:'魂が回収された死体は蘇生できません'};
  const levelBefore = Math.max(1, integer(unit?.level, integer(unit?.Lv, 1)));
  const levelAfter = levelBefore - revivalSpec.levelLoss;
  if (levelAfter <= 0) return { ok:false, reason:`Lv${levelBefore}から${revivalSpec.levelLoss}低下すると0以下になるため蘇生できません` };
  return { ok:true, unit, levelBefore, levelAfter };
}

function isAttackBlockedByCast(state,unit,row) {
  return isV39CastAttackLocked(state,unit.id,currentV39TurnNumber(state))&&!isV39SupportSkill(row,unit);
}

function attackTimingBlock(unit,row,timing,cast) {
  const cost=resolveAttackApCost(row,unit);
  if(unit.onceClassSkills?.includes(row?.名前))return '戦闘中に使用済みです';
  if(row?.preparation?.条件==='空間接続中'&&!spatialActive(window.getV39GameState?.(),unit))return '空間接続中のみ使用できます';
  if(row?.行動==="Q"){
    if(unit.attackPreparations?.some(q=>q.名前===row.名前))return "このターンは発動済みです";
    if(timing.pending)return "詠唱・構え中です";
    if(currentAp(unit)<cost)return "APが不足しています";
  }
  if (cast.blocked&&timing.pending?.apRemaining>0) return `構え中です。残りAP ${timing.pending.apRemaining}`;
  if (!cast.releaseCast && currentAp(unit)<v39OpeningAp(unit,cost)) return cost>v39OpeningAp(unit,cost)?"構えるにはAP満タンが必要です":"APが不足しています";
  if (cast.blocked) return "詠唱中です。完了後に攻撃位置を指定できます";
  if (timing.cooldownRemainingTurns>0) return parseV39TurnCount(row.CT)<=1?"このターンは使用済みです":`CT中です。残り${timing.cooldownRemainingTurns}ターン`;
  return "";
}

function unavailableAttackReason(skillName) {
  const faction = activeFaction();
  const unit = selectedUnit(faction);
  const row = resolveV39CombatCommands(unit).find(item => text(item?.名前) === text(skillName));
  if (!unit || !row) return "攻撃するキャラクターと技を選択してください";
  const state=window.getV39GameState({includeWorlds:false});
  const turn=currentV39TurnNumber(state);
  if(isV39Frenzied(unit,turn))return "狂乱中は自動で攻撃します";
  if(!canV39UseGrappleAttack(unit,row,state,activeRuntime()?.data))return "自分が組み付いている相手にのみ使用できます";
  if(isV39SlimeSplit(row)&&!splitCountLimit(unit,row))return "分裂に必要なHPまたはSIZが不足しています";
  if (isV39UnitWaiting(unit,turn)) return "このターンは待機済みです";
  if (text(unit?.state) === "死亡" || number(unit?.hp, unit?.currentHp) <= 0) return "死亡したキャラクターは攻撃できません";
  const counterBlock = getV39SkillCounterBlock(unit,row);
  if (counterBlock) return counterBlock;
  const payment=resolveV39CombatPayment(unit,row,state);
  if(payment.block)return payment.block;
  const block = getV39ActionBlock(unit,turn,'skill',row);
  if (block === 'HP条件未達') return `${row.条件}で使用できます`;
  if (block) return block + "\u4e2d";
  if(isAttackBlockedByCast(state,unit,row))return V39_CAST_ATTACK_LOCK;
  const timing=unitRuntimeState(faction,unit,row,turn);
  const cast=resolveV39CastSelection(timing.pending,skillName,turn);
  return attackTimingBlock(unit,row,timing,cast)||"現在は使用できません";
}

let actionPanelQueued = false;
function scheduleActionPanel() {
  if (actionPanelQueued) return;
  actionPanelQueued = true;
  window.requestAnimationFrame(() => { actionPanelQueued = false; renderActionPanel(); });
}

function renderActionPanel() {
  const faction = activeFaction();
  const unit = selectedUnit(faction);
  const panelState=unit&&window.getV39GameState({includeWorlds:false});
  const turnNumber=currentV39TurnNumber(panelState);
  const castAttackLocked=unit&&isV39CastAttackLocked(panelState,unit.id,turnNumber);
  const list = document.getElementById("detailTechniqueList");
  if (!(list instanceof HTMLElement)) return;
  list.querySelector('[data-v39-stand-up]')?.remove();
  if (unit?.knockedDown) {
    const button=document.createElement('button');
    button.type='button';
    button.dataset.v39StandUp='';
    button.textContent=`起き上がり（${V39_STAND_UP_AP_COST} AP）`;
    button.disabled=standUpV39Unit(unit,turnNumber)===unit||isV39UnitWaiting(unit,turnNumber);
    button.addEventListener('click',()=>{
      const state=window.getV39GameState({includeWorlds:false});
      const currentTurn=currentV39TurnNumber(state);
      const players=state.players.map(player=>player.id!==state.activePlayerId?player:{
        ...player,factionState:{...player.factionState,units:player.factionState.units.map(member=>
          member.id===unit.id&&!isV39UnitWaiting(member,currentTurn)?standUpV39Unit(member,currentTurn):member)}
      });
      window.setV39GameState({players},{reason:'combat-stand-up'});
      scheduleActionPanel();
    });
    list.prepend(button);
  }

  const rows = resolveV39CombatCommands(unit);
  const rowByName = new Map(rows.map(row => [text(row?.名前), row]).filter(([name]) => !!name));
  const actionButtons = [...list.querySelectorAll("[data-v39-attack-name]")];
  const visibleActionNames = actionButtons
    .map(button => text(button?.dataset?.v39AttackName))
    .filter(name => rowByName.has(name));

  if (!rowByName.has(selectedSkillName)) {
    selectedSkillName = visibleActionNames[0] || text(rows[0]?.名前);
  }

  for (const button of actionButtons) {
    const name = text(button?.dataset?.v39AttackName);
    const row = rowByName.get(name) || null;
    const timing = unitRuntimeState(faction, unit, row, turnNumber);
    const cast = resolveV39CastSelection(timing.pending,name,turnNumber);
    const disabled = !row
      || !hasV39SkillWeapon(unit,row) || !!getV39SkillCounterBlock(unit,row)
      || (requiresV39Grapple(row)&&!canV39UseGrappleAttack(unit,row,panelState,activeRuntime()?.data))
      || (isV39SlimeSplit(row)&&!splitCountLimit(unit,row))
      || !!resolveV39CombatPayment(unit,row,panelState).block
      || (castAttackLocked&&!isV39SupportSkill(row,unit))
      || isV39Frenzied(unit,turnNumber) || !!getV39ActionBlock(unit,turnNumber,'skill',row)
      || isV39UnitWaiting(unit, turnNumber)
      || text(unit?.state) === "死亡"
      || number(unit?.hp, unit?.currentHp) <= 0
      || !!attackTimingBlock(unit,row,timing,cast);
    const selected = !!row && attackSession?.skillName === name && attackSession?.unitId === text(unit?.id);
    // 使用できない技も説明の開閉は受け付ける。
    const reason=button.querySelector(".technique-block-reason");
    if(reason)reason.textContent=disabled?skillBlockLabel(row,timing.cooldownRemainingTurns,unit,
      row?resolveAttackApCost(row,unit):0,cast.releaseCast):"";
    button.classList.toggle("active", selected);
    button.classList.toggle("unavailable", disabled);
    button.setAttribute("aria-pressed", String(selected));
    button.setAttribute("aria-disabled", String(disabled));
    if(timing.cooldownRemainingTurns>0)button.title=parseV39TurnCount(row?.CT)<=1?"このターンは使用済みです":`CT中：残り${timing.cooldownRemainingTurns}ターン`;
    else button.removeAttribute("title");
  }

}

// 足元に置かれた幻影も選べるようにし、ほかの自マスは従来どおり対象外にする。
function filterOwnTiles(tiles,data,actor,row,state){
  if(canTargetOwnTile(row,actor,data))return;
  const images=data.hallucinationZones?.length&&!isAreaAttack(row,actor,state,data)
    ?combatRayUnits(state).map(u=>perceivedTarget(data,actor,u,currentV39TurnNumber(state)))
      .filter(u=>u.illusionId&&u.id!==charmSource(actor)):[];
  for(const tile of getV39UnitFootprint(actor,data,state)){
    if(!images.some(u=>v39UnitOccupiesTile(u,tile,data,state)))tiles.delete(coordKey(tile.x,tile.y));
  }
}

function canTargetOwnTile(skillRow, unit, data) {
  if(data.gachaAltitude&&isV39GachaForestTransform(skillRow))return true;
  return isV39SelfTargetSkill(skillRow) || isV39SupportSkill(skillRow, terrainAdjusted(unit)) || (data.defenseStructures || [])
    .some(wall => wall.kind === "壁" && wall.hp > 0 && v39DefenseCovers(wall,unit));
}

function activatePreparation(state,player,unit,name){
  const faction=player.factionState,turn=currentV39TurnNumber(state);
  const row=resolveV39CombatCommands(unit).find(skill=>skill.行動==="Q"&&skill.名前===name);
  if(!row||!canPreviewAttack(faction,unit,row,state))return false;
  const ap=currentAp(unit)-row.AP消費;
  const {hpCost}=resolveV39CombatPayment(unit,row,state);
  const hp=number(unit.hp,unit.currentHp)-hpCost;
  const next={...payBloodCost(unit,row,turn),hp,currentHp:hp,ap,currentAp:ap,actionPoint:ap,lastActionTurn:turn,
    attackPreparations:[...(unit.attackPreparations??[]),row.preparation]};
  const runtime=faction.combatRuntime??{};
  const cooldownsByUnitId={...runtime.cooldownsByUnitId,[unit.id]:{
    ...runtime.cooldownsByUnitId?.[unit.id],[name]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(row))}};
  const players=state.players.map(owner=>owner.id!==player.id?owner:{...owner,factionState:{
    ...faction,combatRuntime:{...runtime,cooldownsByUnitId},units:faction.units.map(member=>member.id===unit.id?next:member)
  }});
  window.setV39GameState({players},{reason:"combat-preparation"});
  showToast(`${unit.name}：${name} / 攻撃準備 AP-${row.AP消費}`);
  if(attackSession)cancelAttack("preparation-complete");
  return true;
}

function updateGeneratedWeapon(state, player, unit, weapon, ap = currentAp(unit), row = null) {
  const turn = currentV39TurnNumber(state);
  const faction = player.factionState;
  const runtime = row?replaceV39CastOnAction(faction.combatRuntime,unit.id):faction.combatRuntime??{};
  const updates = row ? {lastActionTurn:turn,lastUsedAttack:row.名前} : {};
  const next = {
    ...(row ? spendSupportSkillCounters(unit,unit,row,turn) : unit),...updates,
    generatedWeapon:row && weapon?.type && /^\d+t$/.test(row.効果時間)
      ? {...weapon,expiresAtTurn:resolveV39DeadlineTurn(turn,parseV39TurnCount(row.効果時間,0))} : weapon,
    ap,currentAp:ap,actionPoint:ap
  };
  const cooldown = row && cooldownDurationTurns(row);
  const combatRuntime = cooldown > 0 ? {...runtime,cooldownsByUnitId:{...runtime.cooldownsByUnitId,
    [unit.id]:{...runtime.cooldownsByUnitId?.[unit.id],[row.名前]:resolveV39DeadlineTurn(turn,cooldown)}}} : runtime;
  const players = state.players.map(owner=>owner.id === player.id ? {...owner,factionState:{
    ...faction,combatRuntime,units:faction.units.map(member=>member.id===unit.id?next:member)
  }} : owner);
  window.setV39GameState({players},{reason:row?"weapon-generation":"generated-weapon-change"});
}

function generateWeapon(state, player, unit, row, slot) {
  const turn = currentV39TurnNumber(state);
  const timing = unitRuntimeState(player.factionState,unit,row,turn);
  const paid=isV39PaidCastRelease(timing.pending,unit.id,row.名前,turn);
  const apCost=paid?0:resolveAttackApCost(row,unit);
  if ((timing.pending&&!paid) || timing.cooldownRemainingTurns>0 || isV39UnitWaiting(unit,turn) || currentAp(unit)<apCost ||
    getV39ActionBlock(unit,turn,"skill",row) || number(unit.hp,unit.currentHp)<=0 ||
    !isV39UnitInWorld(unit,state.activeWorldId)) return false;
  const weapon = createV39GeneratedWeapon(row,terrainAdjusted(unit),slot);
  if (!weapon) return false;
  updateGeneratedWeapon(state,player,unit,weapon,currentAp(unit)-apCost,row);
  return true;
}

function buildTestClonePreview(unit){
  return buildV39UnitEntity({name:`${unit.name}の分身`,race:unit.race,className:unit.className,
    level:unit.level,raceOnly:unit.raceOnly,unitType:'召喚ユニット',isNamed:false});
}

function bodyPlacementTiles(state,map,unit,preview,reserved=new Set()){
  const blocked=collectV39MovementOccupancy(state,[],map).stopBlocked;
  return resolveV39SummonPlacements(state,map,unit,preview).filter(anchor=>{
    const footprint=v39FootprintForSiz(anchor,preview.status?.SIZ,map,preview);
    return isV39FootprintOnMap(footprint,map)&&footprint.every(point=>
      !blocked.has(coordKey(point.x,point.y))&&!reserved.has(coordKey(point.x,point.y))&&canUnitEnterV39Tile(map,point.x,point.y,preview));
  });
}

function splitPlacements(state,map,unit,plan,chosen){
  const reserved=new Set();
  for(let i=0;i<plan.parts.length;i++){
    const preview={...unit,status:{...unit.status,SIZ:plan.parts[i].siz}};
    const tiles=bodyPlacementTiles(state,map,unit,preview,reserved);
    if(!chosen[i])return new Map(tiles.map(tile=>[coordKey(tile.x,tile.y),tile]));
    const tile=tiles.find(p=>p.x===chosen[i].x&&p.y===chosen[i].y);
    if(!tile)return null;
    for(const p of v39FootprintForSiz(tile,preview.status.SIZ,map,preview))reserved.add(coordKey(p.x,p.y));
  }
  return new Map();
}

function chooseSplitTile(state,map,unit,session){
  const plan=planV39SlimeSplit(unit,session.skillRow,session.shares);
  const tiles=plan&&splitPlacements(state,map,unit,plan,session.chosen);
  if(!tiles?.size){
    cancelAttack('split-no-space');
    showToast('分裂体を配置できる隣接マスがありません');
    return false;
  }
  attackSession={...session,rangeTiles:tiles};
  rangeGraphics=drawTiles(tiles,0xf3d84a,0.20,RANGE_DEPTH,rangeGraphics);
  setBanner('分裂体の配置先を選択（'+(session.chosen.length+1)+' / '+session.shares.length+'）');
  return true;
}

function commitSplit(state,player,unit,map,session){
  const {skillRow:row,shares,chosen=[]}=session;
  const faction=player.factionState;
  const plan=planV39SlimeSplit(unit,row,shares);
  const reserve=window.splitReserveWorld;
  if(!plan||player.id!==state.activePlayerId||state.timeline.phase!=='player'||
    !resolveAttackRows(unit).some(skill=>skill.名前===row.名前&&skill.効果===row.効果)||
    !canPreviewAttack(faction,unit,row,state,session)||(!reserve&&(chosen.length!==shares.length||
      !splitPlacements(state,map,unit,plan,chosen))))return false;
  const apCost=session.releaseCast?0:resolveAttackApCost(row,unit);
  const next=buildSplitFaction(state,player,unit,plan,chosen,row,apCost,session.releaseCast);
  window.setV39GameState({players:state.players.map(owner=>owner===player?{...owner,factionState:next}:owner)},{reason:'slime-split'});
  reportSlimeAction(unit,row,apCost,unit.name+'：'+row.名前+' × '+shares.length+' / AP-'+apCost);
  return true;
}

function reportSlimeAction(unit,row,apCost,summary){
  window.dispatchEvent(new CustomEvent('v39:combat-log',{detail:{summary,attackerId:unit.id,skillName:row.名前,apCost,entries:[]}}));
  showToast(summary);
}

function buildSplitFaction(state,player,unit,plan,chosen,row,apCost,releaseCast=false){
  const usedSkill=apCost>0||releaseCast;
  const faction=player.factionState,turn=currentV39TurnNumber(state),reserve=window.splitReserveWorld;
  let serial=number(faction.summonSerial);
  const ids=plan.parts.map(()=>{
    let id;
    do{id='split-'+player.id+'-'+(++serial);}while(faction.units.some(member=>member.id===id));
    return id;
  });
  const {parent,children}=createV39SplitBodies(unit,plan,ids,turn);
  const ap=currentAp(unit)-apCost;
  const units=faction.units.map(member=>member.id===unit.id?
    {...parent,ap,currentAp:ap,actionPoint:ap,lastCombatTurn:turn,
      ...(usedSkill?{lastActionTurn:turn,lastUsedAttack:row.名前}:{})}:member);
  for(const [i,child] of children.entries()){
    const {x,y}=reserve?{x:-1,y:0}:chosen[i];
    units.push({...applyV39DerivedCharacterData(child),x,y,position:[x,y],worldId:reserve||state.activeWorldId||'surface',lastCombatTurn:turn});
  }
  const squads=(faction.squads||[]).map(squad=>squad.id==='solo'?{...squad,unitIds:[...squad.unitIds,...ids]}:squad);
  const runtime=usedSkill?replaceV39CastOnAction(faction.combatRuntime,unit.id):faction.combatRuntime??{};
  const cooldownsByUnitId={...runtime.cooldownsByUnitId};
  for(const id of [unit.id,...ids])cooldownsByUnitId[id]={...runtime.cooldownsByUnitId?.[unit.id],
    ...(usedSkill?{[row.名前]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(row))}:{})};
  const combatRuntime={...runtime,cooldownsByUnitId};
  return {...faction,units,squads,combatRuntime,summonSerial:serial};
}

function applyForcedSlimeSplits(state,map,entries){
  const cutting=new Map();
  for(const entry of entries){
    if(entry.friendly||entry.forcedMovementCollision||entry.detail?.damageType!=='切断')continue;
    const loss=Number(entry.beforeHp)-Number(entry.afterHp);
    if(loss>0)cutting.set(entry.targetId,(cutting.get(entry.targetId)||0)+loss);
  }
  for(const [id,damage] of cutting){
    const player=state.players.find(owner=>owner.factionState.units.some(unit=>unit.id===id));
    const unit=player?.factionState.units.find(member=>member.id===id);
    if(!unit||unit.state==='死亡'||damage<unit.maxHp*V39_FORCED_SPLIT_DAMAGE_RATE)continue;
    const adjusted=resolveV39CurrentUnitAbilities(unit,{state,mapData:map});
    const passive=[...getV39PassiveRows(adjusted),...getV39UnitTestSkillRows(unit)]
      .find(row=>row.行動==='P'&&row.効果===V39_FORCED_SPLIT_EFFECT);
    if(!passive)continue;
    const plan=planV39SlimeSplit(unit,{効果:'分裂'},[Math.floor(number(unit.hp,unit.currentHp)/2)]);
    if(!plan)continue;
    const preview={...unit,status:{...unit.status,SIZ:plan.parts[0].siz}};
    const tile=window.splitReserveWorld?null:bodyPlacementTiles(state,map,unit,preview)[0];
    if(!tile&&!window.splitReserveWorld)continue;
    const next=buildSplitFaction(state,player,unit,plan,tile?[tile]:[],passive,0);
    state={...state,players:state.players.map(owner=>owner===player?{...owner,factionState:next}:owner)};
    queueMicrotask(()=>reportSlimeAction(unit,passive,0,unit.name+'は切断を受けて分裂した'));
  }
  return state;
}

function fusionTargets(state,map,unit,row){
  const faction=state.players.find(owner=>owner.factionState.units.some(member=>member.id===unit.id))?.factionState;
  return (faction?.units??[]).filter(target=>canV39Reabsorb(unit,target)&&
    (window.splitReserveWorld?target.worldId===window.splitReserveWorld:
      target.worldId===unit.worldId&&getV39UnitFootprintDistance(unit,target,map,state)<=slimeFusionRange(row)));
}

function commitSlimeFusion(state,player,unit,map,target,session){
  const row=session.skillRow,faction=player.factionState;
  if(!canPreviewAttack(faction,unit,row,state,session))return false;
  const candidate=fusionTargets(state,map,unit,row).find(member=>window.splitReserveWorld?
    member.id===session.targetUnitId:v39UnitOccupiesTile(member,target,map,state));
  if(!candidate)return false;
  const merged=reabsorbV39SplitBody(unit,candidate);
  const footprint=getV39UnitFootprint(merged,map,state);
  const occupied=collectV39MovementOccupancy(state,[unit.id,candidate.id],map).stopBlocked;
  if(!isV39FootprintOnMap(footprint,map)||footprint.some(point=>occupied.has(coordKey(point.x,point.y))||
    !canUnitEnterV39Tile(map,point.x,point.y,merged)))return false;
  const turn=currentV39TurnNumber(state),apCost=session.releaseCast?0:resolveAttackApCost(row,unit),ap=currentAp(unit)-apCost;
  const survivor=applyV39DerivedCharacterData({...merged,ap,currentAp:ap,actionPoint:ap,
    lastActionTurn:turn,lastCombatTurn:turn,lastUsedAttack:row.名前});
  const runtime=replaceV39CastOnAction(replaceV39CastOnAction(faction.combatRuntime,unit.id),candidate.id);
  const cooldownsByUnitId={...runtime.cooldownsByUnitId,[unit.id]:{...runtime.cooldownsByUnitId?.[unit.id],
    [row.名前]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(row))}};
  delete cooldownsByUnitId[candidate.id];
  const next={...faction,combatRuntime:{...runtime,cooldownsByUnitId},
    units:faction.units.filter(member=>member!==candidate).map(member=>member.id===unit.id?survivor:member),
    squads:(faction.squads??[]).map(squad=>({...squad,unitIds:squad.unitIds.filter(id=>id!==candidate.id)}))};
  window.setV39GameState({players:state.players.map(owner=>owner===player?{...owner,factionState:next}:owner)},{reason:'slime-fusion'});
  reportSlimeAction(unit,row,apCost,unit.name+'：'+row.名前+' / '+candidate.name+' / AP-'+apCost);
  return true;
}

function generateTestClone(state,player,unit,row,map,target,apPaid){
  if(unit.testOnly!==true||unit.summon?.kind==='clone-test'
    ||player.id!==state.activePlayerId||state.timeline.phase!=='player')return false;
  const effect=text(row.効果).match(/^(生体|霊体|影体|精霊体|人造|合成|本体)_分身(?:_HP消費_([1-9]\d*))?$/u);
  if(!effect)return false;
  const hpCost=Number(effect[2]??0),hp=hpCost||Number(row.分身HP);
  if(!Number.isSafeInteger(hp)||hp<=0)return false;
  const turn=currentV39TurnNumber(state),ap=currentAp(unit)-(apPaid?0:resolveAttackApCost(row,unit));
  const remainingHp=number(unit.hp,unit.currentHp)-hpCost;
  if(remainingHp<=0||ap<0||isV39UnitWaiting(unit,turn)){
    showToast(remainingHp<=0?'分身に使うHPが不足しています':ap<0?'APが不足しています':'このターンは待機済みです');
    return false;
  }
  const faction=player.factionState;
  let serial=number(faction.summonSerial)+1;
  while(faction.units.some(member=>member.id===`test-clone-${unit.id}-${serial}`))serial++;
  const id=`test-clone-${unit.id}-${serial}`;
  const preview=buildTestClonePreview(unit);
  const tile=bodyPlacementTiles(state,map,unit,preview).find(point=>point.x===target.x&&point.y===target.y);
  if(!tile){showToast('このマスには分身を配置できません');return false;}
  const baseBodyType=resolveV39BodyType(effect[1])??terrainAdjusted(unit).bodyType;
  const clone={...preview,id,testOnly:true,baseBodyType,status:{...preview.status,HP:hp},hp,currentHp:hp,maxHp:hp,
    x:tile.x,y:tile.y,position:[tile.x,tile.y],worldId:state.activeWorldId||'surface',
    summon:{kind:'clone-test',casterId:unit.id,casterName:unit.name,skillName:row.名前,createdTurn:turn,generatedHp:hp}};
  const runtime=replaceV39CastOnAction(faction.combatRuntime,unit.id);
  const combatRuntime={...runtime,cooldownsByUnitId:{...runtime.cooldownsByUnitId,
    [unit.id]:{...runtime.cooldownsByUnitId?.[unit.id],[row.名前]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(row))}}};
  const units=faction.units.map(member=>member.id===unit.id?
    {...member,hp:remainingHp,currentHp:remainingHp,ap,currentAp:ap,actionPoint:ap,lastActionTurn:turn,lastUsedAttack:row.名前}:member);
  const squads=(faction.squads||[]).map(squad=>squad.id==='solo'?{...squad,unitIds:[...squad.unitIds,id]}:squad);
  const players=state.players.map(owner=>owner.id===player.id?{...owner,factionState:{...faction,
    units:[...units,clone],squads,combatRuntime,summonSerial:serial}}:owner);
  window.setV39GameState({players},{reason:'test-clone-created'});
  showToast(`影分身を作成しました（HP ${hp}）`);
  return true;
}

function openGeneratedWeaponSlots(unit, skillName = "") {
  if (document.getElementById("v39-generated-weapon-picker")) return false;
  const dialog=document.createElement("dialog");
  dialog.id="v39-generated-weapon-picker";
  dialog.style.cssText="width:min(24rem,calc(100% - 24px));padding:12px;border:1px solid #55737c;border-radius:8px;background:#101e25;color:#edf5f4";
  dialog.setAttribute("aria-label",skillName || "生成した武器の持ち替え");
  const heading=document.createElement("h3");
  heading.textContent="生成した武器を持つ枠";
  dialog.append(heading);
  for (const slot of V39_GENERATED_WEAPON_SLOTS) {
    const button=document.createElement("button");
    const held=unit.equipment?.find(item=>item.slot===slot);
    button.type="button";
    button.style.cssText="display:block;width:100%;margin:5px 0;min-height:34px";
    button.textContent=slot ? (held ? `${slot}（${held.name}を一時保管）` : slot) : "装備しない（追撃用）";
    button.disabled=!canV39PlaceGeneratedWeapon(unit,slot);
    button.addEventListener("click",()=>{
      const state=window.getV39GameState({includeWorlds:false});
      const player=state.players.find(owner=>owner.id===state.activePlayerId);
      const current=player?.factionState?.units.find(member=>member.id===unit.id);
      if (!current || state.timeline.phase!=="player" || window.isV39MapInputLocked?.() ||
        window.isV39TerritoryPlanning?.() || !isV39UnitInWorld(current,state.activeWorldId)) return;
      if (skillName) {
        const row=resolveAttackRows(current).find(action=>action.名前===skillName&&isV39WeaponGeneration(action));
        if (!row || !generateWeapon(state,player,current,row,slot)) {
          showToast("武器を生成できません。APと発動条件を確認してください");
          return;
        }
      } else {
        const currentWeapon=getV39GeneratedWeapon(current);
        if (!currentWeapon || !canV39PlaceGeneratedWeapon(current,slot)) return;
        updateGeneratedWeapon(state,player,current,{...currentWeapon,slot});
      }
      dialog.close();
      renderActionPanel();
    });
    dialog.append(button);
  }
  const cancel=document.createElement("button");
  cancel.type="button";cancel.textContent="戻る";
  cancel.addEventListener("click",()=>dialog.close());
  dialog.append(cancel);
  dialog.addEventListener("keydown",event=>{if(event.key==="Escape")event.stopPropagation();});
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
  return true;
}

function fieldMovementTargets(state,map,unit,row,charging){
  const tiles=new Map();
  const allies=state.players.find(p=>p.factionState.units.some(u=>u.id===unit.id))?.factionState.units??[];
  for(const enemy of combatRayUnits(state)){
    if(allies.includes(enemy)||number(enemy.hp,enemy.currentHp)<=0)continue;
    if(window.isV39TileInCurrentVision?.(enemy.x,enemy.y)===false||window.isV39EntityDetected?.(enemy)===false)continue;
    for(const tile of attackTargetFootprint(map,unit,enemy,row,state)){
      const key=coordKey(tile.x,tile.y);
      if(tiles.has(key))continue;
      const move=charging?planV39FieldCharge(state,map,unit,row,tile):{unit,state};
      if(!move)continue;
      const hit=attackPointInRange(map,move.unit,tile,row,move.state,resolveAttackRange(row,move.unit,map,move.state));
      if(hit)tiles.set(key,hit);
    }
  }
  return tiles;
}

function chargedSkill(move,map,row){
  const charge=planV39ChargePower(move.unit,row,move.path.length-1,move.state,map);
  return {...row,gachaChargePowerMultiplier:charge.powerMultiplier,chargeEvasionPercent:charge.evasionPercent};
}

function movementPreview(state,map,unit,row,target){
  const charging=!!resolveV39ChargeSpec(row);
  const attackAp=attackSession.releaseCast?0:resolveAttackApCost(row,unit);
  const move=charging?planV39FieldCharge(state,map,unit,row,target):planV39Retreat(state,map,unit,row,target,attackAp);
  if(charging&&!move)return null;
  const actor=charging?move.unit:unit,snapshot=charging?move.state:state;
  const action=charging?chargedSkill(move,map,row):row;
  const power=resolveAttackPower(action,resolveV39CurrentUnitAbilities(actor,{state:snapshot,mapData:map}));
  const path=move?.path??[unit];
  const label=(charging?'突撃':'後退')+(path.length-1)+'マス / 移動AP '+(move?.cost??0)+'＋攻撃AP '+(charging&&!attackSession.releaseCast?resolveAttackApCost(row,actor):attackAp)+' / 威力 '+power;
  return {actor,snapshot,path,label};
}

function startAttack(choice=null) {
  if(window.isV39TerritoryPlanning?.()){window.showV39TurnBanner?.('計画を確定して戦闘・探索へ進んでください');return false;}
  if(window.isV39MapInputLocked?.())return false;
  const ctx = activeRuntime();
  const faction = activeFaction();
  const unit = selectedUnit(faction);
  let skillRow = choice?.wishSource?wishChoices(unit).find(r=>r.名前===choice.名前):selectedAttackRow(unit);
  if (attackSession) {
    cancelAttack();
    return false;
  }
  window.cancelV39SelectedUnitMove?.("attack-command-started");
  if (!ctx || !unit || !skillRow) {
    showToast("攻撃するキャラクターと技を選択してください");
    return false;
  }
  const state=window.getV39GameState({includeWorlds:false});
  if(state.timeline.phase!=="player")return false;
  if(!isV39UnitInWorld(unit,state.activeWorldId)){
    showToast("このキャラクターは別のマップにいます");return false;
  }
  const turn=currentV39TurnNumber(state);
  if(skillRow.効果==='限られた願い'){
    import('../ui/v39-magic-list-dialog.js').then(({openV39MagicListDialog})=>{
      openV39MagicListDialog(document.body,unit,{rows:wishChoices(unit),state,mapData:ctx.data,wish:true,
        canUse:row=>canPreviewAttack(faction,unit,row,state),
        select:row=>{if(selectedUnit(activeFaction())?.id===unit.id)startAttack(row);}
      });
    });
    return true;
  }
  const counterBlock=getV39SkillCounterBlock(unit,skillRow);
  const grappleTargetId=requiresV39Grapple(skillRow)?v39GrappleTarget(unit,state,ctx.data)?.id:undefined;
  if(requiresV39Grapple(skillRow)&&!grappleTargetId){
    showToast("自分が組み付いている相手にのみ使用できます");return false;
  }
  if(isV39Frenzied(unit,turn)){showToast("狂乱中は自動で攻撃します");return false;}
  if(counterBlock){showToast(counterBlock);return false;}
  if (isV39UnitWaiting(unit,turn)) {
    showToast("このターンは待機済みです");
    return false;
  }
  if(isAttackBlockedByCast(state,unit,skillRow)){
    showToast(V39_CAST_ATTACK_LOCK);
    return false;
  }
  const timing=unitRuntimeState(faction,unit,skillRow,turn);
  const cast=resolveV39CastSelection(timing.pending,text(skillRow.名前),turn);
  const {releaseCast}=cast;
  if(releaseCast)skillRow=timing.pending.skillRow;
  const timingBlock=attackTimingBlock(unit,skillRow,timing,cast);
  if (timingBlock) {
    showToast(timingBlock);
    return false;
  }
  if(isV39CorpseTargetSkill(skillRow)&&!targetableTiles(ctx.data,unit,skillRow,state).size){showToast('射程内に死体がありません');return false;}
  const totalAp=resolveAttackApCost(skillRow,unit);
  if(!releaseCast&&(totalAp>v39OpeningAp(unit,totalAp)||!isV39WeaponGeneration(skillRow)&&isV39CastingMagic(skillRow)&&castDurationTurns(skillRow)>0)){
    return queueCombatCast({unitId:text(unit.id),skillName:text(skillRow.名前),skillRow},unit,state.players.find(p=>p.id===state.activePlayerId),state);
  }
  if (isV39WeaponGeneration(skillRow)) return openGeneratedWeaponSlots(unit,skillRow.名前);
  if(isV39SlimeSplit(skillRow)){
    if(!splitCountLimit(unit,skillRow)){showToast('分裂に必要なHPまたはSIZが不足しています');return false;}
    const places=bodyPlacementTiles(state,ctx.data,unit,{...unit,status:{...unit.status,SIZ:V39_SIZ_STATUS_BALANCE.minimumSiz}}).length;
    if(!places){showToast('分裂体を置ける隣接マスがありません');return false;}
    return openV39SplitDialog(unit,skillRow,{places,confirm(shares){
      const latest=window.getV39GameState({includeWorlds:false});
      const current=selectedUnit();
      if(current?.id!==unit.id||latest.activePlayerId!==state.activePlayerId||
        latest.timeline.turnNumber!==state.timeline.turnNumber||latest.activeWorldId!==state.activeWorldId)return;
      chooseSplitTile(latest,ctx.data,current,{playerId:state.activePlayerId,worldId:state.activeWorldId,
        turnNumber:state.timeline.turnNumber,unitId:unit.id,skillName:skillRow.名前,skillRow,releaseCast,range:1,shares,chosen:[]});
      renderActionPanel();
    }});
  }
  const testClone=skillRow.検証分身===true;
  const fusion=isV39SlimeFusion(skillRow);
  const range = fusion?slimeFusionRange(skillRow):testClone?1:resolveAttackRange(skillRow,unit,ctx.data,state);
  const charging=!requiresV39Grapple(skillRow)&&!!resolveV39ChargeSpec(skillRow);
  const movementAttack=charging||!requiresV39Grapple(skillRow)&&!!resolveV39RetreatPercent(skillRow);
  const rangeTiles = movementAttack?fieldMovementTargets(state,ctx.data,unit,skillRow,charging):testClone
    ?new Map(bodyPlacementTiles(state,ctx.data,unit,buildTestClonePreview(unit)).map(tile=>[coordKey(tile.x,tile.y),tile]))
    :fusion||skillRow.効果==='呪詛炸裂'||isV39CorpseTargetSkill(skillRow)?targetableTiles(ctx.data,unit,skillRow,state):attackRangeTiles(ctx.data,unit,skillRow,state);

  if(movementAttack&&!rangeTiles.size){showToast(charging?v39ChargeUnavailableMessage(skillRow):'攻撃可能な対象がいません。経路・射程・APを確認してください');return false;}
  if(fusion&&!rangeTiles.size){showToast('範囲内に融合できる分裂体がいません');return false;}
  if(testClone&&!rangeTiles.size){showToast('分身を置ける隣のマスがありません');return false;}
  filterOwnTiles(rangeTiles,ctx.data,unit,skillRow,state);
  const support=isV39SupportSkill(skillRow,unit)||!!resolveV39TileTransformEffect(skillRow,TERRAIN_DATA_ROWS);
  for (const tile of rangeTiles.values()) tile.rangeScale=support ? 1 : resolveAttackRangeScale(skillRow,unit,tile.distance,ctx.data,state);
  attackSession = { playerId:state.activePlayerId,worldId:state.activeWorldId,turnNumber:state.timeline.turnNumber,
    unitId:text(unit.id), skillName:text(skillRow.名前), skillRow, range, rangeTiles,releaseCast,movementAttack,
    targetUnitId:grappleTargetId };
  if(!fusion&&isV39SelfTargetSkill(skillRow)){
    const ownTile=rangeTiles.get(coordKey(unit.x,unit.y));
    if(ownTile)ownTile.rangeScale=1;
    else rangeTiles.set(coordKey(unit.x,unit.y),{x:unit.x,y:unit.y,distance:0,rangeScale:1});
    rangeGraphics=drawTiles(rangeTiles,0xf3d84a,0.20,RANGE_DEPTH,rangeGraphics);
    setBanner(`${text(skillRow.名前)}：上のマップで自分を選択して発動`);
    return true;
  }
  rangeGraphics = drawTiles(rangeTiles, 0xf3d84a, 0.20, RANGE_DEPTH, rangeGraphics);
  if(testClone){setBanner('黄色のマスから分身の配置先を選択');return true;}
  if(fusion){setBanner('黄色のマスから融合する分裂体を選択');return true;}
  if(isV39LineWall(skillRow)){setBanner(skillRow.名前+" / 始点を選択");return true;}
  setBanner(`${text(skillRow.名前)}：${isAreaAttack(skillRow,unit)?"方向・地点を選択し、再タップで発動":"黄色が射程、対象位置を選択"}`);
  if ((resolveV39DefenseKind(skillRow) || isV39SustainedTornado(skillRow)) && ["辺", "三角形"].includes(skillRow.範囲)) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.v39DefenseFacing = "true";
    const directions = ["左上","右上","右","右下","左下","左"];
    const movingTornado=isV39SustainedTornado(skillRow)&&String(skillRow.効果).includes('毎ターン移動_1');
    button.textContent = movingTornado?`範囲・移動方向：${directions[0]}`:`回転：${directions[0]}`;
    button.onclick = event => {
      event.stopPropagation();
      if (!attackSession) return;
      attackSession.defenseFacing = ((attackSession.defenseFacing || 0) + 1) % 6;
      attackSession.confirmedTarget = null;
      button.textContent = movingTornado?`範囲・移動方向：${directions[attackSession.defenseFacing]}`:`回転：${directions[attackSession.defenseFacing]}`;
      if (attackSession.previewTarget) previewAttackArea(attackSession.previewTarget);
    };
    document.getElementById("modeBanner")?.append(button);
    previewAttackArea({x:unit.x,y:unit.y});
  }
  return true;
}

function logDamage(attacker, target, skillRow, damage) {
  console.info("[ダメージ計算]", {
    攻撃者:text(attacker?.name), 対象:text(target?.name), 技名:text(skillRow?.名前), 攻撃手段:text(skillRow?.攻撃手段),
    計算威力:damage.detail.power, 判定参照ステータス:text(skillRow?.判定, "-"),
    防御参照ステータス:damage.detail.defenseKey, 防御値:damage.detail.defense,
    命中参照ステータス:damage.detail.accuracyKey, 命中値:damage.detail.accuracy,
    回避値:damage.detail.evasion, 命中率:`${Math.round(damage.detail.hitRate * 1000) / 10}%`, Miss数:damage.missCount,
    耐性軽減割合:`${Math.round(damage.detail.resistanceRate * 1000) / 10}%`, Lv軽減値:damage.detail.levelReduction,
    共通ダメージ倍率:damage.detail.damageMultiplier,
    攻撃側地形補正:{ 地形:damage.detail.attackerTerrain, 補正:damage.detail.attackerTerrainModifiers },
    防御側地形補正:{ 地形:damage.detail.targetTerrain, 補正:damage.detail.targetTerrainModifiers },
    ガード吸収前:damage.hitsBeforeGuard, ガード吸収値:damage.guardAbsorbed, ガード残量:damage.guardRemaining,
    盾吸収値:damage.shieldAbsorbed, 盾残量:damage.shieldRemaining,
    障壁軽減威力:damage.barrierAbsorbed, 障壁残量:damage.barrierRemaining,
    結界軽減威力:damage.fieldBarrierAbsorbed,
    適用パッシブ:damage.detail.appliedPassiveSkillNames,
    攻撃回数:damage.detail.attackCount, ヒットダメージ配列:damage.hits, 合計ダメージ:damage.total, スキルデータ:skillRow,
    ...(damage.boardingPilotDamage?{搭乗者:text(target?.boardingPilot?.name),搭乗者ダメージ:damage.boardingPilotDamage.total}:{})
  });
}

function clearPendingAction(playerId, unitId, reason = "pending-cancelled") {
  const state = window.getV39GameState?.({ includeWorlds:false });
  const player = state?.players?.find((row) => row.id === playerId);
  if (!state || !player) return;
  const runtime = player.factionState.combatRuntime || {};
  const pendingActionsByUnitId = { ...(runtime.pendingActionsByUnitId || {}) };
  if (!pendingActionsByUnitId[unitId]) return;
  delete pendingActionsByUnitId[unitId];
  const players = state.players.map((row) => row.id === playerId ? {
    ...row,
    factionState:{ ...row.factionState, combatRuntime:{ ...runtime, pendingActionsByUnitId } }
  } : row);
  window.setV39GameState({ players }, { reason });
  window.dispatchEvent(new CustomEvent("v39:cast-ended", { detail:{ playerId, unitId, reason } }));
}

function executeAttack(target) {
  if(window.isV39MapInputLocked?.())return false;
  if (!attackSession) return false;
  const session = attackSession;
  const state = window.getV39GameState?.({ includeWorlds:false });
  const player = state?.players?.find((row) => row.id === state.activePlayerId);
  const attacker = player?.factionState?.units?.find((unit) => text(unit?.id) === session.unitId);
  if (!state || !player || !attacker) return false;
  if(!canV39UseGrappleAttack(attacker,session.skillRow,state,activeRuntime()?.data,session.targetUnitId)){
    cancelAttack('grapple-ended');
    showToast('組み付きが解除されました');
    return false;
  }
  if (isV39UnitWaiting(attacker, currentV39TurnNumber())) {
    showToast("このターンは待機済みです");
    cancelAttack("unit-waiting");
    return false;
  }
  if (!session.rangeTiles.has(coordKey(target.x, target.y))) {
    showToast("射程外です");
    return false;
  }
  if(isV39LineWall(session.skillRow)){
    const start=session.segmentStart;
    if(!start||start.x===target.x&&start.y===target.y){
      session.segmentStart=start?null:{x:target.x,y:target.y};
      session.confirmedTarget=null;
      session.confirmation=null;
      previewAttackArea(start?null:target);
      setBanner(session.skillName+(start?" / 始点を選択":" / 終点を選択し、同じ終点を再タップで設置"));
      return false;
    }
    target={...target,segmentStart:start};
  }
  if(session.movementAttack){
    const key=coordKey(target.x,target.y);
    if(!session.confirmedTarget||coordKey(session.confirmedTarget.x,session.confirmedTarget.y)!==key){
      if(!previewAttackArea(target))return false;
      session.confirmedTarget={x:target.x,y:target.y};
      return false;
    }
  }
  if(isV39SlimeFusion(session.skillRow)){
    const success=performAttack(target,session);
    if(success)cancelAttack('slime-fusion');
    else showToast('融合対象と融合後の空きマスを確認してください');
    return success;
  }
  if(session.shares){
    const next={...session,chosen:[...session.chosen,{x:target.x,y:target.y}]};
    if(next.chosen.length<next.shares.length)return chooseSplitTile(state,activeRuntime().data,attacker,next);
    const created=performAttack(target,next);
    cancelAttack('split-complete');
    if(!created)showToast('分裂条件または配置先を確認してください');
    return created;
  }
  if(session.skillRow.検証分身===true){
    const created=performAttack(target,session);
    if(created)cancelAttack('test-clone-created');
    return created;
  }
  const revivalSpec = resolveV39RevivalSpec(session.skillRow);
  if (revivalSpec) {
    const validation = resolveRevivalTarget(player, target, revivalSpec);
    if (!validation.ok) {
      showToast(validation.reason);
      return false;
    }
  }
  const tileTransformSpec = resolveV39TileTransformEffect(session.skillRow, TERRAIN_DATA_ROWS);
  if (tileTransformSpec) {
    const ctx = activeRuntime();
    const validation = validateV39TileTransformEffect(ctx?.data, target.x, target.y, tileTransformSpec, TERRAIN_DATA_ROWS);
    if (!validation.ok) {
      showToast(validation.reason || "このタイルは変換できません");
      return false;
    }
  }
  const delayTurns = castDurationTurns(session.skillRow);
  if(hasV39SkillEffect(session.skillRow,'魂回収')&&isV39SupportSkill(session.skillRow,attacker)){
    const check=inspectV39SoulCollection(window.getV39GameState(),player.id,target);
    if(!check.ok){showToast(check.reason);return false;}
  }
  const ctx = activeRuntime();
  const area = buildAreaScaleMap(ctx.data, attacker, target, session.skillRow, session.defenseFacing || 0);
  if(isV39LineWall(session.skillRow)&&!area.size){
    showToast("壁を設置できる範囲内で終点を選んでください");
    return false;
  }
  if(hasV39SkillEffect(session.skillRow,'アンデッド化')&&!prepareUndeadConversion(state,ctx,area,player.id)?.spawned.length) {
    showToast('変換できる死体または配置可能な空きマスがありません');
    return false;
  }
  const requiresConfirmation = area.cells || area.size > 1 || isV39PlacedDefense(resolveV39DefenseKind(session.skillRow));
  const confirmation=areaConfirmationKey(area,target);
  if (requiresConfirmation && !session.movementAttack && (!session.confirmedTarget || session.confirmation!==confirmation)) {
    session.confirmation=confirmation;
    session.confirmedTarget = { x:target.x, y:target.y };
    previewAttackArea(target);
    const directionButton = document.querySelector("[data-v39-defense-facing]");
    setBanner(`${session.skillName}：${area.cells?areaConfirmationMessage(area):"色付きの範囲を確認、同じマスをもう一度選択で発動"}`);
    if (directionButton) document.getElementById("modeBanner")?.append(directionButton);
    return false;
  }
  if(session.releaseCast)return performAttack(target,{...session,playerId:player.id},{apPaid:true,clearPending:true});
  if (delayTurns <= 0) return performAttack(target, { ...session, playerId:player.id });
  return queueCombatCast(session,attacker,player,state,target);
}

function queueCombatCast(session,attacker,player,state,target=null){
  if(!canV39UseGrappleAttack(attacker,session.skillRow,state,activeRuntime()?.data,session.targetUnitId))return false;
  if(isAttackBlockedByCast(state,attacker,session.skillRow))return false;
  if(!hasV39SkillWeapon(attacker,session.skillRow) || getV39ActionBlock(attacker,currentV39TurnNumber(state),'skill',session.skillRow))return false;
  const timing=unitRuntimeState(player.factionState,attacker,session.skillRow);
  if(timing.cooldownRemainingTurns>0||timing.pending&&!timing.pending.aimAfterCast||isV39UnitWaiting(attacker,currentV39TurnNumber(state))||number(attacker.hp??attacker.currentHp)<=0)return false;
  const totalAp=resolveAttackApCost(session.skillRow,attacker);
  const apCost=v39OpeningAp(attacker,totalAp);
  const apRemaining=totalAp-apCost;
  if(apRemaining&&resolveV39CombatPayment(attacker,session.skillRow,state).block)return false;
  const delayTurns=Math.max(apRemaining>0?1:0,castDurationTurns(session.skillRow));
  if (currentAp(attacker) < apCost) {
    showToast("APが不足しています");
    cancelAttack("ap-shortage");
    return false;
  }
  const startedTurn = currentV39TurnNumber(state);
  const maintenanceNotice=hasCastAttackLock(session.skillRow)?` / 維持AP-${V39_CAST_MAINTENANCE_AP}/T`:'';
  const source=session.skillRow.__preparationSource??session.skillRow;
  const healingPreparations=Number(source.回復)>0&&(source.Rank||String(source.攻撃手段).includes('魔法'))
    ?(attacker.attackPreparations||[]).filter(q=>q.条件==='回復魔法'):[];
  const pending = {
    playerId:player.id,
    unitId:text(attacker.id),
    skillName:text(session.skillRow?.名前),
    skillRow:healingPreparations.length?{...source,healingPreparations}:source,
    ...(requiresV39Grapple(session.skillRow)?{grappleTargetId:v39GrappleTarget(attacker,state,activeRuntime()?.data)?.id}:{}),
    target:target?{ x:integer(target.x), y:integer(target.y) }:null,
    aimAfterCast:apRemaining>0||isV39CastingMagic(session.skillRow),
    origin:{x:attacker.x,y:attacker.y,worldId:attacker.worldId||'surface'},
    startedTurn,
    defenseFacing:session.defenseFacing || 0,
    resolvesAtTurn:resolveV39DeadlineTurn(startedTurn, delayTurns),
    apCost:totalAp,apPaid:!apRemaining,...(apRemaining?{apRemaining}:{})
  };
  const runtime = player.factionState.combatRuntime || {};
  const pendingActionsByUnitId = { ...(runtime.pendingActionsByUnitId || {}), [text(attacker.id)]:pending };
  const players = state.players.map((row) => row.id !== player.id ? row : {
    ...row,
    factionState:{
      ...row.factionState,
      units:row.factionState.units.map((unit) => {
        if (text(unit.id) !== text(attacker.id)) return unit;
        const ap = Math.max(0, currentAp(unit) - apCost);
        return { ...unit, ap, currentAp:ap, actionPoint:ap, lastActionTurn:currentV39TurnNumber() };
      }),
      combatRuntime:{ ...runtime, pendingActionsByUnitId }
    }
  });
  window.setV39GameState({ players }, { reason:"combat-cast-start" });
  const action=apRemaining?`構え開始 / 残りAP ${apRemaining}`:`詠唱開始 ${delayTurns}ターン`;
  window.dispatchEvent(new CustomEvent("v39:cast-started", { detail:pending }));
  window.dispatchEvent(new CustomEvent("v39:combat-log", {
    detail:{ summary:`${text(attacker.name)}：${pending.skillName} ${action} / AP-${apCost}${maintenanceNotice}`, attackerId:text(attacker.id), skillName:pending.skillName, apCost, target:pending.target, entries:[],castStarted:true,castLabel:action }
  }));
  const weather=activeRuntime()?.data?.gachaWeatherChange?.(pending.skillRow);
  const afterCast=weather?.options?"同じ魔法から天候を選択":weather?.weatherOnly?"同じ魔法を選んで発動":"攻撃位置を指定";
  showToast(`${pending.skillName}：${action}。完了後に${afterCast}`);
  cancelAttack("cast-started");
  renderActionPanel();
  return true;
}

function performRevival(target, session, options, state, player, attacker, revivalSpec, apCost) {
  const validation = resolveRevivalTarget(player, target, revivalSpec);
  if (!validation.ok) {
    showToast(validation.reason);
    if (options.clearPending && !session?.releaseCast) clearPendingAction(player.id, text(attacker.id), "cast-target-invalid");
    return false;
  }
  const result = window.reviveV39Unit?.(player.id, validation.unit.id, {
    hp:revivalSpec.reviveHp,
    levelLoss:revivalSpec.levelLoss,
    x:target.x,
    y:target.y,
    select:false
  });
  if (!result?.ok) {
    showToast(text(result?.reason, "蘇生に失敗しました"));
    if (options.clearPending && !session?.releaseCast) clearPendingAction(player.id, text(attacker.id), "cast-target-invalid");
    return false;
  }
  const latestState = window.getV39GameState?.({ includeWorlds:false });
  const latestPlayer = latestState?.players?.find((row) => row.id === player.id);
  if (!latestState || !latestPlayer) return false;
  const runtime = latestPlayer.factionState.combatRuntime || {};
  const pendingActionsByUnitId = { ...(runtime.pendingActionsByUnitId || {}) };
  if (options.clearPending) delete pendingActionsByUnitId[text(attacker.id)];
  const cooldownsByUnitId = { ...(runtime.cooldownsByUnitId || {}) };
  const cooldownTurns = cooldownDurationTurns(session.skillRow);
  if (cooldownTurns > 0) cooldownsByUnitId[text(attacker.id)] = {
    ...(cooldownsByUnitId[text(attacker.id)] || {}),
    [text(session.skillRow?.名前)]:resolveV39DeadlineTurn(currentV39TurnNumber(latestState), cooldownTurns)
  };
  const players = latestState.players.map((row) => row.id !== player.id ? row : ({
    ...row,
    factionState:{
      ...row.factionState,
      units:row.factionState.units.map((unit) => {
        if (text(unit.id) !== text(attacker.id)) return unit;
        const ap = options.apPaid ? currentAp(unit) : Math.max(0, currentAp(unit) - apCost);
        return { ...spendSupportSkillCounters(unit,attacker,session.skillRow,currentV39TurnNumber()), ap, currentAp:ap, actionPoint:ap, lastActionTurn:currentV39TurnNumber(), lastUsedAttack:text(session.skillRow?.名前) };
      }),
      combatRuntime:{ ...runtime, pendingActionsByUnitId, cooldownsByUnitId }
    }
  }));
  window.setV39GameState({ players }, { reason:"combat-revival" });
  if (window.__v39SuppressCombatEffects !== true) void window.playV39MapEffect?.({
    skillRow:session.skillRow, attacker,
    attackerTile:{ x:attacker.x, y:attacker.y },
    tileX:target.x,
    tileY:target.y,
    splash:resolveV39DefenseKind(session.skillRow) ? 0 : resolveSplashSpec(session.skillRow).value
  });
  const summary = `${text(attacker.name)}：${text(session.skillRow?.名前)} / ${text(result.unit?.name)} Lv${result.levelBefore}→${result.levelAfter} / HP${result.hp} / AP-${apCost}`;
  window.dispatchEvent(new CustomEvent("v39:combat-log", {
    detail:{ summary, attackerId:text(attacker.id), skillName:text(session.skillRow?.名前), apCost, target, entries:[] }
  }));
  if (options.clearPending) window.dispatchEvent(new CustomEvent("v39:cast-ended", { detail:{ playerId:player.id, unitId:text(attacker.id), reason:"resolved" } }));
  showToast(summary,{actorId:attacker.id,actorName:attacker.name,actorPlayerId:player.id});
  cancelAttack("revival-complete");
  renderActionPanel();
  return true;
}

function prepareUndeadConversion(state,ctx,area,playerId) {
  const {corpseIds,livingUnitIds}=selectV39SkillUndeadTargets(state,playerId,state.activeWorldId,area);
  if(!corpseIds.size&&!livingUnitIds.size)return null;
  return convertV39CorpsesInDeathFog(state,ctx.data,currentV39TurnNumber(state),{
    createEnemy:createV39EventEnemy,corpseIds,livingUnitIds});
}

function performSoulCollection(target,session,options,state,player,attacker,apCost){
  const result=collectV39Soul(window.getV39GameState(),player.id,target);
  if(!result.ok){
    showToast(result.reason);
    if(options.clearPending && !session?.releaseCast)clearPendingAction(player.id,attacker.id,'soul-target-invalid');
    return false;
  }
  const turn=currentV39TurnNumber(state);
  const players=result.state.players.map(row=>{
    if(row.id!==player.id)return row;
    const runtime=row.factionState.combatRuntime||{},pending={...runtime.pendingActionsByUnitId};
    if(options.clearPending)delete pending[attacker.id];
    return {...row,factionState:{...row.factionState,units:row.factionState.units.map(unit=>{
      if(unit.id!==attacker.id)return unit;
      const ap=options.apPaid?currentAp(unit):currentAp(unit)-apCost;
      return {...spendSupportSkillCounters(unit,attacker,session.skillRow,turn),ap,currentAp:ap,actionPoint:ap,lastActionTurn:turn,lastUsedAttack:session.skillRow.名前};
    }),combatRuntime:{...runtime,pendingActionsByUnitId:pending,cooldownsByUnitId:{...runtime.cooldownsByUnitId,
      [attacker.id]:{...runtime.cooldownsByUnitId?.[attacker.id],[session.skillRow.名前]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(session.skillRow))}}}}};
  });
  window.setV39GameState({players,enemies:result.state.enemies,neutralVillages:result.state.neutralVillages,settlements:result.state.settlements},{reason:'soul-collected'});
  const summary=`${attacker.name}：魂回収 / ${result.soul.name} Lv${result.soul.level} → 魂の保管庫 / AP-${apCost}`;
  window.dispatchEvent(new CustomEvent('v39:combat-log',{detail:{summary,attackerId:attacker.id,skillName:session.skillRow.名前,apCost,target,entries:[]}}));
  if(options.clearPending)window.dispatchEvent(new CustomEvent('v39:cast-ended',{detail:{playerId:player.id,unitId:attacker.id,reason:'resolved'}}));
  showToast(summary,{actorId:attacker.id,actorName:attacker.name,actorPlayerId:player.id});cancelAttack('soul-collected');renderActionPanel();return true;
}

function performUndeadConversion(target,session,options,state,player,attacker,apCost,ctx,area) {
  const patch=prepareUndeadConversion(state,ctx,area,player.id);
  if(!patch?.spawned.length) {
    showToast('変換できる死体または配置可能な空きマスがありません');
    if(options.clearPending && !session?.releaseCast)clearPendingAction(player.id,text(attacker.id),'cast-target-invalid');
    return false;
  }
  const created=patch.spawned.map(({enemy})=>({...enemy,role:'味方',ownerPlayerId:player.id,aggressive:false,
    squadId:'solo',unitType:enemy.combatProfile?.mode==='army'?'軍隊ユニット':'ユニット'}));
  const ids=new Set(created.map(unit=>unit.id));
  patch.enemies=patch.enemies.filter(unit=>!ids.has(unit.id));
  patch.enemySquads=patch.enemySquads.filter(row=>!row.unitIds.some(id=>ids.has(id)));
  patch.players=patch.players.map(row=>{
    if(row.id!==player.id)return row;
    const runtime=row.factionState.combatRuntime || {};
    const pendingActionsByUnitId={...runtime.pendingActionsByUnitId};
    if(options.clearPending)delete pendingActionsByUnitId[attacker.id];
    const turn=currentV39TurnNumber(state);
    const cooldownsByUnitId={...runtime.cooldownsByUnitId,[attacker.id]:{
      ...runtime.cooldownsByUnitId?.[attacker.id],[session.skillRow.名前]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(session.skillRow))}};
    return {...row,factionState:{...row.factionState,units:[...row.factionState.units.map(unit=>{
      if(unit.id!==attacker.id)return unit;
      const ap=options.apPaid?currentAp(unit):currentAp(unit)-apCost;
      return {...spendSupportSkillCounters(unit,attacker,session.skillRow,turn),ap,currentAp:ap,actionPoint:ap,lastActionTurn:turn,lastUsedAttack:session.skillRow.名前};
    }),...created],combatRuntime:{...runtime,pendingActionsByUnitId,cooldownsByUnitId}}};
  });
  delete patch.spawned;
  window.setV39GameState(patch,{reason:'combat-undead-conversion'});
  if(window.__v39SuppressCombatEffects!==true)void window.playV39MapEffect?.({skillRow:session.skillRow,attacker,
    attackerTile:{x:attacker.x,y:attacker.y},tileX:target.x,tileY:target.y});
  const summary=`${attacker.name}：${session.skillRow.名前} / ${created.map(unit=>`${unit.name} Lv${unit.level}`).join('、')} / AP-${apCost}`;
  window.dispatchEvent(new CustomEvent('v39:combat-log',{detail:{summary,attackerId:attacker.id,skillName:session.skillRow.名前,apCost,target,entries:[]}}));
  if(options.clearPending)window.dispatchEvent(new CustomEvent('v39:cast-ended',{detail:{playerId:player.id,unitId:attacker.id,reason:'resolved'}}));
  showToast(summary,{actorId:attacker.id,actorName:attacker.name,actorPlayerId:player.id});cancelAttack('undead-conversion-complete');renderActionPanel();return true;
}

function performTileTransform(target, session, options, state, player, attacker, transformSpec, apCost, ctx) {
  const sourceMap = ctx?.data;
  if (!sourceMap) {
    if (options.clearPending && !session?.releaseCast) clearPendingAction(player.id, text(attacker.id), "cast-map-missing");
    return false;
  }

  const nextMap = {
    ...sourceMap,
    grid:Array.isArray(sourceMap.grid) ? sourceMap.grid.map(row => Array.isArray(row) ? [...row] : row) : sourceMap.grid,
    specialMap:Array.isArray(sourceMap.specialMap) ? sourceMap.specialMap.map(row => Array.isArray(row) ? [...row] : row) : sourceMap.specialMap
  };
  const result = applyV39TileTransformEffect(nextMap, target.x, target.y, transformSpec, TERRAIN_DATA_ROWS);
  if (!result.ok) {
    showToast(result.reason || "地形変換に失敗しました");
    if (options.clearPending && !session?.releaseCast) clearPendingAction(player.id, text(attacker.id), "cast-target-invalid");
    return false;
  }

  if (window.updateV39FieldData?.(nextMap, { reason:"tile-transform" }) !== true) {
    showToast("地形表示の更新に失敗しました");
    if (options.clearPending && !session?.releaseCast) clearPendingAction(player.id, text(attacker.id), "cast-map-update-failed");
    return false;
  }

  const runtime = player.factionState.combatRuntime || {};
  const pendingActionsByUnitId = { ...(runtime.pendingActionsByUnitId || {}) };
  if (options.clearPending) delete pendingActionsByUnitId[text(attacker.id)];
  const cooldownsByUnitId = { ...(runtime.cooldownsByUnitId || {}) };
  const cooldownTurns = cooldownDurationTurns(session.skillRow);
  if (cooldownTurns > 0) cooldownsByUnitId[text(attacker.id)] = {
    ...(cooldownsByUnitId[text(attacker.id)] || {}),
    [text(session.skillRow?.名前)]:resolveV39DeadlineTurn(currentV39TurnNumber(state), cooldownTurns)
  };

  const players = state.players.map(row => row.id !== player.id ? row : ({
    ...row,
    factionState:{
      ...row.factionState,
      units:row.factionState.units.map(unit => {
        if (text(unit.id) !== text(attacker.id)) return unit;
        const ap = options.apPaid ? currentAp(unit) : Math.max(0, currentAp(unit) - apCost);
        return { ...spendSupportSkillCounters(unit,attacker,session.skillRow,currentV39TurnNumber()), ap, currentAp:ap, actionPoint:ap, lastActionTurn:currentV39TurnNumber(), lastUsedAttack:text(session.skillRow?.名前) };
      }),
      combatRuntime:{ ...runtime, pendingActionsByUnitId, cooldownsByUnitId }
    }
  }));
  window.setV39GameState({ players }, { reason:"combat-tile-transform" });

  const summary = `${text(attacker.name)}：${text(session.skillRow?.名前)} / ${result.before} → ${result.after} / AP-${apCost}`;
  window.dispatchEvent(new CustomEvent("v39:combat-log", {
    detail:{ summary, attackerId:text(attacker.id), skillName:text(session.skillRow?.名前), apCost, target, entries:[] }
  }));
  if (options.clearPending) window.dispatchEvent(new CustomEvent("v39:cast-ended", {
    detail:{ playerId:player.id, unitId:text(attacker.id), reason:"resolved" }
  }));
  showToast(summary,{actorId:attacker.id,actorName:attacker.name,actorPlayerId:player.id});
  cancelAttack("tile-transform-complete");
  renderActionPanel();
  return true;
}

function strikeSustainedTornado(state,map,ownerId,unitId,effect) {
  const caster=state.players.find(player=>player.id===ownerId)?.factionState?.units?.find(unit=>unit.id===unitId);
  if(!caster||number(caster.hp,caster.currentHp)<=0)return;
  const tiles=v39TornadoTiles(map,effect.area);
  const keys=new Set(tiles.map(tile=>coordKey(tile.x,tile.y)));
  const entries=[],hits=[];
  const strike=unit=>{
    if(number(unit.hp,unit.currentHp)<=0||!isV39UnitInWorld(unit,effect.area.worldId)
      ||!getV39AttackFootprint(unit,map,state).some(tile=>keys.has(coordKey(tile.x,tile.y))))return unit;
    const damage=resolveAppliedAttackDamage({attacker:caster,target:unit,skillRow:{...effect.skillRow,__automaticAttack:true}});
    entries.push({targetId:unit.id,targetName:unit.name,x:unit.x,y:unit.y,beforeHp:number(unit.hp,unit.currentHp),afterHp:Math.max(0,number(unit.hp,unit.currentHp)-damage.total),maxHp:unit.maxHp,...damage});
    if(damage.hitResults?.some(hit=>hit.hit))hits.push(unit.id);
    return applyDirectDamage(unit,damage,effect.skillRow);
  };
  let next={...state,players:state.players.map(player=>({...player,factionState:{...player.factionState,units:player.factionState.units.map(strike)}})),
    enemies:state.enemies.map(strike),neutralVillages:replaceNeutralVillageGuards(state,strike)};
  if(hits.length){
    const spec=resolveV39SkillForcedMovement(effect.skillRow,caster,map);
    if(spec){
      const moved=applyV39ForcedMovement(next,map,[{...spec,origin:effect.area.center,targetIds:hits,worldId:effect.area.worldId,turn:state.timeline.turnNumber}]);
      next={...next,players:moved.players,enemies:moved.enemies,neutralVillages:moved.neutralVillages};
      for(const collision of moved.damageEntries)entries.push({targetId:collision.unitId,targetName:collision.name,...collision});
    }
  }
  if(entries.length){
    next=settleCombatSkillCounters(state,next,caster,effect.skillRow,entries,{ongoing:true});
    commitVillageCombatState({players:next.players,enemies:next.enemies,neutralVillages:next.neutralVillages},{reason:'sustained-tornado-hit'});
    window.dispatchEvent(new CustomEvent('v39:combat-log',{detail:{summary:`${effect.skillName}：${entries.length}体に命中`,attackerId:unitId,skillName:effect.skillName,entries,unitAction:false}}));
  }
}

function resolveSustainedTornadoTurn(turnNumber=currentV39TurnNumber()){
  const state=window.getV39GameState?.({includeWorlds:false}),map=activeRuntime()?.data;
  if(!state||!map)return;
  for(const player of state.players)for(const [unitId,effects] of Object.entries(player.factionState?.combatRuntime?.activeEffectsByUnitId||{})){
    for(const effect of effects||[]){
      if(!effect.sustained||!effect.area||effect.area.worldId!==state.activeWorldId||effect.lastAreaHitTurn>=turnNumber)continue;
      const area=moveV39SustainedTornado(map,effect.area);
      const latest=window.getV39GameState({includeWorlds:false});
      const players=latest.players.map(row=>row.id!==player.id?row:{...row,factionState:{...row.factionState,combatRuntime:{...row.factionState.combatRuntime,
        activeEffectsByUnitId:{...row.factionState.combatRuntime.activeEffectsByUnitId,[unitId]:(row.factionState.combatRuntime.activeEffectsByUnitId[unitId]||[]).map(item=>item===effect||item.skillName===effect.skillName&&item.area?{...item,area,lastAreaHitTurn:turnNumber}:item)}}}});
      window.setV39GameState({players},{reason:'sustained-tornado-move',returnState:false});
      strikeSustainedTornado(window.getV39GameState({includeWorlds:false}),map,player.id,unitId,{...effect,area});
    }
  }
}

function performSustainedTornadoCast(target,session,options,state,player,attacker,apCost,map){
  const hpCost=Math.max(0,number(session.skillRow.HP消費));
  if(number(attacker.hp,attacker.currentHp)<=hpCost||(!options.apPaid&&currentAp(attacker)<apCost)){showToast('APまたはHPが不足しています');return false;}
  const turn=currentV39TurnNumber(state),runtime=player.factionState.combatRuntime||{};
  const unitId=text(attacker.id),skillName=text(session.skillRow.名前);
  const effect={skillName,skillRow:session.skillRow,sustained:true,sustainOwnerId:unitId,stackGroup:'persistent',expiresAtTurn:Number.MAX_SAFE_INTEGER,modifiers:{},
    area:{worldId:state.activeWorldId,center:{x:target.x,y:target.y},facing:session.defenseFacing||0,moving:String(session.skillRow.効果).includes('毎ターン移動_1')},lastAreaHitTurn:turn-1};
  const activeEffectsByUnitId={...runtime.activeEffectsByUnitId,[unitId]:[...(runtime.activeEffectsByUnitId?.[unitId]||[]).filter(item=>item.skillName!==skillName),effect]};
  const pendingActionsByUnitId={...runtime.pendingActionsByUnitId};if(options.clearPending)delete pendingActionsByUnitId[unitId];
  const cooldownsByUnitId={...runtime.cooldownsByUnitId,[unitId]:{...runtime.cooldownsByUnitId?.[unitId],[skillName]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(session.skillRow))}};
  const players=state.players.map(row=>row.id!==player.id?row:{...row,factionState:{...row.factionState,
    units:row.factionState.units.map(unit=>unit.id!==unitId?unit:{...spendSupportSkillCounters(unit,attacker,session.skillRow,turn),ap:options.apPaid?currentAp(unit):currentAp(unit)-apCost,currentAp:options.apPaid?currentAp(unit):currentAp(unit)-apCost,
      actionPoint:options.apPaid?currentAp(unit):currentAp(unit)-apCost,hp:number(unit.hp,unit.currentHp)-hpCost,currentHp:number(unit.hp,unit.currentHp)-hpCost,lastActionTurn:turn}),
    combatRuntime:{...runtime,activeEffectsByUnitId,pendingActionsByUnitId,cooldownsByUnitId}}});
  commitVillageCombatState({players},{reason:'sustained-tornado-cast'});
  strikeSustainedTornado(window.getV39GameState({includeWorlds:false}),map,player.id,unitId,effect);
  cancelAttack('sustained-tornado-cast');renderActionPanel();return true;
}

function performAttack(target, session = attackSession, options = {}) {
  if (!session) return false;
  const ctx = activeRuntime();
  let state = window.getV39GameState?.({ includeWorlds:false });
  let player = state?.players?.find((row) => row.id === text(session.playerId, state?.activePlayerId));
  let attacker = player?.factionState?.units?.find((unit) => text(unit?.id) === session.unitId);
  if (!ctx || !state || !player || !attacker || !isV39UnitInWorld(attacker,state.activeWorldId) || number(attacker?.hp, attacker?.currentHp) <= 0) {
    if (options.clearPending && !session?.releaseCast) clearPendingAction(text(session?.playerId), text(session?.unitId), "cast-cancelled");
    return false;
  }
  if(session.skillRow.効果==='限られた願い')return false;
  if(session.skillRow.行動==="Q"){
    return !options.isCounter&&target?.x===attacker.x&&target?.y===attacker.y
      &&activatePreparation(state,player,attacker,session.skillName);
  }
  if(attacker.attackPreparations?.length&&isV39Frenzied(attacker,currentV39TurnNumber(state))){
    session={...session,skillRow:{...(session.skillRow.__preparationSource??session.skillRow),__automaticAttack:true}};
  }
  if(session.releaseCast){
    const pending=player.factionState?.combatRuntime?.pendingActionsByUnitId?.[attacker.id];
    if(!isV39PaidCastRelease(pending,attacker.id,session.skillName,currentV39TurnNumber(state)))return false;
    options={...options,apPaid:true,clearPending:true};
    const {gachaChargePowerMultiplier,chargeEvasionPercent}=session.skillRow;
    session={...session,skillRow:gachaChargePowerMultiplier==null?pending.skillRow
      :{...pending.skillRow,gachaChargePowerMultiplier,chargeEvasionPercent}};
  }
  if(attacker.onceClassSkills?.includes(session.skillRow.名前))return false;
  if(session.skillRow.名前==='影化（シャドウ）'&&classPassive(attacker,'影化の熟練（シャドウ）')){
    session={...session,skillRow:{...session.skillRow,MP消費:0,ST消費:0,効果時間:'9t'}};
  }
  if(!options.isCounter&&attacker.attackPreparations?.length){
    session={...session,skillRow:prepareV39AttackRow(attacker,session.skillRow)};
  }
  if(!hasV39SkillWeapon(attacker,session.skillRow) || getV39ActionBlock(attacker,currentV39TurnNumber(state),'skill',session.skillRow))return false;
  if(isAttackBlockedByCast(state,attacker,session.skillRow))return false;
  if(!isV39SlimeFusion(session.skillRow)&&isV39ExplicitSelfTarget(session.skillRow))target={x:attacker.x,y:attacker.y};
  const targetKey = coordKey(target.x, target.y);
  if (!options.isCounter && unitRuntimeState(player.factionState, attacker, session.skillRow).cooldownRemainingTurns > 0) {
    showToast("使用済み、またはCT中のスキルです");
    return false;
  }
  if (isV39WeaponGeneration(session.skillRow)) return generateWeapon(state,player,attacker,session.skillRow,"");
  if(session.skillRow.検証分身===true)return generateTestClone(state,player,attacker,session.skillRow,ctx.data,target,options.apPaid);
  if(isV39SlimeSplit(session.skillRow))return commitSplit(state,player,attacker,ctx.data,session);
  if(isV39SlimeFusion(session.skillRow))return commitSlimeFusion(state,player,attacker,ctx.data,target,session);
  if(!canV39UseGrappleAttack(attacker,session.skillRow,state,ctx.data,session.targetUnitId))return false;
  if(charmSource(attacker)!=null&&charmSource(attacker)===session.targetUnitId&&!isV39SupportSkill(session.skillRow,attacker))return false;
  if(!options.isCounter&&!ctx.data.getGachaSquadState&&!requiresV39Grapple(session.skillRow)&&resolveV39ChargeSpec(session.skillRow)){
    const move=planV39FieldCharge(state,ctx.data,attacker,session.skillRow,target);
    if(!move){showToast(v39ChargeUnavailableMessage(session.skillRow));return false;}
    state=move.state;
    player=state.players.find(p=>p.id===player.id);
    attacker=move.unit;
    session={...session,skillRow:chargedSkill(move,ctx.data,session.skillRow),rangeTiles:null};
  }
  const corpseTargetSkill=isV39CorpseTargetSkill(session.skillRow);
  const rangeTiles = corpseTargetSkill||session.skillRow.効果==='呪詛炸裂'?targetableTiles(ctx.data,attacker,session.skillRow,state,session.targetUnitId)
    :session.rangeTiles instanceof Map?session.rangeTiles:attackRangeTiles(ctx.data,attacker,session.skillRow,state);
  const adjustedAttacker = terrainAdjusted(attacker);
  const revivalSpec = resolveV39RevivalSpec(session.skillRow);
  const transformSpec = resolveV39TileTransformEffect(session.skillRow, TERRAIN_DATA_ROWS);
  const damagePlacement=Array.isArray(ctx.data.damageZones)&&isV39DamagePlacement(session.skillRow);
  const weather=ctx.data.gachaWeatherChange?.(session.skillRow,ctx.data);
  if(weather?.options){
    if(!weather.options.includes(session.weatherChoice))return false;
    weather.kind=session.weatherChoice;
  }
  const illusion=isHallucinationZone(session.skillRow);
  const supportSkill = weather?.weatherOnly||damagePlacement||illusion||isV39SupportSkill(session.skillRow, adjustedAttacker);
  const defenseKind = resolveV39DefenseKind(session.skillRow);
  if(isV39ExplicitSelfTarget(session.skillRow)&&!supportSkill&&!transformSpec&&!revivalSpec&&!isV39SustainedTornado(session.skillRow)&&resolveAreaType(session.skillRow)==='single'){
    showToast(`${session.skillRow.名前}の自身への効果は未対応です。`);
    return false;
  }
  const heightAim=ctx.data.gachaAltitude&&Number.isInteger(target.z)&&isAreaAttack(session.skillRow,attacker,state,ctx.data);
  if(!heightAim)filterOwnTiles(rangeTiles,ctx.data,attacker,session.skillRow,state);
  if (!rangeTiles.has(targetKey)) {
    showToast(corpseTargetSkill?"対象位置に射程内の死体がありません":"射程外です");
    if (options.clearPending && !session?.releaseCast) clearPendingAction(player.id, text(attacker.id), "cast-target-invalid");
    return false;
  }
  const apCost = options.apPaid?0:resolveAttackApCost(session.skillRow, attacker);
  const aimedTile = {x:target.x,y:target.y};
  const areaScale = buildAreaScaleMap(ctx.data, attacker, target, session.skillRow, session.defenseFacing || 0,state);
  if (!areaScale.size && !areaScale.forest) {
    showToast("壁・結界・遮断で届きません");
    if (options.clearPending && !session?.releaseCast) clearPendingAction(player.id,text(attacker.id),"cast-target-blocked");
    return false;
  }
  if(isV39SustainedTornado(session.skillRow))return performSustainedTornadoCast(target,session,options,state,player,attacker,apCost,ctx.data);
  if (!supportSkill && !transformSpec && !revivalSpec) target=areaScale.impact;
  const primary=session.skillRow.効果==='呪詛炸裂'?cursedEnemies(state,attacker).find(enemy=>v39UnitOccupiesTile(enemy,target,ctx.data,state)):null;
  if(session.skillRow.効果==='呪詛炸裂'&&!primary)return false;
  const {hpCost,requirement,block:paymentBlock}=resolveV39CombatPayment(attacker,session.skillRow,state);
  if(requirement)return false;
  const targetFaction = !supportSkill && state.players.find((row) => row.id !== player.id && row?.factionState?.units?.some((unit) =>
    isV39UnitInWorld(unit,state.activeWorldId) && integer(unit?.x) === integer(target.x) && integer(unit?.y) === integer(target.y) && number(unit?.hp, unit?.currentHp) > 0
  ));
  if (!options.apPaid && isV39UnitWaiting(attacker, currentV39TurnNumber())) {
    showToast("このターンは待機済みです");
    return false;
  }
  if (targetFaction && window.canV39AttackFaction?.(player.id, targetFaction.id) !== true) {
    showToast("宣戦していない勢力には攻撃できません");
    return false;
  }
  const targetVillage=!supportSkill&&state.neutralVillages.find(village=>village.defenseUnits?.some(unit=>isV39UnitInWorld(unit,state.activeWorldId)&&number(unit.hp??unit.currentHp)>0&&v39UnitOccupiesTile(unit,target,ctx.data,state)));
  if(targetVillage&&!isV39VillageHostileToPlayer(targetVillage,player.id)){showToast('この村とは敵対していません。村の会話から襲撃を選択してください');return false;}
  const sustained = isV39SustainedSkill(session.skillRow);
  if (paymentBlock) {
    showToast(paymentBlock);
    return false;
  }
  if (!options.apPaid && currentAp(attacker) < apCost) {
    showToast("APが不足しています");
    cancelAttack("ap-shortage");
    return false;
  }
  if (revivalSpec) return performRevival(target, session, options, state, player, attacker, revivalSpec, apCost);
  if(hasV39SkillEffect(session.skillRow,'魂回収')&&supportSkill)return performSoulCollection(target,session,options,state,player,attacker,apCost);
  if(hasV39SkillEffect(session.skillRow,'アンデッド化'))return performUndeadConversion(target,session,options,state,player,attacker,apCost,ctx,areaScale);
  if (transformSpec) return performTileTransform(target, session, options, state, player, attacker, transformSpec, apCost, ctx);
  if (isV39PlacedDefense(defenseKind)) {
    if(!placeV39Defense(ctx.data,areaScale.wallTiles??[target],session.skillRow,
      { ...attacker, ownerPlayerId:player.id }, currentV39TurnNumber(state), session.defenseFacing || 0)){
      showToast("この位置には設置できません");return false;
    }
    // 設置も通常のAP・CT処理を共有する。味方不在のマスでも設置可能。
  }
  const stealthBreakTurn = currentV39TurnNumber(state);
  const exposesDirectTarget = !!areaScale.grappleTargetId || resolveAreaType(session.skillRow) === "single" && resolveSplashSpec(session.skillRow).value <= 0;
  const forestRestoration=hasV39SkillEffect(session.skillRow,'森林再生');
  const forestRestorationTarget=forestRestoration&&[...areaScale.keys()].some(key=>{
    const cell=ctx.data.terrainDamage?.fireForestByTile?.[key];
    return cell&&cell.hp<cell.maxHp;
  });
  const squadAction=isV39SquadAction(session.skillRow);
  let supportTargets = squadAction?getV39SquadTargets(attacker,session.skillRow,state):supportSkill&&!damagePlacement&&!illusion&&!forestRestoration&&defenseKind!=="柵"
    ? corpseTargetSkill&&resolveSkillHealing(session.skillRow,adjustedAttacker)>0?[attacker]
      :player.factionState.units.filter(unit => !(unit.sealedUntil>currentV39TurnNumber(state))&&(!isV39ExplicitSelfTarget(session.skillRow)||unit.id===attacker.id)
        && isV39UnitInWorld(unit,state.activeWorldId) && number(unit?.hp, unit?.currentHp) > 0 && areaScale.footprintScale(unit)!==undefined)
    : [];
  if(healingMagicPurification(attacker,session.skillRow)){
    const cleanse=healingMagicPurification(attacker,session.skillRow);
    session={...session,skillRow:{...session.skillRow,効果:[session.skillRow.効果,cleanse].filter(Boolean).join('/')}};
  }
  const fieldSkill=isClassField(session.skillRow);
  if(fieldSkill||session.skillRow.pointTeleport)supportTargets=[attacker];
  if(session.skillRow.pointTeleport){
    const occupied=collectV39MovementOccupancy(state,[attacker.id],ctx.data).stopBlocked;
    const tiles=getV39UnitFootprint(attacker,ctx.data,state,target);
    if(teleportBlocked(state,attacker,target)||!isV39FootprintOnMap(tiles,ctx.data)||tiles.some(t=>
       occupied.has(coordKey(t.x,t.y))||!canUnitEnterV39Tile(ctx.data,t.x,t.y,attacker)
       ||window.isV39TileInCurrentVision?.(t.x,t.y)===false)){
      showToast('転移先が見えないか、移動できない場所です');
      return false;
    }
  }
  if(isV39ElementalWeaponBuff(session.skillRow)){
    // 同じ列の地上と空中に味方がいても、選択した1体だけに付与する。
    const recipient=supportTargets.find(unit=>{
      if(session.targetUnitId)return unit.id===session.targetUnitId;
      if(!ctx.data.gachaAltitude||target.z==null)return true;
      const offset=target.z-ctx.data.gachaAltitude(unit);
      return offset>=0&&offset<ctx.data.gachaBodyHeight(unit,state);
    });
    supportTargets=recipient?[recipient]:[];
  }
  if (supportSkill && !damagePlacement && !illusion && !supportTargets.length && !forestRestorationTarget && !isV39PlacedDefense(defenseKind)) {
    showToast(squadAction?"支援対象の部隊員がいません":forestRestoration?"対象位置に回復可能な森がありません":"対象位置に生存中の味方がいません");
    return false;
  }
  const transformation = resolveV39TransformationSpec(session.skillRow);
  const timedModifiers = resolveSkillTimedModifiers(session.skillRow,adjustedAttacker);
  if(transformation){
    const reserved=new Set();
    const effect={system:text(session.skillRow?.系統),modifiers:timedModifiers};
    for(const unit of supportTargets){
      const sizeBonus=resolveV39TransformationSizeBonus(unit,effect);
      if(!transformation.sizeSpec&&!sizeBonus)continue;
      const nextSiz=resolveV39TransformedSiz(unit.status?.SIZ??unit.SIZ,transformation.sizeSpec)+sizeBonus;
      const footprint=v39FootprintForSiz(unit,nextSiz,ctx.data);
      if(footprint.length===1)continue;
      const occupied=collectV39MovementOccupancy(state,[unit.id],ctx.data).stopBlocked;
      const keys=footprint.map(tile=>coordKey(tile.x,tile.y));
      if(!isV39FootprintOnMap(footprint,ctx.data)||footprint.some((tile,i)=>reserved.has(keys[i])||occupied.has(keys[i])||
        !canUnitEnterV39Tile(ctx.data,tile.x,tile.y,unit))){
        showToast("大型化に必要な"+footprint.length+"マスが空いていません");
        return false;
      }
      keys.forEach(key=>reserved.add(key));
    }
  }
  drawAttackArea(areaScale);
  const combatWallLog = [];
  const combatLog = damagePlacement?[]:combatWallLog;
  if (!supportSkill && !areaScale.forest) damagePlacedWalls(ctx.data, areaScale, attacker, session.skillRow, combatWallLog);
  if (window.__v39SuppressCombatEffects !== true) void window.playV39MapEffect?.({
    skillRow:session.skillRow, attacker,hitEntries:supportSkill&&!damagePlacement?[]:combatLog,
    motionTargets:supportSkill?supportTargets.map(unit=>({targetId:unit.id,x:unit.x,y:unit.y})):undefined,
    areaTiles:[...areaScale.keys()].map(key=>{const [x,y]=key.split(",").map(Number);return {x,y};}),
    fitArea:isV39PlacedDefense(defenseKind),
    attackerTile:areaScale.origin,
    ...attackEffectGeometry(ctx.data,attacker,session.skillRow,areaScale,aimedTile,state),
    tileX:target.x,
    tileY:target.y,
    splash:areaScale.grappleTargetId||resolveV39DefenseKind(session.skillRow) ? 0 : resolveSplashSpec(session.skillRow).value
  });
  const damageById = new Map();
  const enemyExpRewardedById = new Map();
  const foreignExpRewardedById = new Map();
  let expPoolRaw = 0;

  for (const enemy of supportSkill ? [] : state.enemies) {
    const scale = unitAreaScale(areaScale, enemy);
    if (scale === undefined || number(enemy?.hp, enemy?.currentHp) <= 0) continue;
    const damage = resolveAppliedAttackDamage({ attacker, target:enemy, skillRow:session.skillRow, scale, isCounter:!!options.isCounter });
    damageById.set(text(enemy.id), damage);
    const beforeHp = Math.max(0, number(enemy?.hp, enemy?.currentHp));
    const afterHp = postHitHp(beforeHp,damage);
    const expReward = resolveV39DamageExpReward(enemy, beforeHp, afterHp);
    expPoolRaw += expReward.rawExp;
    enemyExpRewardedById.set(text(enemy.id), expReward.nextRewardedHpDamage);
    combatLog.push({
      targetId:text(enemy.id), targetName:`${text(enemy.name)} Lv${integer(enemy.level, 1)}`, x:enemy.x, y:enemy.y,
      beforeHp, afterHp, maxHp:Math.max(1, number(enemy?.maxHp, beforeHp)),
      expReward:expReward.rawExp, friendly:false, ...damage
    });
    logDamage(attacker, enemy, session.skillRow, damage);
  }
  const foreignDamageById = new Map();
  for (const foreignPlayer of supportSkill ? [] : state.players) {
    if (foreignPlayer.id === player.id || window.canV39AttackFaction?.(player.id, foreignPlayer.id) !== true) continue;
    for (const foreignUnit of foreignPlayer?.factionState?.units || []) {
      if (!isV39UnitInWorld(foreignUnit,state.activeWorldId)) continue;
      const scale = unitAreaScale(areaScale, foreignUnit);
      if (scale === undefined || number(foreignUnit?.hp, foreignUnit?.currentHp) <= 0) continue;
      const damage = resolveAppliedAttackDamage({ attacker, target:foreignUnit, skillRow:session.skillRow, scale, isCounter:!!options.isCounter });
      foreignDamageById.set(text(foreignUnit.id), damage);
      const beforeHp = Math.max(0, number(foreignUnit?.hp, foreignUnit?.currentHp));
      const afterHp = postHitHp(beforeHp,damage);
      const expReward = resolveV39DamageExpReward(foreignUnit, beforeHp, afterHp);
      expPoolRaw += expReward.rawExp;
      foreignExpRewardedById.set(text(foreignUnit.id), expReward.nextRewardedHpDamage);
      combatLog.push({
        targetId:text(foreignUnit.id), targetName:text(foreignUnit.name), targetPlayerId:foreignPlayer.id,
        x:foreignUnit.x, y:foreignUnit.y, beforeHp, afterHp,
        maxHp:Math.max(1, number(foreignUnit?.maxHp, beforeHp)), expReward:expReward.rawExp, friendly:false, ...damage
      });
      logDamage(attacker, foreignUnit, session.skillRow, damage);
    }
  }
  const villageDamageById=new Map();
  for(const village of supportSkill?[]:state.neutralVillages){
    if(!isV39VillageHostileToPlayer(village,player.id))continue;
    for(const guard of village.defenseUnits||[]){
      const scale=unitAreaScale(areaScale,guard);
      if(scale===undefined||number(guard.hp??guard.currentHp)<=0||!isV39UnitInWorld(guard,state.activeWorldId))continue;
      const damage=resolveAppliedAttackDamage({attacker,target:guard,skillRow:session.skillRow,scale,isCounter:!!options.isCounter});
      const beforeHp=number(guard.hp??guard.currentHp),afterHp=postHitHp(beforeHp,damage),expReward=resolveV39DamageExpReward(guard,beforeHp,afterHp);
      expPoolRaw+=expReward.rawExp;villageDamageById.set(guard.id,{damage,rewarded:expReward.nextRewardedHpDamage});
      combatLog.push({...damage,targetId:guard.id,targetName:guard.name,x:guard.x,y:guard.y,beforeHp,afterHp,maxHp:guard.maxHp,expReward:expReward.rawExp,friendly:false});
      logDamage(attacker,guard,session.skillRow,damage);
    }
  }
  const nextVillages=replaceNeutralVillageGuards(state,guard=>{
    const hit=villageDamageById.get(guard.id);if(!hit)return guard;
    return {...applyDirectDamage(guard,hit.damage,session.skillRow,{directTarget:exposesDirectTarget&&v39UnitOccupiesTile(guard,target,ctx.data,state)}),expRewardedHpDamage:hit.rewarded,lastCombatTurn:currentV39TurnNumber(state)};
  });
  const deathTurn = currentV39TurnNumber(state);
  const deathPatch = (unit, hp) => {
    if (hp > 0 || text(unit?.state) === "死亡") return {};
    return {
      state:"死亡",regenerationRemainder:0,attackPreparations:[],
      diedAtTurn:deathTurn,
      deadExpireTurn:resolveV39DeadlineTurn(deathTurn, resolveV39CorpseLifetimeTurns(unit)),
      deathPosition:{ x:integer(unit?.x), y:integer(unit?.y) },
      deathCause:text(session.skillRow?.名前),
      deathTurn
    };
  };
  const nextEnemies = state.enemies.map((enemy) => {
    const damage = damageById.get(text(enemy.id));
    if (!damage) return enemy;
    const directlyTargeted = exposesDirectTarget
      && integer(enemy?.x) === integer(target?.x)
      && integer(enemy?.y) === integer(target?.y);
    return {
      ...applyDirectDamage(enemy,damage,session.skillRow,{directTarget:directlyTargeted}),
      ...(enemyExpRewardedById.has(text(enemy.id)) ? { expRewardedHpDamage:enemyExpRewardedById.get(text(enemy.id)) } : {})
    };
  });
  const runtime = player.factionState.combatRuntime || {};
  const pendingActionsByUnitId = { ...(runtime.pendingActionsByUnitId || {}) };
  if (options.clearPending) delete pendingActionsByUnitId[text(attacker.id)];
  const cooldownsByUnitId = { ...(runtime.cooldownsByUnitId || {}) };
  const cooldownTurns = cooldownDurationTurns(session.skillRow);
  const attackTurn = currentV39TurnNumber(state);
  if (cooldownTurns > 0) cooldownsByUnitId[text(attacker.id)] = {
    ...(cooldownsByUnitId[text(attacker.id)] || {}),
    [session.skillRow.wishSource?"限られた願い":text(session.skillRow?.名前)]:resolveV39DeadlineTurn(attackTurn, cooldownTurns),
    ...(!options.isCounter ? bodyAttackTurnCooldown(session.skillRow,attackTurn) : {})
  };
  const activeEffectsByUnitId = { ...(runtime.activeEffectsByUnitId || {}) };
  const activeDurationTurns = effectDurationTurns(session.skillRow);
  const bodyEnhancement=isBodyEnhancement(session.skillRow);
  const healingPreparations=Number(session.skillRow.回復)>0&&(session.skillRow.Rank||String(session.skillRow.攻撃手段).includes('魔法'))
    ?(session.skillRow.healingPreparations??attacker.attackPreparations??[]).filter(q=>q.条件==='回復魔法'):[];
  const blessing=healingPreparations.find(q=>q.効果==='天使の祝福');
  if(blessing)for(const recipient of supportTargets){
    const id=recipient.id;
    activeEffectsByUnitId[id]=[...(activeEffectsByUnitId[id]||[]).filter(e=>e.skillName!==blessing.名前),
      {skillName:blessing.名前,stackGroup:'persistent',modifiers:resolveSkillTimedModifiers(blessing,adjustedAttacker),expiresAtTurn:attackTurn+3}];
  }
  const healing = hasV39SkillEffect(session.skillRow,'状態解除')?0:resolveSkillHealing(session.skillRow, adjustedAttacker);
  const grantedGuard = hasV39SkillEffect(session.skillRow,'守護')?0:resolveSkillGuard(session.skillRow, adjustedAttacker, { isCounter:!!options.isCounter });
  const supportTargetIds = new Set(supportTargets.map(unit => text(unit.id)));
  if (supportSkill && activeDurationTurns > 0 && (fieldSkill || session.skillRow.効果==='空間接続' || bodyEnhancement || Object.keys(timedModifiers).length || isV39TimedWeaponEnhancement(session.skillRow) || transformation)) for (const unitId of supportTargetIds) {
    const active = Array.isArray(activeEffectsByUnitId[unitId]) ? activeEffectsByUnitId[unitId] : [];
    const targetUnit=player.factionState.units.find(unit=>text(unit.id)===unitId);
    const previousTransformation=active.find(effect=>effect?.stackGroup==='transformation');
    const baseMaxHp=number(previousTransformation?.baseMaxHp,targetUnit?.maxHp);
    const nextEffect={ skillName:text(session.skillRow?.名前),stackGroup:transformation?'transformation':activeDurationTurns===1?'oneTurn':'persistent', expiresAtTurn:sustained?Number.MAX_SAFE_INTEGER:resolveV39DeadlineTurn(currentV39TurnNumber(state), activeDurationTurns), modifiers:timedModifiers, ...(bodyEnhancement?{skillRow:session.skillRow}:{}), ...(session.skillRow?.条件==='搭乗'?{boardingOnly:true}:{}), ...(sustained?{sustained:true,sustainOwnerId:text(attacker.id),skillRow:session.skillRow}:{durationTurns:activeDurationTurns}), ...(transformation?{bodyType:transformation.bodyType,appearance:transformation.appearance,form:transformation.form,system:text(session.skillRow?.系統),sizeSpec:transformation.sizeSpec,baseMaxHp}:{}), ...(isV39TimedWeaponEnhancement(session.skillRow)?{skillRow:session.skillRow,judgeValue:resolveScaleStatValue(session.skillRow.判定 || "HP",adjustedAttacker),additionalPowerValue:resolveScaleStatValue(session.skillRow.追加威力,adjustedAttacker)}:{}) };
    if(isV39ElementalWeaponBuff(session.skillRow)){
      nextEffect.weaponGrants=elementalWeaponGrants(session.skillRow,adjustedAttacker);
    }
    if(squadAction&&hasAttackMethod(session.skillRow,"武器")){
      nextEffect.skillRow=scaleV39SquadSupport(session.skillRow,adjustedAttacker);
    }
    if(fieldSkill){
      const field=createClassField(session.skillRow,attacker,nextEffect.expiresAtTurn,timedModifiers,(attacker.fieldSequence||0)+1);
      activeEffectsByUnitId[unitId]=[...active.filter(e=>e.stackGroup!==field.stackGroup),field];
      continue;
    }
    if(hasClassEffect(session.skillRow,'存在超越')||session.skillRow.効果==='空間接続')nextEffect.skillRow=session.skillRow;
    if(transformation?.bodyType)nextEffect.bodyType=transformation.bodyType;
    activeEffectsByUnitId[unitId] = transformation?replaceV39TransformationEffect(active,nextEffect):[...active.filter(effect=>text(effect?.skillName)!==nextEffect.skillName),nextEffect];
  }
  const nextPlayers = state.players.map((row) => ({
    ...row,
    factionState:{
      ...row.factionState,
      units:row.factionState.units.map((unit) => {
        if (row.id !== player.id) {
          const damage = foreignDamageById.get(text(unit.id));
          if (!damage) return unit;
          const directlyTargeted = exposesDirectTarget
            && integer(unit?.x) === integer(target?.x)
            && integer(unit?.y) === integer(target?.y);
          return {
            ...applyDirectDamage(unit,damage,session.skillRow,{directTarget:directlyTargeted}),
            ...(foreignExpRewardedById.has(text(unit.id)) ? { expRewardedHpDamage:foreignExpRewardedById.get(text(unit.id)) } : {})
          };
        }
        const own = text(unit.id) === text(attacker.id);
        const supportTarget = supportTargetIds.has(text(unit.id));
        const guardTarget = supportSkill ? supportTarget : own;
        const maxHp = Math.max(1, number(unit?.maxHp, unit?.status?.HP || unit?.hp));
        const hp = supportTarget && healing > 0
          ? Math.min(maxHp, number(unit?.hp, unit?.currentHp) + reduceV39BlockedHealing(unit,Math.floor(healing*v39HazardRecoveryMultiplier(window.__v39FieldRuntime?.mapData,unit,state.timeline.turnNumber)),state))
          : number(unit?.hp, unit?.currentHp);
        const paidHp = own ? hp-hpCost : hp;
        if (!own && !supportTarget && !guardTarget) return unit;
        const paidAp = own && !options.apPaid ? Math.max(0, currentAp(unit) - apCost) : currentAp(unit);
        const ap=own&&session.skillRow.効果==='流水加速'?paidAp+number(session.skillRow.AP回復):paidAp;
        const transformationEffect=transformation&&supportTarget?activeEffectsByUnitId[text(unit.id)]?.find(effect=>effect.stackGroup==='transformation'):null;
        const healedUnit={...unit,hp:paidHp,currentHp:paidHp};
        const sizedUnit=transformationEffect
          ?scaleV39TransformationHp(healedUnit,resolveV39TransformationMaxHp(transformationEffect.baseMaxHp,
            unit.status?.SIZ??unit.SIZ,transformationEffect.sizeSpec,resolveV39TransformationSizeBonus(unit,transformationEffect)))
          :healedUnit;
        return {
          ...sizedUnit, ap, currentAp:ap,
          ...(own&&session.skillRow.pointTeleport?{x:target.x,y:target.y}:{}),
          ...(own&&fieldSkill?{fieldSequence:(unit.fieldSequence||0)+1}:{}),
          ...(own&&hasClassEffect(session.skillRow,'戦闘中1回')?{onceClassSkills:[...(unit.onceClassSkills||[]),session.skillRow.名前]}:{}),
          ...(own ? { lastActionTurn:currentV39TurnNumber() } : {}),
          ...guardStatePatch(unit, null, own&&session.skillRow.効果==='光盾'?30:guardTarget ? grantedGuard : 0),
          ...(supportTarget ? grantV39PersonalDefense(session.skillRow, attacker, currentV39TurnNumber(state)) : {}),
          ...(supportTarget && hasV39SkillEffect(session.skillRow,"遮断") ? {
            rayBlockExpiresAtTurn:resolveV39DeadlineTurn(currentV39TurnNumber(state),parseV39TurnCount(session.skillRow.効果時間,V39_DEFENSE_BALANCE.rayBlockDefaultTurns))
          } : {}),
          state:hp <= 0 ? "死亡" : text(unit?.state, "生存"),
          ...(!options.isCounter?{lastUsedAttack:text(session.skillRow?.名前)}:{}),
          ...(own && !supportSkill ? { lastStealthAttackTurn:stealthBreakTurn, lastStealthBreakTurn:stealthBreakTurn, lastStealthBreakReason:"attack" } : {}),
          ...deathPatch(unit, hp)
        };
      }),
      combatRuntime:row.id === player.id
        ? { ...runtime, pendingActionsByUnitId, cooldownsByUnitId, activeEffectsByUnitId }
        : row.factionState.combatRuntime
    }
  }));
  const activeAfterCombat = nextPlayers.find(row => row.id === player.id) || player;
  const expResult = awardCombatExperience(activeAfterCombat.factionState, text(attacker.id), expPoolRaw);
  let resolvedPlayers = nextPlayers.map(row => row.id === player.id
    ? { ...row, factionState:expResult.factionState }
    : row);
  if(damagePlacement){
    const placed=placeV39DamageZone(ctx.data,attacker,session.skillRow,areaScale,attackTurn);
    resolvedPlayers=applyDamageZones({...state,players:resolvedPlayers},ctx.data,{placed,log:combatLog}).players;
  }
  // A cast changes the whole battle only on resolution. Damage above still uses its own area.
  if(weather)ctx.data.gachaWeather={kind:weather.kind,expiresAtTurn:attackTurn+weather.turns};
  if(areaScale.forest){
    for(const key of areaScale.keys()){
      const [x,y]=key.split(",").map(Number);
      applyV39TileTransformEffect(ctx.data,x,y,areaScale.forest,TERRAIN_DATA_ROWS);
    }
    ctx.data.springThunder={playerId:player.id,casterId:attacker.id,worldId:state.activeWorldId,
      caster:{id:attacker.id,name:attacker.name,status:adjustedAttacker.status,level:attacker.level,x:attacker.x,y:attacker.y},
      row:session.skillRow,startedAtTurn:attackTurn,nextTurn:attackTurn+1,
      expiresAtTurn:attackTurn+parseV39TurnCount(session.skillRow.効果時間,3)};
    window.updateV39FieldData?.(ctx.data,{reason:"tile-transform"});
  }else if(weather)delete ctx.data.springThunder;
  placeV39SkillFog(ctx.data,areaScale,session.skillRow,currentV39TurnNumber(state));
  const periodZone=placeV39PeriodZone(ctx.data,areaScale,session.skillRow,attackTurn);
  if(!supportSkill&&!areaScale.forest)applyV39AttackGroundDamage(ctx.data,areaScale,attacker,session.skillRow,currentV39TurnNumber(state),state,window);
  applyV39DeathBlade(ctx.data,attacker,combatLog);
  commitVillageCombatState(withSkillForcedMovement(state,{ ...clearDestroyedWallFacilities(state,ctx.data,resolvedPlayers), enemies:nextEnemies,neutralVillages:nextVillages },ctx.data,attacker,session.skillRow,combatLog,
    {primaryId:primary?.id,spentHp:hpCost,isCounter:options.isCounter,support:supportSkill,supportTargetIds:[...supportTargetIds],wallEntries:combatWallLog,terrainReports:areaScale.achievementTerrainReports,target}), { reason:"combat-attack" });
  commitV39AttackFacilityDamage(areaScale,window);
  const forestHealingReports=applyV39ForestHealing(ctx.data,areaScale,attacker,session.skillRow,window);
  if(!supportSkill&&!areaScale.forest)applyV39AttackIgnition(ctx.data,areaScale,attacker,session.skillRow,currentV39TurnNumber(state),window);
  for (const levelUp of expResult.levelUps) {
    window.dispatchEvent(new CustomEvent("v39:unit-level-up", { detail:levelUp }));
  }
  const total = combatLog.reduce((sum, entry) => sum + entry.total, 0);
  const hits = combatLog.flatMap((entry) => (entry.hitResults || []).map(row => formatV39CombatHit(entry,row)));
  // 遮断で止められダメージ対象がないときは、Missではなく停止理由を示す。
  const stoppedByUnit = !supportSkill && !combatLog.length
    && ["ユニット","遮断"].includes(areaScale.ray?.reason);
  const ownBlocker = stoppedByUnit && player.factionState.units.find(unit =>
    isV39UnitInWorld(unit,state.activeWorldId) && number(unit.hp,unit.currentHp) > 0
    && v39UnitOccupiesTile(unit,target,ctx.data,state));
  const revealed=exposeIllusion(areaScale.illusion,attacker);
  const obstruction = revealed ? {...revealed,message:"看破",reason:"幻影に空振り・看破"} : stoppedByUnit ? {
    x:target.x, y:target.y,
    message:"射線遮断",
    reason:ownBlocker ? `味方（${text(ownBlocker.name)}）の遮断で停止・対象に未到達` : "射線上のユニットで停止・ダメージ対象なし"
  } : null;
  const supportCount = supportTargetIds.size;
  const attackerExp = expResult.awards.find(row => row.unitId === text(attacker.id))?.amount ?? 0;
  const expText = attackerExp > 0 ? ` / EXP+${attackerExp}` : "";
  const weatherText=weather?`天候：${weather.kind}（${weather.turns}T）`:"";
  if(illusion||isAutomaticAttack(session.skillRow)){
    const placed=registerTurnMagic(ctx.data,adjustedAttacker,player.id,session.skillRow,areaScale,attackTurn,target);
    if(placed)turnMagic({placed});
  }
  const resultText = weather?.weatherOnly
    ? `${attacker.name}：${session.skillRow.名前} / ${weatherText} / AP-${apCost}`
    : illusion
    ? `${attacker.name}：${session.skillRow.名前}を設置（${activeDurationTurns}T） / AP-${apCost}`
    : damagePlacement
    ? `${attacker.name}：${session.skillRow.名前}を設置 / 合計${total} / AP-${apCost}`
    : defenseKind==="柵"
    ? `${attacker.name}：${session.skillRow.名前} / 柵を設置 HP ${session.skillRow.ガード} / AP-${apCost}`
    : supportSkill
    ? `${text(attacker.name)}：${text(session.skillRow.名前)} / ${forestRestoration?`森HP+${forestHealingReports.reduce((sum,report)=>sum+report.healing,0)} (${forestHealingReports.length}マス)`:healing > 0 ? `回復${healing} × ${supportCount}` : grantedGuard > 0 ? `ガード+${grantedGuard} × ${supportCount}` : `効果付与 × ${supportCount}`} / AP-${apCost}`
    : `${text(attacker.name)}：${text(session.skillRow.名前)} / ${obstruction?.reason || `合計${total+(areaScale.groundDamageTotal||0)}${hits.length ? ` (対ユニット ${hits.join(",")})` : ""}`} / AP-${apCost}${expText}${areaScale.groundSummary||''}`;
  const summary=periodZone?`${resultText} / 範囲内：${periodZone.period}（${periodZone.expiresAtTurn-attackTurn}T）`
    :weather&&!weather.weatherOnly?`${resultText} / ${weatherText}`:resultText;
  window.dispatchEvent(new CustomEvent("v39:combat-log", {
    detail:{
      summary,
      attackerName:text(attacker.name),
      attackerId:text(attacker.id),
      skillName:text(session.skillRow.名前),
      apCost,
      target,
      entries:combatLog,
      illusionReveal:revealed,
      obstruction,
      actionResult:{
        placed:illusion||!!damagePlacement||isV39PlacedDefense(defenseKind),
        groundDamage:areaScale.groundDamageTotal||0,supportCount,
        support:illusion?'幻覚設置 '+activeDurationTurns+'T':weather?.weatherOnly?weatherText:!supportSkill?'':healing>0?'回復'+healing:grantedGuard>0?'🛡 +'+grantedGuard:'効果付与'
      },
      experience:{ pool:expResult.expPool, awards:expResult.awards, levelUps:expResult.levelUps }
    }
  }));
  if (!supportSkill && !options.isCounter && !revealed) window.dispatchEvent(new CustomEvent("v39:attack-resolved", {
    detail:{ attackerSide:"player", attackerId:text(attacker.id), target, skillRow:session.skillRow, entries:combatLog }
  }));
  if (options.clearPending) window.dispatchEvent(new CustomEvent("v39:cast-ended", { detail:{ playerId:player.id, unitId:text(attacker.id), reason:"resolved" } }));
  showToast(summary,{actorId:attacker.id,actorName:attacker.name,actorPlayerId:player.id});
  cancelAttack("attack-complete");
  renderActionPanel();
  return true;
}

function performEnemyAttack({ enemyId, targetUnitId, skillRow, apPaid = false, isCounter = false, suppressEffect = false } = {}) {
  const ctx = activeRuntime();
  let state = window.getV39GameState?.({ includeWorlds:false });
  let attacker = state?.enemies?.find((enemy) => text(enemy?.id) === text(enemyId));
  const playerTarget = state?.players?.flatMap((player) => player?.factionState?.units || [])
    .find((unit) => isV39UnitInWorld(unit,state.activeWorldId) && text(unit?.id) === text(targetUnitId));
  const enemyTarget = state?.enemies?.find((enemy) => text(enemy?.id) === text(targetUnitId));
  const villageTarget = neutralVillageGuards(state).find((unit) => text(unit?.id) === text(targetUnitId));
  let targetUnit = playerTarget || enemyTarget || villageTarget;
  if (!ctx || !state || !attacker || !targetUnit || number(attacker?.hp, attacker?.currentHp) <= 0 || number(targetUnit?.hp, targetUnit?.currentHp) <= 0) return false;
  const {hpCost,block:paymentBlock}=resolveV39CombatPayment(attacker,skillRow,state);
  if(paymentBlock||!matchesV39CurseTarget(skillRow,targetUnit))return false;
  if(!hasV39SkillWeapon(attacker,skillRow) || getV39ActionBlock(attacker,currentV39TurnNumber(state),'skill',skillRow))return false;
  if(isAttackBlockedByCast(state,attacker,skillRow))return false;
  if (!isCounter && remainingV39Turns(resolveV39AttackCooldownDeadline(state.enemyCombatRuntime?.cooldownsByEnemyId?.[text(attacker.id)],skillRow),currentV39TurnNumber(state)) > 0) return false;
  if(!canV39UseGrappleAttack(attacker,skillRow,state,ctx.data,targetUnit.id))return false;
  if(!isCounter&&!requiresV39Grapple(skillRow)&&resolveV39ChargeSpec(skillRow)){
    const move=planV39ChargeAgainstUnit(state,ctx.data,attacker,skillRow,perceivedTarget(ctx.data,attacker,targetUnit,currentV39TurnNumber(state)));
    if(!move)return false;
    state=move.state;
    attacker=move.unit;
    skillRow=chargedSkill(move,ctx.data,skillRow);
  }
  const targetTile=attackTargetTile(ctx.data,attacker,targetUnit,skillRow,state);
  if (!targetTile) return false;
  const apCost = apPaid?0:resolveAttackApCost(skillRow, attacker);
  if (!apPaid && currentAp(attacker) < apCost) return false;
  const defenseKind = resolveV39DefenseKind(skillRow);
  if (defenseKind || hasV39SkillEffect(skillRow,"遮断") || isAutomaticAttack(skillRow) || isHallucinationZone(skillRow)) {
    const area=buildAreaScaleMap(ctx.data,attacker,targetTile,skillRow,0,state);
    if (!area.size) return false;
    const turn = currentV39TurnNumber(state);
    if (isV39PlacedDefense(defenseKind)) {
      if(!placeV39Defense(ctx.data,[targetUnit],skillRow,
        { ...attacker, ownerPlayerId:`nest:${attacker.nestId || attacker.id}` },turn))return false;
    } else if (!isHallucinationZone(skillRow)&&(!enemyTarget || (enemyTarget.id !== attacker.id && (!attacker.nestId || enemyTarget.nestId !== attacker.nestId)))) return false;
    window.setV39GameState({
      enemies:state.enemies.map(unit => ({ ...(unit.id === attacker.id ? spendSupportSkillCounters(unit,attacker,skillRow,turn) : unit),
        ...(unit.id === targetUnit.id ? grantV39PersonalDefense(skillRow, attacker, turn) : {}),
        ...(unit.id === targetUnit.id && hasV39SkillEffect(skillRow,"遮断") ? {
          rayBlockExpiresAtTurn:resolveV39DeadlineTurn(turn,parseV39TurnCount(skillRow.効果時間,V39_DEFENSE_BALANCE.rayBlockDefaultTurns))
        } : {}),
        ...(unit.id === attacker.id ? { ap:apPaid ? currentAp(unit) : currentAp(unit)-apCost,
          currentAp:apPaid ? currentAp(unit) : currentAp(unit)-apCost, lastUsedAttack:text(skillRow.名前), lastActionTurn:turn } : {}) })),
      enemyCombatRuntime:{ ...state.enemyCombatRuntime, cooldownsByEnemyId:{ ...state.enemyCombatRuntime?.cooldownsByEnemyId,
        [attacker.id]:{ ...state.enemyCombatRuntime?.cooldownsByEnemyId?.[attacker.id],
          [text(skillRow.名前)]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(skillRow)) } } }
    }, { reason:"enemy-defense" });
    const placed=registerTurnMagic(ctx.data,attacker,null,skillRow,area,turn,targetTile);
    if(placed)turnMagic({placed});
    window.dispatchEvent(new CustomEvent("v39:combat-log", { detail:{
      summary:`${attacker.name}：${skillRow.名前} / ${defenseKind || skillRow.効果 || "遮断"}付与`, attackerId:attacker.id,
      skillName:skillRow.名前, target:targetUnit, entries:[] } }));
    if (!suppressEffect && window.__v39SuppressCombatEffects !== true) void window.playV39MapEffect?.({
      skillRow,attacker,attackerTile:attacker,tileX:targetUnit.x,tileY:targetUnit.y,
      motionTargets:targetUnit.id?[{targetId:targetUnit.id,x:targetUnit.x,y:targetUnit.y}]:[],
      areaTiles:resolveV39DefenseFootprint(ctx.data,targetUnit,skillRow),
      fitArea:isV39PlacedDefense(defenseKind)
    });
    return true;
  }
  const areaScale = buildAreaScaleMap(ctx.data, attacker, targetTile, skillRow,0,state);
  if (!areaScale.size) return false;
  if(!areaScale.grappleTargetId)targetUnit=combatRayUnits(state).find(unit=>v39UnitOccupiesTile(unit,areaScale.impact,ctx.data,state)
    && number(unit.hp,unit.currentHp)>0)||{...areaScale.impact,id:""};
  const stealthBreakTurn = currentV39TurnNumber(state);
  if(!matchesV39CurseTarget(skillRow,targetUnit))return false;
  const combatLog = [];
  const exposesDirectTarget = !!areaScale.grappleTargetId || resolveAreaType(skillRow) === "single" && resolveSplashSpec(skillRow).value <= 0;
  if (!suppressEffect && window.__v39SuppressCombatEffects !== true) void window.playV39MapEffect?.({
      skillRow, attacker,hitEntries:combatLog,
      attackerTile:areaScale.origin,
      ...attackEffectGeometry(ctx.data,attacker,skillRow,areaScale,targetTile,state),
      tileX:areaScale.impact.x,
      tileY:areaScale.impact.y,
      areaTiles:[...areaScale.keys()].map(key=>{const [x,y]=key.split(",").map(Number);return {x,y};}),
      splash:areaScale.grappleTargetId?0:resolveSplashSpec(skillRow).value
    });
  damagePlacedWalls(ctx.data, areaScale, attacker, skillRow, combatLog);
  const damageByUnitId = new Map();
  for (const player of state.players) {
    for (const unit of player?.factionState?.units || []) {
      if (!isV39UnitInWorld(unit,state.activeWorldId)) continue;
      const scale = unitAreaScale(areaScale, unit);
      if (scale === undefined || number(unit?.hp, unit?.currentHp) <= 0) continue;
    const damage = resolveAppliedAttackDamage({ attacker, target:unit, skillRow, scale, isCounter });
      damageByUnitId.set(text(unit.id), damage);
      const beforeHp = Math.max(0, number(unit?.hp, unit?.currentHp));
      combatLog.push({
        targetId:text(unit.id), targetName:text(unit.name), x:unit.x, y:unit.y,
        beforeHp, afterHp:postHitHp(beforeHp,damage), maxHp:Math.max(1, number(unit?.maxHp, beforeHp)),
        friendly:false, ...damage
      });
      logDamage(attacker, unit, skillRow, damage);
    }
  }
  const enemyDamageById = new Map();
  for (const enemy of state.enemies) {
    if (text(enemy.id) === text(attacker.id)) continue;
    if (attacker.nestId && enemy.nestId===attacker.nestId) continue;
    const scale = unitAreaScale(areaScale, enemy);
    if (scale === undefined || number(enemy?.hp, enemy?.currentHp) <= 0) continue;
    const damage = resolveAppliedAttackDamage({ attacker, target:enemy, skillRow, scale, isCounter });
    enemyDamageById.set(text(enemy.id), damage);
    const beforeHp = Math.max(0, number(enemy?.hp, enemy?.currentHp));
    combatLog.push({
      targetId:text(enemy.id), targetName:`${text(enemy.name)} Lv${integer(enemy.level, 1)}`, x:enemy.x, y:enemy.y,
      beforeHp, afterHp:postHitHp(beforeHp,damage), maxHp:Math.max(1, number(enemy?.maxHp, beforeHp)),
      friendly:false, ...damage
    });
    logDamage(attacker, enemy, skillRow, damage);
  }
  const villageDamageByUnitId = new Map();
  for (const guard of neutralVillageGuards(state)) {
    const scale = unitAreaScale(areaScale, guard);
    if (scale === undefined || number(guard?.hp, guard?.currentHp) <= 0) continue;
    const damage = resolveAppliedAttackDamage({ attacker, target:guard, skillRow, scale, isCounter });
    villageDamageByUnitId.set(text(guard.id), damage);
    const beforeHp = Math.max(0, number(guard?.hp, guard?.currentHp));
    combatLog.push({
      targetId:text(guard.id), targetName:text(guard.name), x:guard.x, y:guard.y,
      beforeHp, afterHp:postHitHp(beforeHp,damage), maxHp:Math.max(1, number(guard?.maxHp, beforeHp)),
      friendly:false, ...damage
    });
    logDamage(attacker, guard, skillRow, damage);
  }
  const applyHp = (unit, damage, options) => applyDirectDamage(unit,damage,skillRow,options);
  const players = state.players.map((player) => ({
    ...player,
    factionState:{
      ...player.factionState,
      units:(player?.factionState?.units || []).map((unit) => applyHp(
        unit,
        damageByUnitId.get(text(unit.id)),
        { directTarget:exposesDirectTarget && text(unit?.id) === text(targetUnit?.id) }
      ))
    }
  }));
  const enemies = state.enemies.map((enemy) => {
    if (text(enemy.id) === text(attacker.id)) {
      const ap = apPaid ? currentAp(enemy) : Math.max(0, currentAp(enemy)-apCost);
      const grantedGuard = resolveSkillGuard(skillRow, terrainAdjusted(attacker), { isCounter });
      return {
        ...enemy,
        ...(hpCost?{hp:number(enemy.hp,enemy.currentHp)-hpCost,currentHp:number(enemy.hp,enemy.currentHp)-hpCost}:{}),
        ap,
        currentAp:ap,
        actionPoint:ap,
        ...(!isCounter?{lastUsedAttack:text(skillRow?.名前)}:{}),
        lastStealthAttackTurn:stealthBreakTurn,
        lastStealthBreakTurn:stealthBreakTurn,
        lastStealthBreakReason:"attack",
        ...guardStatePatch(enemy, null, grantedGuard)
      };
    }
    return applyHp(
      enemy,
      enemyDamageById.get(text(enemy.id)),
      { directTarget:exposesDirectTarget && text(enemy?.id) === text(targetUnit?.id) }
    );
  });
  const neutralVillages = replaceNeutralVillageGuards(state, guard => applyDirectDamage(
    guard,
    villageDamageByUnitId.get(text(guard.id)),
    skillRow,
    { directTarget:exposesDirectTarget && text(guard?.id) === text(targetUnit?.id) }
  ));
  const attackedNestId = enemyTarget && text(enemyTarget?.nestId) !== text(attacker?.nestId) ? text(enemyTarget?.nestId) : "";
  const enemyNests = attackedNestId
    ? (state.enemyNests || []).map(nest => text(nest?.id) === attackedNestId ? {
      ...nest,
      lastAttackedByNestId:text(attacker?.nestId),
      lastNestCombatTurn:currentV39TurnNumber(state)
    } : nest)
    : state.enemyNests;
  const runtime=state.enemyCombatRuntime||{};
  const enemyCombatRuntime=isCounter?runtime:{...runtime,cooldownsByEnemyId:{...runtime.cooldownsByEnemyId,[text(attacker.id)]:{
    ...runtime.cooldownsByEnemyId?.[text(attacker.id)],
    [text(skillRow?.名前)]:resolveV39DeadlineTurn(currentV39TurnNumber(state),cooldownDurationTurns(skillRow)),
    ...bodyAttackTurnCooldown(skillRow,currentV39TurnNumber(state))
  }}};
  placeV39SkillFog(ctx.data,areaScale,skillRow,currentV39TurnNumber(state));
  placeV39PeriodZone(ctx.data,areaScale,skillRow,currentV39TurnNumber(state));
  applyV39AttackGroundDamage(ctx.data,areaScale,attacker,skillRow,currentV39TurnNumber(state),state);
  applyV39DeathBlade(ctx.data,attacker,combatLog);
  commitVillageCombatState(withSkillForcedMovement(state,{ ...clearDestroyedWallFacilities(state,ctx.data,players), enemies, neutralVillages, enemyNests, enemyCombatRuntime },ctx.data,attacker,skillRow,combatLog,
    {primaryId:targetUnit.id,spentHp:hpCost,isCounter,terrainReports:areaScale.achievementTerrainReports,target:targetUnit}), { reason:"enemy-combat-attack" });
  commitV39AttackFacilityDamage(areaScale,window);
  applyV39AttackIgnition(ctx.data,areaScale,attacker,skillRow,currentV39TurnNumber(state));
  const total = combatLog.reduce((sum, entry) => sum+entry.total, 0);
  const hits = combatLog.flatMap((entry) => (entry.hitResults || []).map(row => formatV39CombatHit(entry,row)));
  const revealed=exposeIllusion(areaScale.illusion,attacker);
  const outcome=revealed?'幻影に空振り・看破':`合計${total+(areaScale.groundDamageTotal||0)}${hits.length ? ` (対ユニット ${hits.join(",")})` : ""}`;
  const summary = `${text(attacker.name)} Lv${integer(attacker.level, 1)}：${text(skillRow?.名前)} / ${outcome} / AP-${apCost}${areaScale.groundSummary||''}`;
  window.dispatchEvent(new CustomEvent("v39:combat-log", { detail:{ summary, attackerName:`${text(attacker.name)} Lv${integer(attacker.level, 1)}`, attackerId:text(attacker.id), skillName:text(skillRow?.名前), apCost, target:{ x:targetUnit.x, y:targetUnit.y }, entries:combatLog, illusionReveal:revealed, enemyAction:true } }));
  if (!isCounter&&!revealed) window.dispatchEvent(new CustomEvent("v39:attack-resolved", {
    detail:{ attackerSide:"enemy", targetSide:state.enemies.some(unit=>unit.id===targetUnit.id) ? "enemy"
      : neutralVillageGuards(state).some(unit=>unit.id===targetUnit.id) ? "neutral-village" : "player",
      attackerId:text(attacker.id), targetUnitId:text(targetUnit.id), target:{ x:targetUnit.x, y:targetUnit.y }, skillRow, entries:combatLog }
  }));
  return true;
}

function performNeutralVillageGuardAttack({ villageId, guardId, targetEnemyId, targetUnitId, skillRow, suppressEffect = false, isCounter = false } = {}) {
  const ctx = activeRuntime();
  const state = window.getV39GameState?.({ includeWorlds:false });
  const village = (state?.neutralVillages || []).find(row => text(row?.id) === text(villageId));
  const attacker = (village?.defenseUnits || []).find(unit => text(unit?.id) === text(guardId));
  const target = state?.enemies?.find(enemy => text(enemy?.id) === text(targetEnemyId||targetUnitId))
    || v39VillageHostilePlayerUnits(state||{},village).find(unit=>text(unit.id)===text(targetUnitId||targetEnemyId));
  if (!ctx || !state || !village || !attacker || !target || !skillRow || !isV39UnitInWorld(attacker,state.activeWorldId) || number(attacker?.hp, attacker?.currentHp) <= 0 || number(target?.hp, target?.currentHp) <= 0) return false;
  if(!isCounter&&v39MinimumChargeDistance(skillRow))return false;
  if(!hasV39SkillWeapon(attacker,skillRow) || getV39ActionBlock(attacker,currentV39TurnNumber(state),'skill',skillRow))return false;
  const turn=currentV39TurnNumber(state);
  const cooldown=attacker.skillCooldownsByName;
  const {hpCost,block:paymentBlock}=resolveV39CombatPayment(attacker,skillRow,state);
  if(paymentBlock||!matchesV39CurseTarget(skillRow,target))return false;
  const deadline=isCounter?cooldown?.[text(skillRow.名前)]:resolveV39AttackCooldownDeadline(cooldown,skillRow);
  if(remainingV39Turns(deadline,turn)>0)return false;
  const defenseApCost=resolveAttackApCost(skillRow,attacker);
  if(currentAp(attacker)<defenseApCost)return false;
  const targetTile=attackTargetTile(ctx.data,attacker,target,skillRow,state);
  if(!targetTile)return false;
  const area=buildAreaScaleMap(ctx.data,attacker,targetTile,skillRow);
  if (!area.size) return false;
  const entries=[];
  damagePlacedWalls(ctx.data,area,attacker,skillRow,entries);
  const enemies = state.enemies.map(enemy => {
    const scale=unitAreaScale(area,enemy);
    if (scale===undefined || !isV39UnitInWorld(enemy,state.activeWorldId) || number(enemy.hp,enemy.currentHp)<=0) return enemy;
    const damage=resolveAppliedAttackDamage({attacker,target:enemy,skillRow,scale});
    const beforeHp=Math.max(0,number(enemy.hp,enemy.currentHp));
    entries.push({...damage,targetId:enemy.id,targetName:`${enemy.name} Lv${integer(enemy.level,1)}`,
      x:enemy.x,y:enemy.y,beforeHp,afterHp:postHitHp(beforeHp,damage),maxHp:enemy.maxHp,friendly:false});
    logDamage(attacker,enemy,skillRow,damage);
    return {...applyDirectDamage(enemy,damage,skillRow,{directTarget:true}),lastCombatTurn:currentV39TurnNumber()};
  });
  const players=state.players.map(player=>!isV39VillageHostileToPlayer(village,player.id)?player:{...player,factionState:{...player.factionState,units:player.factionState.units.map(unit=>{
    const scale=unitAreaScale(area,unit);if(scale===undefined||!isV39UnitInWorld(unit,state.activeWorldId)||number(unit.hp??unit.currentHp)<=0)return unit;
    const damage=resolveAppliedAttackDamage({attacker,target:unit,skillRow,scale,isCounter});
    const beforeHp=number(unit.hp??unit.currentHp);entries.push({...damage,targetId:unit.id,targetName:unit.name,x:unit.x,y:unit.y,beforeHp,afterHp:postHitHp(beforeHp,damage),maxHp:unit.maxHp,friendly:false});
    logDamage(attacker,unit,skillRow,damage);return {...applyDirectDamage(unit,damage,skillRow,{directTarget:unit.id===target.id}),lastCombatTurn:currentV39TurnNumber(state)};
  })}});
  const neutralVillages = replaceNeutralVillageGuards(state, (guard, sourceVillage) => (
    text(sourceVillage?.id) === text(villageId) && text(guard?.id) === text(guardId)
      ? { ...guard,ap:Math.max(0,currentAp(guard)-defenseApCost),currentAp:Math.max(0,currentAp(guard)-defenseApCost),
        ...(hpCost?{hp:number(guard.hp,guard.currentHp)-hpCost,currentHp:number(guard.hp,guard.currentHp)-hpCost}:{}),
        skillCooldownsByName:{...guard.skillCooldownsByName,[text(skillRow.名前)]:resolveV39DeadlineTurn(turn,cooldownDurationTurns(skillRow)),
          ...(!isCounter?bodyAttackTurnCooldown(skillRow,turn):{})},
        lastCombatTurn:turn, lastStealthAttackTurn:turn, lastStealthBreakTurn:turn, lastStealthBreakReason:"attack" }
      : guard
  ));
  if (!suppressEffect && window.__v39SuppressCombatEffects !== true) void window.playV39MapEffect?.({
    skillRow, attacker,hitEntries:entries, attackerTile:area.origin, tileX:area.impact.x, tileY:area.impact.y,
    ...attackEffectGeometry(ctx.data,attacker,skillRow,area,targetTile,state),
    areaTiles:[...area.keys()].map(key=>{const [x,y]=key.split(",").map(Number);return {x,y};}),splash:area.grappleTargetId?0:resolveSplashSpec(skillRow).value
  });
  placeV39SkillFog(ctx.data,area,skillRow,currentV39TurnNumber(state));
  placeV39PeriodZone(ctx.data,area,skillRow,currentV39TurnNumber(state));
  applyV39AttackGroundDamage(ctx.data,area,attacker,skillRow,currentV39TurnNumber(state),state);
  applyV39DeathBlade(ctx.data,attacker,entries);
  commitVillageCombatState(withSkillForcedMovement(state,{...clearDestroyedWallFacilities(state,ctx.data,players), enemies, neutralVillages,players },ctx.data,attacker,skillRow,entries,
    {primaryId:target.id,spentHp:hpCost,isCounter,terrainReports:area.achievementTerrainReports,target:targetTile}), { reason:"neutral-village-defense-attack" });
  commitV39AttackFacilityDamage(area);
  applyV39AttackIgnition(ctx.data,area,attacker,skillRow,currentV39TurnNumber(state));
  const total=entries.reduce((sum,entry)=>sum+entry.total,0);
  const hits = entries.flatMap(entry=>(entry.hitResults || []).map(hit => formatV39CombatHit(entry,hit)));
  window.dispatchEvent(new CustomEvent("v39:combat-log", { detail:{
    summary:`${text(attacker.name)}：${text(skillRow?.名前)} / 合計${total+(area.groundDamageTotal||0)}${hits.length ? ` (対ユニット ${hits.join(",")})` : ""}${area.groundSummary||''}`,
    attackerName:text(attacker.name), attackerId:text(attacker.id), skillName:text(skillRow?.名前), apCost:defenseApCost, target:area.impact, entries, villageAction:true
  } }));
  if(!isCounter)window.dispatchEvent(new CustomEvent("v39:attack-resolved", { detail:{
    attackerSide:"neutral-village", targetSide:state.enemies.some(unit=>unit.id===target.id)?"enemy":"player", attackerId:text(attacker.id), targetUnitId:text(entries[0]?.targetId), target:area.impact, skillRow, entries
  } }));
  return true;
}

function runNeutralVillageDefenseTurn() {
  const initial=window.getV39GameState?.({includeWorlds:false}),map=window.__v39FieldRuntime?.mapData;
  if(!initial||!map||(initial.activeWorldId||'surface')!=='surface')return {attacks:0,moves:0};
  const turn=currentV39TurnNumber(initial);let attacks=0,moves=0;
  for(const village of initial.neutralVillages||[]){
    if(village.abandoned)continue;
    const garrisonIds=new Set(selectV39BaseGarrisons(village.defenseUnits,[village],village.resourceOperations?.aiState?.garrisons).map(row=>row.unitId));
    for(const {id} of village.defenseUnits||[]){
      const live=window.getV39GameState({includeWorlds:false});
      const original=live.neutralVillages.find(row=>row.id===village.id)?.defenseUnits.find(unit=>unit.id===id);
      if(!original||original.tradeAssignment||Number(original.hp??original.currentHp)<=0||original.lastDefenseTurn>=turn)continue;
      const patchGuard=patch=>{const current=window.getV39GameState({includeWorlds:false});
        window.setV39GameState({neutralVillages:replaceNeutralVillageGuards(current,(unit,source)=>source.id===village.id&&unit.id===original.id?{...unit,...patch}:unit)},{reason:'village-defense-move'});};
      const safe=![...(initial.enemies||[]),...v39VillageHostilePlayerUnits(initial,village)].some(enemy=>Number(enemy.hp??enemy.currentHp)>0&&getHexDistance(enemy,village)<=npcDefense.villageDefenseRadius);
      const hp=safe&&getHexDistance(original,village)<=1&&Number(original.lastCombatTurn||0)<turn-1
        ?Math.min(Number(original.maxHp),Number(original.hp??original.currentHp)+Math.max(1,Math.floor(Number(original.maxHp)*npcDefense.safeRecoveryRate))):Number(original.hp??original.currentHp);
      const turnAp=applyV39RestraintApPenalty(original,resolveV39MaxAp(original,100));
      const restored=applyV39ControlTurnAp({...original,ap:turnAp},turn,{restored:true});
      const standing=standUpV39Unit(restored,turn);
      const ap=standing.ap;
      patchGuard({ap,currentAp:ap,actionPoint:ap,knockedDown:standing.knockedDown,lastDefenseTurn:turn,hp,currentHp:hp});
      if(v39GrappleTarget(original,live,map)){
        const upkeep=advanceV39Grapples(window.getV39GameState({includeWorlds:false}),turn,[original],{map});
        if(upkeep.logs.length){
          const {players,enemies,neutralVillages}=upkeep.state;
          window.setV39GameState({players,enemies,neutralVillages},{reason:'guard-grapple-upkeep'});
        }
      }
      if(standing.knockedDown)continue;
      for(let step=0;step<npcDefense.maximumActions;step++){
        const state=window.getV39GameState({includeWorlds:false}),guard=state.neutralVillages.find(v=>v.id===village.id)?.defenseUnits.find(u=>u.id===original.id);
        if(!guard||Number(guard.hp??guard.currentHp)<=0||getV39ActionBlock(guard,turn,'move'))break;
        const hostilePlayers=v39VillageHostilePlayerUnits(state,village),hostileIds=new Set(hostilePlayers.map(u=>u.id));
        const targets=[...(state.enemies||[]),...hostilePlayers].filter(enemy=>Number(enemy.hp??enemy.currentHp)>0&&enemy.state!=='死亡'
          &&getHexDistance(enemy,village)<=npcDefense.villageDefenseRadius
          &&(hostileIds.has(enemy.id)||enemy.aggressive===true||enemy.metadata?.aggressive===true||enemy.aggroTargetUnitId===guard.id)
          &&hasV39CaveLineOfSight(map,guard,enemy))
          .sort((a,b)=>getHexDistance(guard,a)-getHexDistance(guard,b)||text(a.id).localeCompare(text(b.id)));
        const target=targets[0],retreat=Number(guard.hp??guard.currentHp)/Math.max(1,Number(guard.maxHp))<npcDefense.retreatHpRate;
        const skill=target&&!retreat?resolveAttackRows(guard).find(row=>!isV39SupportSkill(row,guard)
          &&!v39MinimumChargeDistance(row)
          &&canV39UseGrappleAttack(guard,row,state,map,target.id)
          &&currentAp(guard)>=resolveAttackApCost(row,guard)
          &&remainingV39Turns(resolveV39AttackCooldownDeadline(guard.skillCooldownsByName,row),turn)<=0
          &&getV39UnitFootprintDistance(guard,target,map,state)<=resolveAttackRange(row,guard,map)):null;
        if(skill&&performNeutralVillageGuardAttack({villageId:village.id,guardId:guard.id,targetEnemyId:target.id,skillRow:skill})){attacks++;continue;}
        const stationed=garrisonIds.has(guard.id);
        const goal=target&&!retreat&&!stationed?target:village;
        if(stationed&&isV39GarrisonAtHome(guard,village))break;
        if(!target&&getHexDistance(guard,village)<=1)break;
        const occupied=collectV39MovementOccupancy(state,[guard.id],map).stopBlocked;
        const next=getHexNeighborCoords(map.w,map.h,guard.x,guard.y).filter(tile=>getV39UnitFootprint(guard,map,state,tile)
          .every(point=>!occupied.has(coordKey(point.x,point.y))&&canUnitEnterV39Tile(map,point.x,point.y,guard))
          &&getHexDistance(tile,village)<=npcDefense.villageDefenseRadius
          &&getHexDistance(tile,goal)<getHexDistance(guard,goal))
          .map(tile=>({...tile,cost:resolveV39FootprintStepCost(map,guard,guard,tile,state)}))
          .filter(tile=>tile.cost<=currentAp(guard)).sort((a,b)=>getHexDistance(a,goal)-getHexDistance(b,goal)||a.cost-b.cost)[0];
        if(!next)break;
        const ap=Math.max(0,currentAp(guard)-next.cost);patchGuard({x:next.x,y:next.y,position:[next.x,next.y],ap,currentAp:ap,actionPoint:ap,lastMovedTurn:turn});moves++;
      }
    }
  }
  return {attacks,moves};
}

function executeCounterAction({ attackerSide, attackerId, targetId } = {}) {
  const state = window.getV39GameState?.({ includeWorlds:false });
  if(isV39CastAttackLocked(state,attackerId,currentV39TurnNumber(state)))return false;
  const guardVillage=state?.neutralVillages.find(v=>v.defenseUnits?.some(u=>u.id===attackerId));
  if(guardVillage)return performNeutralVillageGuardAttack({villageId:guardVillage.id,guardId:attackerId,targetUnitId:targetId,skillRow:resolveCounterAttackRow(guardVillage.defenseUnits.find(u=>u.id===attackerId)),isCounter:true});
  const attacker = attackerSide === "enemy"
    ? state?.enemies?.find((unit) => text(unit.id) === text(attackerId))
    : state?.players?.flatMap((player) => player?.factionState?.units || []).find((unit) => text(unit.id) === text(attackerId));
  let target = state?.enemies?.find((unit) => text(unit.id) === text(targetId))
    || state?.players?.flatMap((player) => player?.factionState?.units || []).find((unit) => text(unit.id) === text(targetId));
  target ||= neutralVillageGuards(state).find(unit=>text(unit.id)===text(targetId));
  const skillRow = resolveCounterAttackRow(attacker);
  if (!attacker || !target || !skillRow || number(attacker?.hp, attacker?.currentHp) <= 0 || number(target?.hp, target?.currentHp) <= 0) return false;
  if(!hasV39SkillWeapon(attacker,skillRow) || getV39ActionBlock(attacker,currentV39TurnNumber(state),'skill',skillRow))return false;
  const apCost = resolveAttackApCost(skillRow, attacker);
  if (currentAp(attacker) < apCost) return false;
  if (attackerSide === "enemy") {
    return performEnemyAttack({ enemyId:text(attacker.id), targetUnitId:text(target.id), skillRow, apPaid:false, isCounter:true });
  }
  const player = state.players.find((row) => row?.factionState?.units?.some((unit) => text(unit.id) === text(attacker.id)));
  const map=activeRuntime()?.data;
  const targetTile=map&&attackTargetTile(map,attacker,target,skillRow,state);
  if(!targetTile)return false;
  return performAttack(targetTile, {
    playerId:player?.id,
    unitId:text(attacker.id),
    skillName:text(skillRow.名前),
    skillRow
  }, { apPaid:false, isCounter:true });
}

function handleCounter(event) {
  const detail = event?.detail || {};
  const state = window.getV39GameState?.({ includeWorlds:false });
  if(state?.gameSettings?.normalCounterattacksEnabled!==true)return;
  const attacker=state&&[...state.enemies,...state.players.flatMap(p=>p.factionState.units),...neutralVillageGuards(state)].find(unit=>unit.id===detail.attackerId);
  if(!state||!canTriggerMeleeCounter(detail.skillRow,attacker))return;
  const directEntry = (detail.entries || []).find((entry) => entry.friendly !== true && integer(entry.x) === integer(detail.target?.x) && integer(entry.y) === integer(detail.target?.y));
  if (!directEntry || number(directEntry.afterHp) <= 0 || !(directEntry.hitCount>0||directEntry.hitResults?.some(hit=>hit.hit)||number(directEntry.total)>0)) return;
  executeCounterAction({
    attackerSide:state.enemies.some(unit=>unit.id===directEntry.targetId)?"enemy":"player",
    attackerId:text(directEntry.targetId),
    targetId:text(detail.attackerId)
  });
}

function pruneCombatRuntime(turnNumber = currentV39TurnNumber(),ownerId) {
  const state = window.getV39GameState?.({ includeWorlds:false });
  if (!state) return;
  let changed = false;
  const players = state.players.map((player) => {
    if(ownerId!=null&&player.id!==ownerId)return player;
    const runtime = player.factionState.combatRuntime || {};
    const cooldownsByUnitId = {};
    for (const [unitId, cooldowns] of Object.entries(runtime.cooldownsByUnitId || {})) {
      const active = Object.fromEntries(Object.entries(cooldowns || {}).filter(([, expiresAtTurn]) => number(expiresAtTurn) > turnNumber));
      if (Object.keys(active).length) cooldownsByUnitId[unitId] = active;
      if (Object.keys(active).length !== Object.keys(cooldowns || {}).length) changed = true;
    }
    const activeEffectsByUnitId = {};
    const expiredTransformationByUnitId={};
    for (const [unitId, effects] of Object.entries(runtime.activeEffectsByUnitId || {})) {
      const active = (Array.isArray(effects) ? effects : []).filter((effect) => number(effect?.expiresAtTurn) > turnNumber);
      const expired=(Array.isArray(effects)?effects:[]).find(effect=>effect?.stackGroup==='transformation'&&number(effect?.expiresAtTurn)<=turnNumber);
      if(expired?.baseMaxHp && !active.some(effect=>effect?.stackGroup==='transformation'))expiredTransformationByUnitId[unitId]=expired;
      if (active.length) activeEffectsByUnitId[unitId] = active;
      if (active.length !== (Array.isArray(effects) ? effects.length : 0)) changed = true;
    }
    const units=player.factionState.units.map(unit=>{
      const next=expiredTransformationByUnitId[unit.id]
        ?scaleV39TransformationHp(unit,expiredTransformationByUnitId[unit.id].baseMaxHp):unit;
      if(next.generatedWeapon?.expiresAtTurn!=null && next.generatedWeapon.expiresAtTurn<=turnNumber){
        changed=true;
        return {...next,generatedWeapon:null};
      }
      return next;
    });
    return changed ? {
      ...player,
      factionState:{ ...player.factionState,units,
        combatRuntime:{ ...runtime, cooldownsByUnitId, activeEffectsByUnitId } }
    } : player;
  });
  if (changed) window.setV39GameState({ players }, { reason:"combat-timing-expired" });
}

// One tick per battle turn even when both sides have separate turn-start hooks.
function advanceSpringThunder(result,map,turn){
  const storm=map?.springThunder;
  if(!storm)return;
  if(turn>=storm.expiresAtTurn){delete map.springThunder;return;}
  if(turn<storm.nextTurn)return;
  const state=result.state;
  if((state.activeWorldId??"surface")!==(storm.worldId??"surface"))return;
  storm.nextTurn=turn+1;
  const owner=state.players.find(player=>player.id===storm.playerId);
  const attacker=owner?.factionState.units.find(unit=>unit.id===storm.casterId)??storm.caster;
  const skillRow={...storm.row,__automaticAttack:true,__singleHit:true};
  const entries=[];
  function strike(target){
    if(!isV39UnitInWorld(target,state.activeWorldId)||number(target.hp,target.currentHp)<=0)return target;
    const damage=resolveAppliedAttackDamage({attacker,target,skillRow});
    const next=applyDirectDamage(target,damage,skillRow);
    const entry={...damage,targetId:target.id,x:target.x,y:target.y,beforeHp:target.hp,afterHp:next.hp};
    entries.push(entry);
    result.logs.push({kind:"periodic-damage",status:skillRow.名前,targetId:target.id,
      damage:damage.total,beforeHp:entry.beforeHp,afterHp:entry.afterHp});
    return next;
  }
  const after={...state,enemies:(state.enemies??[]).map(strike),
    players:state.players.map(player=>player.id!==storm.playerId&&window.canV39AttackFaction?.(storm.playerId,player.id)===true
      ?{...player,factionState:{...player.factionState,units:player.factionState.units.map(strike)}}:player),
    neutralVillages:replaceNeutralVillageGuards(state,(guard,village)=>
      isV39VillageHostileToPlayer(village,storm.playerId)?strike(guard):guard)};
  if(!entries.length)return;
  const triggered=applyV39SkillTriggerCombat(state,after,attacker,skillRow,entries,{map,allowCounters:false});
  result.logs.push(...triggered.logs);
  result.state=triggered.state;
  result.changed=true;
}

function turnMagic(options){
  const map=activeRuntime()?.data??window.__v39FieldRuntime?.mapData;
  const state=window.getV39GameState?.({includeWorlds:false});
  if(!state||!map)return;
  const patch=resolveTurnMagic(state,map,{...options,
    hostile:(a,b)=>window.canV39AttackFaction?.(a,b)===true,
    strike(attacker,target,row){
      const skillRow={...row,対象:'敵',効果:'',__singleHit:true,__automaticAttack:true};
      const damage=resolveAppliedAttackDamage({attacker,target,skillRow});
      const next=applyDirectDamage(target,damage,skillRow);
      return {next,entry:{...damage,targetId:target.id,targetName:target.name,x:target.x,y:target.y,
        beforeHp:target.hp,afterHp:next.hp,maxHp:target.maxHp}};
    },
    log(attacker,row,entries){
      const details=entries.map(e=>e.targetName+' '+(e.status?e.status+' '+(e.amount||'耐性軽減'):e.total)
        +(e.illusionCheck?`（${e.illusionCheck.fooled?'誤認':'看破'}・誤認率${Math.round(e.illusionCheck.chance*100)}%）`:'')).join('、');
      window.dispatchEvent(new CustomEvent('v39:combat-log',{detail:{
        summary:row.名前+' / '+details,skillName:row.名前,attackerId:attacker.id,attackerName:attacker.name,entries
      }}));
    }
  });
  if(patch)window.setV39GameState(patch,{reason:'turn-magic'});
}

function resolveTurnSkillTriggers(turnNumber,ownerId) {
  const state=window.getV39GameState?.({includeWorlds:false});
  if(!state)return null;
  const map=activeRuntime()?.data;
  const result=advanceV39SkillTriggerTurn(state,turnNumber,{map,ownerId});
  advanceSpringThunder(result,map,turnNumber);
  if(result.changed)window.setV39GameState({players:result.state.players,enemies:result.state.enemies,
    neutralVillages:result.state.neutralVillages},{reason:'skill-trigger-turn'});
  return result;
}

function resolvePendingActions(turnNumber = currentV39TurnNumber(),ownerId) {
  if (!activeRuntime()) return;
  const state = window.getV39GameState?.({ includeWorlds:false });
  for (const player of state?.players || []) {
    if(ownerId!=null&&player.id!==ownerId)continue;
    for (const pending of Object.values(player?.factionState?.combatRuntime?.pendingActionsByUnitId || {})) {
      if (number(pending?.resolvesAtTurn) > turnNumber) continue;
      if(pending.aimAfterCast||isV39CastingMagic(pending.skillRow))continue;
      const caster = player.factionState.units.find(unit => text(unit.id) === text(pending.unitId));
      if (!caster) {
        clearPendingAction(player.id, text(pending.unitId), "cast-caster-missing");
        continue;
      }
      if (!isV39UnitInWorld(caster, state.activeWorldId)) continue;
      const resolved = performAttack(pending.target, {
        playerId:player.id,
        unitId:text(pending.unitId),
        skillName:text(pending.skillName),
        skillRow:pending.skillRow,
        targetUnitId:pending.grappleTargetId,
        defenseFacing:pending.defenseFacing || 0
      }, { apPaid:true, clearPending:true });
      if (!resolved) clearPendingAction(player.id, text(pending.unitId), "cast-failed");
    }
  }
}

function executeFactionAttack({ playerId, attackerId, targetUnitId, target, skillRow, apPaid = false, shares, chosen, defenseFacing, weatherChoice } = {}) {
    const state = window.getV39GameState?.({ includeWorlds:false });
    const targetUnit = state?.players?.flatMap(player => player?.factionState?.units || [])
      .find(unit => text(unit?.id) === text(targetUnitId))
      || state?.enemies?.find(unit => text(unit?.id) === text(targetUnitId))
      || neutralVillageGuards(state).find(unit=>text(unit.id)===text(targetUnitId));
    const owner=state?.players.find(p=>p.id===playerId),caster=owner?.factionState?.units?.find(u=>u.id===attackerId),pending=owner?.factionState?.combatRuntime?.pendingActionsByUnitId?.[attackerId];
    if(isV39RevenantDown(caster)||isV39RevenantDown(targetUnit))return false;
    if(pending?.aimAfterCast&&pending.skillName!==skillRow?.名前)return false;
    if(caster&&skillRow&&!pending&&!apPaid){
      const totalAp=resolveAttackApCost(skillRow,caster);
      if(totalAp>v39OpeningAp(caster,totalAp)){
        return canPreviewAttack(owner.factionState,caster,skillRow,state)
          &&queueCombatCast({unitId:attackerId,skillName:skillRow.名前,skillRow},caster,owner,state);
      }
    }
    const map=activeRuntime()?.data;
    const fieldCharge=map&&!map.getGachaSquadState&&caster&&targetUnit&&!requiresV39Grapple(skillRow)&&resolveV39ChargeSpec(skillRow);
    const chargeTile=fieldCharge?planV39ChargeAgainstUnit(state,map,caster,skillRow,perceivedTarget(map,caster,targetUnit,currentV39TurnNumber(state)))?.tile:null;
    if(fieldCharge&&!chargeTile)return false;
    const targetAtFootprint=!fieldCharge&&map&&caster&&targetUnit&&skillRow&&!isV39SlimeFusion(skillRow)
      ? attackTargetTile(map,caster,targetUnit,pending?.skillRow||skillRow,state) : null;
    const point = targetAtFootprint || chargeTile || (target && Number.isFinite(Number(target.x)) && Number.isFinite(Number(target.y))
      ? target
      : targetUnit ? { x:targetUnit.x, y:targetUnit.y } : null);
    if (!point || !text(playerId) || !text(attackerId) || !skillRow) return false;
    const effectiveRow=pending?.skillRow||skillRow;
    if(!canV39UseGrappleAttack(caster,effectiveRow,state,map,targetUnitId||pending?.grappleTargetId))return false;
    if(isV39CorpseTargetSkill(effectiveRow)&&(!map||!caster||!targetableTiles(map,caster,effectiveRow,state,targetUnitId).has(coordKey(point.x,point.y))))return false;
    if (caster && isV39WeaponGeneration(skillRow)) {
      const free=V39_GENERATED_WEAPON_SLOTS.find(slot=>slot&&canV39PlaceGeneratedWeapon(caster,slot)
        && !caster.equipment?.some(item=>item.slot===slot));
      return generateWeapon(state,owner,caster,skillRow,free || "");
    }
    if(pending?.aimAfterCast){
      if(!describeV39Cast(pending,state.timeline.turnNumber).ready)return false;
      return performAttack(point,{playerId,unitId:attackerId,skillName:pending.skillName,skillRow,releaseCast:true,shares,chosen,targetUnitId,defenseFacing,weatherChoice},{apPaid:true,clearPending:true});
    }
    if(caster&&!apPaid&&isV39CastingMagic(skillRow)&&castDurationTurns(skillRow)>0)return queueCombatCast({unitId:attackerId,skillName:skillRow.名前,skillRow},caster,owner,state);
    return performAttack(point, {
      playerId:text(playerId),
      unitId:text(attackerId),
      skillName:text(skillRow?.名前),
      skillRow,shares,chosen,targetUnitId,defenseFacing,weatherChoice
    }, { apPaid });
  }

let frenzyQueued=false,processingFrenzy=false;
const frenzyTurns=new Map();

function scheduleFrenzy(){
  if(frenzyQueued||processingFrenzy||window.getV39CombatMap)return;
  frenzyQueued=true;
  queueMicrotask(()=>{
    frenzyQueued=false;
    const map=activeRuntime()?.data;
    const state=window.getV39GameState?.({includeWorlds:false});
    if(!map||state?.timeline?.phase!=='player'||window.isV39TerritoryPlanning?.())return;
    runFactionFrenzy(state.activePlayerId,state,map);
  });
}

function runFactionFrenzy(playerId,state=window.getV39GameState({includeWorlds:false}),map=activeRuntime()?.data){
  const player=state.players.find(p=>p.id===playerId);
  if(!map||!player||processingFrenzy)return;
  const turn=currentV39TurnNumber(state);
  processingFrenzy=true;
  try{
    for(const unit of player.factionState.units){
      if(!isV39UnitInWorld(unit,state.activeWorldId)||frenzyTurns.get(unit.id)===turn||!isV39Frenzied(unit,turn))continue;
      frenzyTurns.set(unit.id,turn);
      if(attackSession?.unitId===unit.id)cancelAttack();
      runFrenzyActions(player.id,unit.id,turn,map);
    }
  }finally{processingFrenzy=false;}
}

function runFrenzyActions(playerId,id,turn,map){
  const usedFree=new Set();
  for(let step=0;step<12;step++){
    const state=window.getV39GameState({includeWorlds:false});
    const player=state.players.find(p=>p.id===playerId),faction=player?.factionState;
    const actor=faction?.units.find(u=>u.id===id);
    if(!isV39Frenzied(actor,turn)||isV39UnitWaiting(actor,turn)||getV39ActionBlock(actor,turn,'move')
      ||faction.combatRuntime?.pendingActionsByUnitId?.[id]||currentV39TurnNumber(state)!==turn)return;
    const distance=u=>getV39UnitFootprintDistance(actor,u,map,state);
    const target=[...(state.enemies||[]),
      ...state.players.filter(p=>p.id!==playerId&&window.canV39AttackFaction?.(playerId,p.id)).flatMap(p=>p.factionState.units),
      ...(state.neutralVillages||[]).filter(v=>isV39VillageHostileToPlayer(v,playerId)).flatMap(v=>v.defenseUnits||[])]
      .filter(u=>number(u.hp,u.currentHp)>0&&isV39UnitInWorld(u,state.activeWorldId)
        &&(player.isPlayer===false||window.isV39TileInCurrentVision?.(u.x,u.y)!==false&&window.isV39EntityDetected?.(u)!==false))
      .sort((a,b)=>distance(a)-distance(b))[0];
    if(!target)return;
    const row=resolveAttackRows(actor).find(skill=>!usedFree.has(skill.名前)&&!resolveV39RetreatPercent(skill)
      && !isV39ExplicitSelfTarget(skill)&&!isV39CorpseTargetSkill(skill)&&canPreviewAttack(faction,actor,skill,state)
      && (resolveV39ChargeSpec(skill)&&!requiresV39Grapple(skill)
        ?planV39ChargeAgainstUnit(state,map,actor,skill,perceivedTarget(map,actor,target,currentV39TurnNumber(state))):attackTargetTile(map,actor,target,skill,state)));
    if(row){
      if(resolveAttackApCost(row,actor)<=0)usedFree.add(row.名前);
      if(!executeFactionAttack({playerId,attackerId:id,targetUnitId:target.id,skillRow:row}))return;
      continue;
    }
    const moved=window.pursueV39FrenzyTarget?.(state,map,faction,actor,target);
    if(!moved)return;
    window.setV39GameState({players:state.players.map(p=>p.id===playerId?{...p,factionState:moved}:p)},{reason:'frenzy-move'});
  }
}

function installStyles() {
  const style = document.createElement("style");
  style.textContent = `
    #modeBanner [data-v39-defense-facing]{
      pointer-events:auto;display:block;margin:6px auto 0;padding:6px 10px;
      min-height:32px;max-width:100%;border:1px solid #73e0ff;border-radius:6px;
      background:#174653;color:#f2fbff;font-family:inherit;font-size:var(--font-body);
      font-weight:700;line-height:1.2;white-space:nowrap;cursor:pointer;
    }
    #modeBanner [data-v39-defense-facing]:hover{background:#246579}
    #modeBanner [data-v39-defense-facing]:focus-visible{outline:2px solid #ffe09a;outline-offset:2px}
    :is(#detailTechniqueList,.v39-gacha-battle-view) .action-technique.active{border-color:#e7c466}
    .v39-cast-status{padding:6px;border:1px solid #7ecfdd;border-radius:7px;background:#16303a;color:#c8f5fc}.v39-cast-status>div{display:flex;gap:5px;margin-top:4px}.v39-cast-status button{padding:5px 7px;border:1px solid #7ecfdd;border-radius:5px;background:#1b353e;color:#f0fcff;font:inherit}
  `;
  document.head.appendChild(style);
}

function install() {
  const techniqueList = document.getElementById("detailTechniqueList");
  if (!(techniqueList instanceof HTMLElement)) {
    window.setTimeout(install, 50);
    return;
  }
  installStyles();
  document.addEventListener("click",event=>{
    const button=event.target.closest?.("[data-v39-generated-weapon-move]");
    if (!button || window.isV39MapInputLocked?.() || window.isV39TerritoryPlanning?.()) return;
    const state=window.getV39GameState({includeWorlds:false});
    const player=state.players.find(owner=>owner.id===state.activePlayerId);
    const unit=player?.factionState?.units.find(member=>member.id===button.dataset.v39GeneratedWeaponMove);
    if (!getV39GeneratedWeapon(unit) || state.timeline.phase!=="player" || !isV39UnitInWorld(unit,state.activeWorldId)) return;
    openGeneratedWeaponSlots(unit);
  });
  document.addEventListener("click",event=>{
    const button=event.target.closest?.("[data-v39-sustain-cancel]");
    if (!button || window.isV39MapInputLocked?.() || window.isV39TerritoryPlanning?.()) return;
    const state=window.getV39GameState({includeWorlds:false});
    if (state.timeline.phase!=="player") return;
    const player=state.players.find(owner=>owner.id===state.activePlayerId);
    const {v39SustainUnit:unitId,v39SustainKey:key,v39SustainCancel:skillName}=button.dataset;
    const unit=player?.factionState.units.find(member=>member.id===unitId);
    if (!unit || !isV39UnitInWorld(unit,state.activeWorldId)) return;
    const factionState=cancelV39SustainedEffect(player,unitId,key,skillName,currentV39TurnNumber(state));
    if (factionState) window.setV39GameState({
      players:state.players.map(owner=>owner===player?{...owner,factionState}:owner)
    },{reason:"sustained-effect-cancel"});
  });
  techniqueList.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-v39-cast-release],[data-v39-cast-cancel]');
    if(!button)return;
    const state=window.getV39GameState({includeWorlds:false}),faction=activeFaction(),unit=selectedUnit(faction),pending=faction?.combatRuntime?.pendingActionsByUnitId?.[unit?.id];
    if(!pending?.aimAfterCast)return;
    event.preventDefault();event.stopPropagation();cancelAttack('cast-control');
    if(button.hasAttribute('data-v39-cast-cancel')){clearPendingAction(state.activePlayerId,unit.id,'cast-user-cancelled');showToast('解除しました（AP返還なし）');}
    else {selectedSkillName=pending.skillName;startAttack(pending.skillRow);}
  });
  window.addEventListener('v39:combat-log',event=>{
    const detail=event.detail||{};
    if(detail.castStarted||detail.combatActivity===false||!detail.skillName)return;
    const state=window.getV39GameState({includeWorlds:false});
    for(const player of state.players){const pending=player.factionState.combatRuntime?.pendingActionsByUnitId?.[detail.attackerId];if(pending?.aimAfterCast)clearPendingAction(player.id,detail.attackerId,'cast-other-action');}
  });
  techniqueList.addEventListener("click", (event) => {
    const selection=readV39SkillSelection(event.target,attackSession?.skillName);
    if(!selection)return;
    const {card:button,attackName:name,wasSelected}=selection;
    if(!name){
      cancelAttack("other-action-selected");
      return;
    }
    cancelAttack(wasSelected ? "attack-command-cancelled" : "skill-changed");
    if (wasSelected) return;
    if (button.classList.contains("unavailable")) {
      showToast(unavailableAttackReason(button.dataset.v39AttackName));
      return;
    }
    selectedSkillName = name;
    startAttack();
    renderActionPanel();
  }, true);
window.addEventListener("v39:tile-selected", (event) => {
    if (attackSession) executeAttack(event.detail);
  });
  window.addEventListener("pointermove", (event) => {
    if (!attackSession || attackSession.confirmedTarget || hoverFrame) return;
    hoverFrame = window.requestAnimationFrame(() => {
      hoverFrame = 0;
      if (!attackSession || attackSession.confirmedTarget) return;
      const tile = tileAtPointer(event);
      if (tile) previewAttackArea(tile);
    });
  }, true);
  window.addEventListener("v39:unit-selected", () => { cancelAttack("unit-changed"); scheduleActionPanel(); });
  window.addEventListener("v39:squad-detail-rendered", scheduleActionPanel);
  window.addEventListener("v39:game-state-changed", (event) => {
    if (event?.detail?.reason === "activity-log") return;
    scheduleFrenzy();
    if(attackSession){
      const state=window.getV39GameState({includeWorlds:false});
      if(state.activePlayerId!==attackSession.playerId||state.activeWorldId!==attackSession.worldId
        ||state.timeline.turnNumber!==attackSession.turnNumber||state.timeline.phase!=="player")
        cancelAttack("attack-context-changed");
    }
    scheduleActionPanel();
  });
  window.addEventListener("v39:turn-advanced", (event) => {
    const turnNumber = Math.max(1, integer(event?.detail?.turnNumber, currentV39TurnNumber()));
    if(event?.detail?.pendingActionsResolved!==true)resolvePendingActions(turnNumber);
    const state=window.getV39GameState?.({includeWorlds:false});
    const result=resolveTurnSkillTriggers(turnNumber);
    if(state&&result){
      for(const log of result.logs){
        if(['bleeding-damage','periodic-damage'].includes(log.kind)&&log.damage>0){
          const unit=[...(result.state.players||[]).flatMap(p=>p.factionState?.units||[]),...(result.state.enemies||[]),...(result.state.neutralVillages||[]).flatMap(v=>v.defenseUnits||[])].find(unit=>unit.id===log.targetId);
          if(unit)window.dispatchEvent(new CustomEvent('v39:unit-effect-feedback',{detail:{defer:true,worldId:unit.worldId||'surface',entries:[{targetId:unit.id,x:unit.x,y:unit.y,popupType:'dot',popupLabel:log.status||'出血',amount:log.damage,total:log.damage,beforeHp:log.beforeHp,afterHp:log.afterHp,maxHp:unit.maxHp}]}}));
        }
        playV39TriggerEffect(log);
        window.appendV39ActivityLog?.([state.activePlayerId],'スキル',formatV39SkillTriggerLog(log),log);
      }
    }
    pruneCombatRuntime(turnNumber);
    scheduleFrenzy();
    renderActionPanel();
  });
  window.addEventListener("v39:attack-resolved", handleCounter);
  window.addEventListener("v39:field-generated", () => cancelAttack("field-regenerated"));
  window.addEventListener("v39:save-loaded",()=>{frenzyTurns.clear();cancelAttack("attack-save-loaded");scheduleFrenzy();});
  window.addEventListener("keydown", (event) => { if (event.key === "Escape") cancelAttack(); }, true);
  window.startV39SelectedUnitAttack = startAttack;
  window.cancelV39SelectedUnitAttack = cancelAttack;
  window.executeV39AttackAt = (x, y) => executeAttack({ x, y });
  window.previewV39AttackAt = (x, y) => previewAttackArea({ x, y });
  window.computeV39AttackDamage = params => computeAttackDamage({
    state:window.getV39GameState?.({includeWorlds:false}),
    mapData:activeRuntime()?.data??null,
    ...(params || {}),
    attacker:terrainAdjusted(params?.attacker),
    target:terrainAdjusted(params?.target)
  });
  window.executeV39EnemyCombatAction = performEnemyAttack;
  // 操作中プレイヤーを切り替えず、NPC国家AIなどが既存の勢力戦闘処理を使う入口。
  window.executeV39FactionCombatAction = executeFactionAttack;
  window.runV39FactionFrenzy = runFactionFrenzy;
  window.executeV39NeutralVillageGuardCombatAction = performNeutralVillageGuardAttack;
  window.runV39NeutralVillageDefenseTurn = runNeutralVillageDefenseTurn;
  window.executeV39CounterAction = executeCounterAction;
  window.buildV39AttackAreaScaleMap = (attacker, target, skillRow) => {
    const ctx = activeRuntime();
    return ctx ? buildAreaScaleMap(ctx.data, attacker, target, skillRow) : new Map();
  };
  window.resolveV39PendingCombatActions = resolvePendingActions;
  window.resolveV39SustainedAreaAttacks = resolveSustainedTornadoTurn;
  window.resolveV39TurnMagic=turnMagic;
  window.getV39AttackSession = () => attackSession ? {
    unitId:attackSession.unitId, skillName:attackSession.skillName, range:attackSession.range,
    confirmedTarget:attackSession.confirmedTarget ? { ...attackSession.confirmedTarget } : null,
    rangeTileKeys:[...attackSession.rangeTiles.keys()]
  } : null;
  renderActionPanel();
}

function cursedEnemies(state,unit){
  const allies=state.players.find(p=>p.factionState.units.some(member=>member.id===unit.id))?.factionState.units??state.enemies;
  return combatRayUnits(state).filter(target=>!allies.includes(target)&&number(target.hp,target.currentHp)>0&&hasV39Curse(target));
}

function targetableTiles(map,unit,row,state,targetUnitId) {
  if(isV39SlimeFusion(row)){
    const targets=fusionTargets(state,map,unit,row);
    const tiles=window.splitReserveWorld?(targets.length?[unit]:[]):targets.flatMap(target=>getV39UnitFootprint(target,map,state));
    return new Map(tiles.map(tile=>[coordKey(tile.x,tile.y),tile]));
  }
  const tiles=attackRangeTiles(map,unit,row,state);
  if(requiresV39Grapple(row)||v39GrappleAttackTarget(unit,row,state,map))return tiles;
  // 地形変換はユニットの有無にかかわらず、変更できる地上マスだけを選べる。
  if(map.gachaAltitude&&isV39GachaForestTransform(row)){
    const transform=resolveV39TileTransformEffect(row,TERRAIN_DATA_ROWS);
    if(map.gachaAltitude(unit)>resolveAttackRange(row,unit,map,state))return new Map();
    for(const [key,tile] of tiles){
      if(!validateV39TileTransformEffect(map,tile.x,tile.y,transform,TERRAIN_DATA_ROWS).ok)tiles.delete(key);
      else tile.targetLevels=new Set([0]);
    }
    return tiles;
  }
  const weaponBuff=isV39ElementalWeaponBuff(row);
  if(map.gachaAltitude&&(weaponBuff||gachaTargetAltitude(row))&&!isAreaAttack(row,unit)){
    const levelsByTile=new Map();
    const allies=state.players.find(player=>player.factionState.units.some(member=>member.id===unit.id))?.factionState.units;
    const support=isV39SupportSkill(row,unit);
    for(const real of combatRayUnits(state)){
      const target=support?real:perceivedTarget(map,unit,real,currentV39TurnNumber(state));
      if(weaponBuff&&!allies?.includes(target))continue;
      const base=map.gachaAltitude(target);
      if(!support&&allies?.includes(target)||number(target.hp,target.currentHp)<=0||!matchesGachaAltitude(row,base))continue;
      for(const point of attackTargetFootprint(map,unit,target,row,state)){
        const key=coordKey(point.x,point.y);
        if(!tiles.has(key))continue;
        if(!levelsByTile.has(key))levelsByTile.set(key,new Set());
        for(let i=0;i<map.gachaBodyHeight(target,state);i++)levelsByTile.get(key).add(base+i);
      }
    }
    for(const [key,tile] of tiles){
      if(!levelsByTile.has(key))tiles.delete(key);
      else tile.targetLevels=levelsByTile.get(key);
    }
  }
  if(row.効果==='呪詛炸裂'){
    const occupied=new Set(cursedEnemies(state,unit).flatMap(target=>getV39UnitFootprint(target,map,state).map(tile=>coordKey(tile.x,tile.y))));
    return new Map([...tiles].filter(([key])=>occupied.has(key)));
  }
  if(isV39CorpseTargetSkill(row)){
    const corpseTiles=new Set(battlefieldCorpses(state).filter(corpse=>!targetUnitId||corpse.id===targetUnitId)
      .flatMap(corpse=>getV39UnitFootprint(corpse,map,state).map(tile=>coordKey(tile.x,tile.y))));
    return new Map([...tiles].filter(([key])=>corpseTiles.has(key)));
  }
  if(isV39ExplicitSelfTarget(row)){
    const key=coordKey(unit.x,unit.y);
    return tiles.has(key)?new Map([[key,tiles.get(key)]]):new Map();
  }
  if(!(map.gachaAltitude&&isAreaAttack(row,unit)))filterOwnTiles(tiles,map,unit,row,state);
  return tiles;
}

function canPreviewAttack(faction,unit,row,state,{releaseCast=false}={}) {
  if(unit.onceClassSkills?.includes(row.名前))return false;
  if(requiresV39Grapple(row)&&!canV39UseGrappleAttack(unit,row,state,activeRuntime()?.data))return false;
  const turn=currentV39TurnNumber(state);
  const timing=unitRuntimeState(faction,unit,row,turn);
  if(row.行動==="Q"&&(isV39Frenzied(unit,turn)||attackTimingBlock(unit,row,timing,{})))return false;
  return number(unit.hp,unit.currentHp)>0 && (!timing.pending||releaseCast) && timing.cooldownRemainingTurns<=0
    && !isV39UnitWaiting(unit,turn) && !getV39ActionBlock(unit,turn,'skill',row) && hasV39SkillWeapon(unit,row)
    && !getV39SkillCounterBlock(unit,row) && (releaseCast||currentAp(unit)>=v39OpeningAp(unit,resolveAttackApCost(row,unit)))
    && !resolveV39CombatPayment(unit,row,state).block;
}

return {install,executeFactionAttack,targetableTiles,isAreaAttack,fusionTargets,applyForcedSlimeSplits,attackTargetFootprint,canPreviewAttack,handleCounter,pruneCombatRuntime,resolvePendingActions,resolveTurnSkillTriggers,resolveSustainedTornadoTurn,clearPendingAction,applyDamageZones,
  turnMagic,performEnemyAttack,performAttack,performNeutralVillageGuardAttack,startAttack,runNeutralVillageDefenseTurn,buildAreaScaleMap};
}

createV39CombatRuntime(window,document).install();
