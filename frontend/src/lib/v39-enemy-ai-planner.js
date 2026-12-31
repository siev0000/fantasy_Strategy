import {hasAttackMethod} from "./v39-attack-methods.js";
import { toFiniteNumber as number } from "./finite-number.js";
import {getV39ActionBlock,isV39Frenzied,standUpV39Unit} from './v39-control-status.js';
import {resolveV39CombatPayment,matchesV39CurseTarget} from './v39-undead-effects.js';
import {canV39UseGrappleAttack,requiresV39Grapple} from './v39-restraint.js';
import {resolveV39ChargeSpec,v39MinimumChargeDistance} from './v39-charge-rules.js';
import {planV39ChargeAgainstUnit} from './v39-attack-movement.js';
import { isV39SupportSkill, resolveActionSkillRows, resolveAttackApCost, resolveAttackRange, resolveAttackRows } from "./v39-combat-engine.js";
import {v39OpeningAp} from "./v39-casting-rules.js";
import { getHexDistance, getHexNeighborCoords } from "./hex-grid.js";
import {resolveV39AttackCooldownDeadline} from "./v39-body-weapon-rules.js";
import {v39HazardRiskAt} from './v39-hazard-zones.js';
import { hasV39CaveLineOfSight, isV39UnitInWorld } from "./v39-cave-spatial-rules.js";
import { isDetectedByScout, resolveDetectionGroupSense, resolveDetectionScoutValue, resolveV39UnitVisionRange } from "./v39-detection-rules.js";
import { canUnitEnterV39Tile, resolveV39FootprintStepCost } from "./v39-terrain-traversal.js";
import {getV39UnitFootprint,getV39UnitFootprintDistance,v39FootprintKey} from "./v39-unit-footprint.js";
import {resolveV39TransformedUnitSiz} from "./v39-transformation.js";
import { DEFAULT_MAGIC_CAST_TURNS, parseV39TurnCount, remainingV39Turns, resolveV39DeadlineTurn } from "./v39-turn-timing.js";
import { mergeV39EnemyExplorationInformation, normalizeV39EnemyExplorerState } from "./v39-enemy-exploration.js";
import { resolveV39EnemyFleeHpRate, V39_ENEMY_AI_CONFIG } from "./v39-enemy-ai-config.js";
import { resolveV39MovementTiles, resolveV39MovementMultiplier, V39_SQUAD_MOVEMENT_BALANCE } from "./v39-gameplay-balance.js";
import { V39_CORPSE_EATING_BALANCE } from "./v39-gameplay-balance.js";
import { canV39UnitEatCorpses, v39GroundCorpseAmount, consumeV39GroundCorpse } from "./v39-corpse-eating-rules.js";
import { getGameDataRows } from "./game-data-registry.js";
import {isV39Undead} from "./v39-purification-rules.js";
import {applyV39DisasterMovementDamage} from './v39-disaster-damage.js';

const text = (value, fallback = "") => String(value ?? "").trim() || fallback;
const integer = (value, fallback = 0) => Math.floor(number(value, fallback));
const distance = getHexDistance;

// A worker may reuse terrain evaluations across snapshots of the same field.
const planningCaches = new WeakMap();

export function attachEnemyAiPlanningCache(mapData, cache) {
  planningCaches.set(mapData, cache);
}

function remember(cache, key, calculate, limit = 32768) {
  if (cache.has(key)) return cache.get(key);
  const value = calculate();
  if (cache.size >= limit) cache.delete(cache.keys().next().value);
  cache.set(key, value);
  return value;
}

function enemyLineOfSight(mapData, from, to, options) {
  const cache = planningCaches.get(mapData)?.sight;
  const calculate = () => hasV39CaveLineOfSight(mapData, from, to, options);
  if (!cache) return calculate();
  const key = JSON.stringify([from.x, from.y, to.x, to.y, options?.showWall === true]);
  return remember(cache, key, calculate);
}

function enemyDetectsTarget(options) {
  const { mapData, from, to, scout, stealth, distance, visionRange, inRange, gameSettings } = options;
  if (inRange === false) return false;
  const cache = planningCaches.get(mapData)?.detection;
  if (!cache) return isDetectedByScout(options);
  const key = JSON.stringify([from.x, from.y, to.x, to.y, scout, stealth, distance, visionRange, gameSettings]);
  return remember(cache, key, () => isDetectedByScout(options));
}

export function isAliveEnemyAiUnit(unit) {
  return number(unit?.hp, unit?.currentHp) > 0 && text(unit?.state || unit?.statusName, "生存") !== "死亡";
}

function coordKey(x, y) {
  return `${integer(x)},${integer(y)}`;
}

function visionRadius(enemy, mapData) {
  return resolveV39UnitVisionRange(enemy, mapData);
}

function chooseDeterministically(rows, enemyId, cycle) {
  if (!rows.length) return null;
  const source = `${String(enemyId)}:${Math.max(0, integer(cycle))}`;
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return rows[(hash >>> 0) % rows.length];
}

function canTrainAtNest(enemy, nest, turnNumber) {
  if (!nest || nest?.foodShortage === true || distance(enemy, nest) !== 0) return false;
  const interval = Math.max(1, integer(V39_ENEMY_AI_CONFIG.trainingTurnInterval, 3));
  const scheduledOffset = chooseDeterministically([...Array(interval).keys()], enemy?.id, 0);
  return (Math.max(0, integer(turnNumber)) % interval) === scheduledOffset;
}

function trainingPlan(enemy, nest, turnNumber) {
  const militaryLevel = Math.max(1, integer(nest?.militaryLevel ?? nest?.軍事Lv, 1));
  const expGain = militaryLevel*Math.max(0, integer(V39_ENEMY_AI_CONFIG.trainingExpPerMilitaryLevel, 10));
  return { type:"train", enemyId:text(enemy?.id), nestId:text(nest?.id), turnNumber, militaryLevel, expGain };
}

function nestFor(state, enemy) {
  return (state?.enemyNests || []).find(nest => text(nest?.id) === text(enemy?.nestId)) || null;
}

function territoryCenter(enemy, nest) {
  if (!nest) return { x:integer(enemy?.x), y:integer(enemy?.y) };
  return {
    x:integer(nest?.x, integer(enemy?.x)),
    y:integer(nest?.y, integer(enemy?.y))
  };
}

function territoryRadius(enemy, nest) {
  return nest ? Math.max(1, integer(nest?.territoryRadius, 1)) : 1;
}

