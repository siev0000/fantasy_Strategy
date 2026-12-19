import {resolveSoulClass} from "../../lib/game-data-registry.js";
import {normalizeV39LegacyCombatSave} from '../../lib/v39-legacy-combat-save.js';
import {migrateV39LegacyGiantFormSave} from '../../lib/v39-legacy-giant-form-save.js';
import {isV39AutoFoodResupplyEnabled} from '../../lib/v39-carried-food.js';
const SAVE_FORMAT = "fantasy-strategy-v39";
import {V39_SOUL_APP_FIELDS,normalizeV39SoulAppSettings} from '../../lib/v39-soul-app.js';
import { getGameDataRows } from "../../lib/game-data-registry.js";
import {normalizeV39RecoveryWaitPercent,updateV39RecoveryWaitSettings} from '../../lib/v39-recovery-wait.js';
import {normalizeV39DetectionScoutBonus,V39_DETECTION_BONUS_MIN,V39_DETECTION_BONUS_MAX} from '../../lib/v39-detection-settings.js';
import {normalizeV39DamageMultiplier,normalizeV39SkillCounterHoldTurns,V39_SKILL_COUNTER_HOLD,V39_DAMAGE_MULTIPLIER_MIN,V39_DAMAGE_MULTIPLIER_MAX,V39_DAMAGE_MULTIPLIER_STEP} from '../../lib/v39-combat-settings.js';
import { GAME_START_FIELD_VISION_BONUS_MAX, GAME_START_FIELD_VISION_BONUS_MIN, normalizeFieldVisionBonusTiles, normalizeGameStartSettings } from '../../lib/game-start-settings.js';
import {openV39AudioSettings} from "../ui/v39-audio-settings.js";

const SAVE_VERSION = 4;

const skillByName = new Map([...getGameDataRows("スキル一覧"), ...getGameDataRows("テストスキル")]
  .map(row => [String(row?.名前 || "").trim(), row]).filter(([name]) => name));

function stripDefinitionSnapshots(value, key = "") {
  if (value === null || value === undefined || typeof value !== "object") return value;
  if (["derivedCharacter", "raceRow", "classRow", "secondClassRow", "skillRow"].includes(key)) return undefined;
  if (key === "source" && !Array.isArray(value)) return undefined;
  if (value instanceof Set || value instanceof Map) return value;
  if (Array.isArray(value)) return value.map(item => stripDefinitionSnapshots(item)).filter(item => item !== undefined);
  return Object.fromEntries(Object.entries(value)
    .map(([childKey, childValue]) => [childKey, stripDefinitionSnapshots(childValue, childKey)])
    .filter(([, childValue]) => childValue !== undefined));
}

function hydratePendingAction(action, context) {
  if (!action || typeof action !== "object") return action;
  const skillName = String(action.skillName || action.skillRow?.名前 || "").trim();
  const skillRow = skillByName.get(skillName);
  if (!skillRow) {
    console.error("[セーブ読込] スキル参照が見つかりません", { 対象:context, 項目名:"skillName", 値:skillName });
    return null;
  }
  return { ...action, skillName, skillRow };
}

function hydrateRuntimeDefinitions(gameState) {
  const players = (gameState?.players || []).map(player => {
    const runtime = player?.factionState?.combatRuntime || {};
    const pendingActionsByUnitId = Object.fromEntries(Object.entries(runtime.pendingActionsByUnitId || {})
      .map(([unitId, action]) => [unitId, hydratePendingAction(action, `プレイヤー:${player.id}/ユニット:${unitId}`)])
      .filter(([, action]) => action));
    return { ...player, factionState:{ ...player.factionState, combatRuntime:{ ...runtime, pendingActionsByUnitId } } };
  });
  const hydrateEnemyRuntime=(runtime={},worldId="active")=>({...runtime,
    pendingActionsByEnemyId:Object.fromEntries(Object.entries(runtime.pendingActionsByEnemyId||{})
      .map(([enemyId,action])=>[enemyId,hydratePendingAction(action,`${worldId}/敵:${enemyId}`)])
      .filter(([,action])=>action))});
  const explorationWorlds=Object.fromEntries(Object.entries(gameState?.explorationWorlds||{}).map(([id,world])=>[id,
    {...world,spatial:{...world.spatial,enemyCombatRuntime:hydrateEnemyRuntime(world.spatial?.enemyCombatRuntime,id)}}]));
  return { ...gameState, players, explorationWorlds, enemyCombatRuntime:hydrateEnemyRuntime(gameState?.enemyCombatRuntime) };
}

