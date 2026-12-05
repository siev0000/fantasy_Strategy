import { normalizeFactionSettlements } from "./settlement-state.js";
import {collectV39TradeResourceKnowledge} from './v39-trade-knowledge.js';
import {collectV39AcquiredToolNames} from './v39-tool-knowledge.js';
import { normalizeV39SquadLogistics } from "./v39-logistics-state.js";
import {normalizeV39CountryBonuses} from './v39-country-bonuses.js';

const VISIBILITY_ARRAY_KEYS = Object.freeze([
  "exploredTileKeys",
  "visibleTileKeys",
  "spottedEnemyTileKeys",
  "spottedFactionTileKeys",
  "alertedEnemyTileKeys",
  "alertedFactionTileKeys"
]);

const cloneRows = value => Array.isArray(value)
  ? value.filter(Boolean).map(row => ({ ...row }))
  : [];

const cloneRecord = value => value && typeof value === "object" && !Array.isArray(value)
  ? { ...value }
  : {};

export function createEmptyVisibilityState(source = {}) {
  return { ...Object.fromEntries(VISIBILITY_ARRAY_KEYS.map(key => [
    key,
    Array.isArray(source?.[key]) ? source[key].map(value => String(value || "")).filter(Boolean) : []
  ])), contactReveals:cloneRecord(source?.contactReveals) };
}

export function createEmptyResearchState(source = {}) {
  const progress = source?.progress && typeof source.progress === "object" ? source.progress : {};
  return {
    progress: {
      targetExpMap: cloneRecord(progress.targetExpMap),
      completedByCategoryLevel: cloneRecord(progress.completedByCategoryLevel),
      carryByCategory: cloneRecord(progress.carryByCategory)
    },
    selection: cloneRecord(source?.selection),
    assignedUnitIdByCategory: cloneRecord(source?.assignedUnitIdByCategory),
    settlementIdByCategory: cloneRecord(source?.settlementIdByCategory),
    lastProcessedTurn: Math.max(0, Math.floor(Number(source?.lastProcessedTurn) || 0))
  };
}

export function createEmptyCombatRuntime(source = {}) {
  return {
    cooldownsByUnitId: cloneRecord(source?.cooldownsByUnitId),
    activeEffectsByUnitId: cloneRecord(source?.activeEffectsByUnitId),
    pendingActionsByUnitId: cloneRecord(source?.pendingActionsByUnitId),
    lastEnemyActionAtMsById: cloneRecord(source?.lastEnemyActionAtMsById)
  };
}

export function createEmptyExplorationState(source = {}) {
  return {
    researchDiscoveryVersion: Number(source?.researchDiscoveryVersion) || 0,
    discoveredFeaturesByTile: cloneRecord(source?.discoveredFeaturesByTile),
    discoveredCaveEntrancesByTile: cloneRecord(source?.discoveredCaveEntrancesByTile),
    discoveredSpecialtiesByTile: cloneRecord(source?.discoveredSpecialtiesByTile),
    // 索敵で確認した他勢力だけを保持する。未発見勢力はここへ追加しない。
    discoveredFactionsByPlayerId: cloneRecord(source?.discoveredFactionsByPlayerId),
    surveyedTileKeys: Array.isArray(source?.surveyedTileKeys) ? [...new Set(source.surveyedTileKeys.map(String).filter(Boolean))] : [],
    initialTerritoryTileKeys: Array.isArray(source?.initialTerritoryTileKeys) ? [...new Set(source.initialTerritoryTileKeys.map(String).filter(Boolean))] : [],
    gatheredAtTurnByTile: cloneRecord(source?.gatheredAtTurnByTile),
    history: cloneRows(source?.history),
    lastProcessedTurn: Math.max(0, Math.floor(Number(source?.lastProcessedTurn) || 0))
  };
}