function enemyMovementStat(enemy) {
  const candidates = [enemy?.status?.移動, enemy?.移動, enemy?.movement, enemy?.moveRange, enemy?.move];
  for (const value of candidates) {
    if (value === null || value === undefined || value === "") continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(1, Math.floor(parsed));
  }
  return V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile;
}

function pursuitLimit(enemy, nest, mapData) {
  const outside = enemy?.aggressive === true
    ? resolveV39MovementTiles(enemyMovementStat(enemy)*resolveV39MovementMultiplier(mapData))
    : 1;
  return territoryRadius(enemy, nest) + outside;
}

function castTurns(skillRow) {
  const wait = parseV39TurnCount(skillRow?.待機);
  return hasAttackMethod(skillRow,"魔法") ? Math.max(DEFAULT_MAGIC_CAST_TURNS, wait) : wait;
}

function nestsAreCompeting(state, attacker, target) {
  const attackerNest = nestFor(state, attacker);
  const targetNest = nestFor(state, target);
  if (!attackerNest || !targetNest || text(attackerNest.id) === text(targetNest.id)) return false;
  return distance(attackerNest, targetNest) <= territoryRadius(attacker, attackerNest) + territoryRadius(target, targetNest);
}

function targetsFor(state, enemy = null) {
  const players = (state?.players || []).flatMap(player => player?.factionState?.units || [])
    .filter(unit=>isAliveEnemyAiUnit(unit)&&isV39UnitInWorld(unit,state.activeWorldId));
  const villageGuards = (state?.neutralVillages || []).flatMap(village => (village?.defenseUnits || []).map(unit => ({
    ...unit,
    neutralVillageId:text(village?.id),
    ownerNeutralVillageId:text(village?.id)
  }))).filter(isAliveEnemyAiUnit);
  if (!enemy) return [...players, ...villageGuards];
  const competingEnemies = (state?.enemies || []).filter(target => text(target?.id) !== text(enemy?.id)
    && isAliveEnemyAiUnit(target)
    && nestsAreCompeting(state, enemy, target));
  return [...players, ...villageGuards, ...competingEnemies];
}

function selectEnemyTarget(state, enemy, targets, turnNumber, mapData) {
  if(enemy.villageIncidentTargetPlayerId) {
    const ids=new Set(state.players?.find(row=>row.id===enemy.villageIncidentTargetPlayerId)?.factionState?.units?.map(row=>row.id)||[]);
    targets=targets.filter(row=>ids.has(row.id));
  }
  if(isV39Undead(enemy))targets=targets.filter(target=>!isV39Undead(target)||target.id===enemy.aggroTargetUnitId);
  if(enemy.victoryGuard && enemy.victoryLandmarkKey) {
    const progress=(state.victoryLandmarksByTile?.[enemy.victoryLandmarkKey]
      ||state.explorationWorlds?.surface?.spatial?.victoryLandmarksByTile?.[enemy.victoryLandmarkKey])?.guardianByPlayerId||{};
    const guards=(state.enemies||[]).filter(unit=>unit.victoryLandmarkKey===enemy.victoryLandmarkKey);
    const peacefulIds=new Set((state.players||[]).filter(player=>progress[player.id]?.quest
      && !guards.some(guard=>player.factionState?.units?.some(unit=>unit.id===guard.aggroTargetUnitId)))
      .flatMap(player=>player.factionState?.units||[]).map(unit=>unit.id));
    targets=targets.filter(target=>!peacefulIds.has(target.id)||target.id===enemy.aggroTargetUnitId);
  }
  const nest = nestFor(state, enemy);
  const center = territoryCenter(enemy, nest);
  const limit = pursuitLimit(enemy, nest, mapData);
  const inPursuitArea = target => distance(target, center) <= limit;
  const frenzy=isV39Frenzied(enemy,turnNumber);
  const defense = nest
    ? targets.filter(target => distance(target, nest) <= 1).sort((a, b) => distance(enemy, a)-distance(enemy, b))[0]
    : null;
  if (!frenzy&&defense) return defense;
  const canRetaliate = enemy?.aggressive === true || V39_ENEMY_AI_CONFIG.passiveRetaliatesWhenAttacked;
  const remembered = canRetaliate
    ? targets.find(target => text(target?.id) === text(enemy?.aggroTargetUnitId))
    : null;
  if (!frenzy&&remembered && inPursuitArea(remembered)) return remembered;
  if (!frenzy&&enemy?.aggressive !== true && !nest) return null;
  const targetsByTile = new Map();
  for (const target of targets) {
    const key = coordKey(target?.x, target?.y);
    if (!targetsByTile.has(key)) targetsByTile.set(key, []);
    targetsByTile.get(key).push(target);
  }
  const enemyScout = resolveDetectionScoutValue(enemy,mapData);
  const visible = [];
  const visionRange = visionRadius(enemy, mapData);
  for (const group of targetsByTile.values()) {
    const targetDistance = distance(enemy, group[0]);
    if (targetDistance > visionRange || !enemyLineOfSight(mapData, enemy, group[0])) continue;
    const targetSense = resolveDetectionGroupSense(group, { turnNumber,mapData });
    if (!enemyDetectsTarget({
      scout:enemyScout,
      stealth:targetSense.stealth,
      distance:targetDistance,
      mapData,
      from:enemy,to:group[0],visionRange,
      inRange:true,
      gameSettings:state.gameSettings
    })) continue;
    visible.push(...group);
  }
  const candidates = frenzy ? visible : enemy?.aggressive === true
    ? visible.filter(inPursuitArea)
    : visible.filter(target => distance(target, center) <= territoryRadius(enemy, nest));
  return candidates.sort((a, b) => distance(enemy, a)-distance(enemy, b))[0] || null;
}

function enemyMoveStepCost(state,mapData,enemy,tile) {
  return resolveV39FootprintStepCost(mapData,{...enemy,status:{...enemy.status,移動:enemyMovementStat(enemy)}},enemy,tile,state);
}