function encodeSpecialValues(_key, value) {
  if (value instanceof Set) return { __v39Type:"Set", values:[...value] };
  if (value instanceof Map) return { __v39Type:"Map", entries:[...value.entries()] };
  return value;
}

function decodeSpecialValues(_key, value) {
  if (value?.__v39Type === "Set" && Array.isArray(value.values)) return new Set(value.values);
  if (value?.__v39Type === "Map" && Array.isArray(value.entries)) return new Map(value.entries);
  return value;
}

function activeViewSnapshot() {
  const scene = window.__v39FieldRuntime?.game?.scene?.getScenes?.(true)?.[0];
  const camera = scene?.cameras?.main;
  return {
    camera:camera ? { scrollX:camera.scrollX, scrollY:camera.scrollY, zoom:camera.zoom } : null,
    selectedTile:scene?.v39SelectedTile ? { ...scene.v39SelectedTile } : null
  };
}

export function createV39SaveData() {
  const runtime = window.__v39FieldRuntime;
  const state = window.getV39GameState?.();
  if (!state) throw new Error("ゲーム状態が初期化されていません");
  return {
    format:SAVE_FORMAT,
    version:SAVE_VERSION,
    savedAt:new Date().toISOString(),
    gameState:stripDefinitionSnapshots({...state,explorationWorlds:window.captureV39ExplorationWorlds?.()||state.explorationWorlds}),
    field:runtime?.mapData ? { settings:runtime.settings || {}, mapData:runtime.mapData } : null,
    view:activeViewSnapshot()
  };
}

export function exportV39SaveJson(space = 2) {
  return JSON.stringify(createV39SaveData(), encodeSpecialValues, space);
}

function validateSaveData(save) {
  if (!save || save.format !== SAVE_FORMAT) throw new Error("v39用のセーブデータではありません");
  if (Number(save.version) > SAVE_VERSION) throw new Error(`未対応のセーブバージョンです: ${save.version}`);
  if (!save.gameState || !Array.isArray(save.gameState.players)) throw new Error("プレイヤー状態がありません");
  if (save.field && !Array.isArray(save.field?.mapData?.grid)) throw new Error("マップ状態が不正です");
  return save;
}

const integer = (value, fallback = 0) => Number.isFinite(Number(value)) ? Math.floor(Number(value)) : fallback;
const legacyRemainingTurns = (deadlineMs, currentMs) => Math.max(0, Math.ceil((Number(deadlineMs) - Number(currentMs)) / 1000) || 0);

function migrateDeadlineRecord(record, currentMs, currentTurn) {
  return Object.fromEntries(Object.entries(record || {}).map(([ownerId, deadlines]) => [ownerId,
    Object.fromEntries(Object.entries(deadlines || {}).map(([name, deadlineMs]) => [name,
      currentTurn + legacyRemainingTurns(deadlineMs, currentMs)]))
  ]));
}

function migrateEffectRecord(record, currentMs, currentTurn) {
  return Object.fromEntries(Object.entries(record || {}).map(([ownerId, effects]) => [ownerId,
    (Array.isArray(effects) ? effects : []).map(effect => {
      const { expiresAtMs, ...rest } = effect || {};
      return { ...rest, expiresAtTurn:currentTurn + legacyRemainingTurns(expiresAtMs, currentMs) };
    })
  ]));
}

function migratePendingRecord(record, currentMs, currentTurn) {
  return Object.fromEntries(Object.entries(record || {}).map(([ownerId, pending]) => {
    if (!pending || typeof pending !== "object") return [ownerId, pending];
    const { startedAtMs, resolvesAtMs, ...rest } = pending;
    return [ownerId, {
      ...rest,
      startedTurn:currentTurn,
      resolvesAtTurn:currentTurn + legacyRemainingTurns(resolvesAtMs, currentMs)
    }];
  }));
}

