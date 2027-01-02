import {isV39GrappleMovementBlocked} from './v39-restraint.js';
import {reducedMovement} from './v39-class-effects.js';
import {timedMovementBonus} from './v39-timed-modifiers.js';
import {preparationLossModifiers} from './v39-ability-damage.js';
import {getHexDistance} from './hex-grid.js';
import { getGameDataRows, normalizeGameDataReference, readGameDataNumber } from "./game-data-registry.js";
import {v39HazardMovementMultiplier} from './v39-hazard-zones.js';
import {resolveV39CityRoadAtTile} from './v39-city-development.js';
import {applyV39CityAura} from './v39-city-aura.js';
import { v39WallStepHeight } from "./v39-defense-rules.js";
import {resolveV39FriendlyWallMovePercent} from './v39-wall-effects.js';
import {getV39Rubble} from './v39-terrain-destruction.js';
import { resolveV39BaseMoveApCost, V39_SQUAD_MOVEMENT_BALANCE, V39_FLIGHT_BALANCE } from "./v39-gameplay-balance.js";
import {resolveV39SpatialDistortionPercent} from './v39-spatial-distortion.js';
import { canV39EnterFactionTerritory,hasV39ActiveTreaty } from "./v39-diplomacy-rules.js";
import {resolveV39DisasterMovementPenalty} from './v39-disaster-movement.js';
import {resolveV39StormFlightLoss,resolveV39ColdWaveMovementLoss} from './v39-storm-effects.js';
import {resolveV39GravityMovementEffect} from './v39-gravity-effects.js';
import {getV39UnitFootprint,isV39FootprintOnMap,v39FootprintKey} from './v39-unit-footprint.js';

const text = value => String(value ?? "").trim();
const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const terrainByName = new Map(getGameDataRows("地形")
  .map(row => [text(row?.地形), row])
  .filter(([name]) => name));

function unitNamedCapabilities(unit) {
  return new Set([unit?.acquiredSkillNames, unit?.abilities, unit?.traits]
    .flat()
    .map(value => text(value?.name ?? value?.名前 ?? value))
    .filter(Boolean));
}

export function resolveV39UnitCapabilityValue(unit, capabilityName) {
  const key = text(capabilityName);
  if (!key) return 0;
  if (unitNamedCapabilities(unit).has(key)) return Number.POSITIVE_INFINITY;
  return Math.max(
    number(unit?.[key]),
    number(unit?.status?.[key]),
    number(unit?.skillLevels?.[key]),
    number(unit?.resistances?.[key])
  );
}

function parseCondition(value) {
  const source = text(value);
  const match = source.match(/^(.+?):\s*(-?\d+(?:\.\d+)?)$/u);
  return {
    name:text(match?.[1] ?? source),
    minimum:match ? number(match[2]) : 1
  };
}

export function inspectV39TerrainTraversal(unit, terrainName) {
  const name = text(terrainName);
  const row = terrainByName.get(name) || null;
  const rawCondition = normalizeGameDataReference(row?.移動条件);
  if (!row || !rawCondition) return { allowed:true, terrainName:name, conditions:[], matchedCondition:"" };
  const conditions = rawCondition.split("|").map(parseCondition).filter(condition => condition.name);
  const matched = conditions.find(condition => resolveV39UnitCapabilityValue(unit, condition.name) >= condition.minimum);
  return {
    allowed:!!matched,
    terrainName:name,
    conditions,
    matchedCondition:matched?.name || ""
  };
}

export function resolveV39TileTerrainName(mapData, x, y) {
  if (mapData?.lavaMap?.[y]?.[x]) return "溶岩";
  const special = text(mapData?.specialMap?.[y]?.[x]);
  return terrainByName.has(special) ? special : text(mapData?.grid?.[y]?.[x]);
}

export function canUnitEnterV39Tile(mapData, x, y, unit) {
  if(getV39Rubble(mapData,x,y))return false;
  if(mapData?.hegemonyInterior&&mapData.grid?.[y]?.[x]==="岩壁")return false;
  if (mapData?.isUnderground && mapData.grid?.[y]?.[x] !== "洞窟") return false;
  return inspectV39TerrainTraversal(unit, resolveV39TileTerrainName(mapData, x, y)).allowed;
}