function availableEnemyMoves(state, mapData, enemy) {
  if (!mapData?.grid) return [];
  const occupied = new Set([
    ...(state.enemies || []).filter(row => text(row.id) !== text(enemy.id) && isAliveEnemyAiUnit(row)),
    ...(state.players || []).flatMap(player => player?.factionState?.units || []).filter(unit=>isAliveEnemyAiUnit(unit)&&isV39UnitInWorld(unit,state.activeWorldId)),
    ...(state.neutralVillages || []).flatMap(village => village?.defenseUnits || []).filter(isAliveEnemyAiUnit),
    ...(state.settlements || [])
  ].flatMap(row=>getV39UnitFootprint(row,mapData,state).map(v39FootprintKey)));
  const cache = planningCaches.get(mapData)?.movement;
  // Remaining AP gates valid steps below, but does not change the terrain's AP cost.
  const profile = cache && JSON.stringify({ ...enemy, ap:undefined, currentAp:undefined, explorationState:undefined,
    movementSiz:resolveV39TransformedUnitSiz(enemy,state) });
  const steps = () => getHexNeighborCoords(mapData.w, mapData.h, enemy?.x, enemy?.y, mapData?.worldWrapEnabled !== false)
    .map(tile => ({ ...tile, cost:enemyMoveStepCost(state,mapData,enemy,tile), hazardRisk:v39HazardRiskAt(mapData,enemy,tile.x,tile.y) }));
  const neighbors = cache ? remember(cache, profile, steps, 2048) : steps();
  return neighbors.filter(tile => getV39UnitFootprint(enemy,mapData,state,tile).every(point=>!occupied.has(v39FootprintKey(point)))
    && Number.isFinite(tile.cost) && tile.cost <= number(enemy.ap)&&tile.hazardRisk<number(enemy.hp??enemy.currentHp)*0.5);
}

function movePlan(state, mapData, enemy, target, turnNumber, mode, stopDistance = 1, enemyPatch = {}) {
  const currentDistance = distance(enemy, target);
  if (mode === "toward" && currentDistance <= stopDistance) return null;
  const candidates = availableEnemyMoves(state, mapData, enemy)
    .map(tile => ({ ...tile, targetDistance:distance(tile, target) }))
    .filter(tile => mode === "away" ? tile.targetDistance > currentDistance : tile.targetDistance < currentDistance)
    .sort((a, b) => a.hazardRisk-b.hazardRisk || (mode === "away"
      ? b.targetDistance-a.targetDistance || a.cost-b.cost || a.key.localeCompare(b.key)
      : a.targetDistance-b.targetDistance || a.cost-b.cost || a.key.localeCompare(b.key)));
  const next = candidates[0];
  if (!next) return null;
  return {
    type:"move", enemyId:text(enemy.id), turnNumber,
    from:{ x:integer(enemy.x), y:integer(enemy.y) },
    to:{ x:next.x, y:next.y }, cost:next.cost, enemyPatch
  };
}

function waitPlan(enemy, turnNumber, enemyPatch = {}) {
  return { type:"wait", enemyId:text(enemy.id), turnNumber, enemyPatch };
}

function corpseFoodTargetFor(state, enemy, mapData, turn, target) {
  if (!canV39UnitEatCorpses(enemy, getGameDataRows("クラス")) || target || enemy.fleeState?.active
    || enemy.territoryAssaultOnly || enemy.lastCorpseMealTurn >= turn
    || number(enemy.ap) < V39_CORPSE_EATING_BALANCE.apCost
    || state.enemyCombatRuntime?.pendingActionsByEnemyId?.[enemy.id]) return null;
  const threats = targetsFor(state, enemy);
  if (threats.some(unit => unit.id === enemy.aggroTargetUnitId && distance(enemy,unit)<=visionRadius(enemy,mapData))) return null;
  if (threats.some(unit => distance(enemy,unit) <= V39_CORPSE_EATING_BALANCE.dangerDistanceTiles
    && hasV39CaveLineOfSight(mapData,enemy,unit) && isDetectedByScout({
      scout:resolveDetectionScoutValue(enemy,mapData),
      stealth:resolveDetectionGroupSense([unit],{turnNumber:turn,mapData}).stealth,
      distance:distance(enemy,unit),mapData,from:enemy,to:unit,
      visionRange:visionRadius(enemy,mapData),inRange:distance(enemy,unit)<=visionRadius(enemy,mapData),gameSettings:state.gameSettings
    }))) return null;
  return Object.entries(state.groundLootByTile || {})
    .filter(([, loot]) => v39GroundCorpseAmount(loot) >= V39_CORPSE_EATING_BALANCE.resourceAmount)
    .map(([key]) => { const [x,y]=key.split(",").map(Number);return {key,x,y,targetDistance:distance(enemy,{x,y})}; })
    .filter(tile => Number.isInteger(tile.x) && Number.isInteger(tile.y) && tile.targetDistance<=visionRadius(enemy,mapData)
      && canUnitEnterV39Tile(mapData,tile.x,tile.y,enemy) && hasV39CaveLineOfSight(mapData,enemy,tile))
    .sort((a,b)=>a.targetDistance-b.targetDistance||a.key.localeCompare(b.key))[0] || null;
}

function lootTargetFor(state, enemy, mapData) {
  return Object.keys(state.groundLootByTile || {})
    .map(key => {
      const [x, y] = key.split(",").map(Number);
      return { x, y, key, targetDistance:distance(enemy, { x, y }) };
    })
    .filter(row => Number.isFinite(row.x) && Number.isFinite(row.y) && row.targetDistance <= visionRadius(enemy, mapData))
    .sort((a, b) => a.targetDistance-b.targetDistance || a.key.localeCompare(b.key))[0] || null;
}

function rebelTerritoryTargetFor(state, enemy) {
  if (enemy?.territoryAssaultOnly !== true) return null;
  const originalOwnerId = text(enemy?.rebelPlayerId);
  return Object.entries(state?.territoryOwnerByTile || {})
    .map(([key, ownerId]) => {
      const [x, y] = key.split(",").map(Number);
      const territory = state?.territoryStateByTile?.[key] || {};
      return { key, ownerId:text(ownerId), x, y, hp:number(territory?.hp, territory?.maxHp || 100), raided:territory?.raided === true };
    })
    .filter(row => Number.isFinite(row.x) && Number.isFinite(row.y) && row.ownerId && row.hp > 0 && !row.raided)
    .sort((left, right) => Number(right.ownerId === originalOwnerId)-Number(left.ownerId === originalOwnerId)
      || distance(enemy, left)-distance(enemy, right)
      || left.key.localeCompare(right.key))[0] || null;
}

