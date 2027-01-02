import {controlView,restoreControlPatch} from '../../lib/v39-mind-control.js';
import {reconcileV39RestraintLinks} from '../../lib/v39-restraint.js';
import {dispatchV39CombatPopupChanges} from '../../lib/v39-combat-popup-rules.js';
import {normalizeV39OperationTimeline} from '../../lib/v39-operation-phases.js';
import {selectV39InitialRace} from '../../lib/v39-initial-spacing.js';
import { applyV39DerivedCharacterData } from "../unit/v39-character-derived-rules.js";
import {recoverV39SplitSize} from '../../lib/v39-slime-split.js';
import {normalizeV39SpatialUnitWorlds,normalizeV39SavedWorldUnitIds} from '../../lib/v39-spatial-unit-worlds.js';
import {reconcileV39Casting} from '../../lib/v39-casting-rules.js';
import {raceData} from '../../lib/game-data-registry.js';
import {isV39RacePlayable,normalizeV39RaceName} from '../../lib/v39-race-definitions.js';
import npcBalance from '../../../../config/v39-npc-faction-ai.json';
import {buildV39UnitEntity,buildV39ClassEquipment,getV39UnitCreationOptions,inspectV39UnitCreation} from '../../lib/v39-unit-creation-rules.js';
import {applyV39InitialSovereignProfile,getV39InitialSovereignClassCandidates} from './v39-initial-sovereign.js';
import {withV39ConversationPersonality} from '../../lib/v39-conversation-personality.js';
import {withV39VillageLeader} from '../../lib/v39-village-leaders.js';
import { createPlayerFactionState, createPlayerRecord } from "../../lib/player-state.js";
import { normalizeFactionSettlements, normalizeTerritoryStateRecord,getFactionSettlements } from "../../lib/settlement-state.js";
import { normalizeV39EnemyNests, normalizeV39EnemySquads, normalizeV39GroundLootByTile, normalizeV39SquadLogistics } from "../../lib/v39-logistics-state.js";
import { normalizeV39Village } from "../../lib/v39-economy-rules.js";
import {resolveV39NamedWeaponCreation} from "../../lib/v39-equipment-rules.js";
import {resolveV39NamedUnit} from "../../lib/v39-named-unit-rules.js";
import { normalizeGameStartSettings } from "../../lib/game-start-settings.js";
import {releaseV39DestroyedGolemPilots} from '../../lib/v39-golem-boarding.js';
import {reconcileV39MountedPairs} from '../../lib/v39-mount-rules.js';
import {clearV39LegacyRecruitInstructors} from '../../lib/v39-recruit-instructor.js';
import {findV39NewUnitDeaths,applyV39DeathPurification} from '../../lib/v39-death-purification.js';
import {evaluateV39Victory} from '../../lib/v39-victory-rules.js';
import {restoreV39InitialTerritorySurveys} from '../../lib/v39-exploration-rules.js';
import {focusV39MapTile} from '../map/v39-map-focus.js';
import {
  normalizeV39LocalPlayerCount,
  normalizeV39LocalParticipantCount,
  normalizeV39PlayerTurnTimeline,
  normalizeV39SessionPlayers
} from "../../lib/v39-local-multiplayer-session.js";

const EMPTY_STATE = Object.freeze({
  activePlayerId: "",
  players: [],
  sessionParticipants: [],
  factionLabels: {},
  territoryOwnerByTile: {},
  dangerPercentByTile: {},
  facilitiesByTile: {},
  settlements: [],
  neutralVillages: [],
  wandererGroups: [],
  territoryStateByTile: {},
  recoveryPercentByTile: {},
  explorationSitesByTile: {},
  specialtiesByTile: {},
  victoryLandmarksByTile: {},
  victory: { completed:false, winnerPlayerId:"", achievedTurn:0, reason:"", progressByPlayerId:{} },
  diplomacyRelations: {},
  lastMoveStop: null,
  teleportGates: [],
  enemies: [],
  enemySquads: [],
  enemyNests: [],
  groundLootByTile: {},
  worldEnvironment: {
    processedTurn: 0,
    volcanoData: null,
    lavaState: { flows: [] },
    lavaFlowData: { nodeKeys: [], edgeKeys: [], sourceKeys: [] },
    lastTerrainEvents: [],
    activeTerrainEffects: [],
    // 火山以外を含む自然災害の保存用。個別の継続効果はactiveTerrainEffectsへも展開する。
    lastDisasterEvents: [],
    activeDisasters: [],
    lastNaturalEventTurn: 0
  },
  enemyCombatRuntime: {
    pendingActionsByEnemyId: {},
    lastActionTurnByEnemyId: {},
    cooldownsByEnemyId: {},
    activeEffectsByEnemyId: {},
    decisionLogsByFactionId: {}
  },
  gameSettings: normalizeGameStartSettings(),
  timeline: {
    turnNumber: 1,
    phase: "player",
    paused: false,
    lastResolvedTurn: 0,
    lastStageSequence: [],
    playerTurnOrder: [],
    activeTurnPlayerId: "",
    endedPlayerIds: []
  }
});

function cloneRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? cloneValue(value, {}) : {};
}

function cloneValue(value, fallback = null) {
  if (value === undefined) return fallback;
  try {
    if (typeof structuredClone === "function") return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  } catch {
    return fallback;
  }
}

const cloneJson = cloneValue;

function normalizeWorldEnvironment(value = {}) {
  return {
    weather:cloneJson(value?.weather, null),
    processedTurn:Math.max(0, Math.floor(Number(value?.processedTurn) || 0)),
    volcanoData:cloneJson(value?.volcanoData, null),
    lavaState:cloneJson(value?.lavaState, { flows:[] }),
    lavaFlowData:cloneJson(value?.lavaFlowData, { nodeKeys:[], edgeKeys:[], sourceKeys:[] }),
    lastTerrainEvents:cloneJson(value?.lastTerrainEvents, []),
    activeTerrainEffects:cloneJson(value?.activeTerrainEffects, []),
    siteConcealmentEffects:cloneJson(value?.siteConcealmentEffects, []),
    lastDisasterEvents:cloneJson(value?.lastDisasterEvents, []).map(event => {
      const legacy = /^(?:災害|地形災害|危険地帯):(.+)$/.exec(event?.disasterId);
      return legacy ? {...event, disasterId:legacy[1] === '闇侵食' ? '精神浸食' : legacy[1]} : event;
    }),
    disasterDiagnostics:cloneJson(value?.disasterDiagnostics, null),
    activeDisasters:cloneJson(value?.activeDisasters, []).map(event => {
      const legacy = /^(?:災害|地形災害|危険地帯):(.+)$/.exec(event?.disasterId);
      return legacy ? {...event, disasterId:legacy[1] === '闇侵食' ? '精神浸食' : legacy[1]} : event;
    }),
    lastNaturalEventTurn:Math.max(0, Math.floor(Number(value?.lastNaturalEventTurn) || 0)),
    lastCorpseConversionTurn:Math.max(0, Math.floor(Number(value?.lastCorpseConversionTurn) || 0))
  };
}