function migrateDeadUnit(unit, savedAtMs, currentTurn) {
  if (!unit || typeof unit !== "object") return unit;
  const { diedAtMs, deadAtMs, deadExpireAtMs, ...rest } = unit;
  if (!deadExpireAtMs) return unit;
  const diedAtTurn = Math.max(1, integer(unit?.deathTurn, currentTurn));
  return {
    ...rest,
    deathTurn:diedAtTurn,
    diedAtTurn,
    deadExpireTurn:currentTurn + legacyRemainingTurns(deadExpireAtMs, savedAtMs)
  };
}

function migrateGameStateTiming(gameState, savedAt) {
  const timeline = gameState?.timeline || {};
  const { elapsedMs:legacyElapsedMs, lastTurnAdvancedAtMs:_legacyTurnAdvancedAtMs, ...turnTimeline } = timeline;
  const currentTurn = Math.max(1, integer(timeline.turnNumber, 1));
  const currentMs = Math.max(0, Number(legacyElapsedMs) || 0);
  const savedAtMs = Number.isFinite(Date.parse(savedAt || "")) ? Date.parse(savedAt) : Date.now();
  const players = (gameState?.players || []).map(player => {
    const faction = player?.factionState || {};
    const runtime = faction.combatRuntime || {};
    return {
      ...player,
      factionState:{
        ...faction,
        units:(faction.units || []).map(unit => migrateDeadUnit(unit, savedAtMs, currentTurn)),
        deadUnitReserve:(faction.deadUnitReserve || []).map(entry => ({ ...entry, unit:migrateDeadUnit(entry?.unit, savedAtMs, currentTurn) })),
        combatRuntime:{
          ...runtime,
          pendingActionsByUnitId:migratePendingRecord(runtime.pendingActionsByUnitId, currentMs, currentTurn),
          cooldownsByUnitId:migrateDeadlineRecord(runtime.cooldownsByUnitId, currentMs, currentTurn),
          activeEffectsByUnitId:migrateEffectRecord(runtime.activeEffectsByUnitId, currentMs, currentTurn)
        }
      }
    };
  });
  const enemyRuntime = gameState?.enemyCombatRuntime || {};
  const { lastActionAtMsByEnemyId:_legacyEnemyActions, ...turnEnemyRuntime } = enemyRuntime;
  return {
    ...gameState,
    players,
    enemies:(gameState?.enemies || []).map(unit => migrateDeadUnit(unit, savedAtMs, currentTurn)),
    enemyCombatRuntime:{
      ...turnEnemyRuntime,
      pendingActionsByEnemyId:migratePendingRecord(enemyRuntime.pendingActionsByEnemyId, currentMs, currentTurn),
      cooldownsByEnemyId:migrateDeadlineRecord(enemyRuntime.cooldownsByEnemyId, currentMs, currentTurn),
      activeEffectsByEnemyId:migrateEffectRecord(enemyRuntime.activeEffectsByEnemyId, currentMs, currentTurn),
      lastActionTurnByEnemyId:{}
    },
    timeline:{ ...turnTimeline, phase:"player" }
  };
}

function migrateGameStateLocalSession(gameState) {
  const players = Array.isArray(gameState?.players) ? gameState.players : [];
  const playerIds = players.map(player => String(player?.id || "").trim()).filter(Boolean);
  const activePlayerId = playerIds.includes(String(gameState?.activePlayerId || ""))
    ? String(gameState.activePlayerId)
    : (playerIds[0] || "");
  const participantId = "local-1";
  return {
    ...gameState,
    players:players.map(player => ({ ...player, controllerParticipantId:String(player?.controllerParticipantId || participantId) })),
    sessionParticipants:Array.isArray(gameState?.sessionParticipants) && gameState.sessionParticipants.length
      ? gameState.sessionParticipants
      : [{ participantId, name:"参加者1", controlMode:"local", assignedPlayerIds:playerIds }],
    timeline:{
      ...(gameState?.timeline || {}),
      playerTurnOrder:Array.isArray(gameState?.timeline?.playerTurnOrder) && gameState.timeline.playerTurnOrder.length
        ? gameState.timeline.playerTurnOrder
        : playerIds,
      activeTurnPlayerId:String(gameState?.timeline?.activeTurnPlayerId || activePlayerId),
      endedPlayerIds:Array.isArray(gameState?.timeline?.endedPlayerIds) ? gameState.timeline.endedPlayerIds : []
    }
  };
}