function rebelTerritoryPlan(state, mapData, enemy, turnNumber) {
  const target = rebelTerritoryTargetFor(state, enemy);
  if (!target) return waitPlan(enemy, turnNumber, { fleeState:null, fleeDecisionMade:true });
  if (distance(enemy, target) > 0) {
    return movePlan(state, mapData, enemy, target, turnNumber, "toward", 0, { fleeState:null, fleeDecisionMade:true })
      || waitPlan(enemy, turnNumber, { fleeState:null, fleeDecisionMade:true });
  }
  const cooldowns = state.enemyCombatRuntime?.cooldownsByEnemyId?.[text(enemy.id)] || {};
  const skillRows = resolveAttackRows(enemy).filter(skillRow => !isV39SupportSkill(skillRow, enemy)
    && !requiresV39Grapple(skillRow)
    && !v39MinimumChargeDistance(skillRow)
    && resolveAttackApCost(skillRow, enemy) <= number(enemy?.ap)
    && remainingV39Turns(resolveV39AttackCooldownDeadline(cooldowns,skillRow), turnNumber) <= 0);
  const skillRow = chooseDeterministically(skillRows, enemy.id, turnNumber);
  return skillRow
    ? { type:"attack-territory", enemyId:text(enemy.id), turnNumber, tileKey:target.key, skillRow, skillName:text(skillRow?.名前), requiresSync:true, enemyPatch:{ fleeState:null, fleeDecisionMade:true } }
    : waitPlan(enemy, turnNumber, { fleeState:null, fleeDecisionMade:true });
}

function terrainLabel(tile) {
  if (tile && typeof tile === "object") return text(tile.name || tile.type || tile.terrain || tile.key, "不明");
  return text(tile, "不明");
}

function groundFoodNames(state, enemy, tileKey) {
  const cargo = state?.groundLootByTile?.[tileKey]?.cargo || state?.groundLootByTile?.[tileKey];
  const foodKeys = new Set(enemy?.foodResourceKeys || state?.foodResourceKeys || []);
  return Object.entries(cargo?.resourcesByType || {})
    .filter(([name, amount]) => foodKeys.has(text(name)) && number(amount) > 0)
    .map(([name]) => text(name));
}

function factionFoodNames(state, enemy, ownerId) {
  const player = (state?.players || []).find(row => text(row?.id) === text(ownerId));
  if (!player) return [];
  const foodKeys = new Set(enemy?.foodResourceKeys || state?.foodResourceKeys || []);
  const names = new Set();
  for (const settlement of player?.factionState?.settlements || []) {
    for (const [name, amount] of Object.entries(settlement?.foodStockByType || {})) {
      if (foodKeys.has(text(name)) && number(amount) > 0) names.add(text(name));
    }
  }
  return [...names];
}

function visibleExplorerTiles(mapData, enemy, radius) {
  const calculate = () => {
    const tiles = [];
    for (let y = 0; y < integer(mapData?.h); y += 1) for (let x = 0; x < integer(mapData?.w); x += 1) {
      const tile = { x, y };
      if (distance(enemy, tile) <= radius && hasV39CaveLineOfSight(mapData, enemy, tile, { showWall:true })) tiles.push(tile);
    }
    return tiles;
  };
  const cache = planningCaches.get(mapData)?.exploration;
  if (!cache) return calculate();
  return remember(cache, JSON.stringify([enemy.x, enemy.y, radius]), calculate, 512);
}

function observeForExplorer(state, mapData, enemy, turnNumber) {
  const current = normalizeV39EnemyExplorerState(enemy?.explorationState);
  if (!current.active) return null;
  const radius = visionRadius(enemy, mapData);
  const terrainByTile = {};
  const territoryByTile = {};
  const foodCandidatesByTile = {};
  const visitedTileKeys = [];
  for (const { x, y } of visibleExplorerTiles(mapData, enemy, radius)) {
    const key = coordKey(x, y);
    visitedTileKeys.push(key);
    terrainByTile[key] = terrainLabel(mapData?.grid?.[y]?.[x]);
    const ownerId = text(state?.territoryOwnerByTile?.[key]);
    if (ownerId) territoryByTile[key] = ownerId;
    const foodNames = groundFoodNames(state, enemy, key);
    if (foodNames.length) foodCandidatesByTile[key] = { type:"ground-food", foodNames };
    const territoryFoodNames = factionFoodNames(state, enemy, ownerId);
    if (ownerId && territoryFoodNames.length) foodCandidatesByTile[key] = { type:"food-territory", ownerId, foodNames:territoryFoodNames };
  }
  const visibleSettlements = (state?.settlements || []).filter(row => distance(enemy, row) <= radius);
  const visibleNests = (state?.enemyNests || []).filter(row => text(row?.id) !== text(enemy?.nestId) && distance(enemy, row) <= radius);
  const nearbyUnits = [
    ...(state?.enemies || []).filter(row => text(row?.id) !== text(enemy?.id)),
    ...targetsFor(state)
  ].filter(row => isAliveEnemyAiUnit(row) && distance(enemy, row) <= radius && enemyLineOfSight(mapData,enemy,row));
  const unitsByTile = new Map();
  for (const unit of nearbyUnits) {
    const key = coordKey(unit?.x, unit?.y);
    if (!unitsByTile.has(key)) unitsByTile.set(key, []);
    unitsByTile.get(key).push(unit);
  }
  const visibleUnits = [];
  for (const group of unitsByTile.values()) {
    const targetSense = resolveDetectionGroupSense(group, { turnNumber,mapData });
    if (enemyDetectsTarget({
      scout:resolveDetectionScoutValue(enemy,mapData),
      stealth:targetSense.stealth,
      distance:distance(enemy, group[0]),
      mapData,
      from:enemy,to:group[0],visionRange:visionRadius(enemy,mapData),
      gameSettings:state.gameSettings,
      inRange:true
    })) visibleUnits.push(...group);
  }
  const enemyIds = new Set((state?.enemies || []).map(row => text(row?.id)));
  for (const row of visibleUnits.filter(row => enemyIds.has(text(row?.id)) && text(row?.nestId) !== text(enemy?.nestId))) {
    const key = coordKey(row?.x, row?.y);
    foodCandidatesByTile[key] ||= { type:"creature", unitIds:[] };
    foodCandidatesByTile[key].unitIds = [...new Set([...(foodCandidatesByTile[key].unitIds || []), text(row?.id)].filter(Boolean))];
  }
  const information = mergeV39EnemyExplorationInformation(current.information, {
    terrainByTile,
    territoryByTile,
    settlementIds:visibleSettlements.map(row => text(row?.id || row?.settlementId)),
    nestIds:visibleNests.map(row => text(row?.id)),
    unitIds:visibleUnits.map(row => text(row?.id)),
    foodCandidatesByTile,
    visitedTileKeys
  });
  return {
    ...current,
    mode:current.mode !== "raid" && Object.keys(information.foodCandidatesByTile).length ? "return" : current.mode,
    maxDistance:Math.max(current.maxDistance, distance(enemy, nestFor(state, enemy) || enemy)),
    information,
    lastObservedTurn:integer(turnNumber)
  };
}

