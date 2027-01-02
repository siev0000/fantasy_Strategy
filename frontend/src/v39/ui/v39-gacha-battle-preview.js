import {buildV39ChargeTravelFrames,buildV39UnitMotionFrames,getV39UnitMotion,playV39DomUnitMotion,stopV39DomUnitMotion} from "../../lib/v39-unit-motion.js";
import field from "../../../../config/v39-gacha-field.json";
import {perceivedTarget} from "../../lib/v39-illusion.js";
import {resolveUnitArtwork} from "../../lib/map-entity-artwork.js";
import {resolveV39UnitAttributeAura} from "../../lib/v39-unit-attribute-aura.js";
import {renderV39AuraLayers} from "../unit/v39-attribute-aura-view.js";
import {getGameAudioController,gachaBgmScene} from "../../lib/audio-player.js";

import {V39_GACHA_DEPLOY_LIMIT,V39_GACHA_LAYERS,fitGachaFighterImage,fitGachaFighters,formatGachaBodySize,gachaBodySize,gachaVerticalGap,getV39GachaPositionCells} from "../../lib/v39-gacha-field-rules.js";
import {createGachaFrameCache} from "./v39-gacha-fighter-art.js";
import {gachaGroundLayout,gachaSceneryLayout,resolveV39GachaDefenseFrame,resolveV39GachaFieldArtwork,resolveV39GachaGroundHeight,resolveV39GachaLayerAnimation} from "../../lib/v39-gacha-field-artwork.js";
import {resolveV39GachaAreaType,prepareV39AttackRow,resolveAttackApCost,resolveAttackRange,resolveAttackRangeScale,isV39ElementalWeaponBuff} from "../../lib/v39-combat-engine.js";
import {areaConfirmationKey,areaConfirmationMessage,areaPreviewColor} from "../../lib/v39-attack-area.js";
import {gachaBattleLog} from "./v39-gacha-battle-log.js";
import {hasV39SkillEffect,resolveV39ArcDeadZone} from "../../lib/v39-combat-ray.js";
import {resolveV39MountedPair} from "../../lib/v39-mount-rules.js";
import {isV39MountedSummonSkill} from "../../lib/v39-summon-rules.js";
import {resolveV39ChargeSpec,resolveV39RetreatPercent,v39ChargeUnavailableMessage} from "../../lib/v39-charge-rules.js";
import {requiresV39Grapple,v39GrappleAttackTarget} from "../../lib/v39-restraint.js";
import {isV39EdgeDefense,isV39LineWall,isV39PlacedDefense,resolveV39DefenseKind} from "../../lib/v39-defense-rules.js";
import {MAP_ENTITY_SIZE_RULES} from "../../lib/map-entity-size-rules.js";
import defenseFieldImage from "../../../../assets/effect/320×240/シールド.webp";
import defenseSheet from "../../../../assets/images/background/terrain/防御物_斜め柵と壁.webp";
import {createV39GachaMatch} from "../combat/v39-gacha-match.js";
import {usesGachaApOrder} from "../combat/v39-gacha-ap-order.js";
import {countV39GachaDefeats} from "../../lib/v39-gacha-rules.js";
import {resolveV39GachaDrawMargin} from "../combat/v39-effect-player.js";
import {createV39GachaEffects} from "../combat/v39-gacha-effects.js";
import {appendPlacementClip,placementClip} from "../combat/v39-gacha-wall-effects.js";
import {parseV39TurnCount} from "../../lib/v39-turn-timing.js";
import {isV39DamagePlacement} from "../../lib/v39-gacha-damage-zones.js";
import {describeV39Cast,getV39UnitCast,isV39CastingMagic} from "../../lib/v39-casting-rules.js";
import {V39_CAST_RING,castRingStyle,renderV39CastSymbol} from "../../lib/v39-cast-symbol.js";
import {createV39CombatVisualHp} from "../../lib/v39-combat-visual-state.js";
import {getV39SustainApByUnit} from "../../lib/v39-sustained-effects.js";
import {getV39UnitCardVitals,renderV39CardVital,renderV39UnitCard} from "../unit/v39-unit-card.js";
import {renderV39UnitHeading} from "../unit/v39-unit-heading.js";
import {renderV39DetailTabs,renderV39UnitAbility,renderV39UnitEquipment} from "../unit/v39-unit-detail.js";
import {isV39CorpseTargetSkill,isV39ExplicitSelfTarget} from '../../lib/v39-unit-guarding.js';
import {isV39SlimeSplit,isV39SlimeFusion,settleV39BattleSplits} from '../../lib/v39-slime-split.js';
import {openV39SplitDialog,openV39ReabsorbDialog} from './v39-split-dialog.js';
import {wishChoices} from '../../lib/v39-combat-engine.js';
import {openV39MagicListDialog} from "./v39-magic-list-dialog.js";
import {readV39SkillSelection} from "../unit/v39-skill-selection.js";
import {renderV39MoveConfirmation} from "../unit/v39-move-confirmation.js";
import {renderV39UnitSkills} from "../unit/v39-unit-skills.js";

import {pathTo} from "../unit/v39-unit-movement.js";
import {renderV39BasicActionOption} from "../unit/v39-basic-action-navigation.js";
import {renderV39CompactHeader} from "./v39-screen-layout.js";
import {bindV39Settings,refreshV39Settings,renderV39SettingsButton} from "./v39-quick-settings.js";
import {V39_SCREEN_HELP_COPY} from "./v39-screen-help-copy.js";
import {renderV39IconButton,renderV39ScreenIcon} from "./v39-screen-icons.js";
import {battleWeatherNames} from "./v39-gacha-weather.js";
import {gachaWeatherAt,gachaWeatherChange} from "../../lib/v39-gacha-weather-rules.js";
import {createV39GachaSky,skyControls} from "./v39-gacha-sky.js";
import {createV39GachaGroundEditor,groundEditorMarkup} from "./v39-gacha-ground-editor.js";
import {bindV39GachaCameraControls} from "./v39-gacha-camera-controls.js";

const fieldImages=import.meta.glob("../../../../assets/images/background/*_{地面,背景,設置物1,設置物2,天候}.{webp,png,jpg,jpeg,avif}",{
  eager:true,query:"?url",import:"default"
});
const fieldAnimationModules=import.meta.glob("../../../../assets/images/background/scenery/**/*_animation.json",{
  eager:true,import:"default"
});
const fieldAnimations=Object.fromEntries(Object.entries(fieldAnimationModules).map(([path,data])=>[
  path.split("/background/")[1],data
]));
const layerNames={background:"背景",ground:"地面",object1:"設置物1",object2:"設置物2",weather:"天候"};
const assetsByFilename=new Map(Object.entries(fieldImages).map(([path,url])=>[path.split("/").at(-1),url]));
const formats=["webp","png","jpg","jpeg","avif"];
const groundPanelTiles=1024/80;
const tabs=[["status","能力"],["basic","基本"],["skills","スキル"],["equipment","装備"]];

function legacyLayerImage(name,layer) {
  const stem=`${name}_${layerNames[layer]}`;
  return formats.map(extension=>assetsByFilename.get(`${stem}.${extension}`)).find(Boolean);
}

function syncBattleCast(sprite,cast){
  const phase=cast?(cast.physical?"physical-":"")+(cast.ready?"ready":"casting"):"";
  if((sprite.dataset.castPhase??"")===phase)return;
  sprite.querySelectorAll(".v39-battle-cast-ring,.v39-battle-cast-bubble").forEach(node=>node.remove());
  if(!cast){delete sprite.dataset.castPhase;return;}
  sprite.dataset.castPhase=phase;
  const {color,alpha}=castRingStyle(cast.ready);
  const ring=document.createElement("span");
  ring.className="v39-battle-cast-ring";
  ring.style.color="#"+color.toString(16);
  ring.style.opacity=String(alpha);
  ring.style.width=V39_CAST_RING.diameter*100+"%";
  ring.style.top=V39_CAST_RING.footY*100+"%";
  ring.style.transform=`translate(-50%,-50%) scaleY(${V39_CAST_RING.aspect})`;
  ring.style.setProperty("--cast-period",V39_CAST_RING.periodMs+"ms");
  ring.innerHTML=renderV39CastSymbol(true,24);
  if(!cast.physical)sprite.prepend(ring);
  if(!cast.ready||cast.physical){
    const bubble=document.createElement("span");
    bubble.className="v39-battle-cast-bubble";
    bubble.style.color=ring.style.color;
    bubble.innerHTML=renderV39CastSymbol(cast.ready);
    sprite.append(bubble);
  }
}

function renderBattleUnit(host,unit,animateAura=false,art=resolveUnitArtwork(unit),bounds=null) {
  const aura=resolveV39UnitAttributeAura(unit,art);
  const key=aura?aura.attribute+(animateAura?':active':''):'';
  const missingLayer=aura&&(!host.querySelector('.v39-aura-body')||
    !host.querySelector('.v39-aura-back')||!host.querySelector('.v39-aura-front'));
  if(host.dataset.v39Aura!==key||missingLayer){
    host.dataset.v39Aura=key;
    host.classList.toggle('v39-aura-composite',!!aura);
    const layers=renderV39AuraLayers(aura,animateAura);
    host.innerHTML=aura?`${layers.back}<span class="v39-aura-body" aria-hidden="true"></span>${layers.front}`:'';
  }
  const body=aura?host.querySelector('.v39-aura-body'):host;
  host.style.backgroundImage="";
  host.style.backgroundSize="";
  host.style.backgroundPosition="";
  body.style.backgroundImage="";
  body.style.backgroundSize="";
  body.style.backgroundPosition="";
  host.style.scale=art?.flipX ? "-1 1" : "";
  if(!art?.src)return false;
  body.style.backgroundImage=`url("${art.src}")`;
  const frame=art.sheetFrame;
  if(bounds){
    body.style.backgroundSize=bounds.size;
    body.style.backgroundPosition=bounds.position;
  }else if(frame){
    const {columns,rows,column,row}=frame;
    body.style.backgroundSize=`${columns*100}% ${rows*100}%`;
    body.style.backgroundPosition=`${columns>1?column/(columns-1)*100:0}% ${rows>1?row/(rows-1)*100:0}%`;
  }
  return true;
}

function renderBattlePortrait(icon,unit){
  const hasArtwork=renderBattleUnit(icon,unit);
  // Keep aura layers in the portrait, separate from the AP badge.
  if(!icon.firstElementChild)icon.textContent=hasArtwork?'':'◆';
}

