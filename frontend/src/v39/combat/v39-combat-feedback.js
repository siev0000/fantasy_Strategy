import { tileCenter } from "./v39-combat-tile-center.js";
import {grantPopup} from "../../lib/v39-attack-grants.js";
import { firstFieldScene as activeScene } from "../map/v39-field-scene.js";
import {resolveV39HitOutcome} from "../../lib/v39-combat-engine.js";
import {V39_COMBAT_POPUPS,resolveV39CombatPopup} from '../../lib/v39-combat-popup-rules.js';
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

// 通常戦・召喚戦とも、同じ対象の表示だけを順送りにする。
const popupIntervalMs=250;
const popupRiseMs=200, popupHoldMs=600, popupFadeMs=300;
const popupQueues=new WeakMap();
function playPopupRow(scene,targetId,row,items,waitUntil){
  let queues=popupQueues.get(scene);
  if(!queues){
    queues=new Map();
    popupQueues.set(scene,queues);
    scene.events?.once('shutdown',()=>popupQueues.delete(scene));
  }
  const queue=queues.get(targetId)??{next:0,pending:0,visible:new Set()};
  queues.set(targetId,queue);
  const now=Date.now();
  const start=Math.max(now,queue.next);
  queue.next=start+popupIntervalMs;
  queue.pending++;
  const step=V39_COMBAT_POPUPS.style.lineSpacing+6;
  const motion={elapsed:0,baseY:row.y};
  const duration=popupRiseMs+popupHoldMs+popupFadeMs;
  playFeedbackTween(scene,{
    targets:motion,elapsed:duration,delay:start-now,duration,
    onStart:()=>{
      if(!row.scene)return;
      // 後続の行が現れた時だけ、同じ対象の先行行を一段送る。
      for(const previous of queue.visible)previous.baseY-=step;
      queue.visible.add(motion);
      row.setAlpha(1);
      for(const item of items)item.onStart?.();
    },
    onUpdate:()=>{
      if(!row.scene)return;
      const rise=Math.min(1,motion.elapsed/popupRiseMs);
      const fade=Math.max(0,(motion.elapsed-popupRiseMs-popupHoldMs)/popupFadeMs);
      row.y=motion.baseY-12*rise*(2-rise)-16*fade;
      row.setAlpha(1-fade);
    }
  },()=>{
    queue.visible.delete(motion);
    if(--queue.pending===0)queues.delete(targetId);
    row.destroy();
  },waitUntil);
}

function showPopupRow(scene,center,targetId,items,waitUntil){
  const row=scene.add.container(center.x,center.y-24).setDepth(POPUP_DEPTH).setAlpha(0);
  const gap=5;
  let width=0;
  for(const {display,primary,popupType,amount} of items){
    const fontSize=popupType==='total'?display.fontSize+3:primary?display.fontSize:display.secondaryFontSize;
    const label=scene.add.text(width,0,display.text,{
      fontFamily:'Noto Sans JP, Meiryo, sans-serif',fontSize:fontSize+'px',
      fontStyle:'bold',color:display.color,stroke:display.stroke,strokeThickness:display.strokeThickness
    }).setOrigin(0,.5).setName(primary?'v39-damage-popup':'v39-effect-popup').setData('targetId',targetId);
    if(primary)label.setData('damage',amount);
    else label.setData('type',popupType);
    row.add(label);
    width+=label.width+gap;
  }
  width-=gap;
  for(const label of row.list)label.x-=width/2;
  // 画面端でも1Hitの内訳を分断しない。拡大中はカメラの表示幅に収める。
  const camera=scene.cameras.main;
  const viewWidth=camera.width/camera.zoomX;
  const left=camera.scrollX+(camera.width-viewWidth)*camera.originX;
  const scale=Math.min(1,viewWidth*.96/Math.max(1,width));
  const inset=width*scale/2+viewWidth*.02;
  row.setScale(scale).setX(Math.max(left+inset,Math.min(center.x,left+viewWidth-inset)));
  playPopupRow(scene,targetId,row,items,waitUntil);
}