function explorerMovePlan(state, mapData, enemy, nest, turnNumber, explorerState) {
  if (!nest || !explorerState?.active) return null;
  if (explorerState.mode === "raid") {
    const [targetX, targetY] = text(explorerState.targetTileKey).split(",").map(Number);
    const target = { x:targetX, y:targetY };
    const territory = state?.territoryStateByTile?.[explorerState.targetTileKey];
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)
      || !text(state?.territoryOwnerByTile?.[explorerState.targetTileKey])
      || territory?.raided === true) {
      return waitPlan(enemy, turnNumber, { explorationState:{ ...explorerState, mode:"search", targetTileKey:"" } });
    }
    if (distance(enemy, target) === 0) {
      const skillRows = resolveActionSkillRows(enemy).filter(row => !isV39SupportSkill(row, enemy) && resolveAttackApCost(row, enemy) <= number(enemy?.ap));
      const skillRow = chooseDeterministically(skillRows, enemy.id, turnNumber);
      return skillRow
        ? { type:"attack-territory", enemyId:text(enemy.id), turnNumber, tileKey:explorerState.targetTileKey, skillRow, skillName:text(skillRow?.名前), requiresSync:true, enemyPatch:{ explorationState:explorerState } }
        : waitPlan(enemy, turnNumber, { explorationState:explorerState });
    }
    return movePlan(state, mapData, enemy, target, turnNumber, "toward", 0, { explorationState:explorerState })
      || waitPlan(enemy, turnNumber, { explorationState:explorerState });
  }
  if (explorerState.mode === "return") {
    if (distance(enemy, nest) === 0) return waitPlan(enemy, turnNumber, { explorationState:explorerState });
    return movePlan(state, mapData, enemy, nest, turnNumber, "toward", 0, { explorationState:explorerState })
      || waitPlan(enemy, turnNumber, { explorationState:explorerState });
  }
  const visited = new Set(explorerState.information?.visitedTileKeys || []);
  const candidates = availableEnemyMoves(state, mapData, enemy)
    .filter(tile => distance(tile, nest) <= explorerState.searchRadius)
    .map(tile => ({ ...tile, nestDistance:distance(tile, nest), visited:visited.has(tile.key) }))
    .sort((left, right) => Number(left.visited)-Number(right.visited)
      || right.nestDistance-left.nestDistance
      || left.cost-right.cost
      || left.key.localeCompare(right.key));
  const next = chooseDeterministically(candidates.filter(row => row.visited === candidates[0]?.visited && row.nestDistance === candidates[0]?.nestDistance), enemy.id, turnNumber)
    || candidates[0];
  if (!next) return waitPlan(enemy, turnNumber, { explorationState:explorerState });
  return {
    type:"move", enemyId:text(enemy.id), turnNumber,
    from:{ x:integer(enemy.x), y:integer(enemy.y) }, to:{ x:next.x, y:next.y }, cost:next.cost,
    enemyPatch:{ explorationState:explorerState }
  };
}

function attackSkillsFor(state, enemy, target, turnNumber, mapData) {
  const cooldowns = state.enemyCombatRuntime?.cooldownsByEnemyId?.[text(enemy.id)] || {};
  const targetDistance = getV39UnitFootprintDistance(enemy,target,mapData,state);
  const hp=number(enemy.hp??enemy.currentHp);
  // 同じ位置から同じ相手への射線は、射程を満たした最初の候補で一度だけ調べる。
  let visible;
  function hasTargetInSight(){
    if(visible===undefined){
      const targets=getV39UnitFootprint(target,mapData,state);
      visible=getV39UnitFootprint(enemy,mapData,state).some(from=>
        targets.some(to=>hasV39CaveLineOfSight(mapData,from,to)));
    }
    return visible;
  }
  return resolveActionSkillRows(enemy).filter(skillRow => !isV39SupportSkill(skillRow, enemy)
    && canV39UseGrappleAttack(enemy,skillRow,state,mapData,target.id)
    && !resolveV39CombatPayment(enemy,skillRow,state,hp).block
    && matchesV39CurseTarget(skillRow,target)
    && !getV39ActionBlock(enemy,turnNumber,'skill',skillRow)
    && v39OpeningAp(enemy,resolveAttackApCost(skillRow,enemy)) <= number(enemy.ap)
    && (resolveV39ChargeSpec(skillRow)&&!requiresV39Grapple(skillRow)
      ? mapData?.grid&&planV39ChargeAgainstUnit(state,mapData,enemy,skillRow,target)
      : resolveAttackRange(skillRow, enemy, mapData) >= targetDistance)
    && hasTargetInSight()
    && remainingV39Turns(resolveV39AttackCooldownDeadline(cooldowns,skillRow), turnNumber) <= 0);
}

