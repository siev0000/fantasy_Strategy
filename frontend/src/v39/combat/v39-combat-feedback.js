import {resolveV39HitOutcome} from "../../lib/v39-combat-engine.js";
import {V39_COMBAT_POPUPS,resolveV39CombatPopup} from '../../lib/v39-combat-popup-rules.js';
import { HEX_TILE_CONFIG } from "../../lib/phaser-map-panel-config.js";
import { addV39FieldSymbol } from "../map/v39-field-symbols.js";
import {holdV39CombatVisualHp,releaseV39CombatVisualHp} from '../../lib/v39-combat-visual-state.js';
import {beginV39NamedUnitPose,resolveV39NamedUnitSpecialPose,V39_NAMED_UNIT_POSE} from '../../lib/v39-named-unit-artwork.js';

const POPUP_DEPTH = 1000010;
const BAR_DEPTH = 1000005;
const BAR_WIDTH = 34;
const BAR_HEIGHT = 4;
const castTweens = new Map();
let pendingHazardFeedback = [];

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function activeScene() {
  return window.__v39FieldRuntime?.game?.scene?.getScenes?.(true)?.[0] || null;
}

function tileCenter(x, y) {
  const width = number(HEX_TILE_CONFIG?.width, 40);
  const height = number(HEX_TILE_CONFIG?.height, 48);
  const rowStep = number(HEX_TILE_CONFIG?.rowStep, 36);
  const oddRowOffsetX = number(HEX_TILE_CONFIG?.oddRowOffsetX, width / 2);
  return {
    x:(Math.floor(number(x)) * width) + (Math.floor(number(y)) % 2 ? oddRowOffsetX : 0) + width / 2,
    y:(Math.floor(number(y)) * rowStep) + height / 2
  };
}

function flashMarker(targetId) {
  window.setTimeout(() => {
    const scene = activeScene();
    const marker = window.getV39MapEntityMarker?.(targetId);
    if (!scene?.tweens || !marker?.scene) return;
    scene.tweens.add({ targets:marker, alpha:0.25, duration:90, yoyo:true, repeat:3 });
  }, 30);
}

function stopCastBlink(unitId) {
  const key = String(unitId || "");
  const tween = castTweens.get(key);
  if (tween) tween.stop();
  castTweens.delete(key);
  const marker = window.getV39MapEntityMarker?.(key);
  marker?.setAlpha?.(1);
}

function startCastBlink(unitId) {
  const key = String(unitId || "");
  window.setTimeout(() => {
    stopCastBlink(key);
    const scene = activeScene();
    const marker = window.getV39MapEntityMarker?.(key);
    if (!scene?.tweens || !marker?.scene) return;
    castTweens.set(key, scene.tweens.add({ targets:marker, alpha:0.25, duration:260, yoyo:true, repeat:-1 }));
  }, 80);
}

function lungeMarker(attackerId, target) {
  window.setTimeout(() => {
    const scene = activeScene();
    const marker = window.getV39MapEntityMarker?.(attackerId);
    if (!scene?.tweens || !marker?.scene || !Number.isFinite(Number(target?.x)) || !Number.isFinite(Number(target?.y))) return;
    const destination = tileCenter(target.x, target.y);
    const dx = destination.x-marker.x;
    const dy = destination.y-marker.y;
    const length = Math.max(1, Math.hypot(dx,dy));
    scene.tweens.add({
      targets:marker,
      x:marker.x+(dx/length)*8,
      y:marker.y+(dy/length)*8,
      duration:90,
      yoyo:true,
      ease:"Quad.Out"
    });
  }, 30);
}

function playFeedbackTween(scene, config, cleanup, waitUntil, tailMs = 0) {
  let resolve;
  let tail;
  let finished = false;
  if (waitUntil) waitUntil(new Promise(done => { resolve = done; }));
  const finish = () => {
    if (finished) return;
    finished = true;
    scene.events?.off('sleep', finish);
    scene.events?.off('shutdown', finish);
    tail?.remove();
    try {
      cleanup();
    } finally {
      resolve?.();
    }
  };
  if (waitUntil) {
    scene.events?.once('sleep', finish);
    scene.events?.once('shutdown', finish);
  }
  try {
    scene.tweens.add({
      ...config,
      onStop:finish,
      onComplete:() => {
        if (tailMs) tail = scene.time.delayedCall(tailMs, finish);
        else finish();
      }
    });
  } catch (error) {
    finish();
    throw error;
  }
}

export function showOutcomePopup(scene, center, message, waitUntil) {
  const label = addV39FieldSymbol(scene,null,message==='Miss'?'miss':'blocked',center.x,center.y-24,22,
    {color:0xbde8ff,name:'v39-combat-outcome-icon',label:message}).setDepth(POPUP_DEPTH);
  playFeedbackTween(scene, { targets:label, y:center.y-42, alpha:{ from:1, to:0 }, duration:1400 },
    () => label.destroy(), waitUntil);
}