function showNamedUnitReaction(entry, {dodged = false, guarded = false, damage = 0} = {}) {
  const unit = window.getV39MapEntityMarker?.(entry.targetId)?.getData("namedUnit");
  if (unit?.id !== entry.targetId || !unit?.namedUnit) return;
  const slot = dodged ? resolveV39NamedUnitSpecialPose(unit.namedUnit.name,{dodged:true})
    : guarded ? V39_NAMED_UNIT_POSE.guard : damage > 0 ? V39_NAMED_UNIT_POSE.hit : null;
  const pose = beginV39NamedUnitPose(entry.targetId,slot);
  if (pose) window.setTimeout(() => pose.finish(), dodged || guarded ? 1000 : 260);
}

function collectDamagePopups(entry,items,react){
  const hits=(entry.hits??[]).map(value=>Math.max(0,Math.floor(number(value))));
  const allMiss=number(entry.missCount)>0&&number(entry.missCount)>=Math.max(1,hits.length);
  const stateOnly=entry.detail?.power===0&&hits.every(hit=>hit===0);
  let total=0;
  hits.forEach((hit,index)=>{
    const result=entry.hitResults?.[index];
    const dodged=allMiss||result?.hit===false;
    if(stateOnly&&!dodged)return;
    const guarded=number(result?.guardAbsorbed)>0;
    // 状態耐性は付与の順番で別に表示し、直撃の結果とは区別する。
    const direct=result?.resistedStatuses?.length?{...result,resistedStatuses:null}:result;
    const outcome=dodged?'回避':resolveV39HitOutcome(direct,entry.detail);
    total+=hit;
    const display=resolveV39CombatPopup(result?.critical?'critical':'hpDamage',hit);
    if(outcome==='耐性軽減')display.color=V39_COMBAT_POPUPS.types.resisted.color;
    display.text=grantPopup(result)+(hit>0?display.text:outcome||display.text);
    items.push({display,primary:true,amount:hit,hitIndex:index,
      onStart:()=>react(entry,{dodged,guarded,damage:hit})});
  });
  if(hits.length>1&&total>0){
    items.push({display:resolveV39CombatPopup('total',total),popupType:'total',hitIndex:hits.length});
  }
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

export function showV39CombatEntryPopups(scene,entry,center,waitUntil,react=showNamedUnitReaction){
  const items=[];
  if(!entry.popupType){
    if(!entry.hits?.length&&number(entry.missCount)>0){
      items.push({display:{...resolveV39CombatPopup('hpDamage',0),text:'回避'},
        primary:true,amount:0,hitIndex:0,onStart:()=>react(entry,{dodged:true})});
    }
    collectDamagePopups(entry,items,react);
  }
  const addEffect=popup=>{
    const {popupType,amount,popupLabel,hitIndex}=popup;
    if(popupType!=='resisted'&&!(number(amount)>0))return;
    const display=resolveV39CombatPopup(popupType,amount,popupLabel);
    if(display)items.push({display,popupType,hitIndex:number(hitIndex)});
  };
  if(entry.popupType)addEffect(entry);
  for(const popup of entry.statusPopups??[])addEffect(popup);
  // 同じHitの直撃と状態変化を1行にまとめ、行単位で送る。
  const rows=new Map();
  for(const item of items){
    if(!rows.has(item.hitIndex))rows.set(item.hitIndex,[]);
    rows.get(item.hitIndex).push(item);
  }
  const targetId=entry.targetId??(entry.x+','+entry.y);
  for(const index of [...rows.keys()].sort((a,b)=>a-b))showPopupRow(scene,center,targetId,rows.get(index),waitUntil);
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
  for (const entry of Array.isArray(detail?.entries) ? detail.entries : []) showEntry(entry);
}

const attackPresentations=new Map();
const presentationKey=detail=>String(detail?.attackerId||'')+'|'+String(detail?.skillName||'');
window.addEventListener('v39:attack-effect-queued',event=>{
  const key=event.detail?.key;
  if(key&&!attackPresentations.has(key))attackPresentations.set(key,{key});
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
    if(row.late)for(const entry of detail.entries)showEntryDamage(entry);
  },0);
});
window.addEventListener('v39:combat-presentation',event=>{
  const detail=event?.detail,phase=detail?.presentationPhase;
  if(phase==='start')return;
  if(phase==='late'){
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