export function inspectEnemyAiState(state, enemyId, turnNumber, mapData = null) {
  const enemy = (state?.enemies || []).find(row => text(row?.id) === text(enemyId));
  if (!state || !enemy) return null;
  const nest = nestFor(state, enemy);
  const center = territoryCenter(enemy, nest);
  const radius = territoryRadius(enemy, nest);
  const limit = pursuitLimit(enemy, nest, mapData);
  const targets = targetsFor(state, enemy);
  const target = selectEnemyTarget(state, enemy, targets, turnNumber, mapData);
  const hp = Math.max(0, number(enemy?.hp, enemy?.currentHp));
  const maxHp = Math.max(1, number(enemy?.maxHp, enemy?.status?.HP || 1));
  const hpRate = hp / maxHp;
  const fleeThreshold = resolveV39EnemyFleeHpRate(enemy);
  const runtime = state.enemyCombatRuntime || {};
  const pending = runtime.pendingActionsByEnemyId?.[text(enemy.id)] || null;
  const cooldowns = runtime.cooldownsByEnemyId?.[text(enemy.id)] || {};
  const lastActionTurn = integer(runtime.lastActionTurnByEnemyId?.[text(enemy.id)]);
  const targetDistance = target ? distance(enemy, target) : null;
  const attackSkills = target ? attackSkillsFor(state, enemy, target, turnNumber, mapData) : [];
  const lootTarget = lootTargetFor(state, enemy, mapData);
  const corpseFood = corpseFoodTargetFor(state, enemy, mapData, turnNumber, target);
  const explorer = normalizeV39EnemyExplorerState(enemy?.explorationState);
  const rebelTarget = rebelTerritoryTargetFor(state, enemy);
  const militaryLevel = nest ? Math.max(1, integer(nest?.militaryLevel ?? nest?.軍事Lv, 1)) : 0;
  const trainingEligible = canTrainAtNest(enemy, nest, turnNumber);
  let decision = "待機";
  let reason = "索敵対象、回収対象、帰還条件がありません";
  if (!isAliveEnemyAiUnit(enemy)) { decision="死亡"; reason="HPが0または死亡状態です"; }
  else if (pending) { decision=`発動待機: ${text(pending.skillName, "名称未設定")}`; reason=`残り${remainingV39Turns(pending.resolvesAtTurn, turnNumber)}ターン`; }
  else if (lastActionTurn >= turnNumber) { decision="行動済み"; reason=`ターン${lastActionTurn}の行動を完了しています`; }
  else if (enemy?.territoryAssaultOnly === true) { decision=rebelTarget && distance(enemy, rebelTarget) === 0 ? "領土を攻撃" : rebelTarget ? "領土へ進軍" : "攻撃対象領土なし"; reason=rebelTarget ? `${rebelTarget.key}の領土を最優先します（逃走なし）` : "攻撃可能な領土がありません"; }
  else if (enemy?.fleeState?.active === true) { decision=nest ? "巣へ逃走" : "敵対対象から逃走"; reason=`HP率${Math.round(hpRate*100)}% / 逃走基準${Math.round(fleeThreshold*100)}%`; }
  else if (nest && hpRate <= fleeThreshold && distance(enemy, nest) > 1) { decision="巣へ逃走予定"; reason=`HP率が逃走基準${Math.round(fleeThreshold*100)}%以下です`; }
  else if (!nest && hpRate <= fleeThreshold && enemy?.fleeDecisionMade !== true) { decision="逃走予定"; reason=`HP率が逃走基準${Math.round(fleeThreshold*100)}%以下です`; }
  else if (target && attackSkills.length) { decision=`攻撃: ${text(chooseDeterministically(attackSkills, enemy.id, turnNumber)?.名前, "攻撃")}`; reason=`${text(target.name, target.id)}が射程内、AP・CT条件を満たします`; }
  else if (target) { decision=targetDistance > 1 ? "標的へ追跡" : "攻撃できず待機"; reason=`${text(target.name, target.id)}を認識中ですが、射程・AP・CTを満たす行動Aがありません`; }
  else if (corpseFood) { decision=corpseFood.targetDistance<=1 ? "死体資源を食べる" : "死体資源へ移動"; reason=`安全を確認して ${corpseFood.key} の死体資源を食べます`; }
  else if (lootTarget) { decision=lootTarget.targetDistance === 0 ? "地上物資を回収" : "地上物資へ移動"; reason=`索敵内の残留品 ${lootTarget.key} を確認しています`; }
  else if (explorer.active && explorer.mode === "raid") { decision="食料領土を襲撃"; reason=`報告済みの食料候補 ${explorer.targetTileKey} へ向かいます`; }
  else if (explorer.active && explorer.mode === "return") { decision="探索報告のため帰還"; reason="食料候補の発見または食料不足解消により所属巣へ戻ります"; }
  else if (explorer.active) { decision="食料探索"; reason=`縄張り中心から最大${explorer.searchRadius}マスを探索します`; }
  else if (trainingEligible) { decision="訓練"; reason=`平時訓練 / 軍事Lv${militaryLevel}`; }
  else if (distance(enemy, center) > radius) { decision="縄張りへ帰還"; reason=`縄張り中心から${distance(enemy, center)}マス、縄張り半径${radius}です`; }
  else { decision="縄張り内を徘徊"; reason="攻撃・逃走・回収・帰還の優先条件がありません"; }
  return {
    enemyId:text(enemy.id), name:text(enemy.name, enemy.id), level:integer(enemy.level, 1),
    x:integer(enemy.x), y:integer(enemy.y), hp, maxHp, hpRate, ap:number(enemy.ap), maxAp:number(enemy.maxAp, 100),
    aggressive:enemy?.aggressive === true,
    retaliating:enemy?.aggressive !== true
      && V39_ENEMY_AI_CONFIG.passiveRetaliatesWhenAttacked
      && !!text(enemy?.aggroTargetUnitId),
    decision, reason,
    visionRadius:visionRadius(enemy, mapData), scout:resolveDetectionScoutValue(enemy,mapData),
    targetId:text(target?.id), targetName:text(target?.name, target?.id), targetDistance,
    aggroTargetUnitId:text(enemy?.aggroTargetUnitId), attackSkillNames:attackSkills.map(row => text(row?.名前)).filter(Boolean),
    hasNest:!!nest, nestId:text(nest?.id), nestName:text(nest?.name, nest?.id), nestDistance:nest ? distance(enemy, nest) : null,
    militaryLevel, trainingEligible,
    trainingExp:trainingEligible ? militaryLevel*Math.max(0, integer(V39_ENEMY_AI_CONFIG.trainingExpPerMilitaryLevel, 10)) : 0,
    territoryCenter:center, territoryRadius:radius, pursuitLimit:limit,
    fleeThreshold, fleeState:enemy?.fleeState || null, fleeDecisionMade:enemy?.fleeDecisionMade === true,
    isRebel:enemy?.isRebel === true, neverFlee:enemy?.neverFlee === true, territoryAssaultOnly:enemy?.territoryAssaultOnly === true,
    lastActionTurn, pendingSkillName:text(pending?.skillName), pendingTurns:pending ? remainingV39Turns(pending.resolvesAtTurn, turnNumber) : 0,
    cooldowns:Object.fromEntries(Object.entries(cooldowns).map(([name, deadline]) => [name, remainingV39Turns(deadline, turnNumber)]).filter(([, turns]) => turns > 0))
  };
}

export function precomputeEnemyAiCandidates(state, mapData, turnNumber, enemy) {
  // Prepare terrain and line-of-sight candidates using the same planner as the enemy turn.
  const targets = targetsFor(state, enemy);
  selectEnemyTarget(state, enemy, targets, turnNumber, mapData);
  if (normalizeV39EnemyExplorerState(enemy.explorationState).active) visibleExplorerTiles(mapData, enemy, visionRadius(enemy, mapData));
  availableEnemyMoves(state, mapData, enemy);
}