const popupLanes=new Map();
function popupOffset(targetId){
  const now=Date.now(),previous=popupLanes.get(targetId),style=V39_COMBAT_POPUPS.style;
  const lane=previous&&now-previous.time<style.groupWindowMs?previous.lane+1:0;
  popupLanes.set(targetId,{time:now,lane});
  if(popupLanes.size>256)for(const [id,row]of popupLanes)if(now-row.time>style.groupWindowMs)popupLanes.delete(id);
  return lane*style.lineSpacing;
}
function showTypedPopup(scene,entry,center,waitUntil){
  const display=resolveV39CombatPopup(entry.popupType,entry.amount,entry.popupLabel);
  if(!display||number(entry.amount)<=0)return;
  const offset=popupOffset(entry.targetId);
  const delay=Math.max(0,number(entry.hitIndex))*260;
  const label=scene.add.text(center.x,center.y-24-offset,display.text,{
    fontFamily:'Noto Sans JP, Meiryo, sans-serif',fontSize:display.secondaryFontSize+'px',fontStyle:'bold',color:display.color,
    stroke:display.stroke,strokeThickness:display.strokeThickness
  }).setOrigin(.5).setDepth(POPUP_DEPTH).setName('v39-effect-popup').setData('targetId',entry.targetId).setData('type',entry.popupType);
  if(delay)label.setAlpha(0);
  playFeedbackTween(scene, {targets:label,y:center.y-46-offset,alpha:{from:1,to:0},delay,duration:1500,
    onStart:()=>label.setAlpha(1)}, () => label.destroy(), waitUntil);
}

function showNamedUnitReaction(entry, {dodged = false, guarded = false, damage = 0} = {}) {
  const unit = window.getV39MapEntityMarker?.(entry.targetId)?.getData("namedUnit");
  if (unit?.id !== entry.targetId || !unit?.namedUnit) return;
  const slot = dodged ? resolveV39NamedUnitSpecialPose(unit.namedUnit.name,{dodged:true})
    : guarded ? V39_NAMED_UNIT_POSE.guard : damage > 0 ? V39_NAMED_UNIT_POSE.hit : null;
  const pose = beginV39NamedUnitPose(entry.targetId,slot);
  if (pose) window.setTimeout(() => pose.finish(), dodged || guarded ? 1000 : 260);
}

function showDamagePopups(scene, entry, center, waitUntil, react=showNamedUnitReaction) {
  const hits = (Array.isArray(entry?.hits) ? entry.hits : []).map((value) => Math.max(0, Math.floor(number(value))));
  const allMiss = number(entry?.missCount) > 0 && number(entry.missCount) >= Math.max(1,hits.length);
  if (!hits.length) {
    if (allMiss) {
      react(entry,{dodged:true});
      showOutcomePopup(scene,center,"Miss",waitUntil);
    }
    return;
  }
  if(!allMiss&&entry?.detail?.power===0&&hits.every(hit=>hit===0)&&!entry.hitResults?.some(hit=>hit.hit===false))return;
  const offset=popupOffset(entry.targetId);
  let cumulative = 0,critical=false;
  (allMiss ? hits.slice(0,1) : hits).forEach((hit, index) => {
    const result = entry.hitResults?.[index];
    const dodged = allMiss || result?.hit === false;
    const guarded = number(result?.guardAbsorbed) > 0;
    const outcome = dodged ? "回避" : resolveV39HitOutcome(result,entry.detail);
    cumulative += hit;
    critical ||= result?.critical===true;
    const display=resolveV39CombatPopup(critical?'critical':'hpDamage',cumulative);
    const labelText = hit > 0 ? display.text : outcome || display.text;
    const label = scene.add.text(center.x, center.y - 24-offset, labelText, {
      fontFamily:"Noto Sans JP, Meiryo, sans-serif",
      fontSize:display.fontSize+"px",
      fontStyle:"bold",
      color:display.color,
      stroke:display.stroke,
      strokeThickness:display.strokeThickness
    }).setOrigin(0.5).setDepth(POPUP_DEPTH).setAlpha(0)
      .setName('v39-damage-popup').setData('targetId',entry.targetId).setData('damage',cumulative);
    playFeedbackTween(scene, {
      targets:label,
      alpha:{ from:0, to:1 },
      y:center.y - 42-offset,
      delay:index * 260,
      duration:220,
      hold:1250,
      yoyo:true,
      onStart:() => react(entry,{dodged,guarded,damage:hit})
    }, () => label.destroy(), waitUntil);
  });
}