function migrateSaveData(save) {
  const sourceVersion = Math.max(1, Number(save?.version) || 1);
  let migrated = save;
  if (Number(migrated.version) < 2) {
    migrated = {
      ...migrated,
      version:2,
      gameState:stripDefinitionSnapshots(migrated.gameState)
    };
  }
  if (Number(migrated.version) < 3) {
    migrated = {
      ...migrated,
      version:3,
      gameState:migrateGameStateTiming(migrated.gameState, migrated.savedAt)
    };
  }
  if (Number(migrated.version) < 4) {
    migrated = {
      ...migrated,
      version:4,
      gameState:migrateGameStateLocalSession(migrated.gameState)
    };
  }
  return { save:migrated, sourceVersion };
}

function restoreView(view) {
  if (!view) return;
  let attempts = 0;
  const apply = () => {
    const scene = window.__v39FieldRuntime?.game?.scene?.getScenes?.(true)?.[0];
    if (!scene && attempts++ < 60) return window.setTimeout(apply, 25);
    if (!scene) return;
    if (view.selectedTile) scene.v39SelectedTile = { ...view.selectedTile };
    const camera = scene.cameras?.main;
    if (camera && view.camera) {
      camera.setZoom(Number(view.camera.zoom) || camera.zoom);
      scene.v39RequestedZoom = camera.zoom;
      camera.scrollX = Number(view.camera.scrollX) || 0;
      camera.scrollY = Number(view.camera.scrollY) || 0;
    }
    window.dispatchEvent(new CustomEvent("v39:save-view-restored", { detail:{ ...view } }));
  };
  apply();
}

export function importV39SaveJson(jsonText) {
  let save;
  try {
    save = JSON.parse(String(jsonText || ""), decodeSpecialValues);
  } catch {
    throw new Error("JSONを読み取れませんでした");
  }
  validateSaveData(save);
  const migration = migrateSaveData(save);
  save = validateSaveData(migration.save);
  save = {...save,gameState:migrateV39LegacyGiantFormSave(normalizeV39LegacyCombatSave(save.gameState),undefined,resolveSoulClass)};
  const recovery=window.recoverV39MissingCaves?.(hydrateRuntimeDefinitions(save.gameState),save.field?.mapData);
  if(recovery){
    save.gameState=recovery.state;
    const active=recovery.state.explorationWorlds?.[recovery.state.activeWorldId||'surface'];
    if(!save.field?.mapData?.grid&&active?.map)save.field={mapData:active.map,settings:active.settings||{}};
  }
  const activeRegenerated=recovery?.reports.some(report=>report.worldId===save.gameState.activeWorldId);
  if(activeRegenerated)save.view=null;
  if (save.field) window.loadV39FieldSnapshot?.(save.field.mapData, save.field.settings || {}, {layerChange:true,worldId:save.gameState.activeWorldId||'surface',resetWorldLayers:true});
  window.setV39GameState?.(hydrateRuntimeDefinitions(save.gameState), { reason:"save-loaded" });
  restoreView(save.view);
  window.dispatchEvent(new CustomEvent("v39:save-loaded", {
    detail:{ version:save.version, sourceVersion:migration.sourceVersion, savedAt:save.savedAt || "" }
  }));
  if(recovery?.reports.length)window.logV39CaveRecovery?.(recovery.reports);
  if(activeRegenerated){
    const player=window.getV39ActivePlayer?.();
    if(player?.factionState.selectedUnitId)window.viewV39OwnedUnitWorld?.(player.factionState.selectedUnitId);
  }
  const missingWorlds=new Set(save.gameState.players.flatMap(player=>player.factionState?.units||[])
    .filter(unit=>Number(unit.hp??unit.currentHp)>0&&(unit.worldId||'surface')!=='surface'
      &&unit.worldId!==save.gameState.activeWorldId&&!save.gameState.explorationWorlds?.[unit.worldId]?.map)
    .map(unit=>unit.worldId));
  if(missingWorlds.size)window.showV39TurnBanner?.(`セーブ内で${missingWorlds.size}件のユニット所属マップが欠けています。洞窟データを含むバックアップが必要です。`,true);
  return window.getV39GameState?.();
}