export function createPlayerFactionState(source = {}, ownerPlayerId = "") {
  const settlementState = normalizeFactionSettlements(source, ownerPlayerId);
  const aiTeams=source?.aiState?.resourceTeams??source?.aiState?.developmentPlan?.resourceTeams;
  const aiSupplyBudget=source?.aiState?.supplyBudgetBySettlement??source?.aiState?.developmentPlan?.supplyBudgetBySettlement;
  const aiUnitTarget=source?.aiState?.resourceUnitTarget??source?.aiState?.developmentPlan?.reinforcement?.target;
  const sourceWithoutLegacyVillage = { ...source };
  delete sourceWithoutLegacyVillage.village;
  return {
    ...sourceWithoutLegacyVillage,
    countryBonuses:normalizeV39CountryBonuses(source?.countryBonuses),
    settlements: settlementState.settlements,
    selectedSettlementId: settlementState.selectedSettlementId,
    knownTradeResourceNames:collectV39TradeResourceKnowledge({...source,settlements:settlementState.settlements}),
    acquiredToolNames:collectV39AcquiredToolNames({...source,settlements:settlementState.settlements}),
    units: cloneRows(source?.units),
    unitTrainingQueue: cloneRows(source?.unitTrainingQueue),
    lastTrainingToolLoadout: cloneRows(source?.lastTrainingToolLoadout),
    recruitInstructorByTile:cloneRecord(source?.recruitInstructorByTile),
    recruitInstructorTransfers:cloneRecord(source?.recruitInstructorTransfers),
    squads: cloneRows(source?.squads).map(normalizeV39SquadLogistics),
    deadUnitReserve: Array.isArray(source?.deadUnitReserve)?structuredClone(source.deadUnitReserve):[],
    soulStorage: cloneRows(source?.soulStorage),
    facilityStorage: Array.isArray(source?.facilityStorage)?structuredClone(source.facilityStorage):[],
    discoveredFusionKeys: Array.isArray(source?.discoveredFusionKeys)?[...new Set(source.discoveredFusionKeys.filter(key=>typeof key==='string'&&key))]:[],
    facilitySummonsBySlot:source?.facilitySummonsBySlot?structuredClone(source.facilitySummonsBySlot):{},
    logisticsRoutes:Array.isArray(source?.logisticsRoutes)?structuredClone(source.logisticsRoutes):[],
    deathHistory: cloneRows(source?.deathHistory),
    selectedUnitId: String(source?.selectedUnitId || ""),
    villagePlacementMode: !!source?.villagePlacementMode,
    moveCommandUnitId: String(source?.moveCommandUnitId || ""),
    nationLogKey: String(source?.nationLogKey || ""),
    encounterMoveLocks: cloneRecord(source?.encounterMoveLocks),
    golemOrders: Array.isArray(source?.golemOrders) ? source.golemOrders.map(order=>({...order})) : [],
    golemOrderSerial: Math.max(0,Number(source?.golemOrderSerial)||0),
    spyOperations:structuredClone(source.spyOperations || {agents:[],intel:[],networks:[],alerts:{}}),
    villagePrisoners:structuredClone(source.villagePrisoners || []),
    factionSightings:cloneRecord(source?.factionSightings),
    visibility: createEmptyVisibilityState(source?.visibility),
    research: createEmptyResearchState(source?.research),
    exploration: createEmptyExplorationState(source?.exploration),
    activityLog: cloneRows(source?.activityLog),
    eventDialogueById: source?.eventDialogueById ? structuredClone(source.eventDialogueById) : {},
    aiState: {
      behaviorPatternId: String(source?.aiState?.behaviorPatternId || ""),
      lastProcessedTurn: Math.max(0, Math.floor(Number(source?.aiState?.lastProcessedTurn) || 0)),
      lastCommands: Array.isArray(source?.aiState?.lastCommands) ? source.aiState.lastCommands.map(String) : [],
      history: cloneRows(source?.aiState?.history),
      objective: cloneRecord(source?.aiState?.objective),
      growthPlan: source?.aiState?.growthPlan ? structuredClone(source.aiState.growthPlan) : null,
      lastEquipmentTurn: Math.max(0,Math.floor(Number(source?.aiState?.lastEquipmentTurn)||0)),
      lastCommerceTurn: Math.max(0,Math.floor(Number(source?.aiState?.lastCommerceTurn)||0)),
      resourceTeams: Array.isArray(aiTeams)?structuredClone(aiTeams):[],
      resourceUnitTarget:aiUnitTarget==null?undefined:Math.max(0,Math.floor(Number(aiUnitTarget)||0)),
      supplyBudgetBySettlement:structuredClone(cloneRecord(aiSupplyBudget)),
      developmentPlan: source?.aiState?.developmentPlan ? structuredClone(source.aiState.developmentPlan) : null
    },
    nationPolicy: {
      governmentSelections: cloneRecord(source?.nationPolicy?.governmentSelections),
      diplomacyStanceId: String(source?.nationPolicy?.diplomacyStanceId || ""),
      organizationIds: Array.isArray(source?.nationPolicy?.organizationIds) ? source.nationPolicy.organizationIds.map(String).filter(Boolean) : [],
      modifiers: cloneRecord(source?.nationPolicy?.modifiers)
    },
    combatRuntime: createEmptyCombatRuntime(source?.combatRuntime)
  };
}

export function createPlayerRecord(source = {}, index = 0) {
  const playerNo = Math.max(1, Math.floor(Number(index) + 1 || 1));
  return {
    ...source,
    id: String(source?.id || `player-${playerNo}`),
    label: String(source?.label || source?.displayName || `プレイヤー${playerNo}`),
    isPlayer: source?.isPlayer !== false,
    // 操作を担当する参加者。通信時も同じIDで命令の送信元を照合する。
    controllerParticipantId: String(source?.controllerParticipantId || "local-1"),
    race: String(source?.race || ""),
    ready: !!source?.ready,
    factionState: createPlayerFactionState(source?.factionState, String(source?.id || `player-${playerNo}`))
  };
}

export const PLAYER_FACTION_STATE_KEYS = Object.freeze([
  "countryBonuses",
  "knownTradeResourceNames",
  "acquiredToolNames",
  "tradeContracts",
  "negotiationAttempts",
  "settlements",
  "selectedSettlementId",
  "units",
  "unitTrainingQueue",
  "lastTrainingToolLoadout",
  "recruitInstructorByTile",
  "recruitInstructorTransfers",
  "squads",
  "deadUnitReserve",
  "soulStorage",
  "facilityStorage",
  "facilitySummonsBySlot",
  "logisticsRoutes",
  "logisticsSerial",
  "deathHistory",
  "selectedUnitId",
  "villagePlacementMode",
  "moveCommandUnitId",
  "nationLogKey",
  "encounterMoveLocks",
  "golemOrders",
  "golemOrderSerial",
  "spyOperations",
  "villagePrisoners",
  "factionSightings",
  "visibility",
  "research",
  "exploration",
  "activityLog",
  "aiState",
  "nationPolicy",
  "combatRuntime"
]);