export function showDelayedHpBar(scene, entry, center, waitUntil) {
  if (number(entry?.total) <= 0) return;
  const maxHp = Math.max(1, number(entry?.maxHp, 1));
  const beforeRate = Math.max(0, Math.min(1, number(entry?.beforeHp) / maxHp));
  const afterRate = Math.max(0, Math.min(1, number(entry?.afterHp) / maxHp));
  const left = center.x - BAR_WIDTH / 2;
  const y = center.y + 27;
  const objects = [];
  const background = scene.add.rectangle(center.x, y, BAR_WIDTH + 2, BAR_HEIGHT + 2, 0x101719, 0.96)
    .setStrokeStyle(1, 0xd6e0dc, 0.9).setDepth(BAR_DEPTH)
    .setName('v39-damage-hp-bar').setData('targetId',entry.targetId).setData('beforeHp',entry.beforeHp).setData('afterHp',entry.afterHp);
  const remaining = scene.add.rectangle(left, y, BAR_WIDTH * afterRate, BAR_HEIGHT, afterRate <= 0.2 ? 0xd34235 : afterRate <= 0.5 ? 0xd5b438 : 0x55c878)
    .setOrigin(0, 0.5).setDepth(BAR_DEPTH + 1);
  const lostWidth = Math.max(0, BAR_WIDTH * (beforeRate - afterRate));
  const lost = scene.add.rectangle(left + BAR_WIDTH * afterRate, y, lostWidth, BAR_HEIGHT, 0xe4473b)
    .setOrigin(0, 0.5).setDepth(BAR_DEPTH + 2);
  objects.push(background, remaining, lost);
  playFeedbackTween(scene, {
    targets:lost,
    scaleX:0,
    delay:1000,
    duration:650,
    ease:"Cubic.In"
  }, () => objects.forEach(object => object.destroy()), waitUntil, 350);
}

function showEntry(entry) {
  showEntryDamage(entry);
  showEntryHp(entry);
}

function showEntryDamage(entry,waitUntil){
  const scene=activeScene();
  if(!scene||!Number.isFinite(Number(entry?.x))||!Number.isFinite(Number(entry?.y)))return;
  const center=tileCenter(entry.x,entry.y);
  flashMarker(entry.targetId);
  showV39CombatEntryPopups(scene,entry,center,waitUntil);
}

export function showV39CombatEntryPopups(scene,entry,center,waitUntil,react){
  if(entry.popupType)showTypedPopup(scene,entry,center,waitUntil);
  else showDamagePopups(scene,entry,center,waitUntil,react);
  for(const popup of entry.statusPopups||[])showTypedPopup(scene,{...popup,targetId:entry.targetId},center,waitUntil);
}

function showEntryHp(entry,waitUntil){
  const scene=activeScene();
  if(scene&&Number.isFinite(Number(entry?.x))&&Number.isFinite(Number(entry?.y)))showDelayedHpBar(scene,entry,tileCenter(entry.x,entry.y),waitUntil);
}

function showCombatFeedback(detail) {
  const scene = activeScene(), obstruction = detail?.obstruction;
  if (scene && obstruction && Number.isFinite(obstruction.x) && Number.isFinite(obstruction.y)) {
    showOutcomePopup(scene, tileCenter(obstruction.x, obstruction.y), obstruction.message);
  }
  if (detail?.attackerId && (detail?.entries?.length || 0) > 0) stopCastBlink(detail.attackerId);
  if ((detail?.entries?.length || 0) > 0) lungeMarker(detail?.attackerId, detail?.target);
  for (const entry of Array.isArray(detail?.entries) ? detail.entries : []) showEntry(entry);
}

