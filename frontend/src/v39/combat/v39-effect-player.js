import "./v39-effect-frame-timing.js";
import { tileCenter } from "./v39-combat-tile-center.js";
import { firstFieldScene as activeScene } from "../map/v39-field-scene.js";
import { resolveV39AttackEffectCount,resolveV39HitTargets } from '../../lib/v39-effect-hit.js';
import { V39AreaEffectPlayer } from "../../lib/v39-area-effect-player.js";
import effectList320 from "../../../../assets/effect/320×240/effect_list.json";
import effectListAnimation1 from "../../../../assets/effect/アニメーション1/effect_list.json";
import {isV39LineWall} from "../../lib/v39-defense-rules.js";
import {pillarBaseLevel} from "../../lib/v39-attack-area.js";
import {fitRayFan} from "../../lib/v39-beam-planes.js";
import {V39_GACHA_LAYERS} from "../../lib/v39-gacha-field-rules.js";
import {readSheetPlayback,bundledSheetPlayback,contactPose,surfacePose,spellBeamPose,resolveV39DrawMargin} from "../../lib/v39-sheet-playback.js";
import magicSheetManifest from "../../../../assets/effect/manifest.json";
import { resolveV39EffectCatalogName, resolveV39EffectPlaybackSettings, setV39EffectSettingsCatalog } from "../../lib/v39-effect-settings.js";
import { normalizeV39EffectTransform, resolveV39EffectTransform, resolveV39ProjectileTransform, resolveV39EffectBeam, resolveV39BreathOrigin, V39_EFFECT_BASE_SCALE_PERCENT } from "../../lib/v39-effect-transform.js";
import { v39AttackEffectMethod } from "../../lib/v39-attack-count-effect-settings.js";
import { v39BreathSheetKey,attackGrantBurst } from "../../lib/v39-bundled-attack-effects.js";
import { getV39UnitFootprint } from "../../lib/v39-unit-footprint.js";
import { getV39EffectCategories, getV39EffectCategory } from "../../lib/v39-effect-category-settings.js";
import { getV39EffectAttributes } from "../../lib/v39-effect-attribute-settings.js";
import { resolveV39CombatEffect, resolveV39PhysicalHitEffect } from "../../lib/v39-combat-effect-rules.js";
import { fitV39BreathSheet,projectV39EffectArea,gachaEffectCenter,resolveV39EffectAreaGeometry } from "../../lib/v39-effect-area-geometry.js";
import {resolveV39GachaAreaType,resolveAttackPower,isV39SupportSkill,isV39WeaponAttackMethod,isV39FenceMelee,resolveV39HitOutcome} from '../../lib/v39-combat-engine.js';
import {isV39ExplicitSelfTarget} from '../../lib/v39-unit-guarding.js';
import {beginV39NamedUnitPose,resolveV39NamedUnitSpecialPose,V39_NAMED_UNIT_POSE} from '../../lib/v39-named-unit-artwork.js';
import {resolveV39CurrentUnitAbilities} from '../../lib/v39-current-unit-abilities.js';
import {isV39CastingMagic} from '../../lib/v39-casting-rules.js';
import {resolveV39PowerEffectScale,isV39PowerEffectSkillEnabled} from '../../lib/v39-effect-power-scale.js';
import {resolveV39PowerAreaScale} from '../../lib/v39-effect-power-scale.js';
import { MAP_ENTITY_SIZE_RULES } from "../../lib/map-entity-size-rules.js";
import { resolveV39EffectSequence } from '../../lib/v39-effect-sequence.js';
import { buildV39UnitMotionFrames, attackUnitMotion, getV39UnitMotion, playV39PhaserUnitMotion,
  resolveV39AttackMotionAction, resolveV39ReactionMotionAction } from "../../lib/v39-unit-motion.js";
import { HEX_TILE_CONFIG } from "../../lib/phaser-map-panel-config.js";
import atmosphereConfig from '../../../../config/v39-atmosphere-display.json';

import {skillData} from "../../lib/game-data-registry.js";
import {setV39MagicEffectSkillCatalog} from "../../lib/v39-magic-effect-settings.js";

const sources = new Map();
const EFFECT_TOTAL_DURATION_MS = 1500;