export function planNextEnemyAction(state, mapData, turnNumber) {
  const ordered = (state?.enemies || []).filter(isAliveEnemyAiUnit)
    .sort((left, right) => text(left?.id).localeCompare(text(right?.id), "ja", { numeric:true }));
  const enemy = ordered.find(row => {
    const id = text(row?.id);
    return !state.enemyCombatRuntime?.pendingActionsByEnemyId?.[id]
      && number(row.ap) > 0
      && integer(state.enemyCombatRuntime?.lastActionTurnByEnemyId?.[id]) < turnNumber;
  });
  if (!enemy) return null;
  const id = text(enemy.id);
  if(enemy.knockedDown)return {type:standUpV39Unit(enemy,turnNumber)===enemy?'wait':'stand-up',enemyId:id,turnNumber};
  if(getV39ActionBlock(enemy,turnNumber,'move'))return {type:'wait',enemyId:id,turnNumber};
  const inspection = inspectEnemyAiState(state, id, turnNumber, mapData);
  const targets = targetsFor(state, enemy);
  const nest = nestFor(state, enemy);
  const frenzy=isV39Frenzied(enemy,turnNumber);
  const hpRate = number(enemy?.hp, enemy?.currentHp) / Math.max(1, number(enemy?.maxHp, enemy?.status?.HP || 1));
  const activeFlee = enemy?.fleeState?.active === true;
  const observedExplorerState = observeForExplorer(state, mapData, enemy, turnNumber);
  let action = null;

  if (!frenzy&&enemy?.territoryAssaultOnly === true) action = rebelTerritoryPlan(state, mapData, enemy, turnNumber);

  const fleeThreshold = resolveV39EnemyFleeHpRate(enemy);
  if (!frenzy&&!action && enemy?.neverFlee !== true && nest && (activeFlee || hpRate <= fleeThreshold)) {
    if (distance(enemy, nest) <= 1) {
      if (activeFlee) action = waitPlan(enemy, turnNumber, { fleeState:null });
    } else {
      action = movePlan(state, mapData, enemy, nest, turnNumber, "toward", 1, { fleeState:{ active:true, type:"nest", startedAtTurn:turnNumber } }) || waitPlan(enemy, turnNumber);
    }
  } else if (!frenzy&&!action && enemy?.neverFlee !== true && !nest && (activeFlee || hpRate <= fleeThreshold)) {
    if (!activeFlee) {
      const target = [...targets].sort((a, b) => distance(enemy, a)-distance(enemy, b))[0] || null;
      action = target
        ? movePlan(state, mapData, enemy, target, turnNumber, "away", 0, { fleeDecisionMade:true, fleeState:{ active:true, type:"open", targetUnitId:text(target.id), extraMoveRemaining:1 } })
          || waitPlan(enemy, turnNumber, { fleeDecisionMade:true, fleeState:{ active:true, type:"open", targetUnitId:text(target.id), extraMoveRemaining:1 } })
        : waitPlan(enemy, turnNumber, { fleeDecisionMade:true });
    } else {
      const target = targets.find(row => text(row?.id) === text(enemy?.fleeState?.targetUnitId));
      if (!target) action = waitPlan(enemy, turnNumber, { fleeState:null });
      else if (distance(enemy, target) <= visionRadius(enemy, mapData)) action = movePlan(state, mapData, enemy, target, turnNumber, "away", 0, { fleeState:{ ...enemy.fleeState, extraMoveRemaining:1 } }) || waitPlan(enemy, turnNumber);
      else if (integer(enemy?.fleeState?.extraMoveRemaining) > 0) action = movePlan(state, mapData, enemy, target, turnNumber, "away", 0, { fleeState:{ ...enemy.fleeState, extraMoveRemaining:0 } }) || waitPlan(enemy, turnNumber);
      else action = waitPlan(enemy, turnNumber, { fleeState:null });
    }
  }

  if (!frenzy&&!action && nest && enemy?.cargoFull === true) {
    const returning = observedExplorerState
      ? { ...observedExplorerState, mode:"return" }
      : normalizeV39EnemyExplorerState({ active:true, mode:"return", nestId:text(nest.id) });
    action = distance(enemy, nest) === 0
      ? waitPlan(enemy, turnNumber, { explorationState:returning })
      : movePlan(state, mapData, enemy, nest, turnNumber, "toward", 0, { explorationState:returning }) || waitPlan(enemy, turnNumber, { explorationState:returning });
  }

  const target = action ? null : selectEnemyTarget(state, enemy, targets, turnNumber, mapData);
  if(frenzy&&!target)return waitPlan(enemy,turnNumber);
  if (!action && !target) {
    const food = corpseFoodTargetFor(state, enemy, mapData, turnNumber, target);
    if (food) action = food.targetDistance<=1
      ? { type:"eat-corpse",enemyId:id,turnNumber,tileKey:food.key,requiresSync:true }
      : movePlan(state,mapData,enemy,food,turnNumber,"toward",1);
  }
  if (!action && !target) {
    const loot = lootTargetFor(state, enemy, mapData);
    if (loot?.targetDistance === 0) action = { type:"recover-loot", enemyId:id, turnNumber, tileKey:loot.key, requiresSync:true };
    else if (loot) action = movePlan(state, mapData, enemy, loot, turnNumber, "toward", 0);
    if (!action && observedExplorerState) action = explorerMovePlan(state, mapData, enemy, nest, turnNumber, observedExplorerState);
    if (!action && canTrainAtNest(enemy, nest, turnNumber)) action = trainingPlan(enemy, nest, turnNumber);
    if (!action) {
      const center = territoryCenter(enemy, nest);
      if (distance(enemy, center) > territoryRadius(enemy, nest)) action = movePlan(state, mapData, enemy, center, turnNumber, "toward", 0, { aggroTargetUnitId:"" });
      else {
        const candidates = availableEnemyMoves(state, mapData, enemy)
          .filter(tile => distance(tile, center) <= territoryRadius(enemy, nest))
          .sort((a, b) => a.key.localeCompare(b.key));
        const next = chooseDeterministically(candidates, id, turnNumber);
        if (next) action = { type:"move", enemyId:id, turnNumber, from:{ x:integer(enemy.x), y:integer(enemy.y) }, to:{ x:next.x, y:next.y }, cost:next.cost, enemyPatch:{ fleeState:null } };
      }
    }
    if (!action) action = waitPlan(enemy, turnNumber);
  }

  if (!action && target) {
    const skillRow = chooseDeterministically(attackSkillsFor(state, enemy, target, turnNumber, mapData), id, turnNumber);
    if (!skillRow) action = movePlan(state, mapData, enemy, target, turnNumber, "toward") || waitPlan(enemy, turnNumber);
    else {
      const totalAp=resolveAttackApCost(skillRow,enemy),apCost=v39OpeningAp(enemy,totalAp);
      const delay = Math.max(totalAp>apCost?1:0,castTurns(skillRow));
      action = delay > 0
        ? { type:"queue-attack", enemyId:id, targetUnitId:text(target.id), turnNumber, skillRow, skillName:text(skillRow?.名前), delay, apCost,
            ...(totalAp>apCost?{apRemaining:totalAp-apCost}:{}) }
        : { type:"attack", enemyId:id, targetUnitId:text(target.id), turnNumber, skillRow, skillName:text(skillRow?.名前), requiresSync:true };
    }
  }

  // 索敵情報は、攻撃・移動・待機のいずれかを決めてから行動計画へ載せる。
  if (!action) action = waitPlan(enemy, turnNumber);
  if (observedExplorerState) action.enemyPatch = { ...(action.enemyPatch || {}), explorationState:observedExplorerState };

  const decisionByType = {
    move:inspection?.decision === "縄張り内を徘徊" ? "縄張り内を徘徊" : inspection?.decision,
    wait:"攻撃できず待機",
    "recover-loot":"地上物資を回収",
    "eat-corpse":"死体資源を食べる",
    train:"訓練",
    "attack-territory":`領土攻撃: ${text(action?.skillName)}`,
    "queue-attack":`発動開始: ${text(action?.skillName)}`,
    attack:`攻撃: ${text(action?.skillName)}`
  };
  return { ...action, inspection, decision:text(decisionByType[action?.type], inspection?.decision), reason:text(inspection?.reason) };
}