const attackPresentations=new Map();
const presentationKey=detail=>String(detail?.attackerId||'')+'|'+String(detail?.skillName||'');
window.addEventListener('v39:attack-effect-queued',event=>{
  const key=event.detail?.key;
  if(key&&!attackPresentations.has(key))attackPresentations.set(key,{key});
});
window.addEventListener('v39:attack-effect-started',event=>{
  const row=attackPresentations.get(event.detail?.key);if(!row)return;
  row.started=true;
  if(row.detail?.entries?.length)lungeMarker(row.detail.attackerId,row.detail.target);
});
window.addEventListener('v39:attack-effect-late',event=>{
  const row=attackPresentations.get(event.detail?.key);if(!row)return;
  row.late=true;
  if(row.detail)for(const entry of row.detail.entries||[])showEntryDamage(entry);
});
window.addEventListener('v39:attack-effect-finished',event=>{
  const row=attackPresentations.get(event.detail?.key);if(!row)return;
  attackPresentations.delete(event.detail?.key);
  if(row.detail){
    if(!row.late)for(const entry of row.detail.entries||[])showEntryDamage(entry);
    for(const entry of row.detail.entries||[])showEntryHp(entry);
    releaseV39CombatVisualHp(row.detail.entries);
  }
});
window.addEventListener("v39:combat-log", event => {
  if (window.__v39SuppressCombatEffects === true) return;
  const detail=event?.detail;
  if(!detail?.entries?.length){showCombatFeedback(detail);return;}
  holdV39CombatVisualHp(detail.entries);
  window.setTimeout(()=>{
    const row=attackPresentations.get(presentationKey(detail));
    if(!row){releaseV39CombatVisualHp(detail.entries);showCombatFeedback(detail);return;}
    row.detail=detail;
    if(row.started)lungeMarker(detail.attackerId,detail.target);
    if(row.late)for(const entry of detail.entries)showEntryDamage(entry);
  },0);
});
window.addEventListener('v39:combat-presentation',event=>{
  const detail=event?.detail,phase=detail?.presentationPhase;
  if(phase==='start'){
    if(detail?.entries?.length)lungeMarker(detail.attackerId,detail.target);
  }else if(phase==='late'){
    for(const entry of detail?.entries||[])showEntryDamage(entry,detail.waitUntil);
  }else if(phase==='end'){
    for(const entry of detail?.entries||[])showEntryHp(entry,detail.waitUntil);
  }else showCombatFeedback(detail);
});
window.addEventListener("v39:cast-started", (event) => {if(!window.__v39BackgroundWorldTurn&&!event?.detail?.aimAfterCast)startCastBlink(event?.detail?.unitId);});
window.addEventListener("v39:cast-ended", (event) => stopCastBlink(event?.detail?.unitId));

function showHazardFeedback(entries,worldId,forceDeferred=false) {
  if(window.__v39AiSimulationRunning)return;
  if(!entries?.length||window.__v39BackgroundWorldTurn)return;
  const state=window.getV39EnemyTurnState?.()||window.getV39GameState?.({includeWorlds:false});
  const visibleWorld=state?.activeWorldId||'surface';
  if(worldId&&worldId!==visibleWorld)return;
  const units=[...(state?.players||[]).flatMap(player=>player.factionState?.units||[]),...(state?.enemies||[]),
    ...(state?.neutralVillages||[]).flatMap(village=>village.defenseUnits||[])];
  const byId=new Map(units.map(unit=>[unit.id,unit]));
  for(const entry of entries||[]){
    if(entry.visibleAtDamage===false)continue;
    const targetId=entry.targetId||entry.unitId,unit=byId.get(targetId);
    if(!targetId||!Number.isFinite(Number(entry.x))||!Number.isFinite(Number(entry.y)))continue;
    if(entry.visibleAtDamage!==true&&window.isV39TestMode?.()!==true
      &&!state?.players?.find(player=>player.id===state.activePlayerId)?.factionState?.units?.some(row=>row.id===targetId)
      &&!(window.isV39TileInCurrentVision?.(entry.x,entry.y)===true&&unit&&window.isV39EntityDetected?.(unit)!==false))continue;
    const normalized={...entry,targetId,total:number(entry.total,number(entry.damage)),
      maxHp:Math.max(1,number(entry.maxHp,number(unit?.maxHp,number(entry.beforeHp,1)))),
      hits:Array.isArray(entry.hits)?entry.hits:[number(entry.damage)],worldId:visibleWorld};
    if(forceDeferred||state?.timeline?.phase==='resolution')pendingHazardFeedback.push(normalized);
    else showEntry(normalized);
  }
}

window.flushV39HazardFeedback=()=>{
  const worldId=window.getV39EnemyTurnState?.()?.activeWorldId||'surface',grouped=new Map();
  for(const entry of pendingHazardFeedback){
    if(entry.worldId!==worldId)continue;
    const key=entry.popupType?entry.targetId+':'+entry.popupType+':'+entry.popupLabel:entry.targetId;
    const previous=grouped.get(key);
    grouped.set(key,previous?{...entry,amount:number(previous.amount)+number(entry.amount),beforeHp:previous.beforeHp,total:previous.total+entry.total,hits:[...previous.hits,...entry.hits]}:entry);
  }
  pendingHazardFeedback=[];
  for(const entry of grouped.values())showEntry(entry);
  return grouped.size;
};
window.addEventListener('v39:field-generated',()=>{pendingHazardFeedback=[];});
window.addEventListener('v39:natural-events-resolved',event=>showHazardFeedback(event.detail?.damageEntries,event.detail?.worldId));
window.addEventListener('v39:terrain-damage',event=>showHazardFeedback(event.detail?.entries,event.detail?.worldId));

window.addEventListener('v39:unit-effect-feedback',event=>{if(window.__v39SuppressCombatEffects!==true)showHazardFeedback(event.detail?.entries,event.detail?.worldId,event.detail?.defer);});