function normalizeEntityArray(value) {
  return Array.isArray(value) ? value.filter(Boolean).map(row => cloneValue(row, {})) : [];
}
function normalizeConversationEntities(value){
  return normalizeEntityArray(value).map(row=>({...withV39ConversationPersonality(row),
    ...(Array.isArray(row.defenseUnits)?{defenseUnits:row.defenseUnits.map(unit=>withV39ConversationPersonality(
      unit.derivedCharacter?.sizModifiers?unit:applyV39DerivedCharacterData(unit)))}:{})}));
}

function firstFiniteUnitNumber(values, fallback = 0) {
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function normalizeUnitCommonAp(unit = {}) {
  const maxAp = Math.max(0, Math.floor(firstFiniteUnitNumber([
    unit?.maxAp,
    unit?.maxActionPoint,
    unit?.status?.AP
  ], 100)));
  const ap = Math.max(0, Math.min(maxAp, Math.floor(firstFiniteUnitNumber([
    unit?.ap,
    unit?.currentAp,
    unit?.actionPoint
  ], maxAp))));
  return { ...withV39ConversationPersonality(unit), maxAp, ap, currentAp:ap, actionPoint:ap };
}

function normalizeUnitArray(value) {
  return Array.isArray(value)
    ? value
      .filter(Boolean)
      .map(row => normalizeUnitCommonAp(applyV39DerivedCharacterData(row)))
    : [];
}

function normalizeFactionState(value = {}, ownerPlayerId = "", race = "只人") {
  const source = reconcileV39MountedPairs(releaseV39DestroyedGolemPilots(clearV39LegacyRecruitInstructors(value && typeof value === "object" ? value : {})));
  const base = createPlayerFactionState(source, ownerPlayerId);
  const settlementState = normalizeFactionSettlements(base, ownerPlayerId);
  const selectedSettlement = settlementState.settlements.find(row => row.settlementId === settlementState.selectedSettlementId) || null;
  const fallbackSettlementId = String(selectedSettlement?.settlementId || selectedSettlement?.id || "");
  return {
    ...base,
    units: normalizeUnitArray(source.units).map(unit => ({
      ...unit,
      settlementId:String(unit?.settlementId || fallbackSettlementId)
    })),
    squads: normalizeEntityArray(source.squads).map(normalizeV39SquadLogistics),
    deadUnitReserve: normalizeEntityArray(source.deadUnitReserve).map(entry=>entry.corpseStorage&&entry.unit?{...entry,unit:{...normalizeUnitArray([entry.unit])[0],hp:0,currentHp:0,state:'死亡'}}:entry),
    soulStorage:normalizeEntityArray(source.soulStorage).map(soul=>({...applyV39DerivedCharacterData({...soul,equipment:[]}),soulStored:true,state:'死亡',hp:0,currentHp:0})),
    facilityStorage:normalizeEntityArray(cloneJson(source.facilityStorage,[])).filter(entry=>entry.unit?.id).map(entry=>({...entry,unit:normalizeUnitArray([entry.unit])[0]})),
    logisticsRoutes:cloneJson(source.logisticsRoutes,[]),
    facilitySummonsBySlot:cloneJson(source.facilitySummonsBySlot,{}),
    deathHistory: normalizeEntityArray(source.deathHistory),
    settlements: settlementState.settlements.map(row => normalizeV39Village(row, race)).filter(Boolean),
    selectedSettlementId: settlementState.selectedSettlementId,
    encounterMoveLocks: cloneRecord(source.encounterMoveLocks)
  };
}

function normalizePlayers(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(Boolean).map((player, index) => {
    const base = createPlayerRecord(player, index);
    return { ...base, factionState:normalizeFactionState(player?.factionState, base.id, base.race) };
  });
}

function deriveWorldSettlements(players, sourceRows) {
  const playerIds = new Set(players.map(player => String(player.id)));
  const external = normalizeEntityArray(sourceRows).filter(row => !playerIds.has(String(row?.ownerPlayerId || "")));
  const owned = players.flatMap(player => (player?.factionState?.settlements || []).map(row => ({
    ...cloneValue(row, {}),
    id:String(row?.settlementId || row?.id || ""),
    settlementId:String(row?.settlementId || row?.id || ""),
    ownerPlayerId:player.id
  }))).filter(row => row.id);
  return [...external, ...owned];
}

function normalizeState(input = {}) {
  const initialPlayers = normalizePlayers(input.players);
  const session = normalizeV39SessionPlayers(initialPlayers, input.sessionParticipants);
  const players = session.players;
  const requestedActiveId = String(input.activePlayerId || "");
  const activePlayerId = players.some(player => player.id === requestedActiveId)
    ? requestedActiveId
    : (players[0]?.id || "");
  return {
    activePlayerId,
    activeWorldId:String(input.activeWorldId || "surface"),
    teleportGates:normalizeEntityArray(input.teleportGates),
    explorationWorlds:normalizeV39SavedWorldUnitIds(cloneJson(input.explorationWorlds, {})),
    players,
    sessionParticipants:session.sessionParticipants,
    factionLabels: cloneRecord(input.factionLabels),
    territoryOwnerByTile: cloneRecord(input.territoryOwnerByTile),
    dangerPercentByTile: cloneRecord(input.dangerPercentByTile),
    facilitiesByTile: cloneRecord(input.facilitiesByTile),
    settlements: deriveWorldSettlements(players, input.settlements),
    neutralVillages: normalizeConversationEntities(input.neutralVillages).map(withV39VillageLeader),
    wandererGroups: normalizeConversationEntities(input.wandererGroups),
    territoryStateByTile: Object.fromEntries(Object.entries(cloneRecord(input.territoryStateByTile))
      .map(([key, value]) => [key, normalizeTerritoryStateRecord(value)])),
    recoveryPercentByTile: cloneRecord(input.recoveryPercentByTile),
    explorationSitesByTile: cloneJson(input.explorationSitesByTile, {}),
    specialtiesByTile: cloneJson(input.specialtiesByTile, {}),
    victoryLandmarksByTile: cloneJson(input.victoryLandmarksByTile, {}),
    victory:cloneJson(input.victory, { completed:false, winnerPlayerId:"", achievedTurn:0, reason:"", progressByPlayerId:{} }),
    diplomacyRelations: cloneJson(input.diplomacyRelations, {}),
    lastMoveStop: input.lastMoveStop && typeof input.lastMoveStop === "object" ? { ...input.lastMoveStop } : null,
    enemies: normalizeUnitArray(normalizeV39SpatialUnitWorlds({enemies:input.enemies},input.activeWorldId||'surface').enemies),
    enemySquads:normalizeV39EnemySquads(input.enemySquads),
    enemyNests:normalizeV39EnemyNests(input.enemyNests),
    groundLootByTile:normalizeV39GroundLootByTile(input.groundLootByTile,input.timeline?.turnNumber || 1),
    worldEnvironment: normalizeWorldEnvironment(input.worldEnvironment),
    enemyCombatRuntime: {
      pendingActionsByEnemyId: cloneRecord(input?.enemyCombatRuntime?.pendingActionsByEnemyId),
      lastActionTurnByEnemyId: cloneRecord(input?.enemyCombatRuntime?.lastActionTurnByEnemyId),
      cooldownsByEnemyId: cloneRecord(input?.enemyCombatRuntime?.cooldownsByEnemyId),
      activeEffectsByEnemyId: cloneRecord(input?.enemyCombatRuntime?.activeEffectsByEnemyId),
      decisionLogsByFactionId:Object.fromEntries(Object.entries(input?.enemyCombatRuntime?.decisionLogsByFactionId || {})
        .map(([factionId, rows]) => [String(factionId), normalizeEntityArray(rows).slice(-200)]))
    },
    gameSettings: normalizeGameStartSettings(input?.gameSettings),
    timeline: {
      turnNumber: Math.max(1, Math.floor(Number(input?.timeline?.turnNumber) || 1)),
      phase:["player", "enemy", "resolution"].includes(input?.timeline?.phase) ? input.timeline.phase : "player",
      paused: input?.timeline?.paused === true,
      lastResolvedTurn:Math.max(0, Math.floor(Number(input?.timeline?.lastResolvedTurn) || 0)),
      lastStageSequence:Array.isArray(input?.timeline?.lastStageSequence) ? input.timeline.lastStageSequence.map(String) : [],
      ...normalizeV39OperationTimeline(input?.timeline),
      ...normalizeV39PlayerTurnTimeline(input?.timeline, players.filter(player => player?.isPlayer !== false), activePlayerId)
    }
  };
}

function cloneUnit(unit) {
  return {
    ...unit,
    prerequisiteClassLevels:cloneRecord(unit?.prerequisiteClassLevels),
    ...(unit.fusionGrowth ? {fusionGrowth:cloneJson(unit.fusionGrowth,{})} : {}),
    ...(unit.boardingPilot ? {boardingPilot:cloneJson(unit.boardingPilot,{})} : {}),
    ...(unit.summonGrowth ? {summonGrowth:cloneJson(unit.summonGrowth,{})} : {}),
    ...(unit.classGrowthStart ? {classGrowthStart:cloneRecord(unit.classGrowthStart)} : {}),
    ...(unit.promotionGrowthStart ? {promotionGrowthStart:cloneRecord(unit.promotionGrowthStart)} : {}),
    ...(unit.classPromotionHistory ? {classPromotionHistory:normalizeEntityArray(unit.classPromotionHistory)} : {}),
    ...(unit.namedUnit ? {namedUnit:cloneRecord(unit.namedUnit)} : {}),
    status: cloneRecord(unit?.status),
    skillLevels: cloneRecord(unit?.skillLevels),
    acquiredSkillNames: Array.isArray(unit?.acquiredSkillNames) ? [...unit.acquiredSkillNames] : unit?.acquiredSkillNames,
    testSkillNames: Array.isArray(unit?.testSkillNames) ? [...unit.testSkillNames] : unit?.testSkillNames,
    shield:unit?.shield ? { ...unit.shield } : null,
    barrier:unit?.barrier ? { ...unit.barrier } : null,
    techniques: normalizeEntityArray(unit?.techniques),
    equipment:Array.isArray(unit?.equipment) ? unit.equipment.map(row => ({ ...row, resistanceBonus:cloneRecord(row?.resistanceBonus), source:cloneRecord(row?.source) })) : [],
    derivedCharacter: cloneRecord(unit?.derivedCharacter)
  };
}

function cloneFactionState(factionState = {}, race = "只人") {
  const base = createPlayerFactionState(factionState);
  return {
    ...base,
    units: Array.isArray(factionState.units) ? factionState.units.map(cloneUnit) : [],
    unitTrainingQueue:(factionState.unitTrainingQueue || []).map(entry => ({...entry, unit:cloneUnit(entry.unit)})),
    squads: normalizeEntityArray(factionState.squads).map(normalizeV39SquadLogistics),
    deadUnitReserve: cloneJson(factionState.deadUnitReserve,[]),
    soulStorage:normalizeEntityArray(factionState.soulStorage),
    facilityStorage:cloneJson(factionState.facilityStorage,[]),
    logisticsRoutes:cloneJson(factionState.logisticsRoutes,[]),
    facilitySummonsBySlot:cloneJson(factionState.facilitySummonsBySlot,{}),
    deathHistory: normalizeEntityArray(factionState.deathHistory),
    settlements: base.settlements.map(row => normalizeV39Village(row, race)).filter(Boolean),
    selectedSettlementId: base.selectedSettlementId,
    encounterMoveLocks: cloneRecord(factionState.encounterMoveLocks)
  };
}

function clonePlayer(player) {
  return { ...player, factionState:cloneFactionState(player.factionState, player.race) };
}

function cloneSessionParticipants(value) {
  return (Array.isArray(value) ? value : []).map(row => ({
    ...row,
    assignedPlayerIds:Array.isArray(row?.assignedPlayerIds) ? [...row.assignedPlayerIds] : []
  }));
}

let state = normalizeState(EMPTY_STATE);

function getState({ includeWorlds = true } = {}) {
  const snapshot={
    ...state,
    teleportGates:cloneJson(state.teleportGates,[]),
    // Omitted world data must not become an empty replacement when a snapshot is spread into a patch.
    explorationWorlds:includeWorlds ? cloneJson(state.explorationWorlds, {}) : undefined,
    players: state.players.map(clonePlayer),
    sessionParticipants:cloneSessionParticipants(state.sessionParticipants),
    factionLabels: { ...state.factionLabels },
    territoryOwnerByTile: { ...state.territoryOwnerByTile },
    dangerPercentByTile: { ...state.dangerPercentByTile },
    facilitiesByTile: { ...state.facilitiesByTile },
    settlements: state.settlements.map(row => ({ ...row })),
    neutralVillages: state.neutralVillages.map(row => ({ ...row })),
    wandererGroups: state.wandererGroups.map(row => ({ ...row, discoveredByPlayerIds:Array.isArray(row?.discoveredByPlayerIds) ? [...row.discoveredByPlayerIds] : [] })),
    territoryStateByTile: Object.fromEntries(Object.entries(state.territoryStateByTile)
      .map(([key, value]) => [key, { ...value }])),
    recoveryPercentByTile: { ...state.recoveryPercentByTile },
    explorationSitesByTile: cloneJson(state.explorationSitesByTile, {}),
    specialtiesByTile: cloneJson(state.specialtiesByTile, {}),
    victoryLandmarksByTile: cloneJson(state.victoryLandmarksByTile, {}),
    victory:cloneJson(state.victory, { completed:false, winnerPlayerId:"", achievedTurn:0, reason:"", progressByPlayerId:{} }),
    diplomacyRelations: cloneJson(state.diplomacyRelations, {}),
    lastMoveStop: state.lastMoveStop ? { ...state.lastMoveStop } : null,
    enemies: state.enemies.map(cloneUnit),
    enemySquads:normalizeV39EnemySquads(state.enemySquads),
    enemyNests:normalizeV39EnemyNests(state.enemyNests),
    groundLootByTile:normalizeV39GroundLootByTile(state.groundLootByTile,state.timeline?.turnNumber || 1),
    worldEnvironment: normalizeWorldEnvironment(state.worldEnvironment),
    enemyCombatRuntime: {
      pendingActionsByEnemyId:{ ...state.enemyCombatRuntime.pendingActionsByEnemyId },
      lastActionTurnByEnemyId:{ ...state.enemyCombatRuntime.lastActionTurnByEnemyId },
      cooldownsByEnemyId:{ ...state.enemyCombatRuntime.cooldownsByEnemyId },
      activeEffectsByEnemyId:{ ...state.enemyCombatRuntime.activeEffectsByEnemyId },
      decisionLogsByFactionId:Object.fromEntries(Object.entries(state.enemyCombatRuntime.decisionLogsByFactionId || {})
        .map(([factionId, rows]) => [factionId, normalizeEntityArray(rows)]))
    },
    gameSettings: { ...state.gameSettings },
    timeline: { ...state.timeline }
  };
  return includeWorlds?snapshot:controlView(snapshot);
}

function getActivePlayer() {
  const player = controlView(state).players.find(row => row.id === state.activePlayerId) || state.players[0] || null;
  return player ? clonePlayer(player) : null;
}

function getActiveFactionState() {
  return getActivePlayer()?.factionState || null;
}

function getTimelineState() {
  return { ...state.timeline };
}

function dispatchChange(reason = "update") {
  // 旧購読者向けのstateは必要になった時だけ作る。同じ通知では1回だけ。
  let snapshot;
  const detail = { reason };
  Object.defineProperty(detail, "state", { enumerable:true, get:() => snapshot ??= getState() });
  window.dispatchEvent(new CustomEvent("v39:game-state-changed", { detail }));
}

function applyDeathPurification(before,next,fields,options={}){
  if(options.reason==='save-loaded'||options.trackUnitDeaths===false||before.activeWorldId!==next.activeWorldId)return;
  const changed=fields.filter(key=>['players','enemies','neutralVillages'].includes(key));
  if(!changed.length)return;
  const deaths=findV39NewUnitDeaths(before,next,changed);
  if(!deaths.length)return;
  for(const worldId of new Set(deaths.map(u=>u.worldId||'surface'))){
    const active=worldId===(next.activeWorldId||'surface');
    const saved=next.explorationWorlds?.[worldId];
    const map=active?window.__v39FieldRuntime?.mapData:saved?.map;
    if(!map)continue;
    const spatial=active?next:{...saved.spatial,players:next.players,timeline:next.timeline,activeWorldId:worldId};
    const result=applyV39DeathPurification(map,spatial,deaths);
    if(!result.changed)continue;
    if(active){map.purificationByTile=result.map.purificationByTile;map.deathPurificationProtection=result.map.deathPurificationProtection;}
    else next.explorationWorlds={...next.explorationWorlds,[worldId]:{...saved,map:result.map}};
  }
}

function resolveNamedUnits(players) {
  const changes = [];
  for (const player of players) {
    const units = player.factionState.units;
    for (const [index, unit] of units.entries()) {
      const named = resolveV39NamedUnit(unit);
      if (named === unit) continue;
      const rewarded = applyV39DerivedCharacterData(named);
      units[index] = rewarded;
      changes.push({playerId:player.id, previousName:unit.name, named:rewarded});
    }
  }
  return changes;
}

function notifyNamedUnits(changes, turn) {
  for (const {playerId, previousName, named} of changes) {
    window.pushV39Notification?.(`${previousName || "ユニット"}が「${named.name}」になりました`, {
      title:"ネームドユニット", tone:"success", actorId:named.id,
      audiencePlayerId:playerId, turn
    });
    window.dispatchEvent(new CustomEvent("v39:named-unit-achieved", {detail:{playerId, unit:named}}));
  }
}

function setState(patch = {}, options = {}) {
  patch=restoreControlPatch(state,patch);
  const next = { ...state };
  if(Object.prototype.hasOwnProperty.call(patch,'teleportGates'))next.teleportGates=normalizeEntityArray(cloneJson(patch.teleportGates,[]));
  if (Object.prototype.hasOwnProperty.call(patch, "activeWorldId")) next.activeWorldId = String(patch.activeWorldId || "surface");
  if (Object.prototype.hasOwnProperty.call(patch, "explorationWorlds") && patch.explorationWorlds !== undefined) next.explorationWorlds = normalizeV39SavedWorldUnitIds(cloneJson(patch.explorationWorlds, {}));
  if (Object.prototype.hasOwnProperty.call(patch, "players")) {
    next.players = normalizePlayers(patch.players);
    if(options.reason!=='save-loaded')for(const player of next.players){
      const previous=state.players.find(p=>p.id===player.id)?.factionState?.units||[];
      for(const unit of player.factionState.units){
        if(!unit.pendingTeleport&&!unit.splitBody?.recovery)continue;
        const before=previous.find(u=>u.id===unit.id);
        if(unit.splitBody?.recovery){
          const recovered=recoverV39SplitSize(unit,before);
          if(recovered!==unit)Object.assign(unit,recovered,{splitBody:recovered.splitBody});
        }
        if(before?.pendingTeleport&&Number(unit.hp??unit.currentHp)<Number(before.hp??before.currentHp))unit.pendingTeleport={...unit.pendingTeleport,interrupted:true};
      }
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, "sessionParticipants")) next.sessionParticipants = cloneSessionParticipants(patch.sessionParticipants);
  if (Object.prototype.hasOwnProperty.call(patch, "activePlayerId")) next.activePlayerId = String(patch.activePlayerId || "");
  if (Object.prototype.hasOwnProperty.call(patch, "factionLabels")) next.factionLabels = cloneRecord(patch.factionLabels);
  if (Object.prototype.hasOwnProperty.call(patch, "territoryOwnerByTile")) next.territoryOwnerByTile = cloneRecord(patch.territoryOwnerByTile);
  if (Object.prototype.hasOwnProperty.call(patch, "dangerPercentByTile")) next.dangerPercentByTile = cloneRecord(patch.dangerPercentByTile);
  if (Object.prototype.hasOwnProperty.call(patch, "facilitiesByTile")) next.facilitiesByTile = cloneRecord(patch.facilitiesByTile);
  if (Object.prototype.hasOwnProperty.call(patch, "settlements")) next.settlements = normalizeEntityArray(patch.settlements);
  if (Object.prototype.hasOwnProperty.call(patch, "neutralVillages")) next.neutralVillages = normalizeConversationEntities(patch.neutralVillages).map(withV39VillageLeader);
  if (Object.prototype.hasOwnProperty.call(patch, "wandererGroups")) next.wandererGroups = normalizeConversationEntities(patch.wandererGroups);
  if (Object.prototype.hasOwnProperty.call(patch, "territoryStateByTile")) next.territoryStateByTile = Object.fromEntries(
    Object.entries(cloneRecord(patch.territoryStateByTile)).map(([key, value]) => [key, normalizeTerritoryStateRecord(value)])
  );
  if (Object.prototype.hasOwnProperty.call(patch, "recoveryPercentByTile")) next.recoveryPercentByTile = cloneRecord(patch.recoveryPercentByTile);
  if (Object.prototype.hasOwnProperty.call(patch, "explorationSitesByTile")) next.explorationSitesByTile = cloneJson(patch.explorationSitesByTile, {});
  if (Object.prototype.hasOwnProperty.call(patch, "specialtiesByTile")) next.specialtiesByTile = cloneJson(patch.specialtiesByTile, {});
  if (Object.prototype.hasOwnProperty.call(patch, "victoryLandmarksByTile")) next.victoryLandmarksByTile = cloneJson(patch.victoryLandmarksByTile, {});
  if (Object.prototype.hasOwnProperty.call(patch, "victory")) next.victory = cloneJson(patch.victory, { completed:false, winnerPlayerId:"", achievedTurn:0, reason:"", progressByPlayerId:{} });
  if (Object.prototype.hasOwnProperty.call(patch, "diplomacyRelations")) next.diplomacyRelations = cloneJson(patch.diplomacyRelations, {});
  if (Object.prototype.hasOwnProperty.call(patch, "lastMoveStop")) next.lastMoveStop = patch.lastMoveStop && typeof patch.lastMoveStop === "object" ? { ...patch.lastMoveStop } : null;
  if (Object.prototype.hasOwnProperty.call(patch, "enemies")) next.enemies = normalizeUnitArray(patch.enemies);
  if (Object.prototype.hasOwnProperty.call(patch, "enemySquads")) next.enemySquads = normalizeV39EnemySquads(patch.enemySquads);
  if (Object.prototype.hasOwnProperty.call(patch, "enemyNests")) next.enemyNests = normalizeV39EnemyNests(patch.enemyNests);
  if (Object.prototype.hasOwnProperty.call(patch, "groundLootByTile")) next.groundLootByTile = normalizeV39GroundLootByTile(patch.groundLootByTile,patch.timeline?.turnNumber || state.timeline?.turnNumber || 1);
  if (Object.prototype.hasOwnProperty.call(patch, "worldEnvironment")) next.worldEnvironment = normalizeWorldEnvironment(patch.worldEnvironment);
  if (Object.prototype.hasOwnProperty.call(patch, "enemyCombatRuntime")) next.enemyCombatRuntime = {
    ...(patch.activeWorldId && patch.activeWorldId !== state.activeWorldId ? {} : state.enemyCombatRuntime), ...patch.enemyCombatRuntime
  };
  if (Object.prototype.hasOwnProperty.call(patch, "gameSettings")) next.gameSettings = normalizeGameStartSettings(patch.gameSettings);
  if (Object.prototype.hasOwnProperty.call(patch, "timeline")) next.timeline = { ...state.timeline, ...patch.timeline };
  // 保存済みマップは書込時に既に複製済み。無関係な更新で再複製しない。
  const normalized = { ...normalizeState({ ...next, explorationWorlds:{} }), explorationWorlds:next.explorationWorlds };
  if(Object.hasOwn(patch,"players")){
    const players=normalized.players.map(player=>resolveV39NamedWeaponCreation(player,normalized.timeline.turnNumber));
    if(players.some((player,index)=>player!==normalized.players[index])){
      normalized.players=players;
      normalized.settlements=deriveWorldSettlements(players,normalized.settlements);
    }
  }
  // Observe acquisition/loss immediately without advancing the end-of-turn counter.
  if(!Object.hasOwn(patch,'victory')&&!normalized.victory?.completed&&(normalized.activeWorldId||'surface')==='surface'
    &&(Object.hasOwn(patch,'territoryOwnerByTile')||Object.hasOwn(patch,'victoryLandmarksByTile'))
    &&Object.keys(normalized.victoryLandmarksByTile||{}).length){
    normalized.victory=evaluateV39Victory(normalized,normalized.timeline.turnNumber,{advanceProgress:false}).victory;
  }
  reconcileV39Casting(state,normalized,options.reason);
  reconcileV39RestraintLinks(state,normalized);
  applyDeathPurification(state,normalized,Object.keys(patch),options);
  const namedUnits = Object.hasOwn(patch, "players") ? resolveNamedUnits(normalized.players) : [];
  const popupBefore=state;
  state = normalized;
  dispatchV39CombatPopupChanges(popupBefore,state,patch,options);
  notifyNamedUnits(namedUnits, normalized.timeline.turnNumber);
  if (options.silent !== true) dispatchChange(options.reason || "set");
  // Internal writes can omit an unused detached return value; public callers keep it by default.
  return options.returnState === false ? undefined : getState();
}

// Enemy turns can update dozens of units. Intermediate states are normalized once
// by the normal turn-complete write instead of cloning the full state per enemy.
function patchEnemyTurnState(patch = {}, options = {}) {
  const next = { ...state };
  if (Object.prototype.hasOwnProperty.call(patch, "enemies")) next.enemies = patch.enemies;
  if (Object.prototype.hasOwnProperty.call(patch, "enemyNests")) next.enemyNests = patch.enemyNests;
  if (Object.prototype.hasOwnProperty.call(patch, "groundLootByTile")) next.groundLootByTile = patch.groundLootByTile;
  if (Object.prototype.hasOwnProperty.call(patch, "enemyCombatRuntime")) {
    next.enemyCombatRuntime = { ...state.enemyCombatRuntime, ...patch.enemyCombatRuntime };
  }
  if(next.enemyCombatRuntime?.pendingActionsByEnemyId){next.enemyCombatRuntime={...next.enemyCombatRuntime,pendingActionsByEnemyId:{...next.enemyCombatRuntime.pendingActionsByEnemyId}};}
  reconcileV39Casting(state,next,typeof options==='string'?options:options.reason);
  reconcileV39RestraintLinks(state,next);
  applyDeathPurification(state,next,Object.keys(patch));
  const popupBefore=state;
  state = next;
  dispatchV39CombatPopupChanges(popupBefore,state,patch,typeof options==='string'?{reason:options}:options);
  return true;
}

function setActivePlayer(playerId, options = {}) {
  const id = String(playerId || "");
  if (!state.players.some(player => player.id === id)) return getActivePlayer();
  state = { ...state, activePlayerId:id };
  if (options.silent !== true) dispatchChange("active-player");
  return getActivePlayer();
}

function updateTimelineState(patch = {}, options = {}) {
  const source = { ...state.timeline, ...(patch && typeof patch === "object" ? patch : {}) };
  state = {
    ...state,
    timeline:{
      turnNumber:Math.max(1, Math.floor(Number(source.turnNumber) || 1)),
      phase:["player", "enemy", "resolution"].includes(source.phase) ? source.phase : "player",
      paused:source.paused === true,
      lastResolvedTurn:Math.max(0, Math.floor(Number(source.lastResolvedTurn) || 0)),
      lastStageSequence:Array.isArray(source.lastStageSequence) ? source.lastStageSequence.map(String) : [],
      ...normalizeV39OperationTimeline(source),
      ...normalizeV39PlayerTurnTimeline(source, state.players.filter(player => player?.isPlayer !== false), state.activePlayerId)
    }
  };
  if (options.silent !== true) dispatchChange(options.reason || "timeline");
  return getTimelineState();
}

function resetFactionForNewLocalSession(factionState = {}) {
  const source = cloneValue(factionState, {});
  return {
    ...source,
    settlements:[],
    unitTrainingQueue:[],
    soulStorage:[],
    facilityStorage:[],
    discoveredFusionKeys:[],
    recruitInstructorByTile:{},
    recruitInstructorTransfers:{},
    selectedSettlementId:"",
    selectedUnitId:String(source?.selectedUnitId || ""),
    villagePlacementMode:false,
    moveCommandUnitId:"",
    golemOrders:[],
    golemOrderSerial:0,
    spyOperations:{agents:[],intel:[],networks:[],alerts:{}},
    villagePrisoners:[],
    factionSightings:{},
    visibility:{
      exploredTileKeys:[], visibleTileKeys:[], spottedEnemyTileKeys:[],
      spottedFactionTileKeys:[], alertedEnemyTileKeys:[], alertedFactionTileKeys:[]
    },
    units:(Array.isArray(source?.units) ? source.units : []).map(unit => ({
      ...unit,
      x:null,
      y:null,
      settlementId:""
    }))
  };
}

function remapFactionIdentifiers(factionState = {}, playerId) {
  const faction = cloneValue(factionState, {});
  const unitIds = new Map((Array.isArray(faction.units) ? faction.units : []).map((unit, index) => {
    const previousId = String(unit?.id || `unit-${index + 1}`);
    return [previousId, `${playerId}-${previousId}`];
  }));
  const squadIds = new Map((Array.isArray(faction.squads) ? faction.squads : []).map((squad, index) => {
    const previousId = String(squad?.id || `squad-${index + 1}`);
    return [previousId, `${playerId}-${previousId}`];
  }));
  return {
    ...faction,
    selectedUnitId:unitIds.get(String(faction?.selectedUnitId || "")) || "",
    nationLogKey:playerId,
    units:(Array.isArray(faction.units) ? faction.units : []).map((unit, index) => {
      const previousId = String(unit?.id || `unit-${index + 1}`);
      return {
        ...unit,
        id:unitIds.get(previousId),
        squadId:squadIds.get(String(unit?.squadId || "")) || ""
      };
    }),
    squads:(Array.isArray(faction.squads) ? faction.squads : []).map((squad, index) => {
      const previousId = String(squad?.id || `squad-${index + 1}`);
      return {
        ...squad,
        id:squadIds.get(previousId),
        unitIds:(Array.isArray(squad?.unitIds) ? squad.unitIds : [])
          .map(unitId => unitIds.get(String(unitId || "")))
          .filter(Boolean)
      };
    })
  };
}

function createTestLocalSessionPlayers(count) {
  const templates = normalizeState(window.V39_TEST_GAME_STATE || EMPTY_STATE).players;
  if (!templates.length) return [];
  return Array.from({ length:count }, (_, index) => {
    const template = cloneValue(templates[index % templates.length], {});
    const playerId = `player-${index + 1}`;
    return createPlayerRecord({
      ...template,
      id:playerId,
      label:`プレイヤー${index + 1}`,
      isPlayer:true,
      controllerParticipantId:"local-1",
      factionState:{...resetFactionForNewLocalSession(remapFactionIdentifiers(template?.factionState, playerId)), facilityRecruitmentTest:true}
    }, index);
  });
}

function createNormalLocalSessionPlayers(count) {
  return Array.from({ length:count }, (_, index) => {
    const playerId = `player-${index + 1}`;
    return createPlayerRecord({
      id:playerId,
      label:`プレイヤー${index + 1}`,
      isPlayer:true,
      controllerParticipantId:"local-1",
      race:"",
      ready:false,
      factionState:createPlayerFactionState({ nationLogKey:playerId }, playerId)
    }, index);
  });
}

function nextFactionId(prefix) {
  let suffix = 1;
  const ids = new Set(state.players.map(player => String(player?.id || "")));
  while (ids.has(`${prefix}-${suffix}`)) suffix += 1;
  return `${prefix}-${suffix}`;
}

function createTestFaction(kind = "player") {
  const isPlayer = kind !== "npc";
  const templates = normalizeState(window.V39_TEST_GAME_STATE || EMPTY_STATE).players;
  // 開始済みゲームでは統治者を含む現行勢力を優先し、初期配置可能な編成を複製する。
  const template = state.players.find(player => player?.factionState?.units?.some(unit => unit?.isSovereign === true))
    || templates.find(player => player?.factionState?.units?.some(unit => unit?.isSovereign === true))
    || state.players[0]
    || templates[0]
    || null;
  if (!template) return { ok:false, reason:"勢力テンプレートがありません" };

  const prefix = isPlayer ? "player" : "npc";
  const id = nextFactionId(prefix);
  const factionNumber = state.players.filter(player => player?.isPlayer === isPlayer).length + 1;
  const factionState = resetFactionForNewLocalSession(remapFactionIdentifiers(template.factionState, id));
  const player = createPlayerRecord({
    ...cloneValue(template, {}),
    id,
    label:isPlayer ? `プレイヤー勢力${factionNumber}` : `NPC勢力${factionNumber}`,
    isPlayer,
    ready:true,
    controllerParticipantId:isPlayer ? "local-1" : "",
    factionState
  }, state.players.length);
  state = normalizeState({
    ...state,
    players:[...state.players, player],
    factionLabels:{ ...state.factionLabels, [id]:player.label }
  });
  dispatchChange("test-faction-added");
  return { ok:true, player:clonePlayer(player), state:getState() };
}

function createMultiplayerSessionPlayers(count, factionSelections = {}) {
  return Array.from({ length:count }, (_, index) => {
    const playerId = `player-${index + 1}`;
    const race = String(factionSelections?.[playerId] || "").trim();
    return createPlayerRecord({
      id:playerId,
      label:`プレイヤー${index + 1}`,
      isPlayer:true,
      controllerParticipantId:"",
      race,
      ready:false,
      factionState:createPlayerFactionState({ nationLogKey:playerId }, playerId)
    }, index);
  });
}

function createLocalSessionParticipants(players, participantCount, assignments = {}) {
  const count = normalizeV39LocalParticipantCount(participantCount, players.length);
  const participants = Array.from({ length:count }, (_, index) => ({
    participantId:`local-${index + 1}`,
    name:`参加者${index + 1}`,
    controlMode:"local",
    assignedPlayerIds:[]
  }));
  const participantIds = new Set(participants.map(participant => participant.participantId));
  const normalizedPlayers = players.map((player, index) => {
    const requested = String(assignments?.[player.id] || "");
    const controllerParticipantId = participantIds.has(requested)
      ? requested
      : participants[index % participants.length].participantId;
    participants.find(participant => participant.participantId === controllerParticipantId)?.assignedPlayerIds.push(player.id);
    return { ...player, controllerParticipantId };
  });
  return { players:normalizedPlayers, sessionParticipants:participants };
}

function createRemoteSessionParticipants(players, participantSource, assignments = {}) {
  const source = Array.isArray(participantSource) ? participantSource.filter(Boolean) : [];
  const participants = source.map((participant, index) => ({
    participantId:String(participant?.participantId || "").trim() || `remote-${index + 1}`,
    name:String(participant?.displayName || participant?.name || "").trim() || `参加者${index + 1}`,
    controlMode:"remote",
    assignedPlayerIds:[]
  }));
  if (!participants.length) {
    return { players:[], sessionParticipants:[] };
  }
  const participantIds = new Set(participants.map(participant => participant.participantId));
  const normalizedPlayers = players.map((player, index) => {
    const requested = String(assignments?.[player.id] || "");
    const controllerParticipantId = participantIds.has(requested)
      ? requested
      : participants[index % participants.length].participantId;
    participants.find(participant => participant.participantId === controllerParticipantId)?.assignedPlayerIds.push(player.id);
    return { ...player, controllerParticipantId };
  });
  return { players:normalizedPlayers, sessionParticipants:participants };
}

function initialNpcRaceCandidates(){return raceData.filter(row=>isV39RacePlayable(row)&&getV39InitialSovereignClassCandidates(row.key).length);}
function createNpcSessionPlayers(count,existingPlayers=[],templates=[]) {
  const races=initialNpcRaceCandidates();
  if(count>0&&!races.length)throw new Error('使用可能な種族がありません。種族シートの設定を確認してください');
  const assigned=[...existingPlayers];
  return Array.from({length:count},(_,index)=>{
    const id=templates[index]?.id||`npc-${index+1}`,race=selectV39InitialRace(races,assigned)?.key;
    assigned.push({race});
    const classes=getV39InitialSovereignClassCandidates(race),className=(classes.find(row=>row.名前==='ファイター')||classes[0])?.名前;
    const player=createPlayerRecord({id,label:templates[index]?.label||`NPC勢力${index+1}`,race,isPlayer:false,autoInitialRace:true,ready:true,controllerParticipantId:'',
      factionState:createPlayerFactionState({nationLogKey:id},id)},index);
    const result=applyV39InitialSovereignProfile({players:[player]},{playerId:id,race,className,characterName:`${race}の統治者`,villageName:`${race}の拠点`});
    if(!result.ok)throw new Error(result.reason);
    const created=result.state.players[0];
    const options=getV39UnitCreationOptions(created);
    const candidates=[...options.classes].sort((a,b)=>(a.名前===className?-1:0)-(b.名前===className?-1:0));
    let check=null;
    for(const row of candidates){
      const candidate=inspectV39UnitCreation({players:[created]},created,{mode:'army',race,className:row.名前,count:1});
      if(candidate.classRow&&candidate.militaryLevel>=candidate.mode.requiredMilitaryLevel&&(!candidate.recruitment||candidate.recruitment.available)){
        check=candidate;break;
      }
    }
    if(!check)throw new Error(`${race}: 初期軍隊として作成可能なクラスがありません`);
    // This is an initial grant, not a paid training order before the base has been placed.
    const armies=Array.from({length:Math.max(0,Math.floor(Number(npcBalance.initialArmies)||0))},(_,armyIndex)=>{
      const unit=buildV39UnitEntity({id:`${id}-initial-army-${armyIndex+1}`,name:`${race}${check.classRow.ルビ||check.classRow.名前}軍${armyIndex+1}`,race,className:check.classRow.名前,
        level:check.initialLevel,unitType:check.mode.unitTypeLabel,combatProfile:check.mode,isMob:true,isNamed:false,
        role:`メンバー / ${check.mode.unitTypeLabel}`,equipment:buildV39ClassEquipment(check.classRow)});
      return {...unit,x:null,y:null,position:null,initialSettlementSlot:0};
    });
    return {...created,factionState:{...created.factionState,units:[...created.factionState.units,...armies]}};
  });
}

function reconcileInitialNpcRaces(){
  const pending=state.players.filter(p=>p.isPlayer===false&&p.autoInitialRace&&!getFactionSettlements(p.factionState).some(s=>s.placed));
  const assigned=state.players.filter(p=>!pending.includes(p)),replacements=new Map(),races=initialNpcRaceCandidates();
  for(const player of pending){
    const count=race=>assigned.filter(p=>normalizeV39RaceName(p.race)===normalizeV39RaceName(race)).length;
    if(count(player.race)>Math.min(...races.map(row=>count(row.key)))){
      const next=createNpcSessionPlayers(1,assigned,[player])[0];replacements.set(player.id,next);assigned.push(next);
    }else assigned.push(player);
  }
  if(replacements.size)setState({players:state.players.map(p=>replacements.get(p.id)||p)},{reason:'initial-npc-race-reconciled'});
}

function startMultiplayerSession(playerCount, options = {}) {
  const count = normalizeV39LocalPlayerCount(playerCount);
  const initialPlayers = createMultiplayerSessionPlayers(count, options?.playerFactionSelections);
  if (initialPlayers.some(player => !String(player?.race || "").trim())) {
    throw new Error("開始勢力が未選択のプレイヤーがいます。");
  }
  const session = createRemoteSessionParticipants(
    initialPlayers,
    options?.participants,
    options?.playerParticipantAssignments
  );
  if (!session.players.length || !session.sessionParticipants.length) {
    throw new Error("通信参加者がゲーム状態へ接続されていません。");
  }
  const gameSettings = normalizeGameStartSettings(options?.gameSettings || {...state.gameSettings,npcFactionCount:0});
  const players = [...session.players,...createNpcSessionPlayers(gameSettings.npcFactionCount,session.players)];
  const activePlayerId = players[0]?.id || "";
  state = normalizeState({
    ...EMPTY_STATE,
    gameSettings,
    players,
    activePlayerId,
    sessionParticipants:session.sessionParticipants,
    timeline:{
      ...EMPTY_STATE.timeline,
      playerTurnOrder:session.players.map(player => player.id),
      activeTurnPlayerId:activePlayerId,
      endedPlayerIds:[]
    }
  });
  dispatchChange("multiplayer-session-started");
  window.dispatchEvent(new CustomEvent("v39:multiplayer-session-started", {
    detail:{
      playerCount:count,
      participantCount:session.sessionParticipants.length,
      activePlayerId,
      playerIds:players.map(player => player.id),
      participantIds:session.sessionParticipants.map(participant => participant.participantId)
    }
  }));
  return getState();
}

function startFixedMapSession({mapData, players, ...spatial}, {editing = false} = {}) {
  const activePlayerId = players.find(player => player.isPlayer)?.id ?? (editing ? players[0]?.id : undefined);
  if ((!editing && !activePlayerId) || typeof window.loadV39FieldSnapshot !== "function") {
    throw new Error("固定マップを開始できる状態ではありません。");
  }
  const next = normalizeState({
    ...EMPTY_STATE,
    ...spatial,
    players,
    activePlayerId,
    gameSettings:{...EMPTY_STATE.gameSettings,npcFactionCount:players.filter(player => !player.isPlayer).length},
    timeline:{...EMPTY_STATE.timeline,activeTurnPlayerId:activePlayerId,
      playerTurnOrder:players.filter(player => player.isPlayer).map(player => player.id)}
  });
  const previous = state;
  state = editing ? next : restoreV39InitialTerritorySurveys(next,mapData);
  try {
    window.loadV39FieldSnapshot(mapData,{neutralVillageCount:0});
  } catch (error) {
    state = previous;
    throw error;
  }
  dispatchChange(editing ? "fixed-map-editing" : "local-session-started");
  if (editing) return;
  window.dispatchEvent(new CustomEvent("v39:local-session-started",{
    detail:{playMode:"single-normal",playerCount:next.timeline.playerTurnOrder.length,activePlayerId,
      playerIds:players.map(player => player.id),participantCount:next.sessionParticipants.length}
  }));
  window.dispatchEvent(new CustomEvent("v39:initial-placement-complete",{
    detail:{playerId:activePlayerId,mapData,restored:true}
  }));
  const faction = getActiveFactionState();
  const leader = faction?.units.find(unit => unit.id === faction.selectedUnitId);
  if (leader) focusV39MapTile(leader,{worldId:"surface",select:true,notify:false});
}

function startLocalSession(playerCount, options = {}) {
  const count = normalizeV39LocalPlayerCount(playerCount);
  const playMode = options?.playMode === "single-test" ? "single-test" : "single-normal";
  const initialPlayers = playMode === "single-test"
    ? createTestLocalSessionPlayers(count)
    : createNormalLocalSessionPlayers(count);
  if (!initialPlayers.length) return getState();
  const session = createLocalSessionParticipants(
    initialPlayers,
    options?.participantCount,
    options?.playerParticipantAssignments
  );
  const gameSettings = normalizeGameStartSettings(options?.gameSettings || {...state.gameSettings,npcFactionCount:0});
  const players = [...session.players,...createNpcSessionPlayers(gameSettings.npcFactionCount,session.players)];
  const activePlayerId = players[0].id;
  const activeTurnPlayerId = activePlayerId;
  state = normalizeState({
    ...EMPTY_STATE,
    gameSettings,
    players,
    activePlayerId,
    sessionParticipants:session.sessionParticipants,
    timeline:{
      ...EMPTY_STATE.timeline,
      playerTurnOrder:session.players.map(player => player.id),
      activeTurnPlayerId,
      endedPlayerIds:[]
    }
  });
  dispatchChange("local-session-started");
  window.dispatchEvent(new CustomEvent("v39:local-session-started", {
    detail:{ playMode, playerCount:count, participantCount:session.sessionParticipants.length, activePlayerId, playerIds:players.map(player => player.id) }
  }));
  return getState();
}

function updateActiveFactionState(patch = {}, options = {}) {
  const activeId = state.activePlayerId;
  if(patch.units?.some(u=>Object.hasOwn(u,'controlledFrom'))){
    const players=state.players.map(p=>p.id===activeId?{...p,factionState:{...p.factionState,...patch}}:p);
    setState({players},options);
    return getActiveFactionState();
  }
  if (patch && Object.hasOwn(patch, "selectedUnitId") && Object.keys(patch).length === 1) {
    // 選択だけで陣営全体のユニットや拠点を再計算しない。
    const selectedUnitId = String(patch.selectedUnitId || "");
    state = {
      ...state,
      players:state.players.map(player => player.id === activeId
        ? { ...player, factionState:{ ...player.factionState, selectedUnitId } }
        : player)
    };
    if (options.silent !== true) dispatchChange(options.reason || "active-faction");
    return options.returnState === false ? undefined : getActiveFactionState();
  }
  const next = {
    ...state,
    players: state.players.map(player => player.id === activeId
      ? { ...player, factionState:normalizeFactionState({ ...player.factionState, ...patch }, player.id, player.race) }
      : player)
  };
  applyDeathPurification(state,next,Object.hasOwn(patch,'units')?['players']:[],options);
  const namedUnits = Object.hasOwn(patch, "units")
    ? resolveNamedUnits(next.players.filter(player => player.id === activeId)) : [];
  state=next;
  notifyNamedUnits(namedUnits, next.timeline.turnNumber);
  if (options.silent !== true) dispatchChange(options.reason || "active-faction");
  return getActiveFactionState();
}

function coordKey(x, y) {
  const nx = Math.floor(Number(x));
  const ny = Math.floor(Number(y));
  return Number.isFinite(nx) && Number.isFinite(ny) ? `${nx},${ny}` : "";
}

function updateTileState(x, y, patch = {}) {
  const key = coordKey(x, y);
  if (!key) return getState();
  if (Object.prototype.hasOwnProperty.call(patch, "owner")) state.territoryOwnerByTile = { ...state.territoryOwnerByTile, [key]:patch.owner };
  if (Object.prototype.hasOwnProperty.call(patch, "dangerPercent")) state.dangerPercentByTile = { ...state.dangerPercentByTile, [key]:patch.dangerPercent };
  if (Object.prototype.hasOwnProperty.call(patch, "facilities")) state.facilitiesByTile = { ...state.facilitiesByTile, [key]:patch.facilities };
  if (Object.prototype.hasOwnProperty.call(patch, "territoryState")) state.territoryStateByTile = {
    ...state.territoryStateByTile,
    [key]:normalizeTerritoryStateRecord(patch.territoryState, patch.settlementId)
  };
  if (Object.prototype.hasOwnProperty.call(patch, "recoveryPercent")) state.recoveryPercentByTile = { ...state.recoveryPercentByTile, [key]:patch.recoveryPercent };
  dispatchChange("tile");
  return getState();
}

function clearState(options = {}) {
  state = normalizeState(EMPTY_STATE);
  if (options.silent !== true) dispatchChange("clear");
  return getState();
}

window.getV39GameState = getState;
window.setV39GameState = setState;
window.patchV39EnemyTurnState = patchEnemyTurnState;
window.getV39EnemyTurnState = () => state;
window.getV39ActivePlayer = getActivePlayer;
window.getV39ActivePlayerId = () => state.activePlayerId;
window.getV39ActiveFactionState = getActiveFactionState;
window.getV39TimelineState = getTimelineState;
window.getV39ActiveWorldId = () => state.activeWorldId;
window.getV39GameSettings = () => ({...state.gameSettings});
window.hasV39ActiveTeleportGates=()=>state.teleportGates.some(g=>g.worldId===state.activeWorldId&&g.expiresAtTurn>state.timeline.turnNumber);
window.getV39ExplorationWorldIds = () => Object.keys(state.explorationWorlds).filter(id => state.explorationWorlds[id]?.map);
window.setV39ActivePlayer = setActivePlayer;
window.updateV39TimelineState = updateTimelineState;
window.updateV39ActiveFactionState = updateActiveFactionState;
window.updateV39TileState = updateTileState;
window.clearV39GameState = clearState;
window.startV39LocalSession = startLocalSession;
window.startV39FixedMapSession = startFixedMapSession;
window.reconcileV39InitialNpcRaces = reconcileInitialNpcRaces;
window.startV39MultiplayerSession = startMultiplayerSession;
window.addV39TestFaction = createTestFaction;
window.__v39GameStateDefaults = normalizeState(window.V39_TEST_GAME_STATE || EMPTY_STATE);
window.__v39TestGameStateDefaults = window.__v39GameStateDefaults;

export {
  coordKey,
  getState,
  setState,
  getActivePlayer,
  getActiveFactionState,
  getTimelineState,
  setActivePlayer,
  updateTimelineState,
  updateActiveFactionState,
  updateTileState,
  clearState,
  normalizeState,
  startMultiplayerSession
};