// 移動値は旧データの表記揺れも受ける。AIとプレイヤー操作で同じAP計算を使う。
export function resolveV39UnitMovementValue(unit,{minimum=1}={}) {
  const candidates = [unit?.status?.移動, unit?.移動, unit?.movement, unit?.moveRange, unit?.move];
  for (const value of candidates) {
    if (value === null || value === undefined || value === "") continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(minimum, Math.floor(parsed));
  }
  return V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile;
}

export function resolveV39UnitFlightValue(unit) {
  const candidates = [unit?.status?.飛行, unit?.飛行, unit?.skillLevels?.飛行];
  for (const value of candidates) {
    if (value === null || value === undefined || value === "") continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return 0;
}

export function resolveV39UnitWeatherMovement(unit,map,points=[unit]){
  const penalty=resolveV39DisasterMovementPenalty(map,unit,points);
  const flight=resolveV39UnitFlightValue(unit);
  const stormFlightLoss=flight>0?resolveV39StormFlightLoss(map,unit,points):0;
  const coldWaveLoss=resolveV39ColdWaveMovementLoss(map,unit,points);
  const gravity=resolveV39GravityMovementEffect(map,points);
  const reduction=flight>0?penalty.flightReduction:penalty.movementReduction;
  return {movement:Math.max(0,resolveV39UnitMovementValue(unit)*(1-reduction)-coldWaveLoss-gravity.movementLoss),
    flight:gravity.flightBlocked?0:Math.max(0,flight*(1-penalty.flightReduction)-stormFlightLoss-coldWaveLoss),
    ...penalty,stormFlightLoss,coldWaveLoss,gravityMovementLoss:gravity.movementLoss,gravityFlightBlocked:gravity.flightBlocked};
}

// 1ヘックス移動の共通AP。高低差、飛行、地形移動コストをここで一元判定する。
function findFearSource(state,sourceId,worldId){
  const matches=u=>u.id===sourceId&&(u.hp??u.currentHp)>0&&(u.worldId??'surface')===worldId;
  for(const player of state.players??[]){
    const source=player.factionState?.units?.find(matches);
    if(source)return source;
  }
  const enemy=state.enemies?.find(matches);
  if(enemy)return enemy;
  for(const village of state.neutralVillages??[]){
    const source=village.defenseUnits?.find(matches);
    if(source)return source;
  }
}

function fearApproachMultiplier(unit,state,from,to){
  const fear=unit?.controlStatuses?.恐怖;
  if(!fear?.sourceId||!(fear.expiresAtTurn>state?.timeline?.turnNumber))return 1;
  const source=findFearSource(state,fear.sourceId,unit.worldId??'surface');
  return source&&getHexDistance(to,source)<getHexDistance(from,source)?1.5:1;
}

export function resolveV39UnitMovementStepCost(mapData, fromX, fromY, toX, toY, unit = null, movementState = null) {
  const fromXValue = Math.floor(Number(fromX));
  const fromYValue = Math.floor(Number(fromY));
  const toXValue = Math.floor(Number(toX));
  const toYValue = Math.floor(Number(toY));
  if (![fromXValue, fromYValue, toXValue, toYValue].every(Number.isFinite)) return Number.POSITIVE_INFINITY;
  if (fromXValue === toXValue && fromYValue === toYValue) return 0;
  const state=movementState || globalThis.window?.getV39EnemyTurnState?.() || globalThis.window?.getV39GameState?.({includeWorlds:false});
  if(isV39GrappleMovementBlocked(unit,state,mapData))return Number.POSITIVE_INFINITY;
  if (state && !mapData?.isUnderground && !mapData?.hegemonyInterior && unit?.id) {
    const owner = state.territoryOwnerByTile?.[`${toXValue},${toYValue}`];
    if (owner) {
      const mover = state.players?.find(p => p.factionState?.units?.some(u => u.id === unit.id));
      if (mover && !canV39EnterFactionTerritory(state,mover.id,owner,{unitId:unit.id,fromKey:`${fromXValue},${fromYValue}`})) return Number.POSITIVE_INFINITY;
    }
  }
  const loss=unit?.preparationLosses||unit?.abilityDamage?preparationLossModifiers(unit).移動:0;
  const bonus=timedMovementBonus(state,unit?.id)+(loss||0);
  if(bonus)unit={...unit,status:{...unit.status,移動:Math.max(0,resolveV39UnitMovementValue(unit,{minimum:0})+bonus)}};
  if(unit&&reducedMovement(state,{...unit,x:fromXValue,y:fromYValue}))unit={...unit,status:{...unit.status,移動:resolveV39UnitMovementValue(unit,{minimum:0})/2}};
  if(unit)unit=applyV39CityAura({...unit,x:fromXValue,y:fromYValue},state,resolveV39TileTerrainName(mapData,fromXValue,fromYValue));
  // Only summon battles distinguish having flight from actually being airborne.
  if(unit&&mapData?.gachaMovementFlight){
    const flight=mapData.gachaMovementFlight(unit,state);
    unit={...unit,status:{...unit.status,飛行:flight}};
  }
  const weatherMovement=resolveV39UnitWeatherMovement(unit,mapData,[{x:fromXValue,y:fromYValue},{x:toXValue,y:toYValue}]);
  if(unit&&(weatherMovement.movementReduction>0||weatherMovement.flightReduction>0||weatherMovement.stormFlightLoss>0||weatherMovement.coldWaveLoss>0||weatherMovement.gravityMovementLoss>0||weatherMovement.gravityFlightBlocked))unit={...unit,飛行:weatherMovement.flight,
    skillLevels:{...unit.skillLevels,飛行:weatherMovement.flight},status:{...unit.status,移動:weatherMovement.movement,飛行:weatherMovement.flight}};
  if (!canUnitEnterV39Tile(mapData, toXValue, toYValue, unit)) return Number.POSITIVE_INFINITY;

  const fromLevel = Number(mapData?.heightLevelMap?.[fromYValue]?.[fromXValue]);
  const toLevel = Number(mapData?.heightLevelMap?.[toYValue]?.[toXValue]);
  const hasHeight = Number.isFinite(fromLevel) && Number.isFinite(toLevel);
  const absDiff = hasHeight ? Math.abs(toLevel - fromLevel) : 0;
  const climbDiff = hasHeight ? Math.max(0, toLevel - fromLevel) : 0;
  const flightValue = resolveV39UnitFlightValue(unit);
  const ownerId=unit?.ownerPlayerId||unit?.playerId||state?.players?.find(p=>p.factionState?.units?.some(u=>u.id===unit?.id))?.id||'';
  const wallHeight = v39WallStepHeight(mapData, { x:fromXValue, y:fromYValue }, { x:toXValue, y:toYValue },
    {ownerId,flying:flightValue>0,isFriendlyOwner:other=>!!state&&hasV39ActiveTreaty(state,ownerId,other,'alliance')});
  if (!Number.isFinite(wallHeight)) return Number.POSITIVE_INFINITY;
  if (absDiff + wallHeight > 1 && flightValue <= 0) return Number.POSITIVE_INFINITY;
  const heightPenaltyPoints = Math.max(0, climbDiff + wallHeight - flightValue / V39_FLIGHT_BALANCE.skillPerIgnoredHeight)
    * V39_FLIGHT_BALANCE.climbPenaltyPointsPerHeight;
  const airborne=mapData?.isGachaAirborne?.(unit);
  if(airborne&&!flightValue)return Infinity;
  // 召喚バトルの飛行中は地表の移動コストだけを除外し、壁などの補正は残す。
  const road=!airborne&&resolveV39CityRoadAtTile(state,`${toXValue},${toYValue}`,unit?.worldId||state?.activeWorldId||'surface');
  const terrainName=airborne?"":road?`道路${road}`:resolveV39TileTerrainName(mapData,toXValue,toYValue);
  const terrain=resolveV39TerrainMoveCost(unit,terrainName,heightPenaltyPoints);
  const cargoSpeed=Number.isFinite(Number(unit?.cargoSpeedMultiplier))?Math.max(0,Math.min(1,Number(unit.cargoSpeedMultiplier))):1;
  const wallMultiplier=1+resolveV39FriendlyWallMovePercent(mapData,{x:fromXValue,y:fromYValue},{x:toXValue,y:toYValue},
    {ownerId,isFriendlyOwner:other=>!!state&&hasV39ActiveTreaty(state,ownerId,other,'alliance')})/100;
  const spatialPercent=resolveV39SpatialDistortionPercent(unit,state,{x:fromXValue,y:fromYValue})??100;
  if(cargoSpeed<=0)return Number.POSITIVE_INFINITY;
  const speed=airborne?flightValue:resolveV39UnitMovementValue(unit);
  const cost=Math.ceil(terrain.multiplier * v39HazardMovementMultiplier(mapData,unit,toXValue,toYValue) * resolveV39BaseMoveApCost(speed,mapData)/cargoSpeed*wallMultiplier*spatialPercent/100);
  return Math.max(0,Math.ceil(cost*fearApproachMultiplier(unit,state,{x:fromXValue,y:fromYValue},{x:toXValue,y:toYValue})));
}

export function resolveV39FootprintStepCost(map, unit, from, to, state) {
  const start=getV39UnitFootprint(unit,map,state,from);
  if(start.length===1)return resolveV39UnitMovementStepCost(map,from.x,from.y,to.x,to.y,unit,state);
  const destination=getV39UnitFootprint(unit,map,state,to);
  if(!isV39FootprintOnMap(destination,map))return Infinity;
  let cost=0;
  for(const [i,tile] of destination.entries()){
    if(!canUnitEnterV39Tile(map,tile.x,tile.y,unit))return Infinity;
    cost=Math.max(cost,resolveV39UnitMovementStepCost(map,start[i].x,start[i].y,tile.x,tile.y,unit,state));
  }
  return cost;
}

export function canPlaceV39UnitFootprint(map,unit,tile,state,occupied) {
  const footprint=getV39UnitFootprint(unit,map,state,tile);
  return isV39FootprintOnMap(footprint,map)&&footprint.every(point=>
    !occupied.has(v39FootprintKey(point))&&canUnitEnterV39Tile(map,point.x,point.y,unit));
}

export function resolveV39TerrainMoveCost(unit, terrainName, additionalPenaltyPoints = 0) {
  const name = text(terrainName);
  const row = terrainByName.get(name) || null;
  const rawCost = Math.max(1, number(row?.移動コスト) || 1);
  const terrainPercent = 100 + Math.max(0, rawCost - 1) * 50;
  const extraPenaltyPoints = Math.max(0, number(additionalPenaltyPoints));
  const basePercent = terrainPercent + extraPenaltyPoints;
  const acrobatics = Math.max(
    0,
    number(unit?.軽業),
    number(unit?.status?.軽業),
    number(unit?.skillLevels?.軽業)
  );
  const reductionPoints = acrobatics * 0.5;
  const finalPercent = Math.max(100, basePercent - reductionPoints);
  return {
    terrainName:name,
    rawCost,
    terrainPercent,
    extraPenaltyPoints,
    basePercent,
    acrobatics,
    reductionPoints,
    finalPercent,
    multiplier:finalPercent / 100
  };
}

export function resolveV39TerrainTurnDamageRule(terrainName) {
  const name = text(terrainName);
  const row = terrainByName.get(name) || null;
  const maxHpRate = Math.max(0, readGameDataNumber(row, "地形", "ターンダメージ最大HP率", 0));
  const resistanceName = normalizeGameDataReference(row?.ターンダメージ耐性);
  return { terrainName:name, maxHpRate, resistanceName };
}

if (typeof window !== "undefined") {
  window.inspectV39TerrainTraversal = inspectV39TerrainTraversal;
  window.canUnitEnterV39Tile = canUnitEnterV39Tile;
  window.resolveV39TerrainMoveCost = resolveV39TerrainMoveCost;
  window.resolveV39UnitMovementStepCost = resolveV39UnitMovementStepCost;
  window.resolveV39TerrainTurnDamageRule = resolveV39TerrainTurnDamageRule;
}