export function finishEnemyApAction(before, state, plan) {
  const id = text(plan.enemyId);
  const previous = (before.enemies || []).find(enemy => text(enemy.id) === id);
  const current = (state.enemies || []).find(enemy => text(enemy.id) === id);
  // APを消費した移動・攻撃だけ続行する。無料行動や失敗は無限反復しない。
  const canContinue = ["move", "attack", "attack-territory"].includes(plan.type)
    && isAliveEnemyAiUnit(current) && number(current.ap) > 0 && number(current.ap) < number(previous?.ap);
  return {
    ...state.enemyCombatRuntime,
    lastActionTurnByEnemyId:{
      ...state.enemyCombatRuntime?.lastActionTurnByEnemyId,
      [id]:canContinue ? integer(before.enemyCombatRuntime?.lastActionTurnByEnemyId?.[id]) : plan.turnNumber
    }
  };
}

export function applyEnemyPlanToSimulation(state, plan) {
  if (!state || !plan) return state;
  const id = text(plan.enemyId);
  if (!(state.enemies || []).some(enemy => text(enemy?.id) === id && isAliveEnemyAiUnit(enemy))) return state;
  if (plan.type === "eat-corpse") {
    const enemy = state.enemies.find(unit=>unit.id===id);
    if (!canV39UnitEatCorpses(enemy,getGameDataRows("クラス"))) return state;
    const patch = consumeV39GroundCorpse(state,id,plan.tileKey,plan.turnNumber);
    if (!patch) return state;
    return {...state,...patch,enemyCombatRuntime:{...state.enemyCombatRuntime,
      lastActionTurnByEnemyId:{...state.enemyCombatRuntime?.lastActionTurnByEnemyId,[id]:plan.turnNumber}}};
  }
  const runtime = {
    ...(state.enemyCombatRuntime || {}),
    pendingActionsByEnemyId:{ ...(state.enemyCombatRuntime?.pendingActionsByEnemyId || {}) },
    lastActionTurnByEnemyId:{ ...(state.enemyCombatRuntime?.lastActionTurnByEnemyId || {}) },
    cooldownsByEnemyId:{ ...(state.enemyCombatRuntime?.cooldownsByEnemyId || {}) }
  };
  runtime.lastActionTurnByEnemyId[id] = plan.turnNumber;
  let enemies = state.enemies || [];
  if (plan.type === "move") {
    enemies = enemies.map(enemy => text(enemy?.id) === id ? applyV39DisasterMovementDamage({
      ...enemy, ...(plan.enemyPatch || {}),
      ap:Math.max(0, number(enemy.ap)-number(plan.cost)),
      currentAp:Math.max(0, number(enemy.ap)-number(plan.cost)),
      actionPoint:Math.max(0, number(enemy.ap)-number(plan.cost)),
      lastMovedTurn:plan.turnNumber
    },[plan.to],state,plan.turnNumber).unit : enemy);
  } else if (plan.type === "stand-up") {
    enemies = enemies.map(enemy => text(enemy?.id) === id ? standUpV39Unit(enemy,plan.turnNumber) : enemy);
    if(!enemies.find(enemy=>text(enemy?.id)===id)?.knockedDown)delete runtime.lastActionTurnByEnemyId[id];
  } else if (plan.type === "wait") {
    enemies = enemies.map(enemy => text(enemy?.id) === id ? { ...enemy, ...(plan.enemyPatch || {}) } : enemy);
  } else if (plan.type === "queue-attack") {
    enemies = enemies.map(enemy => text(enemy?.id) === id ? {
      ...enemy, ...(plan.enemyPatch || {}),
      ap:Math.max(0, number(enemy.ap)-number(plan.apCost)),
      currentAp:Math.max(0, number(enemy.ap)-number(plan.apCost))
    } : enemy);
    runtime.pendingActionsByEnemyId[id] = {
      enemyId:id, targetUnitId:text(plan.targetUnitId), skillRow:plan.skillRow, skillName:text(plan.skillName),
      startedTurn:plan.turnNumber, resolvesAtTurn:resolveV39DeadlineTurn(plan.turnNumber, plan.delay), apCost:plan.apCost,
      ...(plan.apRemaining>0?{unitId:id,aimAfterCast:true,apPaid:false,apRemaining:plan.apRemaining,apCost:plan.apCost+plan.apRemaining}:{}),
      origin:(()=>{const unit=enemies.find(u=>u.id===id);return {x:unit.x,y:unit.y,worldId:unit.worldId||'surface'};})()
    };
  }
  if (!["move", "wait", "queue-attack"].includes(plan.type) && plan.enemyPatch) {
    enemies = enemies.map(enemy => text(enemy?.id) === id ? { ...enemy, ...plan.enemyPatch } : enemy);
  }
  const result = { ...state, enemies, enemyCombatRuntime:runtime };
  result.enemyCombatRuntime = finishEnemyApAction(state, result, plan);
  return result;
}