function assetUrl(folder, name) {
  const baseUrl = String(import.meta.env.BASE_URL || "/");
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}assets/effect/${encodeURIComponent(folder)}/${encodeURIComponent(name)}.webp`;
}

function registerSources(folder, names, sourceScaleMultiplier) {
  for (const rawName of Array.isArray(names) ? names : []) {
    const name = String(rawName || "").trim();
    if (!name || sources.has(name)) continue;
    sources.set(name, { src:assetUrl(folder, name), sourceScaleMultiplier, folder });
  }
}

registerSources("320×240", effectList320, 1);
registerSources("アニメーション1", effectListAnimation1, 2);
const tornado=atmosphereConfig.tornado;
const extraImages = import.meta.glob("../../../../assets/effect/アニメーション追記/*.webp", { eager:true, query:"?url", import:"default" });
for (const [path, src] of Object.entries(extraImages)) {
  const name = path.split("/").at(-1).replace(/\.webp$/i, "");
  let key=name,index=1;
  while(sources.has(key))key=name+(index++===1?'（追記）':`（追記${index-1}）`);
  sources.set(key, { src, sourceScaleMultiplier:1, folder:"アニメーション追記" });
}
const sheetSettings=import.meta.glob("../../../../assets/effect/sheets/*.playback.json",{eager:true,import:"default"});
const magicSheetImages = import.meta.glob([
  "../../../../assets/effect/sheets/*.webp",
  "../../../../assets/effect/*.webp"
], { eager:true, query:"?url", import:"default" });
const magicSheetsByFile = new Map(magicSheetManifest.items.map(item=>[item.file,item]));
const magicSheetsById = new Map(magicSheetManifest.items.map(item=>[item.id,item]));
const spellEffects = new Map();
const ambiguousSpellEffects = new Set();
const sheetAliases = [];
for (const [path,src] of Object.entries(magicSheetImages)) {
  const relativePath = path.split("/effect/").at(-1);
  const file = relativePath.split("/").at(-1);
  const id = file.replace(/\.webp$/i,"");
  const inSheets = relativePath.startsWith("sheets/");
  const item = inSheets ? magicSheetsByFile.get(relativePath) : magicSheetsById.get(id);
  const name = item?.name ? `${item.name} [${item.id}]` : id;
  // Keep the catalog keys used by saved settings when a sheet is renamed or moved.
  if (!inSheets && item && magicSheetImages[`../../../../assets/effect/${item.file}`]) continue;
  const breathSheet=inSheets?v39BreathSheetKey(id):"";
  const breath=Boolean(breathSheet)&&!breathSheet.endsWith("／唾（玉）");
  const folder=!inSheets?"effect直下"
    :breathSheet||id.includes("／炸裂（試作）")?"ブレス・炸裂"
    :/(?:（1回）|・[2-4](?:連撃|回)(?:（大）)?(?:（前面）|（背面）)?)$/.test(id)?"物理攻撃"
    :"魔法エフェクト";
  const sheet=readSheetPlayback(sheetSettings[path.slice(0,-5)+".playback.json"],relativePath)
    ??(inSheets?bundledSheetPlayback(id):null);
  sources.set(name,{src,sourceScaleMultiplier:1,breathStream:breath,folder,sheet});
  if(item?.name)sheetAliases.push([id,name],[item.name,name]);
  if(breathSheet)sheetAliases.push([breathSheet,name]);

  // The remaining batch may arrive without a manifest. Only cast/single sheets become defaults.
  const spellName = item
    ? (["single","activation"].includes(item.variant) ? item.name : "")
    : (inSheets && !/（(?:持続|攻撃)）$/.test(id) ? id.replace(/（発動）$/,"") : "");
  if (!spellName || ambiguousSpellEffects.has(spellName)) continue;
  if (spellEffects.has(spellName)) {
    spellEffects.delete(spellName);
    ambiguousSpellEffects.add(spellName);
  } else {
    spellEffects.set(spellName,name);
  }
}
setV39MagicEffectSkillCatalog(skillData,spellEffects);
sources.set(tornado.effectName,{...sources.get(tornado.sourceEffect),frameStart:tornado.firstFrame-1,frameEnd:tornado.lastFrame-1});
setV39EffectSettingsCatalog([...sources.keys()],sheetAliases);

export function getV39EffectImageSource(name) {
  return sources.get(name) || null;
}

export function getV39MagicSheetClip(file) {
  const path=`../../../../assets/effect/${file}`;
  const src=magicSheetImages[path];
  if(!src)return null;
  const sheet=readSheetPlayback(sheetSettings[path.slice(0,-5)+".playback.json"],file)??magicSheetsByFile.get(file);
  return {...sheet,src};
}

export function resolveV39AttackPreview(row,attackCount=resolveV39AttackEffectCount([],row.攻撃回数)) {
  const effect=resolveV39CombatEffect(row,{},getV39EffectCategories(),getV39EffectAttributes(),{attackCount});
  const descriptor=resolveV39EffectPlaybackDescriptor(effect.effectName,effect.settings);
  if(!descriptor)return null;
  const sequence=resolveAttackClipSources(effect,attackCount);
  if(sequence)descriptor.sequenceSources=sequence.map(entry=>entry.source);
  return {effect,descriptor,attackCount,repeatCount:sequence?1:attackCount};
}

// 雷嵐.webp (128px): keep the cloud centre one cell above the upper edge,
// and the longest lightning tip on the ground, including transparent padding.
export function resolveV39GachaStormLayout(request){
  const row=request.skillRow,tiles=request.effectAreaTiles;
  if(row?.名前!=="雷嵐"||!request.radialArea||!Number.isFinite(tiles?.[0]?.z))return null;
  const effect=resolveV39CombatEffect(row,request.attacker,getV39EffectCategories(),getV39EffectAttributes());
  if(effect.effectName!==spellEffects.get(row.名前)||effectPlaybackSettings(effect.effectName,effect.settings).areaDisplay==="tiles")return null;
  const frame=128,cloud=34,tip=123;
  const cloudHeight=Math.max(...tiles.map(tile=>tile.z))+2;
  const cellsPerPixel=cloudHeight/(tip-cloud);
  const {width,height}=HEX_TILE_CONFIG;
  const ground=height/2+width/2;
  return {
    cameraHeight:tip*cellsPerPixel,
    y:ground-(tip-frame/2)*cellsPerPixel*width,
    rise:frame*cellsPerPixel*width
  };
}

let player = null;
let playerScene = null;

function text(value, fallback = "") {
  return String(value ?? "").trim() || fallback;
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function effectPlayer() {
  const scene = activeScene();
  if (!scene) return null;
  if (player && playerScene === scene) return player;
  player?.destroy?.();
  playerScene = scene;
  player = new V39AreaEffectPlayer(scene, { totalDurationMs:EFFECT_TOTAL_DURATION_MS, sequenceGapMs:10, depth:1000000 });
  const ownedPlayer=player;
  const release=()=>{
    scene.events.off('sleep',release);scene.events.off('shutdown',release);
    ownedPlayer.destroy();
    if(player===ownedPlayer){player=null;playerScene=null;}
  };
  scene.events.once('sleep',release);scene.events.once('shutdown',release);
  return player;
}

function resolveSequence(rawName, steps = []) {
  if(steps.length){
    const valid=steps.map(step => ({name:step.effectName,source:sources.has(step.effectName) ? {...sources.get(step.effectName),stepTransform:step} : null})).filter(entry=>entry.source);
    if(valid.length)return valid;
  }
  const names = text(rawName, "斬撃").split(":").map((name) => text(name)).filter(Boolean);
  const resolved = names.map((name) => ({ name, source:sources.get(name) })).filter((entry) => entry.source);
  if (resolved.length) return resolved;
  const fallback = sources.get("斬撃");
  return fallback ? [{ name:"斬撃", source:fallback }] : [];
}

function resolveAttackClipSources(effect,attackCount) {
  const clips=effect?.attackClips;
  if(!clips?.length||clips.some(clip=>!sources.has(clip.effectName)))return null;
  return clips.map(clip=>({name:clip.effectName,source:{...sources.get(clip.effectName),durationShare:clip.hits/attackCount}}));
}

function effectPlaybackSettings(name, overrides) {
  const settings={...resolveV39EffectPlaybackSettings(name),...overrides};
  const breathStream=sources.get(name)?.breathStream === true;
  // Older saved breath settings use impact placement. A stream needs two endpoints.
  const placementMode=breathStream&&settings.placementMode==="target"?"beam-x":settings.placementMode;
  return {...settings,breathStream,placementMode};
}

export function resolveV39EffectPlaybackDescriptor(rawName, overrides) {
  const requestedEffectName = text(rawName, "斬撃");
  const playbackSettings = effectPlaybackSettings(requestedEffectName,overrides);
  const sequence = resolveSequence(playbackSettings.sequenceName,playbackSettings.sequenceSteps);
  if (!sequence.length) return null;
  return {
    grayscaleBase:playbackSettings.grayscaleBase === true,brightnessPercent:playbackSettings.brightnessPercent,
    requestedEffectName,
    sequenceName:playbackSettings.sequenceName,
    sequenceSources:sequence.map((entry) => ({ ...entry.source })),
    tint:playbackSettings.tint || null,
    gradientEnabled:playbackSettings.gradientEnabled === true,
    orientToAttack:playbackSettings.orientToAttack === true,
    ...normalizeV39EffectTransform(playbackSettings),
    gradientColorA:playbackSettings.gradientColorA,
    gradientColorB:playbackSettings.gradientColorB,
    gradientDirection:playbackSettings.gradientDirection,
    gradientMotionMode:playbackSettings.gradientMotionMode,
    gradientStartPercent:playbackSettings.gradientStartPercent,
    gradientEndPercent:playbackSettings.gradientEndPercent,
    colorStrengthPercent:playbackSettings.colorStrengthPercent,
    gradientSpeedPercentPerSecond:number(playbackSettings.gradientSpeedPercentPerSecond, 0),
    scaleMultiplierPercent:number(playbackSettings.scaleMultiplierPercent, 100)
  };
}

// Disaster animation categories share the same persisted transforms as the editor.
export function resolveV39FieldEffectDescriptor(categoryId,fallback){
  const category=getV39EffectCategory(categoryId);
  const descriptor=resolveV39EffectPlaybackDescriptor(category?.baseEffect||fallback);
  return descriptor&&category?{...descriptor,sequenceSources:resolveSequence(category.baseEffect,resolveV39EffectSequence(category)).map(entry=>entry.source),...normalizeV39EffectTransform(category),scaleMultiplierPercent:category.scaleMultiplierPercent,playbackSpeedPercent:category.playbackSpeedPercent}:descriptor;
}

function requestValue(request, key, fallback) {
  return Object.prototype.hasOwnProperty.call(request, key) ? request[key] : fallback;
}

// Reflect the complete local transform, so a leftward shot stays upright. The duel
// stage mirrors both fighters and effects together, independently of this direction.
// Visible width and height of the mature plume at the default material size.
const pillarInk={
  "magic-cs-450":[.64,.78],"magic-cs-456":[.84,.53],"magic-cs-464":[.64,.68],
  "magic-cs-465":[.86,.73],"magic-cs-481":[.61,.70],"magic-cs-484":[.90,.71],
  "magic-cs-498":[.86,.68],"magic-cs-505":[.93,.66],"magic-cs-358":[.47,.65],
  "thunder-gigantic-jet":[.55,.8008],
  "magic-cs-248":[.55,.66],"magic-cs-249":[.50,.74],"magic-cs-254":[.84,.66],"magic-cs-255":[.75,.73],
  "magic-cs-258":[.84,.69],"magic-cs-259":[.84,.73],"magic-cs-260":[.72,.76],"magic-cs-262":[.74,.72]
};
// Height from the contact line to the crest, in fractions of a frame.
// Frame heights in tiles. Ground waves keep their contact line at the feet.
const groundWaveHeight={"magic-cs-474":1.75,"magic-cs-501":2.65,"magic-cs-502":2.75,
  "magic-cs-507":2.45,"magic-cs-510":2.95,"magic-cs-516":3.35};
const frontInk={"magic-cs-305":.70,"magic-cs-309":.73,"magic-cs-310":.82,
  "magic-cs-453":.65,"magic-cs-499":.71,"magic-cs-506":.30,"magic-cs-513":.57};
function directionalTransform(resolve,origin,target,position,mirror){
  if(!mirror)return resolve(origin,target,position);
  const reflect=point=>({x:-point.x,y:point.y});
  const result=resolve(reflect(origin),reflect(target),reflect(position));
  return result&&{...result,x:-result.x,angleDeg:-result.angleDeg};
}

function mirrorSource(source){
  const step=source.stepTransform??{};
  return {...source,stepTransform:{...step,flipX:!step.flipX,
    rotationDeg:-number(step.rotationDeg,0),offsetX:-number(step.offsetX,0)}};
}

// Frame the same sheet that will be played, including multi-hit variants.
function attackPlayback(request,x,y,previewSheet){
  const support=request.summon===true||!!request.skillRow&&(
    isV39ExplicitSelfTarget(request.skillRow)||isV39SupportSkill(request.skillRow,request.attacker));
  const selfSupport=support&&request.attackerTile?.x===x&&request.attackerTile?.y===y;
  const attackCount=request.skillRow&&!support
    ? resolveV39AttackEffectCount(request.hitEntries,request.skillRow.攻撃回数) : 1;
  const combatEffect = request.skillRow ? resolveV39CombatEffect(request.skillRow, request.attacker,
    getV39EffectCategories(), getV39EffectAttributes(),{attackCount,selfSupport,previewSheet}) : null;
  const requestedEffectName = combatEffect?.effectName || text(request.effectName ?? request.name ?? request.animation, "斬撃");
  const playbackSettings = effectPlaybackSettings(requestedEffectName,combatEffect?.settings);
  const sequence = resolveSequence(playbackSettings.sequenceName,playbackSettings.sequenceSteps);
  const sheet=previewSheet??sources.get(requestedEffectName)?.sheet??sequence[0]?.source.sheet;
  return {support,selfSupport,attackCount,combatEffect,requestedEffectName,playbackSettings,sequence,sheet};
}

export function resolveV39GachaDrawMargin(request){
  const {sheet}=attackPlayback(request,request.x??request.tileX,request.y??request.tileY);
  return resolveV39DrawMargin(sheet,request);
}

export async function playV39MapEffect(request = {}, context) {
  const targetPlayer = context ? context.player : effectPlayer();
  if (!targetPlayer) return false;
  const getScene=context ? context.getScene : activeScene;
  const sceneAtStart=getScene();
  const emit=(type,detail)=>{
    if(!context)window.dispatchEvent(new CustomEvent(type,{detail}));
  };
  const x = number(request.x ?? request.tileX, Number.NaN);
  const y = number(request.y ?? request.tileY, Number.NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const areaTiles=request.areaTiles || [];
  const tileVisible = tile => Boolean(context) || window.isV39TileInCurrentVision?.(tile.x,tile.y) !== false;
  if (request.allowInFog !== true && !(areaTiles.length ? areaTiles.some(tileVisible) : tileVisible({x,y}))) return false;
  const visualTiles=request.effectAreaTiles??areaTiles;
  const effectCenter=tile=>tile.z!==undefined?gachaEffectCenter(tile):tileCenter(tile.x,tile.y);
  const area=visualTiles.length>1 || ((request.fitArea||request.attackArea) && visualTiles.length)
    ? resolveV39EffectAreaGeometry(visualTiles,MAP_ENTITY_SIZE_RULES.defenseField.coverageScale) : null;
  if(area&&context?.stormLayout){
    area.y=context.stormLayout.y;
    area.rise=context.stormLayout.rise;
  }
  const position = area || (request.worldX !== undefined && request.worldY !== undefined
    ? { x:number(request.worldX), y:number(request.worldY) }
    : tileCenter(x, y));
  // Some callers supply a live array and append the results before returning.
  if(request.skillRow&&Array.isArray(request.hitEntries))await Promise.resolve();
  if(getScene()!==sceneAtStart)return false;
  const {support,selfSupport,attackCount,combatEffect,requestedEffectName,playbackSettings,sequence,sheet}=
    attackPlayback(request,x,y,context?.sheet);
  if(!sequence.length)return false;
  const authoredMs=sheet?.fps?1000*sheet.frames/sheet.fps:EFFECT_TOTAL_DURATION_MS;
  const speedPercent=number(request.previewPlaybackSpeedPercent ?? playbackSettings.playbackSpeedPercent,100);
  const effectDurationMs=Math.max(16,Math.round(number(request.totalDurationMs,authoredMs*100/speedPercent)));
  const impactDurationMs=combatEffect?.defaultSpeedPercent == null ? effectDurationMs : Math.max(16,Math.round(number(
    request.totalDurationMs,authoredMs*100/combatEffect.defaultSpeedPercent)));
  const fighter=context?.fighterGeometry;
  const tileOrigin=request.attackerTile ? effectCenter(request.attackerTile) : null;
  const origin=fighter?.torso??tileOrigin;
  const attackAngle=tileOrigin?Math.atan2(position.y-tileOrigin.y,position.x-tileOrigin.x)*180/Math.PI:0;
  const magic=!request.summon&&isV39CastingMagic(request.skillRow);
  const method=v39AttackEffectMethod(request.skillRow?.攻撃手段);
  const breathAttack=request.skillRow?!selfSupport&&method==="ブレス":playbackSettings.breathStream;
  const spit=breathAttack&&text(request.skillRow?.名前).includes("唾");
  const bite=fighter&&(method==="牙"||sheet?.placement==="bite")&&!area&&!(request.skillRow.射程>0||request.skillRow.射程補正>0)
    &&!support;
  const attackMagic=magic&&!support;
  // Both the thrown projectile and the descending gust have one burst centre.
  const descendingGust=sheet?.id==="magic-cs-463"&&sheet.beam;
  const burstShot=(sheet?.beam?.projectileSize||descendingGust)&&request.skillRow?.範囲==="炸裂";
  const spellBeam=attackMagic&&sheet?.placement==="extend"&&origin&&(!request.radialArea||burstShot);
  const segment=spellBeam&&resolveV39GachaAreaType(request.skillRow)==="segment"&&visualTiles.length>0;
  const directed=spellBeam||!spit&&(breathAttack||attackMagic)&&playbackSettings.placementMode!=="target";
  const aim=(breathAttack||attackMagic)?request.aimedTile:null;
  const targetBody=fighter&&!support&&!request.fitArea&&!request.attackArea?context.targetGeometry:null;
  const selectedPoint=targetBody?targetBody.torso:aim?effectCenter(aim)
    :request.worldX!==undefined&&request.worldY!==undefined?{x:number(request.worldX),y:number(request.worldY)}:tileCenter(x,y);
  const rangeEnd=directed?request.effectRangeEnd:null;
  let endpoint=rangeEnd?effectCenter(rangeEnd):selectedPoint;
  const mouth=(breathAttack||bite)?fighter?.mouthToward(targetBody?selectedPoint:endpoint):undefined;
  const launch=mouth??origin;
  if(targetBody&&launch){
    const dx=selectedPoint.x-launch.x;
    if(bite){
      // Aim inside the near half of the body, even when the sprites overlap.
      const inset=Math.min(targetBody.spriteWidth/4,Math.abs(dx)/2);
      endpoint={x:selectedPoint.x-Math.sign(dx)*inset,y:selectedPoint.y};
    }else if(rangeEnd){
      // Continue through the torso to the original range column, without reversing at close range.
      const factor=Math.abs(dx)>.001?Math.max(1,(endpoint.x-launch.x)/dx):1;
      endpoint={x:launch.x+dx*factor,y:launch.y+(selectedPoint.y-launch.y)*factor};
    }
  }
  // A piercing beam must keep going through the selected torso, even if
  // its final cell lies beyond that unit. Preserve the clipped range column.
  if(spellBeam&&fighter&&!segment&&rangeEnd&&aim&&context.targetGeometry?.torso){
    const torso=context.targetGeometry.torso;
    const dx=torso.x-origin.x;
    if(Math.abs(dx)>.001&&aim.x!==request.attackerTile?.x)
      endpoint={x:endpoint.x,y:origin.y+(torso.y-origin.y)*(endpoint.x-origin.x)/dx};
  }
  const drawMargin=resolveV39DrawMargin(sheet,request);
  const pad=drawMargin*HEX_TILE_CONFIG.width;
  const groundOnly=!!context?.stormLayout||!!context?.groundProjection||!!fighter&&(request.skillRow?.範囲==="円"||request.skillRow?.高度==="地上");
  const airOnly=!groundOnly&&!!fighter&&request.skillRow?.高度==="空中"&&visualTiles.some(t=>t.z===1);
  const surfaceSheet=request.skillRow?.範囲==="円"&&(!sheet||sheet.placement==="auto")?{placement:"ground",anchorY:.7}:sheet;
  const supportBody=support&&surfaceSheet?.fitTarget?(selfSupport?fighter:context?.targetGeometry):null;
  const surface=fighter&&["ground","column"].includes(surfaceSheet?.placement)&&!directed&&(!support||supportBody||isV39LineWall(request.skillRow))
    ?surfacePose(surfaceSheet,area,aim?effectCenter(aim):position,supportBody||targetBody,drawMargin,groundOnly,airOnly):null;
  // The advancing front stays on the floor, even for a leftward cast.
  const fireFront=surface&&sheet?.id==="magic-cs-251"&&area;
  if(fireFront&&sheet.placement==="column"){ // Older combined WebP.
    surface.width=area.span/.68;
    surface.height=HEX_TILE_CONFIG.width*1.75;
    surface.y=gachaEffectCenter({x:0,z:0}).y+HEX_TILE_CONFIG.width/2-(sheet.anchorY-.5)*surface.height;
  }
  if(surface&&area&&sheet?.id==="magic-cs-263"){
    // Fit the outer stellar shell, including short rays beyond its rim.
    surface.width=(area.span+pad)/.90;
    surface.height=(area.rise+pad)/.90;
    surface.y=area.y;
  }
  if(surface&&area&&sheet?.id==="magic-cs-261"){
    const foot=surface.y+(sheet.anchorY-.5)*surface.height;
    surface.height=(area.rise+pad)/.68;
    surface.y=foot-(sheet.anchorY-.5)*surface.height;
  }
  const wave=surface&&area&&groundWaveHeight[sheet?.id];
  if(wave){
    const tile=HEX_TILE_CONFIG.width;
    surface.height=wave*tile;
    surface.y=gachaEffectCenter({x:0,z:0}).y+tile/2-(sheet.anchorY-.5)*surface.height;
  }
  const crest=surface&&area&&frontInk[sheet?.id];
  if(crest&&request.skillRow?.範囲==="前方"&&request.skillRow.高さ>0){
    surface.height=area.rise/crest;
    surface.y=area.y+area.rise/2-(sheet.anchorY-.5)*surface.height;
  }
  const plume=surface&&pillarInk[sheet?.id];
  if(plume&&Number.isFinite(aim?.z)&&request.skillRow?.範囲==="柱"){
    // The content fills only part of each WebP. Keep the ground contact
    // fixed when fitting an upright column, including the six-level volcano.
    const tile=HEX_TILE_CONFIG.width;
    const bottom=pillarBaseLevel(request.skillRow,aim);
    // A legacy game request may contain the footprint alone. Preview overrides
    // and full vertical cells already supply the actual base and visible rise.
    const fitted=area&&(context.sheet||area.rise>tile);
    const rise=fitted?area.rise:Math.min(V39_GACHA_LAYERS-bottom,number(request.skillRow.高さ,1))*tile;
    const base=fitted?area.y+rise/2:gachaEffectCenter({...aim,z:bottom}).y+tile/2;
    surface.width=((area?.span??tile)+pad)/plume[0];
    surface.height=(rise+pad)/plume[1];
    surface.y=base-(sheet.anchorY-.5)*surface.height;
  }
  if(surface&&sheet?.id==="thunder-blue-jet"&&Number.isFinite(aim?.z)){
    // The blue jet opens to a fan. Fit its visible plume, not the transparent
    // square. Preview cells already include any manually overridden height.
    const tile=HEX_TILE_CONFIG.width;
    const rise=context.sheet&&area?area.rise:Math.min(V39_GACHA_LAYERS-aim.z,number(request.skillRow?.高さ,4))*tile;
    const base=context.sheet&&area?area.y+rise/2:effectCenter(aim).y+tile/2;
    surface.height=(rise+pad)/.704;
    surface.width=surface.width/.69;
    surface.y=base-(sheet.anchorY-.5)*surface.height;
  }
  const projectile=!surface&&sheet?.placement!=="impact"&&origin&&!request.radialArea&&(spit||attackMagic&&!directed)&&Math.hypot(endpoint.x-origin.x,endpoint.y-origin.y)>0;
  let beamOrigin=launch;
  if (!fighter&&!mouth&&origin&&!spellBeam&&(directed||projectile)) {
    let frontTile=origin;
    if ((context?.mapData?.attackFromAnchor||context?.mapData?.gachaBodyHeight)&&request.attacker) {
      const footprint=getV39UnitFootprint(request.attacker,context.mapData,context.state,request.attackerTile);
      const front=endpoint.x>=origin.x?footprint.at(-1):footprint[0];
      if (front) frontTile=tileCenter(front.x,front.y);
    }
    beamOrigin=resolveV39BreathOrigin(origin,endpoint,HEX_TILE_CONFIG.width,frontTile);
  }
  // Ground streams and their contact marks run below the torso.
  if(spellBeam&&descendingGust&&fighter){
    const rise=2*HEX_TILE_CONFIG.width;
    beamOrigin={x:endpoint.x-Math.sign(endpoint.x-origin.x||1)*rise,y:endpoint.y-rise};
  }
  const floorPath=spellBeam&&fighter&&request.skillRow?.高度==="地上"&&request.skillRow.範囲==="直線";
  const floorY=floorPath?gachaEffectCenter({x:0,z:0}).y+HEX_TILE_CONFIG.width*.22:0;
  if(floorPath){
    beamOrigin={x:origin.x,y:floorY};
    endpoint={x:endpoint.x,y:floorY};
  }
  const breathFit=breathAttack&&directed&&playbackSettings.breathStream&&beamOrigin&&tileOrigin&&(request.attackArea||fighter)
    ?fitV39BreathSheet(v39BreathSheetKey(requestedEffectName),beamOrigin,tileOrigin,endpoint,visualTiles.map(effectCenter),
      {gacha:!!fighter,singleTarget:!request.attackArea&&targetBody?.torso})
    :null;
  // A nearby unit can block the centre while the upper branches keep going.
  // Use all visible cells for the fan, not just the last centre-line hit.
  const fan=spellBeam&&tileOrigin&&aim&&visualTiles.length&&resolveV39GachaAreaType(request.skillRow)==="fan";
  const fanFit=fan&&sheet.id==="thunder-streamer"
    ?projectV39EffectArea(tileOrigin,effectCenter(aim),visualTiles.map(effectCenter),true,!!fighter):null;
  // The central ray stays on the torso axis even when terrain cuts off one wing.
  const rayFan=fan&&sheet.beam?fitRayFan(beamOrigin,endpoint,visualTiles.map(effectCenter),sheet,pad,!!fighter):null;
  const beamFrom=segment?effectCenter(visualTiles[0]):breathFit?.from??beamOrigin;
  const beamTo=segment?effectCenter(visualTiles.at(-1)):rayFan?.tip??fanFit?.tip??breathFit?.to??endpoint;
  const mirror=!!fighter&&!support&&beamTo.x<beamFrom.x;
  const beam=spit||bite||(request.radialArea&&!burstShot)?null:directionalTransform(
    (from,to)=>spellBeam?spellBeamPose(sheet,from,to,segment):resolveV39EffectBeam(playbackSettings,from,to),
    beamFrom,beamTo,selectedPoint,mirror);
  const flight=projectile?{from:beamOrigin,durationMs:Math.min(effectDurationMs*0.75,420,
    150+Math.hypot(endpoint.x-beamOrigin.x,endpoint.y-beamOrigin.y)*1.5)}:null;
  const areaFlight=flight&&area;
  const perTile = !surface && !bite && !beam && (!flight||areaFlight) && !(fighter&&!area) &&
    playbackSettings.areaDisplay === 'tiles' && visualTiles.length > 0;
  let instances;
  if (perTile) {
    const visitedTiles = new Set();
    instances = [];
    for (const tile of visualTiles) {
      if (!Number.isFinite(tile.x) || !Number.isFinite(tile.y)) continue;
      const key = `${tile.x},${tile.z??tile.y}`;
      if (visitedTiles.has(key)) continue;
      visitedTiles.add(key);
      if (request.allowInFog !== true && !tileVisible(tile)) continue;
      instances.push(resolveV39EffectTransform(playbackSettings,
        effectCenter(tile), attackAngle, request.angleDeg));
    }
    if (!instances.length) return false;
  }
  const flightAngle=flight?Math.atan2(endpoint.y-beamOrigin.y,endpoint.x-beamOrigin.x)*180/Math.PI:attackAngle;
  const bodyMethod=["爪","尾","角","針","翼","素手","蹴り","肉体","装甲","体当たり","武器","槍","剣","鈍器","近接武器"].includes(method);
  const physical=!magic&&(bodyMethod||isV39WeaponAttackMethod(method)||request.skillRow?.身体武器||
    ["slash","thrust","strike","weapon"].includes(combatEffect?.categoryId)||
    ["斬撃","刺突","打撃"].includes(method));
  // The automatic category falls back to slash even for unclassified effects.
  // Only a contact attack belongs between the torsos. Keep the actual endpoint
  // for attack direction, target reactions and independent impact overlays.
  // A spear or tentacle can reach across multiple squares without being a shot.
  const extendedContact=(sheet?.placement==="extend"||sheet?.placement==="thrust")&&
    ["槍","刺突","刺突Ⅱ","触手","触手攻撃","角","肉体"].includes(method)&&
    !(Number(request.skillRow?.射撃)>0)&&!/(射撃|投擲|曲射)/.test(request.skillRow?.攻撃タイプ||"");
  const contact=targetBody&&!area&&!beam&&!bite&&!breathAttack&&!magic&&!support&&
    !["travel","impact","ground","column"].includes(sheet?.placement)&&(
    context.contactAttack??(
      (bodyMethod||isV39WeaponAttackMethod(method)||request.skillRow?.身体武器||
       ["斬撃","刺突","刺突Ⅱ","打撃","触手","触手攻撃"].includes(method))&&
      (extendedContact||isV39FenceMelee(request.skillRow,request.attacker,context.mapData,context.state))
    ));
  const travel=targetBody&&!area&&!beam&&!support&&!magic&&sheet?.placement==="travel"
    ?{from:origin,start:sheet.start,end:sheet.end,returning:sheet.returning}:null;
  const stream=targetBody&&!area&&!beam&&!support&&!magic&&sheet?.placement==="extend";
  const closeSheet=stream||contact&&["contact","thrust","extend"].includes(sheet?.placement);
  const vector={x:endpoint.x-(origin?.x??endpoint.x),y:endpoint.y-(origin?.y??endpoint.y)};
  // A touch spell uses the melee release motion but stays anchored to the victim.
  const touchSpell=attackMagic&&targetBody&&sheet?.id==="thunder-contact";
  const attackAction=origin&&request.attacker?.id&&request.skillRow
    ? touchSpell?"body":resolveV39AttackMotionAction(request.skillRow,{magic,charge:request.motionCharge&&!request.motionAfterCharge,
      support,
      ranged:/射撃|投擲|弓|銃/.test([request.skillRow.攻撃手段,request.skillRow.攻撃タイプ].join(" "))||
        Number(request.skillRow.射撃)>0||(!closeSheet&&!bite&&Math.hypot(vector.x,vector.y)>HEX_TILE_CONFIG.width*1.2)})
    : "";
  const attackMotion=attackUnitMotion(attackAction,request.skillRow,attackCount);
  if(attackMotion?.actor==="attacker"&&fighter?.occupancy&&context?.targetGeometry?.occupancy&&
      (bite||contact||stream||["charge","body","melee"].includes(attackAction))){
    const a=fighter.occupancy,b=context.targetGeometry.occupancy;
    // 両者の占有区間の隙間だけ前進する。上下が重なる場合は横方向のみ。
    const gap=(start,size,other,length)=>Math.max(0,other-start-size)-Math.max(0,start-other-length);
    attackMotion.contactLimit={x:gap(a.x,a.width,b.x,b.width),y:-gap(a.z,a.height,b.z,b.height)};
  }
  const canStep=!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches&&!!context?.playUnitMotion&&!request.hideAttackerMotion&&!request.motionTravel&&
    attackMotion?.actor==="attacker"&&attackMotion.preset!=="none";
  const pose=(closeSheet||bite&&sheet?.placement==="bite")&&targetBody
    ?contactPose(sheet,bite?mouth:origin,endpoint,canStep):null;
  if(pose?.advance){
    attackMotion.approachTiles=pose.advance/HEX_TILE_CONFIG.width;
    if(bite)Object.assign(vector,{x:endpoint.x-mouth.x,y:endpoint.y-mouth.y});
    attackMotion.phase="release";
    attackMotion.duration=effectDurationMs+120;
  }
  const primaryPoint=pose?pose.point:contact
    ? {x:(origin.x+selectedPoint.x)/2,y:(origin.y+selectedPoint.y)/2}
    : bite?mouth:selectedPoint;
  const directional=!area&&((targetBody&&(travel||stream||contact||bite||breathAttack||physical||playbackSettings.orientToAttack))||flight);
  const impactPoint=area??(selfSupport?fighter?.torso:targetBody?.torso)??position;
  const transform = surface || beam || (directional
    ? directionalTransform((from,to,point)=>resolveV39ProjectileTransform(playbackSettings,point,from,to),
        beamOrigin,endpoint,primaryPoint,mirror)
    : resolveV39EffectTransform(area ? {...playbackSettings,offsetX:0,offsetY:0} : playbackSettings,
        bite?mouth:impactPoint,area&&fighter?attackAngle:flightAngle,request.angleDeg));
  const angleDeg = transform.angleDeg??0;
  const splash = Math.max(0, number(request.splash, 0));
  const requestedScalePercent = Math.max(10, number(request.scalePercent,
    V39_EFFECT_BASE_SCALE_PERCENT * (perTile || playbackSettings.breathStream ? 1 : 1 + splash)));
  let power=number(request.power,0);
  if(request.power==null&&request.skillRow&&!selfSupport){
    const actor=resolveV39CurrentUnitAbilities(request.attacker||{}, context
      ? {mapData:context.mapData,state:context.state}
      : {mapData:window.__v39FieldRuntime?.mapData});
    if(!isV39SupportSkill(request.skillRow,actor))power=resolveAttackPower(request.skillRow,actor);
  }
  const powerScale=resolveV39PowerEffectScale(power,request.powerScaleEnabled!==false&&isV39PowerEffectSkillEnabled(request.skillRow?.名前));
  const categoryScale=Math.max(0.1, number(playbackSettings.scaleMultiplierPercent, 100) / 100);
  // Grid-fitted breath sheets supply their own transverse size at playback.
  const bodyAttack=fighter&&(breathAttack||bite||(!area&&bodyMethod&&!magic&&!support));
  const scaleMultiplier = categoryScale * (bodyAttack?fighter.scale:1);
  const scalePercent = Math.max(1, requestedScalePercent * scaleMultiplier);
  const areaScale=resolveV39PowerAreaScale(categoryScale,1);
  const tint = requestValue(request, "tint", playbackSettings.tint || null);
  const gradientEnabled = requestValue(request, "gradientEnabled", playbackSettings.gradientEnabled === true) === true;
  const gradientColorA = requestValue(request, "gradientColorA", playbackSettings.gradientColorA);
  const gradientColorB = requestValue(request, "gradientColorB", playbackSettings.gradientColorB);
  const gradientDirection = requestValue(request, "gradientDirection", playbackSettings.gradientDirection);
  const gradientMotionMode = requestValue(request, "gradientMotionMode", playbackSettings.gradientMotionMode);
  const gradientStartPercent = requestValue(request, "gradientStartPercent", playbackSettings.gradientStartPercent);
  const gradientEndPercent = requestValue(request, "gradientEndPercent", playbackSettings.gradientEndPercent);
  const gradientSpeedPercentPerSecond = requestValue(
    request,
    "gradientSpeedPercentPerSecond",
    playbackSettings.gradientSpeedPercentPerSecond
  );
  if (window.__v39EffectPlaybackDebug === true) console.info("[エフェクト再生]", {
    元アニメーション:requestedEffectName,
    選択方法:combatEffect?.reason || "直接指定",
    基本カテゴリ:combatEffect?.categoryId || "",
    着色属性:combatEffect?.attributeName || "",
    アニメーション:sequence.map((entry) => entry.name),
    対象座標:{ x, y },
    大きさ:`${scalePercent}%`,
    威力倍率:powerScale,
    角度:angleDeg,
    表示位置:{ x:transform.x, y:transform.y },
    範囲マス数:areaTiles.length,
    範囲表示直径:area ? area.diameter * areaScale : null,
    tint,
    gradient:gradientEnabled ? {
      colorA:gradientColorA,
      colorB:gradientColorB,
      direction:gradientDirection,
      motionMode:gradientMotionMode,
      speedPercentPerSecond:gradientSpeedPercentPerSecond
    } : null
  });
  const attackSequence=resolveAttackClipSources(combatEffect,attackCount);
  const isolatedSource = Number.isInteger(request.previewSequenceIndex) ? (attackSequence||sequence)[request.previewSequenceIndex] : null;
  const repeatCount=isolatedSource||attackSequence?1:attackCount;
  const hitDurationMs = context?.singleSheet?effectDurationMs:repeatCount>1 ? Math.max(16,Math.round(effectDurationMs/repeatCount)) : effectDurationMs;
  const playbackSequence=isolatedSource?[isolatedSource]:attackSequence||Array.from({length:repeatCount},()=>sequence).flat();
  const presentationKey=request.attacker?.id&&request.skillRow
    ? String(request.attacker.id)+'|'+String(request.skillRow.名前||'') : '';
  if(presentationKey)emit('v39:attack-effect-queued',{key:presentationKey});
  let impactTimer;
  let impactDueAt;
  let effectTiming;
  let shakeTimer;
  let portrait;
  let minimumAttackMotion;
  const alreadyRushed=!request.motionAfterCharge&&request.motionTravel&&attackMotion?.preset==="charge"&&attackMotion.actor==="attacker";
  const physicalHitName=entry=>!support&&!magic&&!breathAttack&&request.skillRow
    &&!entry.forcedMovementCollision&&!(entry.chainStage>0)
    &&resolveV39PhysicalHitEffect(entry,method,combatEffect?.categoryId);
  const getReactions=()=>(attackAction&&Array.isArray(request.hitEntries)?request.hitEntries:[]).flatMap(entry=>{
    if(!entry.targetId||!Number.isFinite(entry.x)||!Number.isFinite(entry.y)||!tileVisible(entry))return [];
    const action=resolveV39ReactionMotionAction(entry);
    if(!action)return [];
    const motion=getV39UnitMotion(action==="hit"&&(attackAction==="charge"||request.motionAfterCharge&&request.motionTravel)?"chargeHit":action);
    if(action==="guard"&&physicalHitName(entry)&&entry.hitResults.every(hit=>!hit.hit||hit.damage===0)){
      motion.distance*=.35;
      motion.height*=.35;
    }
    motion.count=entry.hitResults?.length||attackCount;
    return [{entry,motion}];
  });
  let impactRequestId;
  const playMotion=(id,motion,direction)=>{
    if(!id||!motion||motion.preset==="none"||getScene()!==sceneAtStart||
      (id===request.attacker?.id&&request.hideAttackerMotion))return null;
    if(context)return context.playUnitMotion?.(id,motion,direction);
    const marker=window.getV39MapEntityMarker?.(id);
    return playV39PhaserUnitMotion(marker,buildV39UnitMotionFrames(motion,direction,HEX_TILE_CONFIG.width),motion.duration,{motion});
  };
  function playPhase(phase){
    const motions=[];
    const targets=new Set();
    const playOnce=(id,motion,direction)=>{
      if(!id||targets.has(id)||motion?.phase!==phase||motion.preset==="none")return;
      targets.add(id);
      const animation=playMotion(id,motion,direction);
      if(animation)motions.push(animation.finished.catch(()=>{}));
    };
    if(!alreadyRushed){
      if(attackMotion?.actor==="attacker")playOnce(request.attacker.id,attackMotion,vector);
      else if(attackMotion?.actor==="target"){
        for(const target of request.motionTargets??request.hitEntries??[]){
          if(Number.isFinite(target.x)&&Number.isFinite(target.y)&&tileVisible(target))
            playOnce(target.targetId,attackMotion,vector);
        }
      }
    }
    for(const {entry,motion} of getReactions()){
      const point=context?.hitPoint?.(entry)??tileCenter(entry.x,entry.y);
      playOnce(motion.actor==="target"?entry.targetId:request.attacker.id,motion,
        {x:point.x-origin.x,y:point.y-origin.y});
    }
    return motions;
  }
  const startPortrait = () => {
    if (context || portrait || !request.attacker?.namedUnit || !request.skillRow) return;
    const special = resolveV39NamedUnitSpecialPose(request.attacker.namedUnit.name,{row:request.skillRow});
    const weaponAttack = (request.skillRow.装備攻撃 || isV39WeaponAttackMethod(request.skillRow.攻撃手段))
      && !support;
    const slot = special ?? (magic ? V39_NAMED_UNIT_POSE.magic : weaponAttack ? V39_NAMED_UNIT_POSE.attack1 : null);
    portrait = beginV39NamedUnitPose(request.attacker.id,slot);
    if (portrait && slot === V39_NAMED_UNIT_POSE.attack1) {
      const attackPortrait = portrait;
      const firstPoseMs = Math.min(180,Math.round(effectDurationMs/2));
      minimumAttackMotion = new Promise(resolve => setTimeout(() => {
        attackPortrait.set(V39_NAMED_UNIT_POSE.attack2);
        setTimeout(resolve,100);
      },firstPoseMs));
    }
  };
  const finishPortrait = () => {
    const active = portrait;
    portrait = null;
    if (!active) return;
    if (minimumAttackMotion) void minimumAttackMotion.then(() => active.finish());
    else active.finish();
  };
  let impactStarted=false;
  let attackReleased=false;
  const releaseAttack=(flightMs=flight?.durationMs)=>{
    if(attackReleased)return;
    attackReleased=true;
    context?.onAttackRelease?.(flightMs);
    playPhase("release");
  };
  const impactEffects=[];
  let hitIntervalMs=impactDurationMs/attackCount;
  const hasHitSetting=["common","specified"].includes(playbackSettings.hitEffectMode);
  function playPhysicalHits(){
    const groups=new Map();
    const add=(name,index,entry,layer)=>{
      const key=[name,index,layer].join(":");
      if(!groups.has(key))groups.set(key,{name,index,layer,entries:[]});
      groups.get(key).entries.push(entry);
    };
    for(const entry of request.hitEntries??[]){
      const name=physicalHitName(entry);
      if(!name)continue;
      const hits=entry.hitResults??[{hit:Number(entry.total??entry.damage)>0}];
      hits.forEach((hit,index)=>{
        if(!hit.hit||hit.chainStage>0)return;
        if(!hasHitSetting)add(name,index,entry,"hit");
        const guarded=hit.guardAbsorbed>0;
        const resisted=hit.damage===0&&resolveV39HitOutcome(hit,entry.detail,{includeStatuses:false})==="耐性軽減";
        if(guarded||resisted)add("ヒット・金属火花-v1",index,entry,hit.damage>0?"spark":"burst");
        if(guarded&&hit.damage===0)add("弾き（1回）",index,entry,"parry");
      });
    }
    const interval=hitIntervalMs;
    for(const {name,index,entries,layer} of groups.values()){
      const source=resolveV39EffectCatalogName(name);
      if(!source||!sources.has(source))continue;
      const points=resolveV39HitTargets(entries,context?.hitPoint)
        .filter(tile=>request.allowInFog===true||tileVisible(tile));
      if(points.length)impactEffects.push(playHitOverlay(resolveV39EffectPlaybackDescriptor(source),points,
        {layer,delay:index*interval,duration:Math.min(260,interval)})
        .catch(error=>console.warn("物理被弾演出を省略",name,error)));
    }
  }
  let impactLate=false;
  const markImpactLate=()=>{
    if(impactLate)return;
    impactLate=true;
    if(getScene()===sceneAtStart&&(!impactStarted||impactRequestId===targetPlayer.requestId)){
      playPhase("impact");
      playPhysicalHits();
      const groups=new Map();
      for(const entry of request.hitEntries??[]){
        for(const hit of entry.hitResults??[]){
          if(!hit.hit)continue;
          for(const grant of hit.grants??[]){
            const name=attackGrantBurst(grant.key);
            if(!name||!sources.has(name))continue;
            if(!groups.has(name))groups.set(name,new Set());
            groups.get(name).add(entry);
          }
        }
      }
      for(const [name,entries] of groups){
        const points=resolveV39HitTargets([...entries],context?.hitPoint)
          .filter(tile=>request.allowInFog===true||tileVisible(tile));
        if(points.length)impactEffects.push(playHitOverlay(resolveV39EffectPlaybackDescriptor(name),points,{grant:true,duration:320})
          .catch(error=>console.warn("追加属性演出を省略",name,error)));
      }
    }
    if(presentationKey)emit('v39:attack-effect-late',{key:presentationKey});
    request.onImpactLate?.();
  };
  async function playHitOverlay(descriptor,tiles,{grant=false,layer,delay=0,duration=EFFECT_TOTAL_DURATION_MS}={}){
    if(!descriptor)return;
    // 素材の読込順にかかわらず、通常ヒットの上に弾き、その手前に火花を描く。
    const depth=layer==="parry"?1000002:layer==="spark"||layer==="burst"?1000003:1000001;
    const scene=getScene(),hitPlayer=new V39AreaEffectPlayer(scene,{totalDurationMs:duration,depth});
    const transform=normalizeV39EffectTransform(descriptor);
    const release=()=>hitPlayer.destroy();
    scene.events?.once('sleep',release);
    scene.events?.once('shutdown',release);
    try{
      if(delay&&(!await hitPlayer.waitForAreaStart(delay)||getScene()!==scene||impactRequestId!==targetPlayer.requestId))return;
      const scale=V39_EFFECT_BASE_SCALE_PERCENT*descriptor.scaleMultiplierPercent/100;
      const instances=tiles.map(tile=>{
        const point=tile.point??tileCenter(tile.x,tile.y);
        if(!layer)return resolveV39EffectTransform(descriptor,point,attackAngle);
        const angle=origin?Math.atan2(point.y-origin.y,point.x-origin.x)*180/Math.PI:attackAngle;
        const size=point.scale??1;
        if(layer==="hit")return {...resolveV39EffectTransform(descriptor,point,angle,angle+transform.rotationDeg),
          scalePercent:scale*.65*size};
        // 防御面から攻撃元へ散らす。弾きの弧は原画で右上を向いている。
        const back=angle+180,rad=back*Math.PI/180;
        const offset=distance=>({x:point.x+Math.cos(rad)*distance*size,y:point.y+Math.sin(rad)*distance*size});
        const parry=layer==="parry",small=layer==="spark";
        const start=offset(8);
        const end=parry?start:offset(small?18:30);
        return {...resolveV39EffectTransform(descriptor,end,back,back+transform.rotationDeg+(parry?35:0)),
          scalePercent:scale*size*(parry ? 1 : small ? .85 : 1.55),
          flight:parry?null:{from:start,durationMs:duration}};
      });
      await hitPlayer.play({...descriptor,instances,shortEffectSpeedPercent:100,
        createTimeline:effectTiming?((range,length,start)=>effectTiming.timeline.follow(
          start-effectTiming.playbackStartedAt,length,range.count)):undefined,
        scalePercent:scale*(grant ? 0.55*(fighter?.scale??1) : 1),
        powerScale:1,angleDeg:transform.rotationDeg,showPreviousFrameGhost:false,renderStyle:'soft',displayName:'v39-hit-effect'});
    }finally{
      scene.events?.off('sleep',release);
      scene.events?.off('shutdown',release);
      hitPlayer.destroy();
    }
  }
  const endRender = getScene()?.game?.v39BeginEffectRender?.();
  try {
    const preparation=playPhase("prepare");
    if(preparation.length)await Promise.all(preparation);
    if(getScene()!==sceneAtStart)return false;
    if(request.attackerTile&&magic){
      const scene=getScene(),circle=resolveV39FieldEffectDescriptor('magic_cast','魔法陣');
      if(scene&&circle){
        const caster=origin;
        const castPlayer=new V39AreaEffectPlayer(scene,{totalDurationMs:EFFECT_TOTAL_DURATION_MS,depth:1000001});
        const castTransform=resolveV39EffectTransform(circle,caster,0);
        const castDurationMs=Math.max(16,Math.round(EFFECT_TOTAL_DURATION_MS*100/number(circle.playbackSpeedPercent,100)));
        let markStarted;
        const started=new Promise(resolve=>{markStarted=resolve;});
        let firstFrame=false;
        void castPlayer.play({...circle,x:castTransform.x,y:castTransform.y,
          scalePercent:V39_EFFECT_BASE_SCALE_PERCENT*circle.scaleMultiplierPercent/100,showPreviousFrameGhost:false,
          totalDurationMs:castDurationMs,displayName:'v39-magic-cast-effect',
          onFrame:()=>{if(!firstFrame){firstFrame=true;startPortrait();markStarted(true);}}})
          .then(()=>markStarted(false),()=>markStarted(false)).finally(()=>castPlayer.destroy());
        await started;
        await new Promise(resolve=>setTimeout(resolve,castDurationMs/2));
        if(getScene()!==scene)return false;
      }
    }
    if(areaFlight){
      const carrier=resolveV39EffectPlaybackDescriptor("魔法の矢");
      if(carrier){
        if(presentationKey)releaseAttack();
        await targetPlayer.play({...carrier,x:selectedPoint.x,y:selectedPoint.y,flight,
          sequenceSources:mirror?carrier.sequenceSources.map(mirrorSource):carrier.sequenceSources,
          angleDeg:mirror?flightAngle-180:flightAngle,
          totalDurationMs:flight.durationMs,scalePercent:V39_EFFECT_BASE_SCALE_PERCENT,showPreviousFrameGhost:false});
        if(getScene()!==sceneAtStart)return false;
      }
    }
    const fitGrid=!surface&&area?.span&&!beam&&!perTile&&!playbackSettings.breathStream;
    // Surface sheets are already fitted around their anchor. For unscaled
    // frames the portable player knows the actual pixel width and height.
    const fitHex=!surface&&!fitGrid&&!playbackSettings.breathStream&&!beam&&!perTile&&area;
    const fittedBeam=spellBeam&&beam;
    // The outer forks occupy the same fraction of the frame as the bolt's span.
    const beamHeight=fanFit&&fittedBeam?(fanFit.width+2*pad)/(sheet.end-sheet.start):beam?.height+2*pad;
    const free=!surface&&!fitHex&&!fitGrid&&!fittedBeam;
    const extraHeight=groundOnly?0:airOnly?pad:2*pad;
    const beamHits=fittedBeam&&burstShot?[beamTo]:fittedBeam&&sheet.beam
      ?resolveV39HitTargets(request.hitEntries,context?.hitPoint)
        .filter(tile=>request.allowInFog===true||tileVisible(tile))
        .map(tile=>{
          const point=tile.point??tileCenter(tile.x,tile.y);
          return floorPath?{x:point.x,y:floorY}:point;
        })
      :undefined;
    const playback = targetPlayer.play({
      instances,beamHits,fanHeights:rayFan?.heights,
      groundOriginX:surface&&sheet?.id==="thunder-spark-burst"?tileOrigin?.x:
        surface&&["magic-cs-287","magic-cs-508"].includes(sheet?.id)&&aim?effectCenter(aim).x:undefined,
      frostHeight:targetBody&&["magic-cs-266","magic-cs-284"].includes(sheet?.id)?targetBody.spriteHeight:undefined,
      screenFocus:{target:context?.targetGeometry?.torso??position,caster:origin},
      areaTiming:playbackSettings.areaTiming,
      areaDelayMs:playbackSettings.areaDelayMs,
      x:transform.x,
      y:transform.y-(fitGrid&&airOnly?pad/2:0),
      sequenceSources:playbackSequence.map(({source})=>mirror&&(beam||directional||touchSpell||fireFront||wave)?mirrorSource(source):source),
      scalePercent,
      powerScale:surface||fitGrid||fittedBeam||breathFit?.diameter?1:powerScale,
      powerScaleAxis:requestValue(request,'powerScaleAxis',playbackSettings.powerScaleAxis),
      fitDiameterPx:fittedBeam?beamHeight:surface?surface.height:breathFit?breathFit.diameter:fitGrid?area.rise+extraHeight:fitHex?area.diameter*areaScale+2*pad:undefined,
      stretchLengthPx:surface?.width??pose?.width??(fitGrid?area.span+2*pad:beam?.stretchLengthPx),
      drawMarginPx:free?pad:0,
      drawMarginYPx:free?extraHeight/2:0,
      stretchAxis:surface||pose?.width||fitGrid?"x":beam?.stretchAxis,
      sheetTravel:travel,
      flight:areaFlight?undefined:flight,
      angleDeg,
      tint,
      gradientEnabled,
      gradientColorA,
      gradientColorB,
      gradientDirection,
      gradientMotionMode,
      gradientStartPercent,
      gradientEndPercent,
      gradientSpeedPercentPerSecond:number(gradientSpeedPercentPerSecond, 0),
      colorStrengthPercent:number(requestValue(request, "colorStrengthPercent", playbackSettings.colorStrengthPercent), 100),
      hueAnimationDegPerFrame:number(request.hueAnimationDegPerFrame, 0),
      grayscaleBase:requestValue(request,"grayscaleBase",playbackSettings.grayscaleBase) === true,
      brightnessPercent:requestValue(request,"brightnessPercent",playbackSettings.brightnessPercent),
      renderStyle:text(request.renderStyle, "soft"),
      showPreviousFrameGhost:!flight&&!travel&&!["magic-cs-271","magic-cs-293","magic-cs-295","magic-cs-448","magic-cs-475","magic-cs-478","magic-cs-486","magic-cs-489","magic-cs-490"].includes(sheet?.id)&&request.showPreviousFrameGhost !== false,
      totalDurationMs:hitDurationMs,
      shortEffectSpeedPercent:speedPercent,
      sequenceGapMs:number(request.sequenceGapMs,attackSequence?0:10),
      depth:number(request.depth, 1000000),
      displayName:"v39-effect-image",
      onFrame:frame=>{
        effectTiming=frame?.timeline?frame:null;
        if(!impactStarted){
          impactStarted=true;
          impactRequestId=targetPlayer.requestId;
          // 連撃シートは1本に複数Hit、通常の繰り返しは1本で1Hit。
          if(frame?.shortClipMs!=null){
            const share=playbackSequence[0].source.durationShare??1/repeatCount;
            hitIntervalMs=frame.shortClipMs/Math.max(1,Math.round(attackCount*share));
            if(pose?.advance)attackMotion.duration=hitIntervalMs*attackCount+120;
          }
          startPortrait();
          if(presentationKey){
            emit('v39:attack-effect-started',{key:presentationKey});
            const configuredDelay=Math.round(hitIntervalMs*number(playbackSettings.damageMomentPercent,75)/100);
            const delay=flight&&!areaFlight?(frame?.flightMs??flight.durationMs)
              :request.motionTravel&&!request.motionAfterCharge?0:attackAction==="charge"&&attackMotion?.phase==="release"&&attackMotion.preset==="charge"
                ?Math.round(attackMotion.duration*.66):configuredDelay;
            const impactDelay=frame?.timeline?.realAt(delay)??delay;
            impactDueAt=Date.now()+impactDelay;
            impactTimer=setTimeout(markImpactLate,impactDelay);
            releaseAttack(frame?.flightMs);
          }
          if(request.skillRow&&!support&&power>=500){
            const camera=getScene()?.cameras?.main;
            if(power>1000)camera?.flash?.(130,0,0,0);
            const shakeStart=Math.max(0,number(playbackSettings.shakeStartPercent,0));
            const shakeEnd=Math.max(shakeStart,number(playbackSettings.shakeEndPercent,15));
            if(shakeEnd>shakeStart){
              const shakeDurationMs=frame?.shortClipMs!=null?hitIntervalMs*attackCount:effectDurationMs;
              const shake=()=>camera?.shake?.(Math.round(shakeDurationMs*(shakeEnd-shakeStart)/100),power>=1000?0.012:0.004);
              if(shakeStart)shakeTimer=setTimeout(shake,Math.round(shakeDurationMs*shakeStart/100));
              else shake();
            }
          }
        }
        request.onFrame?.(frame);
      }
    });
    const generation=targetPlayer.requestId;
    const played=await playback;
    if(played && combatEffect?.defaultSpeedPercent != null && !impactLate && impactDueAt &&
      generation===targetPlayer.requestId && getScene()===sceneAtStart){
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,impactDueAt-Date.now())));
    }
    finishPortrait();
    const hitTiles=resolveV39HitTargets(request.hitEntries,context?.hitPoint).filter(tile=>request.allowInFog===true || tileVisible(tile));
    if(played && generation===targetPlayer.requestId && hitTiles.length && getScene()===sceneAtStart && hasHitSetting){
      const descriptor=playbackSettings.hitEffectMode==='common'
        ? resolveV39FieldEffectDescriptor('hit','小打撃')
        : sources.has(playbackSettings.hitEffectName)?resolveV39EffectPlaybackDescriptor(playbackSettings.hitEffectName):null;
      await playHitOverlay(descriptor,hitTiles);
    }
    return played;
  } finally {
    finishPortrait();
    if(impactTimer)clearTimeout(impactTimer);
    if(shakeTimer)clearTimeout(shakeTimer);
    if(presentationKey){
      markImpactLate();
      if(impactEffects.length)await Promise.allSettled(impactEffects);
      playPhase("finish");
      emit('v39:attack-effect-finished',{key:presentationKey});
    }
    endRender?.();
  }
}

window.addEventListener("v39:field-generated", () => {
  player?.destroy?.();
  player = null;
  playerScene = null;
});
window.playV39MapEffect = playV39MapEffect;
window.getV39EffectCatalog = () => [...sources.keys()];