function downloadSave() {
  const blob = new Blob([exportV39SaveJson()], { type:"application/json;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `fantasy-strategy-${new Date().toISOString().replaceAll(":", "-")}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

function installSettingsUi() {
  const modal = document.getElementById("settingsModal");
  const body = modal?.querySelector(".modal-body");
  if (!(body instanceof HTMLElement)) return;
  body.innerHTML = `<div class="v39-save-settings">
    <section><button type="button" id="v39-game-audio-settings" data-audio-se="open">音量設定</button></section>
    <section><h3>セーブ・ロード</h3><p>マップ、全プレイヤー、領土、研究、経済、戦闘、外交、地形イベント、カメラ位置を保存します。</p>
      <div><button type="button" id="v39-save-download">セーブを保存</button><button type="button" id="v39-save-load">セーブを読込</button><input id="v39-save-file" type="file" accept="application/json,.json" hidden></div>
      <output id="v39-save-status">未実行</output>
    </section>
    <section><h3>回復まで待機</h3>
      <label>待機を終えるHP <input id="v39-recovery-wait-percent" type="number" min="1" max="100" step="1" aria-label="回復待機の目標HP率"> %</label>
      <p>基本行動の「回復まで待機」で使用します。初期値100%。変更は待機中のユニットにも適用され、セーブに保存されます。</p>
    </section>
    <section><h3>携帯食料</h3><label><input id="v39-food-auto-resupply" type="checkbox"> 自領土で自動補給</label><p>初期ON。ターン開始時と移動後、所属拠点の在庫から目標分（初期15T）を補給します。在庫・積載・APの制限は手動補給と同じ。保存食の加工は手動です。</p></section><section><h3>戦闘ダメージ</h3>
      <label>最終ダメージ倍率 <input id="v39-combat-damage-multiplier" type="number" min="${V39_DAMAGE_MULTIPLIER_MIN}" max="${V39_DAMAGE_MULTIPLIER_MAX}" step="${V39_DAMAGE_MULTIPLIER_STEP}" aria-label="最終ダメージ倍率"> 倍</label>
      <p>共通式の最終HPダメージに適用します。属性威力による災害被害も対象。初期1.5倍。武器威力や能力成長は変更しません。</p>
      <p id="v39-combat-setting-note"></p>
    </section>
    <section><h3>通常反撃</h3>
      <label><input id="v39-normal-counterattacks" type="checkbox"> 有効にする</label>
      <p>初期OFF。有効にすると、武器反撃・肉体反撃の効果を持つユニットが通常攻撃で反撃できます。</p>
    </section>
    <section><h3>戦闘カウンター</h3>
      <label>保持ターン <input id="v39-skill-counter-hold" type="number" min="${V39_SKILL_COUNTER_HOLD.最小}" max="${V39_SKILL_COUNTER_HOLD.最大}" step="1"> T</label>
      <p>攻撃した・されたターンを除き、自分のターン終了時に数えます。新しい設定は次のターン終了から適用します。</p>
    </section>
    <section><h3>索敵の発見判定</h3>
      <label>索敵発見補正 <input id="v39-detection-scout-bonus" type="number" min="${V39_DETECTION_BONUS_MIN}" max="${V39_DETECTION_BONUS_MAX}" step="1" aria-label="索敵発見補正"></label>
      <p>索敵＋補正−距離/霧の減衰が、相手の隠密以上なら発見します。初期値50。索敵範囲は変わりません。</p>
      <p id="v39-detection-setting-note"></p>
    </section>
    <section><h3>フィールド視界</h3>
    <label>追加マス <input id="v39-field-vision-bonus" type="number" min="${GAME_START_FIELD_VISION_BONUS_MIN}" max="${GAME_START_FIELD_VISION_BONUS_MAX}" step="1" aria-label="フィールド視界追加マス"> マス</label>
    <p>地形を見渡せる範囲だけを追加します。初期値2マス。索敵・敵発見距離は広がらず、高低差で視界が遮られます。</p>
  </section>
    <section><h3>魂APP</h3>
      ${Object.entries(V39_SOUL_APP_FIELDS).map(([key,rule])=>`<label>${rule['表示名']} <input id="v39-soul-${key}" type="number" min="${rule['最小']}" max="${rule['最大']}" step="1"></label>`).join('')}
      <p>ユニットはAPP÷除数、村の人口は友好度÷除数。正負を別集計します。必要APPは上位種化用の設定値で、進化先・消費処理は未接続です。</p>
      <p id="v39-soul-setting-note"></p>
      <p id="v39-soul-app-totals"></p>
    </section>
    <section><h3>部隊編制</h3><p>ユニット一覧の「部隊」タブから部隊の作成・メンバー変更・解散ができます。</p></section>
  </div>`;
  body.querySelector("#v39-game-audio-settings").addEventListener("click",openV39AudioSettings);
  const status = document.getElementById("v39-save-status");
  const input = document.getElementById("v39-save-file");
  const foodAuto=document.getElementById('v39-food-auto-resupply');
  const syncFoodAuto=()=>{foodAuto.checked=isV39AutoFoodResupplyEnabled({gameSettings:window.getV39GameSettings?.()});};
  syncFoodAuto();
  foodAuto.addEventListener('change',()=>{
    if(window.isV39MapInputLocked?.()){syncFoodAuto();return;}
    window.setV39GameState({gameSettings:{...window.getV39GameSettings(),carriedFoodAutoResupply:foodAuto.checked}},{reason:'food-auto-resupply-setting'});
  });
  window.addEventListener('v39:game-state-changed',syncFoodAuto);
  const recoveryInput = document.getElementById('v39-recovery-wait-percent');
  const fieldVisionInput = document.getElementById('v39-field-vision-bonus');
  const detectionInput=document.getElementById('v39-detection-scout-bonus');
  const damageInput=document.getElementById('v39-combat-damage-multiplier');
  const counterHoldInput=document.getElementById('v39-skill-counter-hold');
  const normalCounterInput=document.getElementById('v39-normal-counterattacks');
  const syncSoulSettings=()=>{
    const access=window.getV39CombatSettingsAccess?.()||{multiplayer:false,canEdit:true};
    const settings=normalizeV39SoulAppSettings(window.getV39GameSettings?.());
    for(const key of Object.keys(V39_SOUL_APP_FIELDS)){
      const element=document.getElementById(`v39-soul-${key}`);
      element.disabled=!access.canEdit||!!window.isV39MapInputLocked?.();
      if(document.activeElement!==element||access.multiplayer)element.value=settings[key];
    }
    document.getElementById('v39-soul-setting-note').textContent=access.multiplayer?'ホスト設定を使用します。':'変更後の変換から適用し、既に取得したAPPは再計算しません。';
    const state=window.getV39GameState?.({includeWorlds:false});
    const totals=state?.players?.find(player=>player.id===state.activePlayerId)?.factionState?.soulAppTotals;
    document.getElementById('v39-soul-app-totals').textContent=`取得APP: 正 ${Number(totals?.positive)||0} / 負 ${Number(totals?.negative)||0}（絶対値・相殺なし）`;
  };
  for(const key of Object.keys(V39_SOUL_APP_FIELDS)){
    const element=document.getElementById(`v39-soul-${key}`);
    element.addEventListener('change',()=>{
      if(element.disabled||window.isV39MapInputLocked?.())return;
      const patch=normalizeV39SoulAppSettings({...window.getV39GameSettings?.(),[key]:element.value});
      if(window.setV39SoulAppSettings)window.setV39SoulAppSettings(patch);
      else window.setV39GameState({gameSettings:{...window.getV39GameSettings(),...patch}},{reason:'soul-app-setting',returnState:false});
      element.value=patch[key];
    });
  }
  for(const name of ['v39:game-state-changed','v39:shared-rule-settings-changed','v39:map-input-lock-changed'])window.addEventListener(name,syncSoulSettings);
  syncSoulSettings();
  const syncCombatSetting=()=>{
    const access=window.getV39CombatSettingsAccess?.()||{multiplayer:false,canEdit:true};
    damageInput.disabled=!access.canEdit||!!window.isV39MapInputLocked?.();
    counterHoldInput.disabled=damageInput.disabled;
    normalCounterInput.disabled=damageInput.disabled;
    normalCounterInput.checked=window.getV39GameSettings?.()?.normalCounterattacksEnabled===true;
    if(document.activeElement!==counterHoldInput||access.multiplayer)counterHoldInput.value=normalizeV39SkillCounterHoldTurns(window.getV39GameSettings?.()?.skillCounterHoldTurns);
    if(document.activeElement!==damageInput||access.multiplayer)damageInput.value=normalizeV39DamageMultiplier(window.getV39GameSettings?.()?.combatDamageMultiplier);
    document.getElementById('v39-combat-setting-note').textContent=access.multiplayer
      ?access.canEdit?'ホスト設定を全参加者に共有します。':'マルチではホストの設定を使用します。'
      :'全勢力へ共通で適用し、セーブにも保存します。';
  };
  damageInput.addEventListener('change',()=>{
    if(damageInput.disabled||window.isV39MapInputLocked?.())return;
    const value=normalizeV39DamageMultiplier(damageInput.value);
    if(window.setV39CombatDamageMultiplier)window.setV39CombatDamageMultiplier(value);
    else window.setV39GameState({gameSettings:{...window.getV39GameSettings(),combatDamageMultiplier:value}},{reason:'combat-setting',returnState:false});
    damageInput.value=value;
  });
  counterHoldInput.addEventListener('change',()=>{
    if(counterHoldInput.disabled||window.isV39MapInputLocked?.())return;
    const value=normalizeV39SkillCounterHoldTurns(counterHoldInput.value);
    if(window.setV39SkillCounterHoldTurns)window.setV39SkillCounterHoldTurns(value);
    else window.setV39GameState({gameSettings:{...window.getV39GameSettings(),skillCounterHoldTurns:value}},{reason:'skill-counter-setting',returnState:false});
    counterHoldInput.value=value;
  });
  normalCounterInput.addEventListener('change',()=>{
    if(normalCounterInput.disabled||window.isV39MapInputLocked?.())return;
    const normalCounterattacksEnabled=normalCounterInput.checked;
    if(window.setV39NormalCounterattacksEnabled)window.setV39NormalCounterattacksEnabled(normalCounterattacksEnabled);
    else window.setV39GameState({gameSettings:{...window.getV39GameSettings(),normalCounterattacksEnabled}},{reason:'normal-counter-setting',returnState:false});
  });
  for(const name of ['v39:game-state-changed','v39:shared-rule-settings-changed','v39:map-input-lock-changed'])window.addEventListener(name,syncCombatSetting);
  syncCombatSetting();
  const syncDetectionSetting=()=>{
    const access=window.getV39DetectionSettingsAccess?.()||{multiplayer:false,canEdit:true};
    detectionInput.disabled=!access.canEdit||!!window.isV39MapInputLocked?.();
    if(document.activeElement!==detectionInput||access.multiplayer)detectionInput.value=normalizeV39DetectionScoutBonus(window.getV39GameSettings?.()?.detectionScoutBonus);
    document.getElementById('v39-detection-setting-note').textContent=access.multiplayer
      ?access.canEdit?'ホスト設定を全参加者に共有します。':'マルチではホストの設定を使用します。変更はホストのゲーム開始設定／ゲーム設定から行います。'
      :'全勢力の索敵判定に共通で適用し、セーブにも保存します。';
  };
  detectionInput.addEventListener('change',()=>{
    if(detectionInput.disabled||window.isV39MapInputLocked?.())return;
    const bonus=normalizeV39DetectionScoutBonus(detectionInput.value);
    if(window.setV39DetectionScoutBonus)window.setV39DetectionScoutBonus(bonus);
    else window.setV39GameState({gameSettings:{...window.getV39GameSettings(),detectionScoutBonus:bonus}},{reason:'detection-setting',returnState:false});
    detectionInput.value=bonus;
  });
  for(const name of ['v39:game-state-changed','v39:shared-rule-settings-changed','v39:map-input-lock-changed'])window.addEventListener(name,syncDetectionSetting);
  syncDetectionSetting();
  const syncRecoverySetting = () => {
    if (document.activeElement !== recoveryInput) recoveryInput.value = normalizeV39RecoveryWaitPercent(window.getV39GameSettings?.()?.recoveryWaitHpPercent);
  };
  const syncFieldVisionSetting = () => {
  if (!(fieldVisionInput instanceof HTMLInputElement)) return;
  if (document.activeElement !== fieldVisionInput) {
    fieldVisionInput.value = String(normalizeFieldVisionBonusTiles(window.getV39GameSettings?.()?.fieldVisionBonusTiles));
  }
};
syncRecoverySetting();
syncFieldVisionSetting();
fieldVisionInput?.addEventListener('change',()=>{
  const state = window.getV39GameState?.({includeWorlds:false});
  if (!state || window.isV39MapInputLocked?.()) return;
  const nextSettings = normalizeGameStartSettings({
    ...state.gameSettings,
    fieldVisionBonusTiles: fieldVisionInput.value
  });
  window.setV39GameState({gameSettings:nextSettings},{reason:'field-vision-setting'});
  fieldVisionInput.value = String(nextSettings.fieldVisionBonusTiles);
  window.refreshV39FieldVisionFromGameSettings?.();
});
recoveryInput.addEventListener('change',()=>{
    const state=window.getV39GameState?.({includeWorlds:false});
    if (!state || window.isV39MapInputLocked?.()) return;
    const next=updateV39RecoveryWaitSettings(state,recoveryInput.value);
    window.setV39GameState({gameSettings:next.gameSettings,players:next.players},{reason:'recovery-wait-setting'});
    recoveryInput.value=next.gameSettings.recoveryWaitHpPercent;
  });
  window.addEventListener('v39:game-state-changed',syncRecoverySetting);
  window.addEventListener('v39:game-state-changed',syncFieldVisionSetting);
  document.getElementById("v39-save-download")?.addEventListener("click", () => {
    try { downloadSave(); status.textContent = "セーブを保存しました"; }
    catch (error) { status.textContent = error.message; }
  });
  document.getElementById("v39-save-load")?.addEventListener("click", () => input?.click());
  input?.addEventListener("change", async () => {
    try {
      const file = input.files?.[0];
      if (!file) return;
      importV39SaveJson(await file.text());
      status.textContent = "セーブを読み込みました";
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "読込に失敗しました";
    } finally {
      input.value = "";
    }
  });
}

function installStyles() {
  const style = document.createElement("style");
  style.textContent = `.v39-save-settings input[type="number"]{width:5em;min-height:36px;background:#0d171b;color:#edf5f3;border:1px solid #54717a;border-radius:6px;padding:3px 6px;font:inherit}.v39-save-settings{display:grid;gap:10px}.v39-save-settings section{border:1px solid #3b4d54;border-radius:8px;background:#121e23;padding:12px}.v39-save-settings h3{margin:0 0 6px;font-size:var(--font-size-16)}.v39-save-settings p,.v39-save-settings output{font-size:var(--font-body);color:#afbec1}.v39-save-settings section>div{display:flex;gap:8px;margin:10px 0}.v39-save-settings button{min-height:40px;border:1px solid #54717a;border-radius:7px;background:#173039;color:#edf5f3;padding:6px 12px;font-size:var(--font-body);font-weight:700}`;
  document.head.appendChild(style);
}

installStyles();
installSettingsUi();
window.createV39SaveData = createV39SaveData;
window.exportV39SaveJson = exportV39SaveJson;
window.importV39SaveJson = importV39SaveJson;
window.migrateV39SaveData = migrateSaveData;