export function createV39GachaBattlePreview(roster,selectedId,enemy,onBack,{
  multiBattle=false,apOrder:requestedApOrder,testMagic=null,testAreas=null,terrain=null,terrainReport=null,showGrid=false,
  round,totalRounds,duel=null,enemyAi=false,onNext=null,onClear=null,onVictory=null,checkpoint=null,initialHistory=[],onCheckpoint=null,clearReward="",exploration=false,initialField,initialWeather,allowShrineFields=false,allowGroundEditing=false,backLabel=null,showDefeatTickets=false,fixedBgmScene=null
}={}) {
  const apOrder=usesGachaApOrder({duel,checkpoint,apOrder:requestedApOrder});
  const slots=multiBattle?V39_GACHA_DEPLOY_LIMIT:1;
  const testActions=testAreas?new Set([...testMagic,...testAreas]):testMagic;
  let opponentActing=false;
  let closed=false;
  let groundEditing=false;
  let liveField=field;
  const own=duel?.side??0;
  const sides=[own,1-own];
  let selected=own;
  let pending=false;
  const myTurn=()=>!duel||(!pending&&duel.connected&&duel.frame.side===own);
  let selectedReserveId="";
  let activeTab="basic";
  let expandedSkill="";
  let attackRow=null;
  let prepareRow=null;
  const historyEntries=(Array.isArray(checkpoint?.history)?checkpoint.history:initialHistory).slice(0,100);
  let openingPending=checkpoint?.openingPending??null;
  let moveMode=null;
  let movePreview=null;
  let attackPreview=null;
  const panel=document.createElement("div");
  panel.className="v39-gacha-view v39-gacha-battle-view";
  panel.innerHTML=`
    <section class="v39-gacha-field v39-gacha-battle-field">
      ${renderV39CompactHeader({
        title:(multiBattle?"複数戦 ":"")+(round?`第${round}戦 / ${totalRounds}`:multiBattle?"":"バトル"),
        trailing:`<div class="v39-gacha-battle-header-controls">
          <button type="button" data-v39-battle-log-open aria-controls="v39-gacha-battle-history" aria-expanded="false">ログ</button>
          ${renderV39IconButton({icon:"設定",label:"設定",fallback:"⚙",attributes:'data-v39-quick-settings data-v39-battle-settings-open aria-haspopup="dialog"'})}
        </div>`,
        settings:false,helpTitle:"バトル",help:V39_SCREEN_HELP_COPY.gachaBattle(apOrder)
      })}
      <div class="v39-gacha-battle-hud">
        ${["味方","敵"].map((label,side)=>`${side?'<span class="v39-gacha-battle-vs">VS</span>':''}
        <section class="v39-gacha-battle-hud-unit" aria-label="${label}" data-v39-gacha-hud-side="${side}">
          <span class="v39-gacha-battle-hud-icon" aria-hidden="true"></span>
          <div class="v39-gacha-battle-hud-vitals">
            <b data-v39-gacha-hud-name></b><div data-v39-gacha-hud-hp></div><div data-v39-gacha-hud-ap></div>
          </div>
        </section>`).join("")}
      </div>
      ${apOrder?`<div class="v39-gacha-ap-order" role="group" aria-label="行動順">
        <button type="button" data-ap-actor></button>
        <span class="v39-ap-order-arrow" aria-hidden="true">▶</span>
        <span data-ap-queue></span><small aria-hidden="true">AP</small>
      </div>`:""}
      <div class="v39-gacha-battle-positions" data-v39-battle-positions role="img" aria-label="戦場での位置"></div>
      <div class="v39-gacha-battle-stage">
        <div class="v39-gacha-scenery" aria-hidden="true"><div data-layer="background"></div></div>
        <div class="v39-gacha-battle-world">
          <div data-layer="ground" aria-hidden="true"></div>
          <div data-layer="object1" aria-hidden="true"></div>
          <div data-layer="object2" aria-hidden="true"></div>
          <div class="v39-gacha-defenses" data-placement-layer></div>
          <div class="v39-gacha-battle-grid"></div>
          <span class="v39-gacha-battle-unit v39-gacha-move-preview" aria-hidden="true" hidden><span class="v39-gacha-battle-image"></span></span>
          ${Array.from({length:slots*2},(_,i)=>`<button type="button" data-v39-battle-sprite="${i%2}" class="v39-gacha-battle-unit" aria-label="${i%2?"敵":"味方"}を選択"${multiBattle?" hidden":""}><span class="v39-gacha-battle-image" aria-hidden="true"></span></button>`).join("")}
          <div class="v39-gacha-defenses"></div>
          <span class="v39-gacha-selection-frame" aria-hidden="true" hidden></span>
        </div>
        <div data-layer="weather" aria-hidden="true"></div>
        <div class="v39-gacha-battle-effects" aria-hidden="true"></div>
        <output class="v39-gacha-defense-info" hidden></output>
        ${allowGroundEditing?'<div class="v39-gacha-ground-guide" aria-hidden="true"></div>':""}
        <div class="v39-gacha-battle-message-bar">
          <div class="v39-gacha-battle-message">
            <output aria-live="polite" data-v39-battle-log></output>
            <strong data-v39-battle-result hidden></strong>
          </div>
        </div>
      </div>
    </section>
    <section class="v39-gacha-battle-footer" aria-label="部隊">
      <div class="v39-gacha-battle-panes squad-content-split">
        <div class="squad-list-pane" data-v39-battle-list></div>
        <section class="squad-detail-pane" data-v39-battle-detail></section>
      </div>
      <div class="v39-gacha-battle-actions">
        <button type="button" data-v39-gacha-back>保存して中断</button>
        <button type="button" data-v39-battle-end>ターン終了</button>
        <button type="button" data-v39-battle-next hidden>次の対戦へ</button>
      </div>
      ${allowGroundEditing?groundEditorMarkup:""}
    </section>
    <section id="v39-gacha-battle-history" class="v39-gacha-battle-history" role="dialog" aria-modal="true" aria-label="戦闘ログ" hidden>
      <header><h3>戦闘ログ</h3>${renderV39SettingsButton()}<button type="button" data-v39-battle-log-close>閉じる</button></header>
      <p data-v39-battle-history-empty>戦闘ログはまだありません。</p>
      <ol data-v39-battle-history aria-label="戦闘履歴" tabindex="0"></ol>
    </section>
    <dialog data-v39-battle-settings>
      <div class="v39-gacha-battle-settings" data-settings-context hidden>
        <label>マス目表示<select data-v39-battle-grid><option value="off">OFF</option><option value="on">ON</option></select></label>
        <label>地形<select data-v39-battle-field></select></label>
        ${terrain?.controls??""}
        <label>時間帯<select data-v39-battle-period></select></label>
        <label>天候<select data-v39-battle-weather></select></label>
        ${allowShrineFields?skyControls:""}
        <label>通常反撃<select data-v39-battle-counter><option value="off">OFF</option><option value="on">ON</option></select></label>
        ${allowGroundEditing?'<label>接地位置の調整 <input type="checkbox" role="switch" data-v39-ground-toggle></label>':""}
      </div>
    </dialog>`;

  const stage=panel.querySelector(".v39-gacha-battle-stage");
  const messageBar=stage.querySelector(".v39-gacha-battle-message-bar");
  let fieldBottom=0;
  let floorLayout=gachaGroundLayout(0,0);
  let sceneryReference=null;
  const fitCamera=subjects=>fitGachaFighters(subjects,stage.clientWidth,fieldBottom,floorLayout.footY);
  const world=stage.querySelector(".v39-gacha-battle-world");
  const selectionFrame=world.querySelector(".v39-gacha-selection-frame");
  const lift=(tile,width=1,level=0)=>terrain?.height(tile,width,level)??0;
  const destinationSprite=world.querySelector(".v39-gacha-move-preview");
  const illusionSprites=new Map();
  const pendingReveals=new Map();
  const defenseLayer=world.querySelector(".v39-gacha-defenses:not([data-placement-layer])");
  const placementLayer=world.querySelector("[data-placement-layer]");
  const defenseInfoBar=stage.querySelector(".v39-gacha-defense-info");
  let inspectedDefense=null;
  const defenseNodes=new Map();
  const restoredDefenses=new Set(checkpoint?.match?.map?.defenseStructures?.map(item=>item.id));
  for(const zone of checkpoint?.match?.map?.damageZones??[])restoredDefenses.add(zone.id);
  for(const zone of checkpoint?.match?.map?.hallucinationZones??[])restoredDefenses.add(zone.id);
  let wallVisuals=checkpoint?.wallVisuals??[];
  for(const wall of wallVisuals)restoredDefenses.add(wall.id);
  const sprites=[...stage.querySelectorAll("[data-v39-battle-sprite]")];
  if(own===1){
    stage.classList.add("v39-duel-mirrored");
    sprites[0].setAttribute("aria-label","敵を選択");
    sprites[1].setAttribute("aria-label","味方を選択");
  }
  const images=sprites.map(sprite=>sprite.firstElementChild);
  const displayedUnitIds=[];
  const positions=panel.querySelector("[data-v39-battle-positions]");
  const motions=new Map();
  const motionPreference=window.matchMedia("(prefers-reduced-motion: reduce)");
  let movingPath=null;
  let cameraFrame=0;
  let finishCamera=null;
  let actionCamera=null;
  const attackTravel=new Map();
  let cameraView=null;
  let cameraTarget=null;
  let cameraFighters=[];
  let artworkFrame=0;
  const frameBounds=createGachaFrameCache(()=>{
    if(closed||artworkFrame)return;
    artworkFrame=requestAnimationFrame(()=>{
      artworkFrame=0;
      if(!closed&&stage.isConnected)updateStage();
    });
  });
  let environmentLayers=[];
  const hud=[...panel.querySelectorAll("[data-v39-gacha-hud-side]")].map(card=>({
    icon:card.querySelector(".v39-gacha-battle-hud-icon"),
    name:card.querySelector("[data-v39-gacha-hud-name]"),
    hp:card.querySelector("[data-v39-gacha-hud-hp]"),
    ap:card.querySelector("[data-v39-gacha-hud-ap]"),
    apMarkup:""
  }));
  let apHudSustain=sides.map(()=>new Map());
  const list=panel.querySelector("[data-v39-battle-list]");
  const detail=panel.querySelector("[data-v39-battle-detail]");
  const log=panel.querySelector("[data-v39-battle-log]");
  const result=panel.querySelector("[data-v39-battle-result]");
  const historyDialog=panel.querySelector(".v39-gacha-battle-history");
  const openHistory=panel.querySelector("[data-v39-battle-log-open]");
  const closeHistory=panel.querySelector("[data-v39-battle-log-close]");
  const battleControls=[...panel.children].filter(element=>element!==historyDialog);
  function setHistoryOpen(open){
    historyDialog.hidden=!open;
    openHistory.setAttribute("aria-expanded",String(open));
    for(const element of battleControls)element.inert=open;
    (open?closeHistory:openHistory).focus();
  }
  openHistory.addEventListener("click",()=>setHistoryOpen(true));
  closeHistory.addEventListener("click",()=>setHistoryOpen(false));
  const history=panel.querySelector("[data-v39-battle-history]");
  historyDialog.addEventListener("keydown",event=>{
    if(event.key==="Escape"){
      event.preventDefault();
      event.stopPropagation();
      setHistoryOpen(false);
    }else if(event.key==="Tab"){
      const last=[...history.querySelectorAll('summary')].at(-1)??history;
      if(event.shiftKey&&document.activeElement===closeHistory){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();closeHistory.focus();}
    }
  });
  const historyEmpty=panel.querySelector("[data-v39-battle-history-empty]");
  const endTurn=panel.querySelector("[data-v39-battle-end]");
  const actorButton=panel.querySelector("[data-ap-actor]");
  const orderList=panel.querySelector("[data-ap-queue]");
  const nextBattle=panel.querySelector("[data-v39-battle-next]");
  const back=panel.querySelector("[data-v39-gacha-back]");
  const usesDirectSelection=row=>requiresV39Grapple(row)||!!v39GrappleAttackTarget(match.active(selected),row,match.state,match.map)||isV39DamagePlacement(row)||isV39ExplicitSelfTarget(row)||isV39SlimeFusion(row)||isV39CorpseTargetSkill(row)||isV39MountedSummonSkill(row)||!!resolveV39RetreatPercent(row)||isV39PlacedDefense(resolveV39DefenseKind(row));
  const usesCharge=row=>!!row&&!testActions?.has(row.__preparationSource??row)&&!usesDirectSelection(row)&&!!resolveV39ChargeSpec(row);
  const areaSelected=()=>!!attackRow&&!usesCharge(attackRow)&&match.usesArea(selected,attackRow);
  const canControl=side=>match.isApActor(side)&&!match.frenzied(side)&&(duel?side===own&&myTurn():!enemyAi||side===0);
  const attackActions=()=>canControl(selected)
    ? match.actions(selected).filter(row=>match.canAim(selected,row))
    : [];
  const fieldSelect=panel.querySelector("[data-v39-battle-field]");
  const periodSelect=panel.querySelector("[data-v39-battle-period]");
  const weatherSelect=panel.querySelector("[data-v39-battle-weather]");
  const counterSelect=panel.querySelector("[data-v39-battle-counter]");
  const settings=panel.querySelector("[data-v39-battle-settings]");
  const sky=createV39GachaSky(stage,settings,motionPreference);
  const openSettings=panel.querySelector("[data-v39-battle-settings-open]");
  if(duel){
    fieldSelect.disabled=true;
    counterSelect.disabled=true;
  }
  const battleSettingsLocked=()=>closed||!panel.isConnected||opponentActing||isPresenting();
  bindV39Settings(openSettings,{contextDialog:settings,contextLabel:"戦場",locked:battleSettingsLocked});
  const report=message=>{
    if(log.textContent===message)return;
    log.textContent=message;
    log.parentElement.scrollTop=0;
  };
  report(checkpoint?.message||"");
  function addHistory(entry){
    const item=document.createElement("li");
    if(Array.isArray(entry?.lines)){
      const details=document.createElement("details"),summary=document.createElement("summary");
      const heading=document.createElement("span"),result=document.createElement("strong");
      heading.textContent=entry.message;
      result.textContent=entry.short+(entry.passiveCount?'  P+'+entry.passiveCount:'');
      summary.append(heading,result);
      details.append(summary);
      for(const line of entry.lines){
        const text=document.createElement("div");
        text.textContent=line;
        details.append(text);
      }
      item.append(details);
    }else item.textContent=typeof entry==="string"?entry:entry?.message??"";
    if(entry?.skills){
      const names=document.createElement("span");
      names.className="v39-battle-history-acquired-skills";
      names.textContent=entry.skills;
      item.append("　",names);
    }
    historyEmpty.hidden=true;
    history.prepend(item);
    if(history.childElementCount>100)history.lastElementChild.remove();
  }
  function recordHistory(entry){
    historyEntries.unshift(entry);
    if(historyEntries.length>100)historyEntries.pop();
    addHistory(entry);
  }
  for(const entry of [...historyEntries].reverse())addHistory(entry);
  const visualHp=createV39CombatVisualHp(()=>{if(panel.isConnected)render();});
  const isPresenting=()=>effects.busy||motions.size>0;
  const isBusy=()=>groundEditing||opponentActing||isPresenting();
  let victoryShown=false;
  function openVictoryWhenReady(){
    if(closed||victoryShown||!onVictory||!panel.isConnected||isBusy()||!finished()||!survivors().some(living))return;
    victoryShown=true;
    onVictory(battleSnapshot());
  }
  const syncControls=()=>{
    const busy=isBusy();
    stage.classList.toggle("v39-gacha-effect-playing",busy);
    endTurn.disabled=busy||finished()||!myTurn()||(enemyAi||duel)&&!living(match.active(own));
    nextBattle.disabled=busy;
    back.disabled=busy;
    refreshV39Settings(openSettings);
    if(settings.open&&battleSettingsLocked()&&!settings.querySelector("[data-settings-context]").hidden)settings.close();
    if(onVictory&&!victoryShown&&!busy&&finished())queueMicrotask(openVictoryWhenReady);
    if(apOrder){
      actorButton.disabled=busy||finished()||!actorButton.firstElementChild;
      for(const button of orderList.children)button.disabled=busy||finished();
      if(!busy&&panel.isConnected&&!finished()){
        const actor=match.apActor;
        const {side,id}=actor;
        const present=match.deployed(side).some(unit=>unit.id===id&&living(unit));
        if(!present||match.needsFrenzyTurn(side)||enemyAi&&side===1){
          queueMicrotask(()=>{if(actor===match.apActor)void advanceBattleTurn({opening:present});});
        }
      }
      return;
    }
    if(enemyAi&&panel.isConnected&&!busy&&!finished()&&!living(match.active(1))){
      queueMicrotask(replaceOpponent);
    }
    if(!duel&&!openingPending&&panel.isConnected&&!busy&&!finished()){
      const side=(enemyAi?[0]:[0,1]).find(match.needsFrenzyTurn);
      if(side!==undefined)queueMicrotask(()=>void runFrenzy(side));
    }
  };
  const motionOffset=(delta,y=0)=>`calc(var(--v39-gacha-tile-width) * ${delta}) calc(var(--v39-gacha-tile-height) * ${y})`;
  function playMotion(side,offsets,duration,easing,charge,altitude){
    if(motionPreference.matches||!sprites[side]?.animate)return;
    motions.get(side)?.cancel();
    stopV39DomUnitMotion(sprites[side]);
    const end=cameraFighters[side];
    const arrival=end?.level??0;
    const travelLevel=arrival-Math.min(0,altitude);
    const dy=(delta,level)=>end&&terrain?.maximum
      ?end.hover-level-lift(end.tile+delta,end.width,level)
      :arrival-level;
    const frames=[];
    const groundSteps=terrain?.maximum&&travelLevel===0&&offsets.length>1;
    for(const [i,delta] of offsets.entries()){
      const y=dy(delta,travelLevel);
      if(groundSteps&&i){
        const previous=offsets[i-1],from=dy(previous,travelLevel);
        if(from!==y){
          // A small lift at the edge keeps feet clear during the diagonal step.
          frames.push({offset:(i-.5)/(offsets.length-1),translate:motionOffset((previous+delta)/2,(from+y)/2-.12)});
        }
      }
      frames.push({translate:motionOffset(delta,y),...(groundSteps?{offset:i/(offsets.length-1)}:{})});
    }
    for(let i=1;i<=Math.abs(altitude);i++){
      if(altitude>0)frames.unshift({translate:motionOffset(offsets[0],dy(offsets[0],arrival-i))});
      else frames.push({translate:motionOffset(0,dy(0,travelLevel-i))});
    }
    const rush=charge&&buildV39ChargeTravelFrames(offsets,charge,1);
    if(rush&&terrain?.maximum)for(const frame of rush)frame.y+=dy(frame.x,travelLevel);
    const animation=charge
      ? playV39DomUnitMotion(sprites[side],rush,charge.windup+charge.rush,{motion:charge,tileSizeCssVar:"--v39-gacha-tile-width"})
      : sprites[side].animate(frames,{duration,easing});
    if(!animation)return null;
    motions.set(side,animation);
    syncControls();
    animation.finished.catch(()=>{}).finally(()=>{
      if(motions.get(side)!==animation)return;
      motions.delete(side);
      if(movingPath?.side===side)movingPath=null;
      if(panel.isConnected){syncControls();updateStage();}
    });
    return animation;
  }
  const effects=createV39GachaEffects(stage.querySelector(".v39-gacha-battle-effects"),syncControls,{
    mirrored:own===1,visualHp,onCombatMessage:report,terrain,
    resolveFighter:(id,column)=>cameraFighters.find(fighter=>id!=null
      ?fighter.unit.id===id:fighter.occupiedTiles.includes(column)),
    resolveTargetColumn(targetId){
      const unit=cameraFighters.find(fighter=>fighter.unit.id===targetId)?.unit;
      if(!unit)return;
      const {tile,width}=fighterFootprint(unit);
      return tile+width/2;
    },
    beforeAttack:focusAction,
    onAttackRelease:widenAction,
    afterAttack:restoreCamera,
    playUnitMotion(id,motion,vector){
      const sprite=sprites[displayedUnitIds.indexOf(id)];
      if(!sprite?.isConnected)return null;
      const tileSize=Number.parseFloat(stage.style.getPropertyValue("--v39-gacha-tile-width"))||0;
      const frames=buildV39UnitMotionFrames(motion,vector,tileSize);
      // 接触演出だけを制限。突撃の実移動は別のplayMotionで再生する。
      if(motion.contactLimit){
        for(const frame of frames){
          for(const axis of ['x','y']){
            const limit=motion.contactLimit[axis]*tileSize;
            if(limit===0)frame[axis]=0;
            else if(frame[axis]*Math.sign(limit)>Math.abs(limit))frame[axis]=limit;
          }
        }
      }
      return playV39DomUnitMotion(sprite,frames,motion.duration,{motion});
    },
    react(entry,{dodged,damage}){
      if(dodged||!damage)return;
      const index=displayedUnitIds.indexOf(entry.targetId);
      sprites[index]?.animate?.([{opacity:1},{opacity:.25},{opacity:1}],{duration:180});
    }
  });
  const presentation={
    gameSettings:window.getV39GameSettings?.(),
    multiBattle,apOrder,
    testMagic:testActions,
    exploration,
    playEffect(request,context){
      const row=request.skillRow;
      const placed=isV39DamagePlacement(row)||isV39PlacedDefense(resolveV39DefenseKind(row));
      if(!placementClip(row?.名前,placed||hasV39SkillEffect(row,"設置")))return effects.play(request,context);
      // Use only the tiles actually reached, not the unobstructed aiming preview.
      if(!request.fitArea&&!placed&&request.areaTiles?.length){
        const xs=request.areaTiles.map(tile=>tile.x);
        const tile=Math.min(...xs),width=Math.max(...xs)-tile+1;
        const id=`visual-${row.名前}-${tile}-${width}`;
        wallVisuals=wallVisuals.filter(wall=>wall.id!==id);
        defenseNodes.get(id)?.remove();
        defenseNodes.delete(id);
        wallVisuals.push({id,name:row.名前,tile,width,expiresAtTurn:match.turn()+parseV39TurnCount(row.効果時間,1)});
      }
      return effects.play({...request,groundWall:true},context);
    },
    onMovement(side,path,destination,{charge,retreat,unitId,altitude=0}={}){
      if(path.length<2&&!altitude)return;
      const index=multiBattle?displayedUnitIds.indexOf(unitId??match.active(side).id):side;
      if(index<0)return;
      if((charge||retreat)&&!motionPreference.matches&&sprites[index]?.animate){
        const id=unitId??displayedUnitIds[index];
        const travel={id,offsets:path.map(tile=>tile-destination),charge:charge?getV39UnitMotion("charge"):null};
        attackTravel.set(id,travel);
        // Duel frames can send movement before the matching effect in the same batch.
        queueMicrotask(async()=>{
          await effects.waitForIdle();
          if(!closed&&attackTravel.get(id)===travel)await runAttackTravel(travel);
        });
        return;
      }
      // Anchor the sprite and its ghosts at the committed destination before animating.
      movingPath={side:index,tiles:[Math.min(...path),Math.max(...path)],altitude};
      if(charge||terrain?.maximum)updateStage();
      const animation=playMotion(index,path.map(tile=>tile-destination),(path.length-1+Math.abs(altitude))*150,"linear",charge?getV39UnitMotion("charge"):null,altitude);
      if(!animation)movingPath=null;
    },
    onCombatLog(entry,turn){
      if(entry.illusionReveal)pendingReveals.set(entry.illusionReveal.id,new Set([entry.attackerId]));
      for(const hit of entry.entries??[]){
        if(!hit.illusionCheck)continue;
        if(!pendingReveals.has(hit.illusionId))pendingReveals.set(hit.illusionId,new Set());
        const waiting=pendingReveals.get(hit.illusionId);
        if(hit.illusionCheck.fooled)waiting.delete(hit.targetId);
        else waiting.add(hit.targetId);
      }
      const actor=match.state.players.flatMap(p=>p.factionState.units).find(u=>u.id===entry.attackerId);
      const row=gachaBattleLog(entry,turn,actor?.name);
      effects.presentLog({...entry,summary:row.short},{state:match.state,mapData:match.map});
      recordHistory(row);
      for(const levelUp of entry.experience?.levelUps??[]){
        if(!levelUp.newSkillNames?.length)continue;
        recordHistory({message:`T${turn} ${levelUp.unitName}がスキルを獲得`,skills:levelUp.newSkillNames.join("、")});
      }
    }
  };
  const loadMatch=savedMatch=>createV39GachaMatch(roster,selectedId,enemy,report,{...presentation,savedMatch});
  let match=loadMatch(checkpoint?.match);
  const living=unit=>Number(unit?.hp??unit?.currentHp)>0&&unit.state!=='死亡';
  counterSelect.value=match.state.gameSettings?.normalCounterattacksEnabled===true?"on":"off";
  counterSelect.addEventListener("change",()=>{
    const enabled=counterSelect.value==="on";
    if(window.setV39NormalCounterattacksEnabled?.(enabled)===false){
      counterSelect.value=match.state.gameSettings?.normalCounterattacksEnabled===true?"on":"off";
      return;
    }
    match.setNormalCounterattacks(enabled);
    saveCheckpoint();
  });
  const finished=()=>[0,1].some(side=>!match.faction(side).units.some(living));
  const survivors=()=>settleV39BattleSplits(match.faction(0).units,roster);
  function setOptions(select,entries,value){
    for(const [key,label] of entries)select.add(new Option(label,key));
    select.value=value;
  }
  const savedField=checkpoint?.field;
  const fieldNames=[...field.names,...(allowShrineFields?field.shrineNames:field.shrineNames.filter(name=>name===initialField))];
  setOptions(fieldSelect,fieldNames.map(name=>[name,field.visuals?.[name]?.label??name]),
    [savedField,initialField,field.name,fieldNames[0]].find(name=>fieldNames.includes(name)));
  const periods=["昼","夕方","夜"];
  setOptions(periodSelect,periods.map(name=>[name,name]),periods.includes(checkpoint?.period)?checkpoint.period:field.period??"昼");
  const weatherOptions=[["auto","地形に合わせる"],["none","なし"],...battleWeatherNames.map(name=>[name,name])];
  setOptions(weatherSelect,weatherOptions,weatherOptions.some(([id])=>id===checkpoint?.weather)?checkpoint.weather:"auto");
  const groundEditor=allowGroundEditing?createV39GachaGroundEditor(panel,field,fieldSelect,()=>{
    if(!closed&&cameraView)drawCamera(cameraView);
  },active=>{
    groundEditing=active;
    panel.classList.toggle("v39-gacha-ground-adjusting",active);
    if(active)clearAction();
    render();
    if(!active&&!settings.open)openSettings.focus({preventScroll:true});
  }):null;
  function stopEnvironmentAnimations(){
    for(const {animation,element} of environmentLayers){animation.cancel();element.remove();}
    environmentLayers=[];
  }
  let displayedWeather,skyLayers;
  function showWeather(){
    displayedWeather=gachaWeatherAt(match.map);
    sky.show(skyLayers,periodSelect.value,displayedWeather);
  }
  function updateLayers(resetTerrain) {
    stopEnvironmentAnimations();
    const name=fieldSelect.value;
    const selection=field.visuals?.[name];
    // 時間帯・天候の描画更新や中断再開で、変換済みの地形を上書きしない。
    if(resetTerrain)match.setField(selection?.combatField??name);
    match.map.basePeriod=periodSelect.value;
    // 未抽選の旧セーブでは地形設定を使う。洞窟で抽選した「なし」は null のまま扱う。
    const baseWeather=name===initialField&&initialWeather!==undefined?initialWeather:selection?.weather??null;
    match.map.gachaBaseWeather=weatherSelect.value==="auto"?baseWeather:weatherSelect.value==="none"?null:weatherSelect.value;
    const visualConfig={...field,period:periodSelect.value};
    const artwork=resolveV39GachaFieldArtwork(visualConfig,name,import.meta.env.BASE_URL);
    const outdoor=artwork.skyLayers?.outdoor;
    stage.classList.toggle("v39-gacha-day-sky",outdoor||(visualConfig.period==="昼"&&field.names.includes(name)));
    stage.classList.toggle("v39-gacha-cave",name==="洞窟");
    if(field.shrineNames.includes(name))stage.dataset.shrine=name;
    else delete stage.dataset.shrine;
    skyLayers=artwork.skyLayers;
    showWeather();
    for(const element of stage.querySelectorAll("[data-layer]:not(.v39-test-step > *)")){
      const layer=element.dataset.layer;
      // 天候は専用レイヤーが描画する。山頂の旧背景には太陽が含まれる。
      if(layer==="weather")continue;
      if(layer==="background"&&artwork.skyLayers?.sun){
        element.style.backgroundImage="";
        element.classList.remove("v39-gacha-artwork-layer");
        continue;
      }
      const scenery=layer==="background"?artwork.skyLayers?.scenery:null;
      const url=scenery??artwork[layer]??legacyLayerImage(name,layer);
      const fixedSky=layer==="background"&&artwork.skyLayers&&!outdoor&&!scenery;
      element.classList.toggle("v39-gacha-artwork-layer",Boolean(artwork[layer])&&!fixedSky);
      const groundPanels=layer==="ground"&&artwork.groundPanels;
      element.classList.toggle("v39-gacha-ground-panels",Boolean(groundPanels));
      if(layer==="ground")element.replaceChildren();
      if(layer==="ground"&&stage.dataset.shrine){
        // 戦場中心の正像を基準に両側へ反転してつなぐ。ズーム中に画像を並べ直さない。
        element.style.backgroundImage="";
        element.style.backgroundPositionX="";
        const sideCount=Math.ceil((match.map.w*1.5+1)/groundPanelTiles);
        for(let i=-sideCount;i<=sideCount;i++){
          const panel=document.createElement("span");
          panel.className="v39-shrine-ground-panel";
          panel.style.backgroundImage=`url("${url}")`;
          if(i%2)panel.style.transform="scaleX(-1)";
          element.append(panel);
        }
      }else if(groundPanels){
        // A zoom anchored near an edge can expose one viewport beyond the map.
        const extra=Math.ceil((match.map.w+1)/groundPanelTiles);
        const panels=Array.from({length:extra*3+2},(_,i)=>i-extra);
        const first=(round||1)+extra*groundPanels.length;
        element.style.backgroundImage=panels.map(i=>
          `url("${groundPanels[(i+first)%groundPanels.length]}")`).join(",");
        element.style.backgroundPositionX=panels.map(i=>
          `calc(var(--v39-ground-panel-width) * ${i-.6} - var(--v39-gacha-ground-left))`).join(",");
      }else{
        element.style.backgroundImage=url?`url("${url}")`:"";
        element.style.backgroundPositionX="";
      }
      if(motionPreference.matches||!element.animate)continue;
      const spec=resolveV39GachaLayerAnimation(visualConfig,name,layer,fieldAnimations,import.meta.env.BASE_URL);
      if(!spec)continue;
      const animated=document.createElement("span");
      animated.className="v39-gacha-environment-sheet";
      animated.style.backgroundImage=`url("${spec.url}")`;
      animated.style.backgroundSize=`${spec.columns*100}% ${spec.rows*100}%`;
      element.append(animated);
      const animation=animated.animate(spec.keyframes,{duration:spec.duration,iterations:spec.loop?Infinity:1,fill:"forwards"});
      environmentLayers.push({animation,element:animated,width:spec.width,height:spec.height});
    }
    terrain?.paint();
  }
  let battleBgmScene;
  let releaseBattleBgm;
  function syncBattleBgm(){
    if(!panel.isConnected||closed)return;
    const scene=fixedBgmScene??gachaBgmScene(field.shrineNames.includes(fieldSelect.value)?"神域":fieldSelect.value);
    if(scene===battleBgmScene)return;
    const releasePrevious=releaseBattleBgm;
    releaseBattleBgm=getGameAudioController().overrideBgmScene(scene);
    battleBgmScene=scene;
    releasePrevious?.();
  }
  for(const select of [fieldSelect,periodSelect,weatherSelect])select.addEventListener("change",()=>{
    if(select===fieldSelect)syncBattleBgm();
    if(select===fieldSelect)groundEditor?.sync();
    clearAction();
    updateLayers(select===fieldSelect);
    render();
    saveCheckpoint();
  });
  updateLayers(savedField!==fieldSelect.value||checkpoint?.match?.map?.grid?.[0]?.length!==match.map.w);
  const firstSide=match.prepareStart();
  actorButton?.addEventListener("click",()=>{
    if(!isBusy()&&!finished())selectFighter(match.apActor.side,match.apActor.id);
  });
  orderList?.addEventListener("click",event=>{
    const button=event.target.closest("button[data-unit-id]");
    if(!button||isBusy()||finished())return;
    selectFighter(Number(button.dataset.side),button.dataset.unitId,"status");
  });
  function renderApOrder(){
    const queue=finished()?[]:match.apQueue(true);
    const current=queue.find(row=>match.isApActor(row.side,row.id));
    function paint(button,row){
      const actor=button===actorButton;
      const unit=match.faction(row.side).units.find(member=>member.id===row.id);
      if(!button.firstElementChild){
        button.innerHTML='<span class="v39-gacha-battle-hud-icon" aria-hidden="true"></span>'
          +(actor?'':'<small aria-hidden="true"></small>');
      }
      button.dataset.side=row.side;
      button.dataset.unitId=row.id;
      const name=(row.side?"敵":"味方")+(multiBattle?row.index+1:"")+" "+row.name;
      const label=actor?"行動中 "+name+"の操作に戻る":name+" あと"+row.wait+"APで行動・詳細を表示";
      button.title=label;
      button.setAttribute("aria-label",label);
      renderBattlePortrait(button.firstElementChild,unit);
      if(!actor)button.lastElementChild.textContent=row.wait;
    }
    if(current)paint(actorButton,current);
    else{
      actorButton.textContent=finished()?"戦闘終了":"交代中";
      actorButton.removeAttribute("aria-label");
      actorButton.removeAttribute("title");
    }
    // Reuse the slots so updates preserve focus and horizontal scroll position.
    while(orderList.childElementCount>queue.length)orderList.lastElementChild.remove();
    queue.forEach((row,index)=>{
      const button=orderList.children[index]??orderList.appendChild(document.createElement("button"));
      button.type="button";
      paint(button,row);
    });
  }
  // Use the deployed map for the controls, overview and camera, including resumed battles.
  const tileCount=match.map.w;
  stage.setAttribute("aria-label",`横一列${tileCount}マスのフィールド`);
  positions.innerHTML='<span aria-hidden="true"></span>'.repeat(tileCount);
  const positionCells=[...positions.children];
  const grid=stage.querySelector(".v39-gacha-battle-grid");
  const gridSelect=settings.querySelector("[data-v39-battle-grid]");
  gridSelect.value=showGrid?"on":"off";
  const syncGrid=()=>stage.classList.toggle("v39-gacha-show-grid",gridSelect.value==="on");
  gridSelect.addEventListener("change",syncGrid);
  syncGrid();
  grid.innerHTML=Array.from({length:tileCount},(_,i)=>
    `<button type="button" data-v39-battle-tile="${i}" aria-label="${own===1?tileCount-i:i+1}マス目"></button>`).join("");
  const tiles=[...grid.children];
  const levelTiles=[tiles];
  for(let level=1;level<V39_GACHA_LAYERS;level++){
    levelTiles.push(levelTiles[level-1].map(button=>{
      const cell=button.cloneNode(false);
      cell.dataset.level=String(level);
      cell.hidden=true;
      button.before(cell);
      return cell;
    }));
  }
  grid.style.setProperty("--v39-gacha-layers",String(V39_GACHA_LAYERS));
  terrain?.attach(settings,world,tileCount,()=>updateStage());
  function selectedOnField(fighters){
    if(selectedReserveId)return null;
    const id=match.active(selected)?.id;
    return fighters.find(f=>f.side===selected&&f.unit.id===id);
  }
  const manualCamera=bindV39GachaCameraControls(stage,{
    selectedCenter:()=>{
      const fighter=selectedOnField(cameraFighters);
      return fighter?fighter.tile+fighter.width/2:null;
    },
    tileCount,mirrored:own===1,currentView:()=>cameraView,showView:showCamera,locked:()=>!!actionCamera
  });
  openingPending??=enemyAi&&firstSide===1;

  function battleSnapshot(){
    return {match:match.snapshot(),openingPending,wallVisuals:[...wallVisuals],field:fieldSelect.value,period:periodSelect.value,
      weather:weatherSelect.value,history:[...historyEntries],message:log.textContent};
  }
  function saveCheckpoint(){
    if(!closed&&!opponentActing)onCheckpoint?.(battleSnapshot());
  }

  function visibleTeam(side){
    // Hold the original target in its slot until damage presentation releases its HP.
    if(multiBattle){
      const previous=cameraFighters.filter(fighter=>fighter.side===side)
        .map(fighter=>match.faction(side).units.find(unit=>unit.id===fighter.unit.id)).filter(Boolean);
      if(previous.some(unit=>!living(unit)&&living(visualHp.visualUnit(unit))))return previous;
    }
    return match.deployed(side);
  }
  function updatePositionGauge(teams){
    const [allyTiles,enemyTiles]=sides.map(side=>teams[side].flatMap(unit=>{
      return living(visualHp.visualUnit(unit))?match.footprint(unit).map(tile=>own===1?tiles.length-1-tile.x:tile.x):[];
    }));
    getV39GachaPositionCells(allyTiles,enemyTiles,tiles.length).forEach(({side,occupied},index)=>{
      const cell=positionCells[index];
      if(cell.dataset.side!==side)cell.dataset.side=side;
      cell.classList.toggle("occupied",occupied);
    });
    const describe=tiles=>tiles.length?tiles.map(tile=>tile+1).join("、")+"マス目":"戦闘不能";
    const label="味方 "+describe(allyTiles)+" / 敵 "+describe(enemyTiles);
    if(positions.getAttribute("aria-label")!==label)positions.setAttribute("aria-label",label);
  }

  function drawCamera(view){
    cameraView=view;
    const {tileWidth,tileHeight,offset}=view;
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!width||!height||!tileWidth||!tileHeight||!sceneryReference?.tileHeight)return;
    const artHeight=resolveV39GachaGroundHeight(liveField,fieldSelect.value,tileHeight,groundEditor?.surfaceY());
    const {footY,back,front}=floorLayout;
    const scenery=gachaSceneryLayout(view,sceneryReference,footY,stage.dataset.shrine);
    // Only the foot line is screen-fixed. The artwork behind it is measured in cells.
    const groundHeight=artHeight-scenery.back;
    const verticalOffset=footY+groundHeight-height;
    stage.style.setProperty("--v39-gacha-ground-depth",`${front+back}px`);
    stage.style.setProperty("--v39-gacha-ground-front",`${front}px`);
    const footInset=0;
    effects.setView({tileWidth,tileHeight,groundHeight,offset,verticalOffset,width,height,footInset});
    stage.style.setProperty("--v39-gacha-tile-width",`${tileWidth}px`);
    stage.style.setProperty("--v39-gacha-tile-height",`${tileHeight}px`);
    stage.style.setProperty("--v39-gacha-ground-height",`${groundHeight}px`);
    stage.style.setProperty("--v39-gacha-foot-inset",`${footInset}px`);
    const worldWidth=tileWidth*tiles.length;
    stage.style.setProperty("--v39-scene-transform",`translate(${scenery.x}px,${scenery.y}px) scale(${scenery.scale})`);
    stage.style.setProperty("--v39-scene-horizon",footY-scenery.back/scenery.scale+"px");
    world.style.setProperty("--v39-middle-scale",String(scenery.scale));
    world.style.setProperty("--v39-scene-shift",offset+worldWidth/2-width/2+"px");
    world.style.setProperty("--v39-scene-left",-offset+"px");
    world.style.setProperty("--v39-scene-width",width+"px");
    world.style.setProperty("--v39-middle-x",offset+"px");
    const foreground=(height-footY)*Math.max(1,scenery.scale);
    world.style.setProperty("--v39-ground-extension",String(Math.max(0,foreground-groundHeight)+(terrain?.maximum??0)*tileHeight));
    world.style.setProperty("--v39-ground-panel-width",tileHeight*groundPanelTiles+"px");
    stage.style.setProperty("--v39-gacha-ground-guide-y",scenery.surfaceY+"px");
    world.style.setProperty("--v39-gacha-ground-left",`${Math.min(0,-offset)}px`);
    world.style.setProperty("--v39-gacha-ground-right",`${Math.min(0,worldWidth+offset-width)}px`);
    world.style.width=`${worldWidth}px`;
    world.style.transform=`translate(${offset}px,${verticalOffset}px)`;
    for(const [index,fighter] of cameraFighters.entries())positionBattleUnit(sprites[index],fighter);
  }

  function positionBattleUnit(sprite,{tile,width,imageWidth=width,bodyHeight,imageHeight=bodyHeight,hover=0}){
    // Sprites and the cell frame share the same center and ground anchor.
    sprite.style.left=`calc(var(--v39-gacha-tile-width) * ${tile+width/2})`;
    sprite.style.width=`calc(var(--v39-gacha-tile-width) * ${imageWidth})`;
    sprite.style.height=`calc(var(--v39-gacha-tile-height) * ${imageHeight})`;
    sprite.style.setProperty("--v39-gacha-hover",`calc(var(--v39-gacha-tile-height) * ${hover})`);
  }

  function stopCamera(){
    cancelAnimationFrame(cameraFrame);
    cameraFrame=0;
    finishCamera?.();
    finishCamera=null;
  }
  function showCamera(goal){
    stopCamera();
    cameraTarget=goal;
    drawCamera(goal);
  }
  function moveCamera(goal,fighters){
    cameraFighters=fighters;
    // HP, artwork and movement events can refresh the sprites during a cut-in.
    if(actionCamera){
      drawCamera(cameraView);
      return;
    }
    const manual=manualCamera(goal,!!moveMode);
    if(manual||!cameraView||motionPreference.matches)return showCamera(manual??goal);
    tweenCamera(goal);
  }
  async function tweenCamera(goal,duration=260){
    const keys=["tileWidth","tileHeight","offset"];
    if(!actionCamera&&cameraTarget&&keys.every(key=>Math.abs(goal[key]-cameraTarget[key])<.01)){
      drawCamera(cameraView);
      return;
    }
    if(motionPreference.matches||keys.every(key=>Math.abs(goal[key]-cameraView[key])<.01))return showCamera(goal);
    stopCamera();
    cameraTarget=goal;
    const from=cameraView,start=performance.now();
    return new Promise(resolve=>{
      finishCamera=resolve;
      drawCamera(from);
      const tick=now=>{
        const progress=Math.max(0,(now-start)/duration);
        if(progress>=1)return showCamera(goal);
        const eased=1-(1-progress)**3;
        try{
          drawCamera(Object.fromEntries(keys.map(key=>[key,from[key]+(goal[key]-from[key])*eased])));
          cameraFrame=requestAnimationFrame(tick);
        }catch(error){
          stopCamera();
          console.warn("[v39 gacha] camera transition interrupted",error);
        }
      };
      cameraFrame=requestAnimationFrame(tick);
    });
  }

  async function runAttackTravel(travel,arrival){
    const {id,offsets,charge}=travel;
    attackTravel.delete(id);
    if(closed)return;
    updateStage();
    const index=displayedUnitIds.indexOf(id);
    if(index<0)return;
    const animation=playMotion(index,offsets,(offsets.length-1)*150,"linear",charge,0);
    if(!animation)return;
    // The sprite is anchored at its destination. Follow its actual animation clock
    // so that windup, dropped frames and the end of the rush stay in sync.
    let followFrame=0;
    if(arrival){
      const from=cameraView;
      const follow=()=>{
        const time=animation.currentTime??0;
        const progress=charge?(time-charge.windup)/Math.max(1,charge.rush):time/((offsets.length-1)*150);
        const t=Math.min(1,Math.max(0,progress));
        drawCamera({...from,offset:from.offset+(arrival.offset-from.offset)*t});
        if(t<1)followFrame=requestAnimationFrame(follow);
      };
      followFrame=requestAnimationFrame(follow);
    }
    try{await animation.finished.catch(()=>{});}
    finally{
      cancelAnimationFrame(followFrame);
      if(arrival&&!closed)showCamera(arrival);
    }
  }

  async function focusAction(request,entries,stormLayout){
    const id=request.attacker?.id;
    const index=displayedUnitIds.indexOf(id);
    if(index>=0&&movingPath?.side===index)await motions.get(index)?.finished.catch(()=>{});
    // Retreat is reported in a microtask after damage has been resolved.
    await Promise.resolve();
    if(closed)return;
    const travel=attackTravel.get(id);
    if(!id||!cameraView||!stage.clientWidth||!stage.clientHeight||motionPreference.matches||!request.skillRow){
      if(travel)await runAttackTravel(travel);
      return;
    }
    actionCamera={original:cameraView};
    stopCamera();
    updateStage();
    const source=cameraFighters.find(f=>f.unit.id===id);
    if(!source)return;
    const delta=travel?.charge?travel.offsets[0]:0;
    const arrival={...source,tile:source.tile-delta,hover:source.level+lift(source.tile-delta,source.width,source.level)};
    const subjects=[arrival];
    const hits=[...entries,...(request.motionTargets??[])];
    const margin=resolveV39GachaDrawMargin(request);
    const area=request.effectAreaTiles?.length?request.effectAreaTiles:request.areaTiles??[];
    const columns=new Set([request.aimedTile?.x??request.tileX??request.x,
      ...area.map(tile=>tile.x),
      ...hits.map(hit=>hit.x)].filter(Number.isFinite));
    for(const target of cameraFighters){
      if(target!==source&&(hits.some(hit=>hit.targetId===target.unit.id)||target.occupiedTiles.some(x=>columns.has(x)))){
        subjects.push(margin&&!area.length?{...target,
          imageHeight:(target.imageHeight??target.imageSize)+margin,
          imageWidth:(target.imageWidth??target.imageSize)+2*margin}:target);
      }
    }
    for(const tile of columns)subjects.push({tile,width:1,imageWidth:1+2*margin,imageHeight:1,hover:lift(tile)});
    if(stormLayout){
      // The actual columns already set the width. Only reserve extra sky.
      subjects.push({tile:area[0].x,width:1,imageWidth:1,imageHeight:stormLayout.cameraHeight});
    }else{
      const topMargin=request.skillRow.範囲==="円"||request.skillRow.高度==="地上"?0:margin;
      for(const tile of area)if(tile.z!==undefined)subjects.push({tile:tile.x,width:1,imageWidth:1,imageHeight:tile.z+1+topMargin});
    }
    const impact=fitCamera(subjects);
    actionCamera.impact=impact;
    if(travel?.charge){
      await tweenCamera({...impact,offset:impact.offset-delta*impact.tileWidth});
      await runAttackTravel(travel,impact);
    }else{
      await tweenCamera(fitCamera([source]));
    }
  }

  function widenAction(flightMs){
    if(!actionCamera?.impact)return;
    return actionCamera.release??=tweenCamera(actionCamera.impact,Math.min(160,flightMs||160));
  }

  async function restoreCamera(request){
    const travel=attackTravel.get(request.attacker?.id);
    try{
      if(travel){
        const view=cameraView;
        await runAttackTravel(travel,actionCamera&&{...view,offset:view.offset+travel.offsets[0]*view.tileWidth});
      }
      if(!closed&&actionCamera)await tweenCamera(actionCamera.original);
    }finally{
      actionCamera=null;
    }
  }

  function fighterFootprint(unit,anchor=unit){
    const occupiedTiles=match.footprint(unit,anchor).map(tile=>tile.x);
    return {tile:Math.min(...occupiedTiles),width:occupiedTiles.length,occupiedTiles};
  }

  // An outer cell of a large body can point to a different landing anchor.
  function moveAnchor({route,key,group}){
    return route?.plan.formations.get(key)?.find(point=>point.id===group.leader.id)??group;
  }

  function movementFrame(mover){
    const {origin,levels,group,start,height}=moveMode;
    const {tile,width}=origin;
    let left=tile,right=tile+width,top=start+lift(tile,width,start);
    for(const [level,stops] of levels.entries()){
      for(const [cell,option] of stops){
        const x=tile+moveAnchor(option).x-group.x;
        left=Math.min(left,cell,x);
        right=Math.max(right,cell+1,x+width);
        top=Math.max(top,level+lift(x,width,level),level+lift(cell,1,level));
      }
    }
    const overflow=Math.max(0,(mover?.imageWidth??width)-width)/2;
    // fitGachaFighters already adds half a tile on either side.
    return {tile:left-overflow-.5,width:right-left+2*overflow+1,
      imageWidth:right-left,imageHeight:top+Math.max(height,mover?.imageHeight??0)+1};
  }

  function drawMoveGrid(){
    const {group,start,levels,origin,height}=moveMode;
    const path=movePreview?.path??[];
    const destination=movePreview?.anchor.x;
    const end=movePreview?.level;
    const travelLevel=Math.max(start,end??start);
    const direction=destination>group.x?"→":"←";
    for(const [level,stops] of levels.entries()){
      for(const [x,cell] of levelTiles[level].entries()){
        const option=stops.get(x);
        const current=level>=start&&level<start+height&&origin.occupiedTiles.includes(x);
        const goal=!!movePreview&&level>=end&&level<end+height&&movePreview.footprint.occupiedTiles.includes(x);
        const startMarker=current&&level===start&&x===group.x;
        const goalMarker=goal&&level===end&&x===destination;
        const rising=x===group.x&&level>start&&level<end;
        const descending=x===destination&&level>end&&level<=start;
        const travel=level===travelLevel&&path.includes(x);
        cell.hidden=false;
        cell.disabled=!option;
        cell.className=option?"v39-gacha-field-target":"";
        cell.classList.toggle("v39-gacha-move-current",current);
        cell.classList.toggle("v39-gacha-move-path",travel||rising||descending);
        cell.classList.toggle("v39-gacha-destination",goal);
        cell.dataset.marker=goalMarker?"◎":startMarker?"●":rising?"↑":descending?"↓":travel?direction:"";
        const label=current&&goal?"現在位置・目的地":current?"現在位置":goal?"目的地":option?"移動可能":"移動不可";
        const number=own===1?tileCount-x:x+1;
        cell.title=(level?"高度"+level:"地上")+"・"+number+"マス目・"+label+(option?" AP"+option.cost:"");
        cell.setAttribute("aria-label",cell.title);
      }
    }
  }

  // The match supplies legal columns. Project their vertical reach onto the movement grid.
  function attackCells(positions){
    const columns=new Map();
    if(!positions?.size)return columns;
    const actor=match.active(selected),map=match.map;
    const base=map.gachaAltitude(actor),height=map.gachaBodyHeight(actor);
    const reach=resolveAttackRange(attackRow,actor,map,match.state);
    const deadZone=hasV39SkillEffect(attackRow,"曲射")?resolveV39ArcDeadZone(attackRow,reach):-1;
    const self=isV39ExplicitSelfTarget(attackRow)||isV39MountedSummonSkill(attackRow)||isV39SlimeFusion(attackRow);
    const ground=isV39PlacedDefense(resolveV39DefenseKind(attackRow))||isV39DamagePlacement(attackRow)||isV39CorpseTargetSkill(attackRow);
    const area=areaSelected();
    const edge=area?resolveAttackRangeScale(attackRow,actor,reach,map,match.state):1;
    for(const [key,plan] of positions){
      const x=Number(key.split(",")[0]);
      const dx=Math.abs(x-(plan.origin?.x??actor.x));
      const levels=[],weak=new Set();
      for(let z=0;z<V39_GACHA_LAYERS;z++){
        const gap=gachaVerticalGap(base,height,z,1);
        const distance=Math.max(dx,gap);
        const inRange=gap<=reach&&distance>deadZone&&(!area||distance>0);
        if(distance===reach&&edge<1)weak.add(z);
        if(attackRow.範囲==="円"&&z!==0)continue;
        if(plan.targetLevels&&!plan.targetLevels.has(z))continue;
        if(attackRow.高度&&plan.enemy&&gachaVerticalGap(map.gachaAltitude(plan.enemy),map.gachaBodyHeight(plan.enemy),z,1)>0)continue;
        if(self?gap===0:ground?z===0:inRange)levels.push(z);
      }
      if(levels.length)columns.set(x,{levels,plan,weak});
    }
    return columns;
  }

  function updateApHud(preview) {
    sides.forEach((side,index)=>{
      const unit=match.active(side);
      const plan=side===selected&&canControl(side)?preview:null;
      const mount=plan&&plan.group.mountedRiderId===unit.id?plan.group.leader:null;
      const payer=mount??unit;
      const {ap}=getV39UnitCardVitals(payer,apHudSustain[index].get(String(payer.id)));
      const markup=renderV39CardVital('ap',mount?'騎獣AP':'AP',ap,[],{plannedCost:plan?.cost,plannedOwner:mount?.name});
      if(hud[index].apMarkup!==markup){
        hud[index].ap.innerHTML=markup;
        hud[index].apMarkup=markup;
      }
    });
  }

  function createDome(animate){
    const {sheetRows,stillFrame,coverageScale,alpha}=MAP_ENTITY_SIZE_RULES.defenseField;
    // A viewport half a frame high crops the shield at its equator.
    const dome=document.createElement("i");
    dome.className="v39-gacha-dome";
    dome.style.backgroundImage=`url("${defenseFieldImage}")`;
    dome.style.backgroundSize=`100% ${sheetRows*2*100}%`;
    dome.style.width=dome.style.height=`${coverageScale*100}%`;
    dome.style.opacity=String(alpha);
    const expanded=`${100*stillFrame*2/(sheetRows*2-1)}%`;
    dome.style.backgroundPositionY=expanded;
    if(animate&&!motionPreference.matches)dome.animate?.(
      [{backgroundPositionY:"0%"},{backgroundPositionY:expanded}],
      {duration:stillFrame*50,easing:`steps(${stillFrame},end)`}
    );
    return dome;
  }

  function inspectDefense(button){
    inspectedDefense?.setAttribute("aria-pressed","false");
    inspectedDefense=button;
    button?.setAttribute("aria-pressed","true");
    defenseInfoBar.hidden=!button;
    defenseInfoBar.textContent=button?.getAttribute("aria-label")??"";
  }
  panel.addEventListener("pointerdown",event=>{
    if(inspectedDefense&&!event.target.closest("[data-inspect-defense]"))inspectDefense(null);
  },true);

  function drawDefenses(defenses,fighters){
    const info=new Map();
    const ids=new Set(defenses.map(({structure})=>structure.id));
    for(const [id,node] of defenseNodes){
      if(ids.has(id))continue;
      node.remove();
      defenseNodes.delete(id);
    }
    for(const {structure,tile,width,visual} of defenses){
      const {id,kind,name,hp,maxHp,edge}=structure;
      const onEdge=kind==="柵"||!!edge;
      const center=tile+width/2;
      let node=defenseNodes.get(id);
      // The same caster can replace a wall with another material on the same turn.
      if(node&&node.dataset.name!==name){node.remove();node=null;}
      if(!node){
        node=document.createElement("span");
        node.dataset.name=name;
        node.dataset.kind=visual&&kind!=="幻覚"?"壁":kind;
        node.classList.toggle("v39-gacha-edge-defense",onEdge);
        const clip=placementClip(name,true);
        if(clip)appendPlacementClip(node,clip,restoredDefenses.has(id),motionPreference.matches);
        else if(kind==="結界")node.append(createDome(!restoredDefenses.has(id)));
        else if(kind==="幻覚"){
          // 地上から空中まで、実際に幻覚が残るマスだけを表示する。
          for(const [key,scale] of Object.entries(structure.cells)){
            const [x,z]=key.split(",").map(Number);
            const cell=document.createElement("span");
            cell.style.left=(x-tile)*100/width+"%";
            cell.style.width=100/width+"%";
            cell.style.bottom=`calc(var(--v39-gacha-tile-height) * ${z})`;
            cell.style.opacity=String(scale);
            node.append(cell);
          }
        }
        else if(visual)node.classList.add("v39-gacha-damage-zone");
        else{
          const frame=resolveV39GachaDefenseFrame(structure);
          node.style.backgroundImage=`url("${defenseSheet}")`;
          node.style.backgroundPosition=`${(frame%4)*100/3}% ${Math.floor(frame/4)*100/3}%`;
        }
        if(!visual){
          const button=document.createElement("button");
          button.type="button";
          button.dataset.inspectDefense="";
          button.setAttribute("aria-pressed","false");
          node.append(button);
        }
        (clip?placementLayer:defenseLayer).append(node);
        defenseNodes.set(id,node);
      }
      node.style.left=`${100*center/tiles.length}%`;
      const rise=lift(tile,width);
      if(terrain)node.style.bottom=`calc(var(--v39-gacha-tile-height) * ${rise})`;
      if(!onEdge)node.style.width=`${100*width/tiles.length}%`;
      if(visual){
        for(const x of structure.columns??[])info.set(x,(info.get(x)||"")+` ${name}（設置）`);
        continue;
      }
      if(kind==="結界"){
        const inside=fighters.filter(f=>f.occupiedTiles.some(x=>x>=tile&&x<tile+width));
        const height=Math.max(.7,...inside.map(f=>f.imageHeight+f.hover-rise+.12));
        node.style.height=`max(calc(var(--v39-gacha-tile-width) * ${width/2}),calc(var(--v39-gacha-tile-height) * ${height}))`;
        node.style.maxHeight=`${Math.max(1,floorLayout.footY-24)}px`;
      }
      const button=node.lastElementChild;
      const duration=structure.expiresAtTurn?`残り${Math.max(0,structure.expiresAtTurn-match.turn())}ターン`:"期限なし";
      const description=`${kind}${name&&name!==kind?"（"+name+"）":""} 耐久 ${hp}/${maxHp}　${duration}`;
      button.disabled=!!attackRow||!!moveMode;
      button.setAttribute("aria-label",description);
      if(button===inspectedDefense)defenseInfoBar.textContent=description;
      for(let x=tile;x<tile+width;x++){
        info.set(x,(info.get(x)||"")+" "+kind);
      }
    }
    if(inspectedDefense&&(inspectedDefense.disabled||!world.contains(inspectedDefense)))inspectDefense(null);
    restoredDefenses.clear();
    return info;
  }

  function battleBody(side,unit){
    const body=resolveV39MountedPair(match.faction(side),unit.id)?.mount??unit;
    const siz=match.map.resolveUnitSiz(body),shape=match.map.gachaBodyShape(body);
    return {body,siz,shape,...gachaBodySize(siz,shape)};
  }

  function dissolveIllusion(sprite){
    if(!sprite.animate||window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
    for(const [offset,hue] of [[-36,290],[-15,190],[15,105],[36,40]]){
      const trail=sprite.cloneNode(true);
      world.append(trail);
      const animation=trail.animate([
        {opacity:.8,translate:"0 0",filter:`sepia(1) saturate(6) hue-rotate(${hue}deg) brightness(1.4)`},
        {opacity:0,translate:`${offset}% -28%`,filter:`sepia(1) saturate(6) hue-rotate(${hue+60}deg) blur(3px)`}
      ],{duration:540,easing:"ease-out"});
      animation.onfinish=animation.oncancel=()=>trail.remove();
    }
  }

  function drawIllusions(fighters,observer,subjects){
    const shown=new Set();
    for(const zone of match.map.hallucinationZones??[]){
      if(!zone.illusion||zone.expiresAtTurn<=match.turn())continue;
      const source=fighters.find(f=>f.unit.id===zone.sourceId&&living(f.unit));
      if(!source||source.unit.illusionId===zone.id)continue;
      const {x,y,z}=zone.illusion;
      const {tile,width}=fighterFootprint(source.unit,{x,y});
      const model={...source,tile,width,hover:z+lift(tile,width,z)};
      subjects.push(model);
      shown.add(zone.id);
      let sprite=illusionSprites.get(zone.id);
      if(!sprite){
        sprite=destinationSprite.cloneNode(false);
        sprite.hidden=false;
        sprite.dataset.previewSide=String(source.side);
        sprite.innerHTML='<span class="v39-gacha-battle-image"></span>';
        world.append(sprite);
        illusionSprites.set(zone.id,sprite);
      }
      positionBattleUnit(sprite,model);
      renderBattleUnit(sprite.firstElementChild,source.unit,false,source.art,source.bounds);
      if(pendingReveals.get(zone.id)?.delete(observer?.id)){
        dissolveIllusion(sprite);
      }
    }
    for(const [id,node] of illusionSprites)if(!shown.has(id)){
      node.remove();
      illusionSprites.delete(id);
    }
    for(const id of pendingReveals.keys())if(!match.map.hallucinationZones?.some(z=>z.id===id))pendingReveals.delete(id);
  }

  function updateStage() {
    updateApHud(movePreview);
    // 敵の詳細を閲覧しても、操作中の本人から見える位置を保つ。
    const actor=match.apActor;
    const observer=actor&&(!(enemyAi||duel)||actor.side===own)
      ?match.faction(actor.side).units.find(u=>u.id===actor.id)
      :match.active(enemyAi||duel?own:selected);
    const teams=[visibleTeam(0),visibleTeam(1)].map(team=>
      team.map(unit=>perceivedTarget(match.map,observer,unit,match.turn())));
    updatePositionGauge(teams);
    if(!stage.clientWidth||!stage.clientHeight)return;
    for(const {element,width,height} of environmentLayers){
      const scale=Math.max(stage.clientWidth/width,stage.clientHeight/height);
      element.style.width=`${width*scale}px`;
      element.style.height=`${height*scale}px`;
    }
    const fighters=[0,1].flatMap(side=>{
      const team=teams[side];
      if(!team.length)team.push(match.active(side));
      return team.map(unit=>{
        const {body,siz,shape,height:bodyHeight}=battleBody(side,unit);
        const footprint=fighterFootprint(body,unit.illusionId?unit:body);
        const art=resolveUnitArtwork(unit),bounds=frameBounds(art);
        const size=fitGachaFighterImage(siz,shape,bounds?.aspect);
        const level=living(unit)?match.map.gachaAltitude(unit):0;
        const held=attackTravel.get(unit.id);
        if(held)footprint.tile+=held.offsets[0];
        const hover=level+lift(footprint.tile,footprint.width,level);
        return {side,unit,art,bounds,level,hover,bodyHeight,...size,...footprint};
      });
    });
    const range=attackRow?(usesCharge(attackRow)?match.chargeTargets(selected,attackRow):match.range(selected,attackRow)):null;
    const defenses=(match.map.defenseStructures||[])
      .filter(s=>isV39PlacedDefense(s.kind)&&s.hp>0)
      .map(structure=>{
        const {edge,tiles:area}=structure;
        const xs=edge?[edge.from.x,edge.to.x]:area?.length?area.map(p=>p.x):[structure.x];
        const tile=Math.min(...xs);
        return {structure,tile,width:Math.max(...xs)-tile+1,imageSize:0};
      });
    wallVisuals=wallVisuals.filter(wall=>wall.expiresAtTurn>match.turn());
    for(const zone of [...match.map.damageZones,...(match.map.hallucinationZones??[])]){
      if(zone.expiresAtTurn<=match.turn()||zone.illusion?.observers[observer?.id]==="fooled")continue;
      const tile=zone.columns[0],width=zone.columns.at(-1)-tile+1;
      defenses.push({structure:zone,tile,width,visual:true,imageSize:0});
    }
    for(const wall of wallVisuals){
      defenses.push({structure:wall,tile:wall.tile,width:wall.width,visual:true,imageSize:0});
    }
    const cameraSubjects=[...fighters,...defenses];
    drawIllusions(fighters,observer,cameraSubjects);
    const selectedFighter=selectedOnField(fighters);
    const mover=moveMode&&selectedFighter;
    selectionFrame.hidden=!selectedFighter||!living(selectedFighter.unit)||!!moveMode||!!attackRow;
    if(!selectionFrame.hidden){
      const {tile,width,bodyHeight,hover}=selectedFighter;
      positionBattleUnit(selectionFrame,{tile,width,bodyHeight,hover});
    }
    destinationSprite.hidden=!(movePreview&&mover);
    if(movePreview&&mover){
      const {tile,width}=movePreview.footprint;
      const destination={...mover,...movePreview.footprint,hover:movePreview.level+lift(tile,width,movePreview.level)};
      cameraSubjects.push(destination);
      positionBattleUnit(destinationSprite,destination);
      destinationSprite.dataset.previewSide=String(mover.side);
      renderBattleUnit(destinationSprite.firstElementChild,mover.unit,false,mover.art,mover.bounds);
    }
    const plannedPath=attackRow&&attackPreview?.row===attackRow?attackPreview.path:[];
    if(plannedPath.length>1)cameraSubjects.push({tile:plannedPath.at(-1),width:1,imageSize:0});
    if(movingPath&&fighters[movingPath.side]){
      const fighter=fighters[movingPath.side];
      const leftOffset=fighter.tile-fighter.unit.x;
      cameraSubjects.push(...movingPath.tiles.map(anchor=>({...fighter,tile:anchor+leftOffset,hover:fighter.level+(terrain?.maximum??0)-Math.min(0,movingPath.altitude)})));
    }
    const columns=attackCells(range);
    const preview=attackPreview?.row===attackRow?attackPreview?.area:null;
    if(preview)for(const tile of preview.cells.values())cameraSubjects.push({tile:tile.x,width:1,imageSize:tile.z+1,hover:lift(tile.x,1,tile.z)});
    for(const [tile,{levels}] of columns)cameraSubjects.push({tile,width:1,imageSize:levels.at(-1)+1,hover:lift(tile,1,levels.at(-1))});
    // Keep the foreground clear of the battle message.
    fieldBottom=Math.max(1,messageBar.offsetTop-10);
    floorLayout=gachaGroundLayout(fieldBottom,0,stage.clientHeight);
    // Use the entire map, independent of the current selection and camera animation.
    sceneryReference=fitCamera([{tile:0,width:tileCount,imageSize:V39_GACHA_LAYERS+(terrain?.maximum??0)}]);
    const view=fitCamera(moveMode?[movementFrame(mover)]:cameraSubjects);
    const defenseInfo=drawDefenses(defenses,fighters);
    moveCamera(view,fighters);
    for(let index=fighters.length;index<displayedUnitIds.length;index++){
      sprites[index].hidden=true;
      stopV39DomUnitMotion(sprites[index]);
    }
    displayedUnitIds.length=fighters.length;
    for(const [index,fighter] of fighters.entries()){
      if(displayedUnitIds[index]!==fighter.unit.id){stopV39DomUnitMotion(sprites[index]);displayedUnitIds[index]=fighter.unit.id;}
      sprites[index].hidden=false;
      sprites[index].dataset.v39BattleSprite=String(fighter.side);
      if(multiBattle)sprites[index].setAttribute("aria-label",`${fighter.side===own?"味方":"敵"}の${fighter.unit.name}を選択`);
      sprites[index].setAttribute("aria-pressed",String(fighter===selectedFighter));
      sprites[index].disabled=!!attackRow||!!moveMode;
      sprites[index].classList.toggle("v39-gacha-defeated",!living(visualHp.visualUnit(fighter.unit)));
      const fighting=living(fighter.unit)&&!finished();
      images[index].classList.toggle("v39-gacha-idle",fighting);
      images[index].classList.toggle("v39-gacha-flying",fighter.level>0);
      renderBattleUnit(images[index],fighter.unit,fighting,fighter.art,fighter.bounds);
      syncBattleCast(sprites[index],fighting?describeV39Cast(getV39UnitCast(match.state,fighter.unit.id),match.turn()):null);
    }
    const selectingTarget=Boolean(attackRow||moveMode);
    stage.classList.toggle("v39-gacha-target-selection",selectingTarget);
    grid.style.setProperty("--v39-air-lift",String(terrain?.maximum??0));
    grid.classList.toggle("v39-gacha-move-grid",!!moveMode);
    if(moveMode)return drawMoveGrid();
    const movePath=new Set(plannedPath);
    const destination=plannedPath.length>1?plannedPath.at(-1):null;
    const direction=(destination-plannedPath[0])*(own===1?-1:1)>0?"→":"←";
    const base=match.map.gachaAltitude(match.active(selected));
    for(const tile of tiles.keys()){
      const occupied=fighters.findIndex(fighter=>living(fighter.unit)&&fighter.occupiedTiles.includes(tile));
      const {levels,plan,weak}=columns.get(tile)??{};
      const number=own===1?tiles.length-tile:tile+1;
      const chargePlan=plan?.charge;
      const chargeInfo=chargePlan?` 移動${chargePlan.distance}マス・威力${plan.attackPower}（+${chargePlan.powerPercent}%）・回避-${chargePlan.evasionPercent}%`:"";
      const info=chargeInfo+(defenseInfo.get(tile)||"");
      const aimHeight=plan?.enemy?match.map.gachaAltitude(plan.enemy):fighters[occupied]?.level??base;
      const marker=levels?.includes(aimHeight)?aimHeight:levels?.[0];
      for(const [level,row] of levelTiles.entries()){
        const button=row[tile];
        button.hidden=!attackRow&&level>0;
        if(button.hidden)continue;
        const targetable=levels?.includes(level)??false;
        const path=level===base&&movePath.has(tile),goal=path&&tile===destination;
        button.dataset.occupant=occupied<0?"":String(occupied);
        const cell=preview?.cells.get(tile+","+level);
        const effect=cell?.blocked?"遮蔽":cell?Math.round(cell.scale*10000)/100+"%":"";
        button.className=targetable&&!preview?"v39-gacha-field-target":"";
        button.classList.toggle("v39-gacha-area-inactive",!!preview&&!cell);
        button.classList.toggle("v39-gacha-area-cell",!!cell||!!(!preview&&targetable&&weak?.has(level)));
        if(button.classList.contains("v39-gacha-area-cell")){
          const color=areaPreviewColor(cell?.scale??0,cell?.blocked);
          button.style.setProperty("--area-color","#"+color.toString(16).padStart(6,"0"));
        }else button.style.removeProperty("--area-color");
        button.classList.toggle("v39-gacha-move-path",path);
        button.classList.toggle("v39-gacha-destination",goal);
        const chosen=preview?.aim.x===tile&&preview.aim.z===level;
        const start=attackPreview?.start;
        const first=start?.x===tile&&start.z===level;
        button.dataset.marker=first?"①":goal?"◎":path?direction:preview?chosen?"⌖":cell?.blocked?"×":"":level===marker?"⌖":"";
        const kind=goal?"目的地":path?"移動経路":targetable?"攻撃可能":attackRow?"射程外":fighters[occupied]?.unit.name;
        const altitude=attackRow?(level?"高度"+level:"地上")+"・":"";
        button.title=info+effect;
        button.setAttribute("aria-label",(kind?kind+"・":"")+altitude+number+"マス目"+info+effect);
        button.disabled=attackRow?!targetable:occupied<0;
      }
    }
  }

  const reserveUnit=()=>match.faction(own).units.find(unit=>unit.id===selectedReserveId&&unit.id!==match.active(own).id);
  function actionRow(key,label,meta,options){
    const glyph=renderV39ScreenIcon(label)||({swap:"⇄",magic:"✦",areaTest:"▦",escape:"↔",release:"×",prepareSkill:"◷",releasePreparation:"⌖",cancelPreparation:"×"})[key];
    return renderV39BasicActionOption({key,label,meta,icon:'<span class="technique-icon">'+glyph+'</span>'},options);
  }

  function renderBasicActions(unit,reserve){
    if(reserve){
      const reason=finished()?"戦闘終了":!living(reserve)?"戦闘不能":!myTurn()||!match.isApActor(own)?"自分の手番を待っています":match.frenzied(own)?"狂乱中は交代できません":match.swapPosition(own,reserve)===null?"交代に必要なAPまたは配置先がありません":"";
      const unavailable=!!reason;
      const pair=resolveV39MountedPair(match.faction(own),match.active(own).id);
      const ridingPartner=pair&&[pair.rider.id,pair.mount.id].includes(reserve.id);
      const cost="AP "+(ridingPartner?0:match.swapCost(own));
      return '<div class="v39-gacha-basic-actions">'+actionRow('swap',ridingPartner?'行動者切替':'交代',cost,{disabled:unavailable})+reason+'</div>';
    }
    if(!moveMode){
      const disabled=finished()||!living(unit)||!canControl(selected);
      const flight=match.flightAction(selected);
      const {left,right,mounted}=match.groundStepCosts(selected);
      const cost=n=>Number.isFinite(n)?n:"―";
      const ground=left===right?`地上1マス AP${cost(left)}`:`地上1マス AP ←${cost(left)}／→${cost(right)}`;
      return '<div class="v39-gacha-basic-actions">'+(disabled?(finished()?'戦闘終了':!living(unit)?'戦闘不能':match.frenzied(selected)?'狂乱中は自動で行動します':selected!==own?'敵の情報を閲覧中':'手番・通信を待っています'):'')
        +actionRow('move','移動',ground,{
          disabled,details:flight?[`${mounted?'騎獣 ':''}${flight.level?'高度'+flight.level:'地上'}`,`上昇 ${flight.up}`,`下降 ${flight.down}`,`維持 ${flight.upkeep}`]:mounted?['騎獣移動']:[]
        })
        +match.grappleActions(selected).map(row=>actionRow(row.key,row.label,row.meta,{disabled:disabled||row.disabled})).join('')
        +(resolveV39MountedPair(match.faction(selected),unit.id)?actionRow('dismount','降車','AP 0',{disabled}):'')
        +'</div>';
    }
    if(!movePreview)return renderV39MoveConfirmation({instruction:moveMode.levels.some(stops=>stops.size)
      ?`黄色のマスを選択（下から地上・高度1～${V39_GACHA_LAYERS-1}）`:"現在のAPでは移動できるマスがありません。"});
    const {cost,altitude,level,path}=movePreview;
    const legs=[];
    if(altitude>0)legs.push("高度"+level+"へ上昇");
    if(path.length>1)legs.push((moveMode.start||level?"飛行":"地上移動")+(path.length-1)+"マス");
    if(altitude<0)legs.push(level?"高度"+level+"へ下降":"着地");
    return renderV39MoveConfirmation({instruction:legs.join(" → "),ready:true,cost,
      summary:`${movePreview.group.mountedRiderId?"騎獣":""}残りAP ${movePreview.group.moveAp-cost}`+(level?` / 維持AP ${level*(moveMode.flight?.down??0)}`:"")});
  }

  function showDetail() {
    const reserve=reserveUnit();
    const current=visualHp.visualUnit(reserve||match.active(selected));
    const displayOptions={state:match.state,mapData:match.map};
    const possibleAttacks=activeTab==="skills"&&!reserve?attackActions():[];
    const showMagic=testMagic&&activeTab==="skills"&&!reserve&&canControl(selected)&&!finished();
    const cast=!reserve&&activeTab==="skills"?getV39UnitCast(match.state,current.id):null;
    const plan=prepareRow&&match.carryPlan(selected,prepareRow);
    const preparation=cast?.apRemaining!=null?describeV39Cast(cast,match.turn()):null;
    const magicLabel=cast?.aimAfterCast&&!preparation?`${cast.skillName} / ${describeV39Cast(cast,match.turn()).label}`
      :testMagic?.has(attackRow?.__preparationSource??attackRow)?attackRow.名前:"";
    const content=activeTab==="skills"
      ? `
        ${isV39LineWall(attackRow)?'<p>地上の始点と終点を選び、終点を再タップで設置。始点を押すと選び直せます。</p>':attackRow?(usesCharge(attackRow)||resolveV39RetreatPercent(attackRow)?'<p>照準（⌖）で経路を確認し、同じマスをもう一度押して攻撃します。</p>':areaSelected()?'<p>方向・地点を選択し、再タップで発動。黄＝通常、橙＝減衰、赤＝遮蔽</p>':'<p>照準（⌖）のマスを押すと攻撃します。</p>'):''}
        ${attackRow?'<button type="button" data-v39-battle-cancel>取消</button>':''}
        ${plan?actionRow("prepareSkill","構える",prepareRow.名前+" / AP-"+plan.opening+"・残りAP "+plan.remaining):""}
        ${preparation&&canControl(selected)&&!finished()&&!attackRow
          ?(preparation.ready?actionRow("releasePreparation","発動",cast.skillName+" / AP支払済"):"")
            +actionRow("cancelPreparation","構え解除",cast.skillName+" / "+preparation.label+"・返還なし"):""}
        ${showMagic?actionRow("magic","魔法リスト",magicLabel):""}
        ${showMagic&&testAreas?actionRow("areaTest","範囲検証",attackRow?.範囲検証?attackRow.名前:testAreas.length+"種"):""}
        <div class="technique-list">${renderV39UnitSkills(current,{...displayOptions,expandedName:expandedSkill,interactive:!reserve&&canControl(selected),
          fieldActions:false,selectedAttackName:attackRow?.名前,availableAttackNames:new Set(possibleAttacks.map(row=>row.名前))})}</div>`
      : activeTab==="basic"
        ? renderBasicActions(current,reserve)
        : activeTab==="equipment"
          ? renderV39UnitEquipment(current)
          : renderV39UnitAbility(current,{...displayOptions,interactive:!reserve&&canControl(selected)&&!finished(),
              state:{...match.state,activePlayerId:match.state.players[selected].id}});
    const reportHtml=terrainReport&&!reserve&&!moveMode&&(activeTab==="basic"||activeTab==="status")
      ?terrainReport(match,match.active(selected)):"";
    const subtitle=formatGachaBodySize(battleBody(selected,current));
    detail.innerHTML=`<div class="squad-detail-minihead">${renderV39UnitHeading(current,{state:null,skillSort:activeTab==='skills',subtitle})}</div>
      ${renderV39DetailTabs(tabs,activeTab,"data-v39-battle-tab")}
      <div class="squad-detail-tab-content"><section class="squad-detail-tab-panel" role="tabpanel">${activeTab==="status"?reportHtml:""}${content}${activeTab==="basic"?reportHtml:""}</section></div>`;
  }

  let clearRewardName=clearReward;
  function render() {
    if(displayedWeather!==gachaWeatherAt(match.map))showWeather();
    if(multiBattle&&selectedReserveId&&match.deployed(own).some(unit=>unit.id===selectedReserveId))selectedReserveId="";
    const sustainAp=apHudSustain=sides.map(side=>{
      const owner=match.faction(side);
      const costs=getV39SustainApByUnit(owner,match.turn());
      for(const unit of owner.units){
        const upkeep=match.flightUpkeep(unit),id=String(unit.id);
        if(upkeep)costs.set(id,(costs.get(id)??0)+upkeep);
      }
      return costs;
    });
    const current=sides.map(side=>visualHp.visualUnit(match.active(side)));
    current.forEach((unit,index)=>{
      const {icon,name,hp}=hud[index];
      const values=getV39UnitCardVitals(unit,sustainAp[index].get(String(unit.id)));
      renderBattlePortrait(icon,unit);
      name.textContent=unit.name+(index===1&&unit.gachaRarity&&!duel?` ★${unit.gachaRarity}`:"");
      hp.innerHTML=renderV39CardVital('hp','HP',values.hp);
    });
    const top=list.scrollTop;
    const members=multiBattle?match.faction(own).units:[current[0],...match.faction(own).units.filter(u=>u.id!==current[0].id)];
    list.innerHTML=members.map(unit=>{
      const member=multiBattle?visualHp.visualUnit(unit):unit;
      const active=member.id===current[0].id;
      const deployed=active||multiBattle&&living(member)&&member.worldId===match.state.activeWorldId;
      return renderV39UnitCard(member,{
        attribute:deployed?"data-v39-battle-fighter":"data-v39-battle-reserve",id:deployed&&!multiBattle?own:member.id,
        portrait:true,snapshot:true,showGuard:true,sustainAp:sustainAp[0].get(String(member.id)),
        selected:selectedReserveId?member.id===selectedReserveId:active&&selected===own,
        position:!living(member)?"戦闘不能":deployed?"出撃中":"控え",dead:!living(member)
      });
    }).join("");
    list.scrollTop=top;
    if(apOrder)renderApOrder();
    syncControls();
    endTurn.textContent=apOrder?`T${match.turn()} 手番終了`:`T${match.turn()} 終了`;
    if(duel){
      if(!duel.connected)endTurn.textContent="再接続待ち";
      else if(pending)endTurn.textContent="通信中";
      else if(!myTurn())endTurn.textContent="相手の操作中";
      else if(!living(match.active(own)))endTurn.textContent="控えを選択";
    }
    const decided=[0,1].some(side=>!match.faction(side).units.some(unit=>living(visualHp.visualUnit(unit))));
    result.hidden=!decided;
    const won=match.faction(own).units.some(living)&&!match.faction(1-own).units.some(living);
    endTurn.hidden=decided;
    nextBattle.hidden=!decided||!won||!onNext||!survivors().some(living);
    const cleared=decided&&won&&round&&round===totalRounds;
    if(cleared&&onClear&&!clearRewardName&&!opponentActing)clearRewardName=onClear(battleSnapshot())||"";
    if(decided)result.textContent=cleared?(clearRewardName?`勝ち抜き成功 · ${clearRewardName}を獲得`:'勝ち抜き成功')
      :won?(round?`第${round}戦 勝利`:'勝利'):'敗北';
    if(duel&&decided&&!sides.some(side=>match.faction(side).units.some(living)))result.textContent="引き分け";
    if(decided&&showDefeatTickets){
      const tickets=countV39GachaDefeats(Array.isArray(enemy)?enemy:[enemy],match.faction(1).units);
      if(tickets)result.textContent+=` · 撃破チケット ${tickets}枚`;
    }
    if(duel)back.textContent=decided?"結果へ":"退室";
    else back.textContent=backLabel??(decided?exploration?"探索結果へ":cleared?"報酬へ":"拠点へ":"保存して中断");
    showDetail();
    updateStage();
  }

  function clearAction(){
    attackPreview=null;
    prepareRow=null;
    attackRow=null;
    moveMode=null;
    movePreview=null;
    destinationSprite.hidden=true;
  }

  function selectFighter(index,id,tab) {
    if(multiBattle&&id&&match.selectUnit(index,id))saveCheckpoint();
    selectedReserveId="";
    selected=index;
    activeTab=tab??(index===own||!duel&&!enemyAi?"basic":"status");
    expandedSkill="";
    clearAction();
    render();
  }

  for(const el of panel.querySelectorAll("[data-v39-gacha-hud-side]")){
    el.tabIndex=0;
    el.setAttribute("role","button");
    const inspect=()=>{if(!isBusy()&&!attackRow&&!moveMode)selectFighter(sides[Number(el.dataset.v39GachaHudSide)]);};
    el.onclick=inspect;
    el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();inspect();}};
  }
  list.addEventListener("click",event=>{
    if(isBusy())return;
    const reserve=event.target.closest("[data-v39-battle-reserve]");
    if(reserve){
      selectedReserveId=reserve.dataset.v39BattleReserve;
      selected=own;
      activeTab="basic";
      expandedSkill="";
      clearAction();
      render();
      detail.querySelector('[data-basic-action-option="swap"]')?.focus({preventScroll:true});
      return;
    }
    const card=event.target.closest("[data-v39-battle-fighter]");
    if(!card)return;
    if(multiBattle){
      const id=card.dataset.v39BattleFighter;
      selectFighter(own,id);
      list.querySelector("[data-v39-battle-fighter].selected")?.focus({preventScroll:true});
      return;
    }
    const index=Number(card.dataset.v39BattleFighter);
    selectFighter(index);
    list.querySelector(`[data-v39-battle-fighter="${index}"]`)?.focus({preventScroll:true});
  });
  function startLineWallCast(row){
    if(!isV39LineWall(row)||!isV39CastingMagic(row))return false;
    const actor=match.active(selected);
    if(getV39UnitCast(match.state,actor.id)?.aimAfterCast)return false;
    useSelectedSkill(actor.x);
    return true;
  }
  function useSelectedSkill(tile,shares,targetUnitId,altitude,weatherChoice){
    const weather=gachaWeatherChange(attackRow,match.map);
    if(weather?.options&&!weatherChoice){
      const row=attackRow,actor=match.active(selected),turn=match.turn();
      const cast=getV39UnitCast(match.state,actor.id);
      if(cast?.skillName===row.名前&&describeV39Cast(cast,turn).ready){
        const dialog=document.createElement("dialog");
        dialog.className="v39-gacha-reward-choice";
        dialog.innerHTML='<h2></h2><form method="dialog"><button>取消</button></form>';
        dialog.querySelector("h2").textContent=`${row.名前}　天候を選択（${weather.turns}T）`;
        for(const kind of weather.options){
          const button=document.createElement("button");
          button.type="button";
          button.textContent=kind;
          button.onclick=()=>dialog.close(kind);
          dialog.insertBefore(button,dialog.lastElementChild);
        }
        dialog.onclose=()=>{
          dialog.remove();
          if(closed||attackRow!==row||match.active(selected).id!==actor.id||match.turn()!==turn||!canControl(selected))return;
          if(weather.options.includes(dialog.returnValue))useSelectedSkill(tile,shares,targetUnitId,altitude,dialog.returnValue);
          else {clearAction();render();}
        };
        panel.append(dialog);
        dialog.showModal();
        return;
      }
    }
    if(isV39SlimeFusion(attackRow)&&!targetUnitId){
      const row=attackRow,actor=match.active(selected),turn=match.turn();
      const cancel=()=>{clearAction();render();};
      if(!openV39ReabsorbDialog(row,match.fusionTargets(selected,row),{cancel,confirm(id){
        if(!closed&&attackRow===row&&match.active(selected).id===actor.id&&match.turn()===turn&&canControl(selected))
          useSelectedSkill(tile,undefined,id);
      }}))cancel();
      return;
    }
    if(isV39SlimeSplit(attackRow)&&!shares){
      const row=attackRow,actor=match.active(selected),turn=match.turn();
      const cancel=()=>{clearAction();render();};
      if(!openV39SplitDialog(actor,row,{reserve:true,cancel,confirm(values){
        if(closed||attackRow!==row||match.active(selected).id!==actor.id||match.turn()!==turn||!canControl(selected))return;
        useSelectedSkill(tile,values);
      }}))cancel();
      return;
    }
    const charge=usesCharge(attackRow);
    if(charge||resolveV39RetreatPercent(attackRow)){
      const plan=(charge?match.chargeTargets(selected,attackRow,targetUnitId):match.range(selected,attackRow)).get(tile+",0");
      if(!plan){clearAction();report("対象・経路・APを確認してください。");render();return;}
      const path=plan.step?.path??[],cost=plan.step?.cost??0;
      const signature=JSON.stringify([tile,path,cost,plan.attackAp,plan.attackPower,match.turn(),match.active(selected).id]);
      if(attackPreview?.row!==attackRow||attackPreview.signature!==signature){
        attackPreview={row:attackRow,signature,path};
        const distance=plan.charge?.distance??Math.max(0,path.length-1);
        report(`${charge?"突撃":"後退"}${distance}マス / 移動AP ${cost}＋攻撃AP ${plan.attackAp} / 威力 ${plan.attackPower} / 同じマスで確定`);
        updateStage();
        return;
      }
      attackPreview=null;
    }else if(areaSelected()&&(!isV39LineWall(attackRow)||altitude!==undefined)){
      const segment=resolveV39GachaAreaType(attackRow)==="segment";
      const start=segment?attackPreview?.start:undefined;
      if(segment&&!start){
        attackPreview={row:attackRow,start:{x:tile,y:0,z:altitude},path:[]};
        report(attackRow.名前+" / 終点を選択し、同じ終点を再タップで発動");
        updateStage();
        return;
      }
      if(start&&start.x===tile&&start.z===altitude){
        attackPreview=null;
        report(attackRow.名前+" / 始点を選択");
        updateStage();
        return;
      }
      const area=match.previewArea(selected,attackRow,tile,altitude,start);
      if(!area.cells){report("射程内のマスを選んでください。");return;}
      const signature=areaConfirmationKey(area,area.aim);
      if(attackPreview?.row!==attackRow||attackPreview.signature!==signature||(!area.size&&!area.forest)){
        attackPreview={row:attackRow,area,signature,path:[],start};
        report(areaConfirmationMessage(area));
        updateStage();
        return;
      }
    }
    if(duel){
      sendAction({type:charge?"charge":"attack",name:attackRow.名前,tile,shares,targetUnitId,altitude,segmentStart:attackPreview?.start,weatherChoice});
      return;
    }
    const success=charge?match.charge(selected,attackRow,tile,shares,targetUnitId):match.attack(selected,attackRow,tile,shares,targetUnitId,altitude,attackPreview?.start,weatherChoice);
    if(success){clearAction();saveCheckpoint();}
    else if(charge)report(v39ChargeUnavailableMessage(attackRow));
    else if(!log.textContent)report('そのマスには攻撃できません。');
    render();
  }
  stage.addEventListener("click",event=>{
    const defense=event.target.closest("[data-inspect-defense]");
    if(defense&&!defense.disabled){
      inspectDefense(inspectedDefense===defense?null:defense);
      return;
    }
    if(isBusy())return;
    const sprite=event.target.closest("[data-v39-battle-sprite]");
    if(sprite){selectFighter(Number(sprite.dataset.v39BattleSprite),displayedUnitIds[sprites.indexOf(sprite)]);return;}
    const tileButton=event.target.closest("[data-v39-battle-tile]");
    if(!tileButton||tileButton.disabled)return;
    const {occupant,v39BattleTile}=tileButton.dataset;
    const tile=Number(v39BattleTile);
    if(attackRow)return useSelectedSkill(tile,undefined,undefined,areaSelected()||isV39ElementalWeaponBuff(attackRow)?Number(tileButton.dataset.level??0):undefined);
    if(moveMode){
      const option=moveMode.levels[Number(tileButton.dataset.level??0)].get(tile);
      if(!option)return;
      const {key,route,group}=option;
      const path=key?pathTo(route.plan,group,{x:Number(key.split(",")[0]),y:0}).map(point=>point.x):[group.x];
      const anchor=moveAnchor(option);
      movePreview={...option,tile,path,anchor,footprint:fighterFootprint(group.leader,anchor)};
      showDetail();
      updateStage();
      return;
    }
    if(occupant!==""){
      const fighter=cameraFighters[Number(occupant)];
      if(fighter)selectFighter(fighter.side,fighter.unit.id);
    }
  });
  function previewPreparation(row){
    if(!match.carryPlan(selected,row))return false;
    prepareRow=row;
    attackRow=null;
    showDetail();
    updateStage();
    detail.querySelector(".squad-detail-tab-panel").scrollTop=0;
    return true;
  }
  detail.addEventListener("click",event=>{
    const cancel=event.target.closest("[data-v39-sustain-cancel]");
    if(cancel)event.stopPropagation();
    if(isBusy())return;
    if(cancel){
      if(!canControl(selected)||finished()||reserveUnit())return;
      const {v39SustainKey:key,v39SustainCancel:name}=cancel.dataset;
      if(duel)return sendAction({type:"cancelSustain",key,name});
      if(match.cancelSustain(selected,key,name)){clearAction();saveCheckpoint();render();}
      return;
    }
    const tab=event.target.closest("[data-v39-battle-tab]");
    if(tab){
      activeTab=tab.dataset.v39BattleTab;
      clearAction();
      showDetail();
      updateStage();
      detail.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});
    }
    const selection=readV39SkillSelection(event.target,attackRow?.名前);
    if(selection){
      const scroller=selection.card.closest(".squad-detail-tab-panel");
      const scroll=scroller.scrollTop;
      const {name,attackName,wasSelected}=selection;
      expandedSkill=expandedSkill===name?"":name;
      clearAction();
      if(attackName&&!selection.card.classList.contains("unavailable")&&!wasSelected&&!finished()&&!reserveUnit()){
        attackRow=attackActions().find(row=>row.名前===attackName)||null;
        if(attackRow?.効果==='限られた願い'){
          const side=selected,unit=match.active(side);
          clearAction();
          openV39MagicListDialog(panel,unit,{rows:wishChoices(unit),state:match.state,mapData:match.map,wish:true,
            canUse:row=>match.canAim(side,row),
            select(row){
              if(closed||isBusy()||finished()||selected!==side||match.active(side).id!==unit.id||!canControl(side)||!match.canAim(side,row))return;
              if(previewPreparation(row))return;
              attackRow=row;
              if(startLineWallCast(row))return;
              if(isV39ExplicitSelfTarget(row)||gachaWeatherChange(row)?.weatherOnly)return useSelectedSkill(unit.x);
              showDetail();updateStage();
            }
          });
          return;
        }
        if(previewPreparation(attackRow))return;
        if(startLineWallCast(attackRow))return;
        if(attackRow?.行動!=="Q"&&(isV39ExplicitSelfTarget(attackRow)||isV39SlimeFusion(attackRow)))return useSelectedSkill(match.active(selected).x);
        if(usesCharge(attackRow)){
          const targets=match.chargeTargets(selected,attackRow);
          if(!targets.size){
            report(v39ChargeUnavailableMessage(attackRow));
            attackRow=null;
          }else{
            const plan=targets.values().next().value;
            report(`${attackRow.名前} / 移動AP ${plan.step?.cost??0}＋攻撃AP ${plan.attackAp} / 威力 ${plan.attackPower}（+${plan.charge.powerPercent}%）`);
          }
        }else if(attackRow){
          const hint=isV39EdgeDefense(attackRow)?" / 選択したマスの敵側の辺に設置":"";
          const cast=getV39UnitCast(match.state,match.active(selected).id);
          const cost=cast?.aimAfterCast&&cast.skillName===attackRow.名前?"支払済":resolveAttackApCost(attackRow,match.active(selected));
          report(`${attackRow.名前} / AP ${cost}${attackRow.行動==="Q"?" / 自分を選択して発動":hint}`);
        }
      }
      showDetail();
      updateStage();
      const next=[...detail.querySelectorAll("[data-v39-technique-name],[data-v39-character-skill]")]
        .find(button=>(button.dataset.v39TechniqueName??button.dataset.v39CharacterSkill)===name);
      next?.focus({preventScroll:true});
      detail.querySelector(".squad-detail-tab-panel").scrollTop=scroll;
    }
    const action=event.target.closest("[data-basic-action-option]")?.dataset.basicActionOption;
    if(action&&match.frenzied(selected))return;
    if(action==="prepareSkill"||action==="cancelPreparation"||action==="releasePreparation"){
      if(!canControl(selected)||reserveUnit()||finished())return;
      if(action==="releasePreparation"){
        const row=match.actions(selected)[0];
        if(!row||!match.canAim(selected,row))return;
        clearAction();
        attackRow=row;
        if(isV39ExplicitSelfTarget(row)||isV39SlimeFusion(row))return useSelectedSkill(match.active(selected).x);
        showDetail();
        updateStage();
        return;
      }
      if(duel)return sendAction({type:action,name:prepareRow?.名前});
      if(action==="prepareSkill"?match.prepareSkill(selected,prepareRow):match.cancelPreparation(selected)){
        clearAction();saveCheckpoint();render();
      }
      return;
    }
    const areaTest=action==="areaTest";
    if((areaTest?testAreas:action==="magic"&&testMagic)&&canControl(selected)&&!reserveUnit()&&!finished()){
      const side=selected,unit=match.active(side);
      openV39MagicListDialog(panel,unit,{
        areaTest,rows:[...(areaTest?testAreas:testMagic)].map(row=>prepareV39AttackRow(unit,row)),state:match.state,mapData:match.map,
        canUse:row=>match.canAim(side,row),
        select(row){
          if(closed||isBusy()||finished()||side!==selected||match.active(side).id!==unit.id
            ||!canControl(side)||!match.canAim(side,row))return;
          clearAction();
          expandedSkill="";
          if(previewPreparation(row))return;
          attackRow=row;
          if(startLineWallCast(row))return;
          if(gachaWeatherChange(row)?.weatherOnly)return useSelectedSkill(unit.x);
          const cast=getV39UnitCast(match.state,unit.id);
          const cost=cast?.aimAfterCast&&cast.skillName===row.名前?"支払済":resolveAttackApCost(row,unit);
          report(`${row.名前} / AP ${cost}`+(areaTest?" / "+row.検証説明:""));
          showDetail();
          updateStage();
        }
      });
      return;
    }
    if(action==="escape"||action==="release"){
      if(!canControl(selected)||finished()||reserveUnit())return;
      if(duel){sendAction({type:action});return;}
      if(match.grapple(selected,action)){clearAction();saveCheckpoint();render();}
      return;
    }
    if(action==="dismount"){
      if(duel){sendAction({type:"dismount"});return;}
      if(match.dismount(selected)){clearAction();saveCheckpoint();render();}
      return;
    }
    if(action==="swap"){
      const reserve=reserveUnit();
      if(duel&&reserve){sendAction({type:"swap",id:reserve.id});return;}
      if(reserve&&!finished()&&match.swap(0,reserve.id)){selectFighter(0);saveCheckpoint();}
      else if(!finished())report("交代できません。APと出撃先を確認してください。");
      return;
    }
    if(action==='move'){
      const choices=match.movementOptions(selected);
      if(!choices){
        report("現在のAPでは移動できるマスがありません。");
        return;
      }
      moveMode={...choices,origin:fighterFootprint(choices.group.leader)};
      movePreview=null;
      showDetail();
      updateStage();
    }
    if(event.target.closest('[data-v39-battle-cancel]')){clearAction();showDetail();updateStage();}
    if(event.target.closest('[data-v39-battle-confirm-move]')&&movePreview){
      const {tile,level}=movePreview;
      if(duel){sendAction({type:"move",tile,altitude:level});return;}
      if(match.move(selected,tile,level))saveCheckpoint();
      else report("移動できません。移動先とAPを確認してください。");
      clearAction();
      render();
    }
  });
  function replaceOpponent(){
    if(closed||isBusy()||finished()||living(match.active(1)))return;
    const incoming=match.faction(1).units.find(unit=>living(unit)&&match.swapPosition(1,unit)!==null);
    if(incoming&&match.swap(1,incoming.id)){render();saveCheckpoint();}
  }

  async function presentAutoAction(){
    render();
    await effects.waitForIdle();
    await Promise.allSettled([...motions.values()].map(animation=>animation.finished));
    return !closed&&!finished();
  }

  async function runFrenzy(side){
    if(closed||finished()||isBusy()||!match.needsFrenzyTurn(side))return;
    opponentActing=true;
    try{
      clearAction();
      syncControls();
      await match.frenzyTurn(side,presentAutoAction);
    }finally{
      opponentActing=false;
      if(!closed){render();saveCheckpoint();}
    }
  }

  async function advanceApOrder(opening){
    opponentActing=true;
    clearAction();
    syncControls();
    try{
      if(!opening&&!match.nextTurn())return;
      while(!closed&&!finished()){
        const {side,id}=match.apActor;
        selectFighter(side,id);
        if(!await presentAutoAction())break;
        if(!match.isApActor(side)||!living(match.active(side))){
          if(!match.nextTurn())break;
          continue;
        }
        if(match.needsFrenzyTurn(side))await match.frenzyTurn(side,presentAutoAction);
        else if(enemyAi&&side===1)await match.opponentTurn(presentAutoAction);
        else break;
        if(!closed&&!finished()&&!match.nextTurn())break;
      }
    }finally{
      opponentActing=false;
      if(!closed){render();saveCheckpoint();}
    }
  }

  async function advanceBattleTurn({opening=false}={}){
    if(apOrder){
      if(!closed&&!finished()&&!isBusy())await advanceApOrder(opening);
      return;
    }
    if(closed||finished()||isBusy()||enemyAi&&!living(match.active(0)))return;
    clearAction();
    if(!enemyAi){match.nextTurn();render();saveCheckpoint();return;}
    replaceOpponent();
    if(!opening)match.endFactionTurn(0);
    opponentActing=true;
    syncControls();
    try{
      if(!opening&&firstSide===1)match.nextTurn(1);
      else match.startFactionTurn(1);
      if(!finished())await match.opponentTurn(presentAutoAction);
      if(!closed&&!finished()){
        match.endFactionTurn(1);
        if(firstSide===0)match.nextTurn(0);
        else match.startFactionTurn(0);
      }
    }finally{
      opponentActing=false;
      if(opening)openingPending=false;
      if(!closed){render();saveCheckpoint();}
    }
  }

  function sendAction(command){
    if(!myTurn()||finished()||isBusy())return;
    pending=true;
    clearAction();
    duel.send(command);
    render();
  }
  if(duel){
    duel.dispose=dispose;
    duel.update=(frame,events=[],message="")=>{
      if(closed)return;
      pending=false;
      if(frame.revision>duel.frame.revision){
        duel.frame=frame;
        match=loadMatch(frame.match);
        clearAction();
        selectedReserveId="";
        selected=own;
        for(const event of events){
          if(event.type==="message")report(event.message);
          if(event.type==="move")presentation.onMovement(event.side,event.path,event.destination,event.options);
          if(event.type==="effect"){
            // The wire format loses the shared entry array used to pair a hit with its log.
            const logEntry=events.find(item=>item.type==="log"&&item.effect===event.index);
            if(logEntry)event.request.hitEntries=logEntry.entry.entries;
            presentation.playEffect(event.request,{state:match.state,mapData:match.map});
          }
          if(event.type==="log")presentation.onCombatLog(event.entry,event.turn);
        }
        if(!events.length&&frame.history.length){
          history.replaceChildren();
          historyEntries.splice(0,historyEntries.length,...frame.history);
          for(const entry of [...historyEntries].reverse())addHistory(entry);
        }
      }
      if(message)report(message);
      render();
    };
  }
  endTurn.addEventListener("click",()=>duel?sendAction({type:"end"}):void advanceBattleTurn());
  // A checkpoint can have a different ally selected for inspection.
  if(apOrder&&checkpoint&&multiBattle)match.selectUnit(match.apActor.side,match.apActor.id);
  selectFighter(apOrder?match.apActor.side:duel?own:enemyAi?0:firstSide);
  saveCheckpoint();
  if(!apOrder){
    if(openingPending)queueMicrotask(()=>{if(panel.isConnected)void advanceBattleTurn({opening:true});});
    else if(enemyAi&&!finished()&&!living(match.active(1)))queueMicrotask(replaceOpponent);
  }
  const observer=new ResizeObserver(updateStage);
  observer.observe(stage);
  observer.observe(messageBar);
  const connectionObserver=new MutationObserver(()=>{
    if(!panel.isConnected)dispose();
  });
  queueMicrotask(()=>{
    if(closed)return;
    if(!panel.isConnected){dispose();return;}
    // The first render precedes attachment. Resume AI, frenzy and pending swaps
    // through the same AP-order check used after a player action.
    if(apOrder)syncControls();
    syncBattleBgm();
    connectionObserver.observe(document.body,{childList:true,subtree:true});
    openVictoryWhenReady();
  });
  function dispose(){
    if(closed)return;
    closed=true;
    if(settings.open)settings.close();
    refreshV39Settings(openSettings);
    connectionObserver.disconnect();
    releaseBattleBgm?.();
    observer.disconnect();
    sky.dispose();
    stopCamera();
    attackTravel.clear();
    cancelAnimationFrame(artworkFrame);
    stopEnvironmentAnimations();
    for(const animation of motions.values())animation.cancel();
    motions.clear();
    for(const sprite of sprites)stopV39DomUnitMotion(sprite);
    movingPath=null;
    effects.destroy();
  }
  back.addEventListener("click",()=>{
    if(closed||isBusy())return;
    const decided=finished();
    if(duel&&!decided&&!window.confirm("対戦を終了して退室しますか？"))return;
    const canAdvance=decided&&!!onNext&&survivors().some(living);
    if(onBack({checkpoint:battleSnapshot(),keepBattle:!decided||canAdvance,decided})===false)return;
    dispose();
  });
  nextBattle.addEventListener("click",()=>{
    if(closed||nextBattle.hidden||isBusy()||!onNext)return;
    dispose();
    onNext(match.faction(0).units,match.active(0).splitBody?.rootId??match.active(0).id,match.faction(1).units);
  });
  if(groundEditor)void groundEditor.load();
  else void fetch(import.meta.env.BASE_URL+"config/v39-gacha-field.json",{cache:"no-cache"})
    .then(response=>response.ok?response.json():null)
    .then(config=>{
      if(!closed&&config?.visuals){
        liveField=config;
        if(cameraView)drawCamera(cameraView);
      }
    }).catch(()=>{});
  return panel;
}
