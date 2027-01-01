import {bannerExamples} from "../../lib/v39-gacha-presentation.js";
import {normalizeV39EquipmentInventory,getV39EquipmentEnhancementDisplay} from "../../lib/v39-equipment-rules.js";
import {renderV39EquipmentIcon,renderV39EquipmentRarityBadge} from "./v39-equipment-display.js";
import { escapeHtml } from "../../lib/escape-html.js";
import {formatGachaBodySize} from "../../lib/v39-gacha-field-rules.js";
import {bindV39Settings,refreshV39Settings,renderV39SettingsButton} from "./v39-quick-settings.js";
import {getGameAudioController,gachaBgmScene,gachaEncounterBgmScene} from "../../lib/audio-player.js";
import {buildV39GachaBattleRounds,buildV39GachaClearReward,buildV39GachaClearRewardChoice,
  carryV39GachaRoster,collectV39GachaMixedFusionSpecies,getV39GachaClearRewardChoices,
  claimV39GachaRoundDefeatTickets,rollV39GachaStreakReward,V39_GACHA_BATTLE_DIFFICULTIES,V39_GACHA_DRAW_COUNT} from "../../lib/v39-gacha-rules.js";
import {resolveMonsterSheetArtwork} from "../../lib/monster-sheet-artwork.js";
import {resolveEnemyArtwork,resolveUnitArtwork} from "../../lib/map-entity-artwork.js";
import {createV39GachaEntry} from "../../lib/v39-gacha-entry.js";
import {serializeV39GachaSave,parseV39GachaSave,downloadV39GachaSave,clearV39GachaLegacySave,openV39GachaAutosave} from "../../lib/v39-gacha-save.js";
import {getV39GachaParty,getV39GachaAutoPartyIds,inheritV39GachaFusionSlots,normalizeV39GachaExploration,prepareV39GachaStarterExploration,returnV39GachaExploration,
  scoutV39GachaEncounter,settleV39GachaExplorationBattle,recordV39GachaFusionSkillLog,v39ExplorationLocation,V39_GACHA_EXPLORATION} from "../../lib/v39-gacha-exploration.js";
import {openV39GachaExplorationDialog} from "./v39-gacha-exploration-dialog.js";
// Keep the battle entry with this session even if a new build replaces the files on the server.
import {createV39GachaBattlePreview} from "./v39-gacha-battle-preview.js";
import {resolveV39UnitFlightValue} from "../../lib/v39-terrain-traversal.js";
import {renderSummonAtmosphere} from "./v39-summon-theme.js";
import {renderV39RitualSeal} from "./v39-ritual-seal.js";
import gatherLight from "../../../../assets/effect/アニメーション追記/ガチャ・光の収束-v1.webp";
import goldReveal from "../../../../assets/effect/アニメーション追記/ガチャ・金色確定-v1.webp";
import rainbowReveal from "../../../../assets/effect/アニメーション追記/ガチャ・虹色確定-v1.webp";
import "../unit/v39-named-weapon-presentation.css";
import "./v39-gacha-screen.css";
import {settleV39BattleSplits} from '../../lib/v39-slime-split.js';
import {renderV39UnitCard} from "../unit/v39-unit-card.js";
import {renderV39IconButton,renderV39TicketWallet} from "./v39-screen-icons.js";
import {renderV39CompactHeader,renderV39TwoPanes} from "./v39-screen-layout.js";
import {renderV39ScreenHelp} from "./v39-screen-help.js";
import {V39_SCREEN_HELP_COPY} from "./v39-screen-help-copy.js";
import {drawV39GachaStarterUnits,drawV39GachaTierTickets,getV39GachaStarterBox,getV39GachaTierTicketBox,getV39GachaTierTicketLimit,getV39GachaTierTicketLineup} from "../../lib/v39-gacha-tier-tickets.js";
import {resolveV39GachaTierPreview,v39GachaTicketGroups} from "./v39-gacha-tier-preview.js";
import {compareV39SummonCandidates} from "./v39-monster-order.js";
import fieldConfig from "../../../../config/v39-gacha-field.json";

const revealEffects = {
  2: {url:gatherLight, frames:14},
  3: {url:goldReveal, frames:16},
  4: {url:rainbowReveal, frames:20}
};
const frameDuration = 45;
const rareRevealEntranceDuration = 240;

let screen=null;
let units=[];
let selectedId="";
let mixedFusionSpecies=new Set();
let battle=null;
let pendingReward="";
let exploration=normalizeV39GachaExploration(null,[],"");
let testReturnState=null;
let starterBox=null;
let ticketLineup=null;
const ticketBoxes=new Map();
const getTicketSelection=()=>resolveV39GachaTierPreview(screen.dataset.ticketGroup,Number(screen.dataset.ticketTier));
function getTicketBox({group,tier}=getTicketSelection()){
  const key=`${group.id}:${tier}`;
  if(!ticketBoxes.has(key))ticketBoxes.set(key,getV39GachaTierTicketBox(ticketLineup??=getV39GachaTierTicketLineup(),group.id,tier));
  return ticketBoxes.get(key);
}
const getStarterBox=()=>starterBox??=getV39GachaStarterBox(ticketLineup??=getV39GachaTierTicketLineup());

function captureProgress(){
  return {units,selectedId,mixedFusionSpecies:[...mixedFusionSpecies],battle,pendingReward,exploration};
}

function restoreProgress(progress){
  ({units,selectedId,battle,pendingReward,exploration}=progress);
  mixedFusionSpecies=new Set(progress.mixedFusionSpecies);
}

function renderUnitPortrait(unit) {
  const unitArt=resolveUnitArtwork(unit);
  const art=unitArt?.src&&unitArt.type!=="icon"?unitArt:resolveEnemyArtwork(unit)||unitArt;
  const frame=art?.sheetFrame;
  const style=frame
    ? `background-size:${frame.columns*100}% ${frame.rows*100}%;background-position:${frame.column/Math.max(1,frame.columns-1)*100}% ${frame.row/Math.max(1,frame.rows-1)*100}%`
    : "";
  return `<span class="v39-gacha-result-art" aria-hidden="true"${art?.src?` style="background-image:url(&quot;${escapeHtml(art.src)}&quot;);${style};${art.flipX ? "scale:-1 1" : ""}"`:""}>${art?.src?"":"◆"}</span>`;
}

function renderResultCard(unit,showRarity=false) {
  const derived=unit.derivedCharacter;
  const classes=new Set([
    ...(derived?.classLevels>0?[derived.className||unit.className]:[]),
    ...Object.entries(derived?.prerequisiteClassLevels||{}).filter(([,levels])=>levels>0).map(([name])=>name)
  ]);
  const classLabel=[...classes].filter(Boolean).join(" / ")||"-";
  return renderV39UnitCard(unit,{layout:"tile",portrait:true,snapshot:true,interactive:false,showVitals:false,showRarity,meta:classLabel});
}

function showGachaPage(page) {
  screen.querySelector("[data-v39-gacha-setup]").dataset.page=page;
  setRevealControls(false);
  const buttons=screen.querySelectorAll(`[data-v39-gacha-page~="${page}"] button:not([disabled])`);
  [...buttons].find(button=>!button.closest("[hidden],dialog:not([open])"))?.focus({preventScroll:true});
}

function render(revealing=false,revealIds,displayUnits=units) {
  const result=screen.querySelector("[data-v39-gacha-results]");
  const showResults=screen.querySelector("[data-v39-gacha-setup]").dataset.page.endsWith("Result");
  result.dataset.count=String(displayUnits.length);
  result.innerHTML=showResults?displayUnits.map(unit=>`<div class="v39-gacha-slot"${revealing&&revealIds.has(unit.id)?" data-pending":""}>${renderResultCard(unit,true)}</div>`).join(""):"";
  result.scrollTop=0;
  setRevealControls(revealing);
}

function renderSummonPool(box,label,key){
  const banner=screen.querySelector("[data-v39-gacha-banner]");
  if(banner.dataset.box===key)return;
  banner.dataset.box=key;
  banner.scrollTop=0;
  const entries=[box?.normal,box?.hit].filter(Boolean).flatMap(band=>
    band.candidates.map(row=>({...row,tier:band.tier})));
  const picks=bannerExamples(entries.map(row=>({...row.variants[0],rarity:row.tier})),"スライム");
  banner.innerHTML=`<h3 class="summon-legend"><span>${escapeHtml(label)}</span><b>召喚候補 ${entries.length}種</b></h3>
    ${picks.length?`<div class="v39-banner-art" data-count="${picks.length}">${picks.map(unit=>
      `<div class="v39-banner-portrait" title="${escapeHtml(unit.name)}"><div class="v39-gacha-idle">${renderUnitPortrait(unit)}</div></div>`
    ).join("")}${renderV39RitualSeal("summon")}</div>`:"<p>召喚できるユニットがありません。</p>"}`;
  const list=screen.querySelector("[data-v39-gacha-pool-list]");
  list.innerHTML=entries.length?entries.sort(compareV39SummonCandidates).map(row=>
    `<li><span aria-label="レア度${row.tier}">★${row.tier}</span> ${escapeHtml(row.name)} <small data-rate>${Number.isFinite(row.probability)?row.probability.toLocaleString("ja-JP",{maximumSignificantDigits:4})+"%":"確率未設定"}</small></li>`
  ).join(""):"<li>召喚できるユニットがありません。</li>";
  screen.querySelector("[data-v39-gacha-pool-title]").textContent=label;
  screen.querySelector("[data-v39-gacha-pool]").disabled=!entries.length;
  screen.querySelector("[data-probabilities]").disabled=!entries.length;
}

function setRevealControls(revealing) {
  const page=screen.querySelector("[data-v39-gacha-setup]").dataset.page;
  const testMode=screen.dataset.gachaTest==="true";
  for(const panel of screen.querySelectorAll("[data-v39-gacha-page]"))
    panel.hidden=!panel.dataset.v39GachaPage.split(" ").includes(page);
  const field=screen.querySelector(".v39-gacha-field");
  if(page==="base")field.tabIndex=0;
  else field.removeAttribute("tabindex");
  const choosingTicket=page==="ticket";
  const result=screen.querySelector("[data-v39-gacha-results]");
  result.inert=revealing;
  result.setAttribute("aria-busy",String(revealing));
  screen.querySelector("[data-v39-gacha-wallet]").textContent=testMode?"∞":`${exploration.tickets}枚`;
  const heading=page==="battleTest"?"テスト戦闘":page==="base"?"地下研究所":page==="arena"?"闘技場"
    :choosingTicket?"チケット召喚":page.endsWith("Result")?page==="starterResult"?"初回召喚結果":"チケット召喚結果":"初回召喚";
  screen.querySelector("[data-v39-gacha-heading]").textContent=heading+(testReturnState&&page!=="battleTest"?"（テスト）":"");
  screen.querySelector("[data-v39-gacha-up]").hidden=!choosingTicket&&page!=="battleTest"&&page!=="arena";
  screen.querySelector("[data-v39-gacha-review]").hidden=page!=="starter"||!units.length;
  screen.querySelector("[data-v39-gacha-result-back]").hidden=revealing||page!=="starterResult";
  const confirmStarter=screen.querySelector("[data-v39-gacha-confirm]");
  confirmStarter.hidden=revealing||page!=="starterResult";
  if(page==="starterResult")confirmStarter.textContent=`この${units.length}体で始める`;
  screen.querySelector("[data-v39-gacha-ticket-done]").hidden=revealing||page!=="ticketResult";
  const locked=!!battle||!!pendingReward;
  const draw=screen.querySelector("[data-v39-gacha-draw]");
  draw.disabled=locked||exploration.starterConfirmed;
  const selection=choosingTicket?getTicketSelection():null;
  const ticketBox=selection?getTicketBox(selection):null;
  const ticketLimit=ticketBox&&!locked&&!revealing?getV39GachaTierTicketLimit(ticketBox,exploration,units.length,{testMode}):0;
  const ticketButton=screen.querySelector("[data-v39-gacha-ticket]");
  ticketButton.disabled=ticketLimit<1;
  screen.querySelector("[data-v39-gacha-ticket-batch]").disabled=ticketLimit<2;
  if(ticketBox){
    ticketButton.textContent=testMode?"1体召喚":`1体召喚（${ticketBox.ticketCost}枚）`;
    for(const button of screen.querySelectorAll("[data-v39-gacha-box]"))
      button.setAttribute("aria-pressed",String(button.dataset.v39GachaBox===selection.group.id));
    for(const button of screen.querySelectorAll("[data-v39-gacha-tier]")){
      const tier=Number(button.dataset.v39GachaTier);
      button.hidden=!selection.group.tiers.includes(tier);
      button.setAttribute("aria-pressed",String(tier===selection.tier));
    }
    renderSummonPool(ticketBox,`${selection.group.label} ★${selection.tier}`,`${selection.group.id}:${selection.tier}`);
  }else if(page==="starter"){
    const box=getStarterBox();
    renderSummonPool(box,"通常 ★1","starter");
    if(box?.status!=="normal-only")draw.disabled=true;
  }
  screen.querySelector("[data-v39-gacha-list]").disabled=locked||!units.length;
  screen.querySelector("[data-v39-gacha-fusion]").disabled=locked||!!exploration.expedition||units.length<2;
  screen.querySelector("[data-v39-gacha-open-ticket]").disabled=locked||!!exploration.expedition;
  const arenaLocked=locked||!!exploration.expedition;
  for(const button of screen.querySelectorAll("[data-v39-gacha-arena],[data-v39-gacha-duel]"))
    button.disabled=arenaLocked;
  const battleButton=screen.querySelector("[data-v39-gacha-battle]");
  const rewardSlots=Math.max(1,...getV39GachaClearRewardChoices(mixedFusionSpecies.size)
    .filter(choice=>choice.available).map(choice=>choice.count));
  const noRewardSpace=(testMode?0:units.length)+rewardSlots>V39_GACHA_EXPLORATION.rosterLimit;
  const needsParty=!testMode&&exploration.multiBattle&&!getV39GachaParty(exploration,units).length;
  const noFighter=!testMode&&!units.some(unit=>unit.hp>0);
  screen.querySelector("[data-v39-arena-streak]").disabled=arenaLocked||noRewardSpace||needsParty||noFighter;
  if(testMode)screen.querySelector("[data-v39-test-quick]").hidden=arenaLocked;
  battleButton.hidden=!battle;
  battleButton.textContent=battle?.kind==="exploration"?"探索戦闘を再開":battle?`第${battle.roundIndex+1}戦を再開`:"";
  const explore=screen.querySelector("[data-v39-gacha-explore]");
  explore.disabled=locked||!units.length;
  const exploreLabel=exploration.expedition?.encounter?"遭遇を再開":exploration.expedition?"探索を再開・帰還":"探索へ";
  explore.title=exploreLabel;
  explore.setAttribute("aria-label",exploreLabel);
  explore.querySelector(".v39-icon-label").textContent=exploreLabel;
  const notice=screen.querySelector("[data-v39-gacha-restriction]");
  notice.textContent="";
  if(page==="base"||page==="arena"){
    if(battle)notice.textContent="戦闘を再開してください。";
    else if(pendingReward)notice.textContent="報酬を受け取ってください。";
    else if(exploration.expedition)notice.textContent="帰還後に召喚・合成・闘技場が使えます。";
    else if(needsParty)notice.textContent="複数戦に出撃するユニットを編成してください。";
    else if(noRewardSpace)notice.textContent=`勝ち抜き報酬用に所持枠を${rewardSlots}体分空けてください。`;
    else if(page==="arena"&&noFighter)notice.textContent="勝ち抜き戦に出撃できるユニットがいません。";
    else if(page==="base"&&units.length<2)notice.textContent="合成には2体以上必要です。";
  }else if(ticketBox){
    if(ticketBox.status==="distribution-unavailable")notice.textContent="スライム以外の通常候補がないため召喚できません。";
    else if(ticketBox.status==="normal-empty")notice.textContent="通常候補がないため召喚できません。";
    else if(!testMode&&units.length>=V39_GACHA_EXPLORATION.rosterLimit)notice.textContent="所持上限に達しました。";
    else if(!testMode&&exploration.tickets<ticketBox.ticketCost)notice.textContent="チケットが足りません。";
  }
  for(const button of screen.querySelectorAll("[data-v39-gacha-base-dialog]"))
    button.disabled=locked||!units.length;
  if(page==="battleTest"){
    const fighter=screen.querySelector("[data-v39-gacha-test-fighter]");
    const previous=fighter.value||selectedId;
    const living=units.filter(unit=>unit.hp>0);
    fighter.innerHTML=living.map(unit=>`<option value="${escapeHtml(unit.id)}">${escapeHtml(unit.name)} Lv${unit.level}</option>`).join("");
    if(living.some(unit=>unit.id===previous))fighter.value=previous;
    fighter.disabled=!living.length;
    const normal=screen.querySelector('[data-battle-test="normal"]');
    normal.disabled=!living.length;
    if(normal.disabled&&normal.getAttribute("aria-pressed")==="true")selectBattleTest("defense");
    screen.querySelector("[data-start-test]").disabled=locked||!!exploration.expedition||revealing;
  }
  if(page==="arena"){
    const leader=getV39GachaParty(exploration,units)[0]??units.find(unit=>unit.hp>0);
    const scene=screen.querySelector(".v39-arena-scene");
    const art=leader?renderUnitPortrait(leader):"？";
    scene.innerHTML=`<div>${art}</div><strong>VS</strong><div class="v39-arena-shadow">${art}</div>`;
    scene.setAttribute("aria-label",leader?`先発 ${leader.name} Lv${leader.level} 対 挑戦者`:"先発未設定");
  }else if(page==="base"){
    const party=getV39GachaParty(exploration,units);
    const leader=party[0];
    explore.hidden=locked;
    const portrait=screen.querySelector("[data-v39-gacha-leader]");
    portrait.innerHTML=leader?renderV39RitualSeal("summon")+renderUnitPortrait(leader):"";
    const sprite=portrait.querySelector(".v39-gacha-result-art");
    if(sprite){
      sprite.classList.add("v39-gacha-idle");
      sprite.classList.toggle("v39-gacha-flying",resolveV39UnitFlightValue(leader)>0);
    }
    const summary=screen.querySelector("[data-v39-gacha-party-summary]");
    if(leader){
      summary.innerHTML=`<span>${escapeHtml(`編成${exploration.activeParty+1} · ${party.length}体`)}</span><b>${escapeHtml(`先発 ${leader.name} Lv${leader.level}`)}</b>`;
    }else{
      summary.textContent="合成でユニットを作り、「編成」で出撃メンバーを決めましょう。";
    }
  }
  screen.querySelector("[data-v39-gacha-abandon]").hidden=!battle||!!pendingReward||battle.kind==="exploration";
  screen.querySelector("[data-v39-gacha-reward]").hidden=!pendingReward||!!battle;
  const saveButton=screen.querySelector("[data-v39-gacha-save]");
  refreshV39Settings(screen.querySelector("[data-v39-gacha-settings-open]"));
  screen.querySelector("[data-v39-gacha-save-reason]").hidden=!!testReturnState||!!units.length;
  saveButton.hidden=!!testReturnState;
  saveButton.disabled=revealing||!units.length;
  for(const button of screen.querySelectorAll("[data-v39-gacha-load],[data-v39-gacha-reset]")){
    button.hidden=!!testReturnState;
    button.disabled=revealing;
  }
  screen.querySelector("[data-v39-gacha-starter-test]").hidden=!!testReturnState;
  screen.querySelector("[data-v39-gacha-skip]").hidden=!revealing;
  const back=screen.querySelector("[data-v39-gacha-setup] [data-v39-gacha-back]");
  back.disabled=revealing;
  back.setAttribute("aria-label",testReturnState?"テスト終了":"タイトルへ");
  back.title=back.getAttribute("aria-label");
  back.querySelector(".v39-icon-label").textContent=back.title;
}

async function waitForRevealAnimation(animation, signal) {
  const cancel=()=>animation.cancel();
  signal.addEventListener("abort",cancel,{once:true});
  try {
    await animation.finished;
  } finally {
    signal.removeEventListener("abort",cancel);
  }
}

async function revealSlot(slot, rarity, signal) {
  const effect=document.createElement("span");
  effect.className="v39-gacha-reveal-effect";
  effect.setAttribute("aria-hidden","true");
  slot.appendChild(effect);
  try {
    const sprite=revealEffects[rarity];
    const image=sprite && new Image();
    if(image)image.src=sprite.url;
    const loaded=image && await image.decode().then(()=>true,()=>false);
    if(signal.aborted)return;
    let animation;
    if(loaded){
      image.style.width=`${sprite.frames*100}%`;
      effect.appendChild(image);
      animation=image.animate(
        [{transform:"translateX(0)"},{transform:"translateX(-100%)"}],
        {duration:sprite.frames*frameDuration,easing:`steps(${sprite.frames}, end)`}
      );
    }else{
      effect.classList.add("v39-gacha-reveal-glow");
      animation=effect.animate(
        [{opacity:0,transform:"scale(.75)"},{opacity:1,offset:.35},{opacity:0,transform:"scale(1)"}],
        {duration:260}
      );
    }
    await waitForRevealAnimation(animation,signal);
  } finally {
    effect.remove();
  }
}

async function revealRareUnit(host, unit, signal, skip) {
  if(signal.aborted)return;
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-rare-reveal";
  dialog.dataset.rarity=unit.gachaRarity;
  dialog.setAttribute("aria-labelledby","v39-gacha-rare-name");
  dialog.innerHTML=`
    <div class="v39-gacha-rare-stage" aria-hidden="true">
      <span class="v39-named-reveal-light"></span>
      <span class="v39-named-reveal-portrait"></span>
    </div>
    <strong id="v39-gacha-rare-name"></strong>
    <p class="v39-gacha-rare-details"></p>
    <button type="button" autofocus>タップで次へ</button><button type="button" data-skip-all>全スキップ</button>
    ${renderV39SettingsButton()}`;
  dialog.querySelector("[data-skip-all]").onclick=e=>{e.stopPropagation();skip();};
  dialog.querySelector("strong").textContent=unit.name;
  dialog.querySelector("p").textContent=[
    `★${unit.gachaRarity}`,unit.raceOnly?"":unit.className,`Lv${unit.level??"—"}`
  ].filter(Boolean).join(" / ");
  const stage=dialog.querySelector(".v39-gacha-rare-stage");
  const portrait=stage.querySelector(".v39-named-reveal-portrait");
  const art=resolveMonsterSheetArtwork(unit) || resolveUnitArtwork(unit);
  if(art?.src){
    portrait.style.backgroundImage=`url(${JSON.stringify(art.src)})`;
    portrait.style.scale=art.flipX ? "-1 1" : "";
    const frame=art.sheetFrame;
    if(frame){
      portrait.style.backgroundSize=`${frame.columns*100}% ${frame.rows*100}%`;
      portrait.style.backgroundPosition=`${frame.column/Math.max(1,frame.columns-1)*100}% ${frame.row/Math.max(1,frame.rows-1)*100}%`;
    }
  }else{
    portrait.textContent=unit.icon || unit.glyph || "◆";
  }
  let advance;
  const acknowledged=new Promise(resolve=>{advance=resolve;});
  dialog.addEventListener("click",advance,{once:true});
  dialog.addEventListener("cancel",event=>{
    event.preventDefault();
    advance();
  });
  const sprite=new AbortController();
  const close=()=>{
    sprite.abort();
    if(dialog.open)dialog.close();
    dialog.remove();
    advance();
  };
  signal.addEventListener("abort",close,{once:true});
  try {
    host.appendChild(dialog);
    dialog.showModal();
    getGameAudioController().playSe("gachaRare");
    void revealSlot(stage,unit.gachaRarity,sprite.signal).catch(error=>{
      if(!sprite.signal.aborted)console.warn("[v39 gacha] rare sprite failed",error);
    });
    dialog.animate(
      [{opacity:0},{opacity:1}],
      {duration:rareRevealEntranceDuration}
    );
    await acknowledged;
  } finally {
    signal.removeEventListener("abort",close);
    close();
  }
}

function lootSummary(loot,title){
  const items=(loot?.items??[]).map(row=>`<li>${renderV39EquipmentIcon(row.item??row)}${escapeHtml(`${getV39EquipmentEnhancementDisplay(row.item??row).name} ${row.qualityLabel??""} ×${row.count??1}`)}</li>`);
  const recipes=(loot?.recipes??[]).map(name=>`<li>${escapeHtml("合成情報 · "+name)}</li>`);
  return `<h3>${escapeHtml(title)}</h3><ul><li>チケット ${escapeHtml(loot?.tickets??0)}枚</li>
    ${loot?.defeatTickets?`<li>撃破チケット ${escapeHtml(loot.defeatTickets)}枚</li>`:""}${items.join("")}${recipes.join("")}</ul>`;
}

function settingsHeading(title,attributes=""){
  return `<div class="v39-settings-heading"><h2 ${attributes}>${escapeHtml(title)}</h2>${renderV39SettingsButton()}</div>`;
}

function showBankedResult(host,expedition,roster,previous,lostExp,battleEnd=[]){
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-reward-choice v39-bank-result";
  const members=expedition.partyIds.map(id=>roster.find(u=>u.id===id)).filter(Boolean);
  const defeat=lostExp!==undefined;
  const label=defeat?"敗北 · 部隊が全滅しました":"帰還完了";
  dialog.setAttribute("aria-label",label);
  dialog.innerHTML=`${settingsHeading(v39ExplorationLocation(expedition)+"　"+label)}
    ${renderV39TwoPanes(`<section><h3>生存 ${members.filter(u=>u.hp>0).length} / ${members.length}体</h3>${members.map(u=>{
      const before=previous.find(v=>v.id===u.id);
      const state=u.hp<=0?"戦闘不能":before?.hp<=0?"自動復活":defeat?"生存":"回復";
      const end=battleEnd.find(v=>v.id===u.id);
      const change=Number.isFinite(u.totalExp)&&Number.isFinite(before?.totalExp)?u.totalExp-before.totalExp:null;
      const position=[state,defeat&&change!=null?"EXP "+(change>0?"+":"")+change:"",before&&u.level>before.level?`Lv${before.level} → ${u.level}`:""].filter(Boolean).join(" · ");
      return renderV39UnitCard(end?{...u,hp:end.hp,ap:end.ap}:u,{interactive:false,snapshot:true,portrait:true,collapseUnselected:false,position});
    }).join("")}</section>`,`<section>${defeat?`<p>EXP −${escapeHtml(lostExp)}</p>`:""}${lootSummary(expedition.loot,"入庫済み報酬")}</section>`)}
    <form method="dialog"><button autofocus>拠点へ</button></form>`;
  dialog.onclose=()=>dialog.remove();
  host.append(dialog);
  dialog.showModal();
  return dialog;
}

function chooseClearReward(host,claim) {
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-reward-choice";
  dialog.setAttribute("aria-labelledby","v39-gacha-reward-choice-title");
  const reward=pendingReward;
  const difficulty=V39_GACHA_BATTLE_DIFFICULTIES.find(row=>row.id===reward?.difficultyId);
  dialog.innerHTML=settingsHeading("勝ち抜き報酬を選ぶ",'id="v39-gacha-reward-choice-title"');
  const choices=getV39GachaClearRewardChoices(mixedFusionSpecies.size,reward);
  let selected=null, claimed=false;
  const earned=document.createElement("p");
  earned.textContent=difficulty?`${difficulty.label}クリア · 報酬を1枠選択`:`3戦勝ち抜き · 獲得済み ${reward}`;
  dialog.append(earned);
  const fixed=typeof reward==="string"?units.findLast(unit=>unit.name===reward):null;
  if(fixed)earned.insertAdjacentHTML("beforeend",renderV39UnitCard(fixed,{portrait:true,interactive:false,snapshot:true,showVitals:false,position:"獲得済み"}));
  const confirm=document.createElement("button");
  confirm.disabled=true;
  confirm.textContent="選択した報酬を受け取る";
  for(const choice of choices){
    const button=document.createElement("button");
    button.type="button";
    button.disabled=!choice.available;
    button.setAttribute("aria-pressed","false");
    if(choice.kind==="accessory"){
      const item=choice.item;
      button.innerHTML=`${renderV39EquipmentIcon(item)}<span>${renderV39EquipmentRarityBadge(item.quality)} ${escapeHtml(getV39EquipmentEnhancementDisplay(item).name)}</span><small>${escapeHtml(item.enchantments.join(" / "))}</small>`;
    }else button.innerHTML=`${renderUnitPortrait(choice)}<span>${choice.rarity?`★${choice.rarity} `:""}${escapeHtml(choice.name)} Lv${choice.level} ×${choice.count}</span>`;
    if(!choice.available){
      const condition=document.createElement("small");
      condition.textContent=`異種族合体に使った種族 ${mixedFusionSpecies.size}/${choice.mixedSpeciesRequired}`;
      button.append(condition);
    }
    button.onclick=()=>{
      selected=choice.id;
      for(const row of dialog.querySelectorAll("[aria-pressed]"))row.setAttribute("aria-pressed",String(row===button));
      confirm.disabled=false;
      confirm.setAttribute("aria-label",choice.name+"を受け取る");
    };
    dialog.append(button);
  }
  confirm.onclick=()=>{
    if(claimed||pendingReward!==reward||battle||!dialog.open||
      !getV39GachaClearRewardChoices(mixedFusionSpecies.size,reward).some(c=>c.id===selected&&c.available))return;
    claimed=true;
    const choice=getV39GachaClearRewardChoices(mixedFusionSpecies.size,reward).find(c=>c.id===selected&&c.available);
    const accessory=choice?.kind==="accessory"?choice.item:null;
    const rewards=accessory?[]:buildV39GachaClearRewardChoice(units,selected,mixedFusionSpecies.size,reward);
    if(!accessory&&!rewards.length){claimed=false;return;}
    dialog.close();
    dialog.remove();
    claim(rewards,accessory);
  };
  dialog.append(confirm);
  dialog.addEventListener("cancel",event=>event.preventDefault());
  host.append(dialog);
  dialog.showModal();
}

function renderBattleMode(){
  return `<label class="v39-gacha-menu-toggle" data-v39-gacha-mode-setting>戦闘方式
    <select data-v39-gacha-mode>
      <option value="normal">通常戦（1対1）</option>
      <option value="multi">複数戦（最大3対3・試験版）</option>
    </select>
  </label>`;
}

function renderBattleTests({V39_GACHA_BATTLE_TESTS,testTerrain}){
  const choices={normal:{label:"通常テスト戦闘",allies:units},...V39_GACHA_BATTLE_TESTS};
  const picker=`<section class="v39-gacha-box-choices" aria-label="テストを選択">
    <h3>テストを選択</h3>
    <nav class="v39-gacha-box-tabs" aria-label="テストの種類">
      ${Object.entries(choices).map(([kind,{label,allies,opponents}])=>{
        const icon=kind==="large"||kind==="defense"?opponents[0]:allies[0];
        return `<button type="button" class="v39-choice" data-battle-test="${kind}" aria-pressed="${kind==="defense"}">
          ${icon?renderUnitPortrait({name:icon.race,className:icon.race,race:icon.race}):""}<b>${escapeHtml(label)}</b></button>`;
      }).join("")}
    </nav>
  </section>`;
  const settings=`<section class="v39-gacha-box-choices" data-test-settings aria-label="戦闘設定">
    <h3>戦闘設定</h3>
    <label class="v39-gacha-menu-toggle">行動順
      <select data-test-turn-order><option value="ap">AP順</option><option value="round">従来のターン制</option></select>
    </label>
    <div data-test-options="normal" hidden>
      <label class="v39-gacha-menu-toggle">先発<select data-v39-gacha-test-fighter></select></label>
      <p>選んだ先発と編成中の仲間で、AIと1戦します。</p>
    </div>
    <div data-test-options="defense terrain flight large illusion">
      <div data-test-options="defense terrain flight illusion">${renderBattleMode()}</div>
      <p data-test-options="large" hidden>戦闘方式　複数戦（3対3固定）</p>
      <label class="v39-gacha-menu-toggle" data-test-options="large" hidden>編成
        <select data-large-formation>
          ${V39_GACHA_BATTLE_TESTS.large.formations.map(({label},i)=>`<option value="${i}">${escapeHtml(label)}</option>`).join("")}
        </select>
      </label>
      <label class="v39-gacha-menu-toggle">敵の操作
        <select data-opponent><option value="manual">手動</option><option value="ai">AI</option></select>
      </label>
    </div>
    <label class="v39-gacha-menu-toggle">地形<select data-v39-gacha-test-field>
      <optgroup label="通常地形">${fieldConfig.names.map(name=>`<option>${escapeHtml(name)}</option>`).join("")}</optgroup>
      <optgroup label="神域">${fieldConfig.shrineNames.map(name=>`<option value="${escapeHtml(name)}">${escapeHtml(fieldConfig.visuals[name].label??name)}</option>`).join("")}</optgroup>
    </select></label>
    ${testTerrain.controls}
    <div data-test-options="defense terrain flight large illusion" data-test-teams aria-live="polite"></div>
    <p data-test-options="illusion" hidden>「検証・幻影」を敵の隣の空きマスに設置。敵を手動操作すると、誤認中は幻影だけが見えます。「検証・通常攻撃」で空振りすると看破します。範囲攻撃は本体の位置で判定します。</p>
    <p data-test-options="terrain" hidden>両軍ともホークが先発です。「基本」→「移動」で上昇・着地し、地形補正の変化を確認できます。味方だけ平地・森・山岳の適用Ⅰを所持します。⚙で地形を変更できます。両軍とも炎の壁・毒の領域・定常波・常闇の檻を使用できます。設置時と通過時は1倍、滞在中は手番終了・開始時に各1.5倍です。</p>
    <div data-test-options="defense">
      <p>防御役で壁・柵・結界を設置します。「骨壁」は柵です。手動では戦場の敵を選んで単体・貫通・炸裂を撃ち比べられます。編成や報酬には反映されません。</p>
    </div>
    <div data-test-options="flight" hidden>
      <p>「基本」で上昇・下降し、ターン開始時の維持APを確認できます。敵を手動にするとブラキオサウルスで「骨壁」（柵）や壁を設置できます。編成や報酬には反映されません。</p>
    </div>
    <p data-test-options="large" hidden>占有マスは横×縦です。6体の占有幅に合わせて戦場を広げます。編成や報酬には反映されません。</p>
  </section>`;
  return `<div class="v39-gacha-test-options" data-v39-gacha-page="battleTest" hidden>${renderV39TwoPanes(picker,settings)}</div>`;
}

let testTeams;
function selectBattleTest(kind){
  for(const button of screen.querySelectorAll("[data-battle-test]"))
    button.setAttribute("aria-pressed",String(button.dataset.battleTest===kind));
  for(const options of screen.querySelectorAll("[data-test-options]"))
    options.hidden=!options.dataset.testOptions.split(" ").includes(kind);
  const settings=screen.querySelector("[data-test-settings]");
  settings.scrollTop=0;
  if(kind==="normal")return;
  const {allies,opponents}=testTeams(kind,settings.querySelector("[data-v39-gacha-mode]").value==="multi",
    settings.querySelector("[data-large-formation]").selectedIndex);
  const names=team=>team.map(role=>{
    const name=escapeHtml(role.name||role.race)+" Lv"+role.level;
    if(kind!=="large")return name;
    return `<b>${name}</b><br>${escapeHtml(formatGachaBodySize(role))}`;
  }).join(kind==="large"?"<br>":" / ");
  const side=(label,team)=>`<p><b>${label}</b>${kind==="large"?"<br>":" "}${names(team)}</p>`;
  settings.querySelector("[data-test-teams]").innerHTML=side("味方",allies)+side("敵",opponents);
}

export function openV39GachaScreen({testMode=false,openTicketPreview=false,tests}={}) {
  if(screen)return true;
  const {buildV39GachaBattleTest,getV39GachaTestMagic,V39_GACHA_AREA_TESTS,V39_GACHA_BATTLE_TESTS,buildV39GachaTestMaterials,
    createV39GachaTestProgress,prepareV39GachaTestRecipeMaterials,V39_GACHA_TEST_PRESETS}=tests??{};
  testTeams=tests?.previewV39GachaTestTeams;
  if(testMode){
    const progress=createV39GachaTestProgress();
    testReturnState=captureProgress();
    restoreProgress(progress);
  }else{
    restoreProgress(emptyProgress());
  }
  const app=document.querySelector(".app");
  const previousInert=app?.inert;
  screen=document.createElement("section");
  screen.className="v39-gacha-screen";
  if(testMode)screen.dataset.gachaTest="true";
  screen.setAttribute("aria-label","召喚バトル");
  screen.innerHTML=`
    <div class="v39-gacha-view" data-v39-gacha-setup>
    ${renderV39CompactHeader({
      titleAttributes:"data-v39-gacha-heading",
      leading:renderV39IconButton({icon:"戻る",label:"戻る",attributes:"data-v39-gacha-up hidden"}),
      wallet:renderV39TicketWallet(exploration.tickets,"data-v39-gacha-wallet"),
      settings:false,trailing:renderV39IconButton({icon:"設定",label:"設定",fallback:"⚙",attributes:'data-v39-quick-settings data-v39-gacha-settings-open aria-haspopup="dialog"'}),
      helpTitle:"召喚バトル",help:V39_SCREEN_HELP_COPY.gacha
    })}
    <dialog data-v39-gacha-settings>
      <div class="v39-gacha-reward-choice v39-gacha-menu" data-settings-context hidden>
      ${renderBattleMode()}
      <div data-v39-gacha-page="base" hidden>
        <label class="v39-gacha-menu-toggle"><input type="checkbox" data-v39-gacha-revival>帰還時自動復活</label>
        <small data-v39-gacha-revival-lock hidden>探索や戦闘が進行中は変更できません。</small>
        <label class="v39-gacha-menu-toggle"><input type="checkbox" data-v39-gacha-streak-catalog>勝ち抜きで召喚表を使う</label>
      </div>
      ${renderV39IconButton({icon:"保存",label:"JSON保存",showLabel:true,attributes:"data-v39-gacha-save"})}
      <small data-v39-gacha-save-reason>ユニットを取得するとセーブできます。</small>
      <button type="button" data-v39-gacha-load>JSON読込</button>
      <input type="file" accept=".json,application/json" data-v39-gacha-file hidden>
      <button type="button" data-v39-gacha-reset>セーブリセット</button>
      <small data-v39-gacha-autosave-info>このブラウザに自動保存します。端末を移る前にJSON保存してください。</small>
      <small data-v39-gacha-file-status role="status"></small>
      ${renderV39IconButton({icon:"タイトルへ",label:"タイトルへ",showLabel:true,attributes:"data-v39-gacha-back"})}
      </div>
    </dialog>
    <section class="v39-gacha-field" aria-label="召喚バトルの表示">
      ${testMode?renderBattleTests(tests):""}
      <section class="v39-gacha-box-screen" data-v39-gacha-page="starter ticket">
        ${renderV39TwoPanes(`<section class="v39-gacha-box-choices" tabindex="0" aria-label="召喚ボックス">
          <div data-v39-gacha-page="starter"><div class="v39-gacha-section-title"><h3>通常 ★1</h3>${renderV39ScreenHelp("初回召喚",V39_SCREEN_HELP_COPY.gachaDrawBox)}</div><p>無料で20体召喚します。★1のみで、当たり枠はありません。</p></div>
          <div data-v39-gacha-page="ticket"><div class="v39-gacha-section-title"><h3>召喚ボックス</h3>${renderV39ScreenHelp("召喚ボックス",V39_SCREEN_HELP_COPY.gachaDrawBox)}</div>
            <nav class="v39-gacha-box-tabs" aria-label="召喚ボックス">${v39GachaTicketGroups.map(group=>
              `<button type="button" class="v39-choice" data-v39-gacha-box="${escapeHtml(group.id)}" aria-pressed="false"><b>${escapeHtml(group.label)}</b></button>`
            ).join("")}</nav>
            <nav class="v39-gacha-box-tabs" aria-label="星ランク">${[1,2,3].map(tier=>
              `<button type="button" class="v39-choice" data-v39-gacha-tier="${tier}" aria-pressed="false"><b>★${tier}</b></button>`
            ).join("")}</nav>
          </div>
        </section>`,`<section class="v39-gacha-banner" data-v39-gacha-banner tabindex="0" aria-label="召喚候補"></section>`,{className:"v39-gacha-box-panes"})}
        <div class="v39-pool-actions"><button data-probabilities>提供割合</button>${renderV39IconButton({icon:"一覧",label:"召喚候補一覧",showLabel:true,attributes:"data-v39-gacha-pool",fallback:"☷"})}</div>
      </section>
      <div class="v39-gacha-results" data-v39-gacha-results data-v39-gacha-page="starterResult ticketResult" aria-live="polite"></div>
      <section class="v39-gacha-base-scene" data-v39-gacha-page="base">
        ${renderSummonAtmosphere(8)}
        <div class="v39-gacha-base-leader" data-v39-gacha-leader></div>
        <p class="summon-legend" data-v39-gacha-party-summary></p>
      </section>
      <div class="v39-arena-scene" data-v39-gacha-page="arena" role="img" hidden></div>
    </section>
    <section class="v39-gacha-controls" aria-label="召喚バトルの操作">
      ${testMode?'<div class="v39-gacha-actions" data-v39-gacha-page="battleTest" hidden><button type="button" class="v39-gacha-primary v39-gacha-wide" data-start-test>戦闘開始</button></div>':""}
      <div class="v39-gacha-actions v39-gacha-primary-actions" data-v39-gacha-page="starter">
        <button type="button" data-v39-gacha-review hidden>前の結果に戻る</button>
        <button type="button" class="v39-gacha-primary" data-v39-gacha-draw>無料で${V39_GACHA_DRAW_COUNT}体召喚</button>
      </div>
      <div class="v39-gacha-actions" data-v39-gacha-page="ticket">
        <button type="button" class="v39-gacha-primary" data-v39-gacha-ticket></button>
        <button type="button" data-v39-gacha-ticket-batch aria-haspopup="dialog">まとめて召喚</button>
      </div>
      <div class="v39-gacha-actions" data-v39-gacha-page="starterResult ticketResult">
        <button type="button" data-v39-gacha-skip hidden>残りの演出をすべてスキップ</button>
        <button type="button" data-v39-gacha-result-back hidden>再召喚</button>
        <button type="button" class="v39-gacha-primary" data-v39-gacha-confirm hidden>この${V39_GACHA_DRAW_COUNT}体で始める</button>
        <button type="button" class="v39-gacha-primary v39-gacha-wide" data-v39-gacha-ticket-done hidden>拠点に戻る</button>
      </div>
      <div data-v39-resume-slot data-v39-gacha-page="base">
        ${renderV39IconButton({icon:"探索",label:"探索へ",showLabel:true,attributes:"data-v39-gacha-explore"})}
        <button type="button" data-v39-gacha-battle hidden></button>
        <button type="button" data-v39-gacha-reward hidden>報酬を受け取る</button>
      </div>
      <nav class="v39-gacha-actions v39-gacha-base-actions" data-v39-gacha-page="base" aria-label="拠点の操作">
        ${renderV39IconButton({icon:"ガチャ",label:"召喚",attributes:"data-v39-gacha-open-ticket",showLabel:true,fallback:"🎁"})}
        ${renderV39IconButton({icon:"合体",label:"合成",attributes:"data-v39-gacha-fusion",showLabel:true,fallback:"⇄"})}
        ${renderV39IconButton({icon:"部隊",label:"編成",attributes:'data-v39-gacha-base-dialog="party"',showLabel:true,fallback:"👥"})}
        ${renderV39IconButton({icon:"一覧",label:"ユニット一覧",attributes:"data-v39-gacha-list",showLabel:true,fallback:"☷"})}
        ${renderV39IconButton({icon:"手持ち物資",label:"所持品",attributes:'data-v39-gacha-base-dialog="loot"',showLabel:true,fallback:"🎒"})}
        ${renderV39IconButton({icon:"攻撃",label:"闘技場",attributes:"data-v39-gacha-arena",showLabel:true,fallback:"⚔"})}
      </nav>
      <nav class="v39-gacha-actions v39-arena-actions" data-v39-gacha-page="arena" aria-label="闘技場の対戦形式" hidden>
        ${renderV39IconButton({icon:"攻撃",label:testMode?"テスト戦闘":"3戦勝ち抜き",attributes:testMode?"data-v39-arena-streak":'data-v39-arena-streak aria-haspopup="dialog"',showLabel:true,fallback:"⚔"})}
        ${renderV39IconButton({icon:"部隊",label:"所持ユニット対戦",attributes:'data-v39-gacha-duel="owned"',showLabel:true,fallback:"👥"})}
        ${renderV39IconButton({icon:"ガチャ",label:"即席召喚対戦",attributes:'data-v39-gacha-duel="draw"',showLabel:true,fallback:"🎁"})}
      </nav>
      <div class="v39-gacha-actions v39-gacha-context-actions" data-v39-gacha-page="base">
        ${testMode?'<button type="button" data-v39-test-quick>テスト戦闘</button>':""}
        <button type="button" class="v39-gacha-wide" data-v39-gacha-abandon hidden>勝ち抜き戦をやめる</button>
        <button type="button" data-v39-gacha-starter-test>初回召喚を試す</button>
      </div>
      <small data-v39-gacha-restriction></small>
      <output data-v39-gacha-status role="status"></output>
    </section>
    <dialog class="v39-gacha-reward-choice v39-gacha-pool-dialog" aria-labelledby="v39-gacha-pool-title" data-v39-gacha-pool-dialog>
      ${settingsHeading("",'id="v39-gacha-pool-title" data-v39-gacha-pool-title')}
      <ul data-v39-gacha-pool-list></ul>
      <form method="dialog"><button type="submit" autofocus>閉じる</button></form>
    </dialog>
    <dialog class="v39-gacha-reward-choice v39-gacha-batch-dialog" aria-labelledby="v39-gacha-batch-title" data-v39-gacha-batch-dialog>
      ${settingsHeading("まとめて召喚",'id="v39-gacha-batch-title"')}
      <div class="v39-gacha-batch-count">
        <label>召喚回数 <input type="number" min="2" step="1" inputmode="numeric" data-v39-gacha-batch-count aria-describedby="v39-gacha-batch-cost"></label>
        <button type="button" class="v39-icon-button" data-v39-gacha-batch-next aria-label="次の回数に切り替える" title="次の回数に切り替える"><span aria-hidden="true">➤</span></button>
      </div>
      <output id="v39-gacha-batch-cost" data-v39-gacha-batch-cost aria-live="polite"></output>
      <div class="v39-gacha-batch-actions">
        <button type="button" data-v39-gacha-batch-cancel>取消</button>
        <button type="button" data-v39-gacha-batch-confirm>召喚</button>
      </div>
    </dialog>
    </div>`;
  const draw=screen.querySelector("[data-v39-gacha-draw]");
  const skip=screen.querySelector("[data-v39-gacha-skip]");
  const status=screen.querySelector("[data-v39-gacha-status]");
  const result=screen.querySelector("[data-v39-gacha-results]");
  const setup=screen.querySelector("[data-v39-gacha-setup]");
  let autosave=null;
  let protectSave=false;
  let lastExport=null;
  let pendingSave=Promise.resolve(true);
  let readingFile=false;
  const saveNotice=document.createElement("div");
  saveNotice.className="v39-gacha-progress-notice";
  saveNotice.setAttribute("role","alert");
  saveNotice.hidden=true;
  screen.prepend(saveNotice);
  const loading=document.createElement("div");
  loading.className="v39-gacha-progress-notice";
  loading.hidden=true;
  loading.innerHTML='<span role="status">画面を読み込み中…</span><button type="button">取消</button>';
  screen.prepend(loading);
  const entry=createV39GachaEntry(active=>{
    setup.inert=active;
    const cancel=loading.querySelector("button");
    const restoreFocus=!active&&document.activeElement===cancel;
    loading.hidden=!active;
    if(active)cancel.focus();
    else if(restoreFocus&&!setup.hidden&&setup.dataset.page==="battleTest")startTest.focus();
    else if(restoreFocus&&!setup.hidden){
      focusBattleEntry();
    }
  });
  loading.querySelector("button").onclick=()=>entry.cancel();
  function warnSave(message){
    saveNotice.textContent=message;
    saveNotice.hidden=!message||!!testReturnState;
  }
  async function loadAutosave(){
    setup.hidden=true;
    loading.hidden=false;
    const cancel=loading.querySelector("button");
    cancel.hidden=true;
    try{
      autosave=await openV39GachaAutosave();
      const json=await autosave.read();
      if(json!==undefined)restoreProgress(parseV39GachaSave(json,{throwOnError:true}));
    }catch{
      protectSave=true;
      warnSave(autosave?"自動保存を読み込めません。上書きを停止しました。JSON読込かリセットで再開できます。"
        :"自動保存を利用できません。設定からJSON保存してください。");
    }finally{
      cancel.hidden=false;
      loading.hidden=true;
      setup.hidden=false;
      showInitialPage();
    }
  }
  function save(){
    if(testMode||testReturnState)return;
    if(!autosave||protectSave){
      pendingSave=Promise.resolve(false);
      return;
    }
    // Capture now, before the next action mutates the roster or the battle.
    const writing=(async()=>{
      try{
        await autosave.write(serializeV39GachaSave(captureProgress()));
        return true;
      }catch{return false;}
    })();
    pendingSave=writing;
    writing.then(ok=>{
      if(pendingSave===writing)warnSave(ok?"":"自動保存に失敗しました。設定からJSON保存してください。");
    });
  }
  function requestExport(onSaved,prepare){
    const dialog=document.createElement("dialog");
    dialog.className="v39-gacha-reward-choice v39-gacha-batch-dialog";
    dialog.setAttribute("aria-labelledby","v39-gacha-export-title");
    dialog.innerHTML=`<h2 id="v39-gacha-export-title">セーブデータの保存</h2>
      <label for="v39-gacha-save-name">セーブ名（任意）</label>
      <input type="text" id="v39-gacha-save-name" maxlength="48" autocomplete="off" autofocus
        aria-describedby="v39-gacha-name-hint" placeholder="例　悪魔編成">
      <small id="v39-gacha-name-hint">空欄なら「召喚」と日時をファイル名に使います。</small>
      <output role="status"></output>
      <div class="v39-gacha-batch-actions">
        <button type="button" data-cancel>キャンセル</button>
        ${renderV39IconButton({icon:"保存",label:"保存",showLabel:true,attributes:"data-export"})}
      </div>`;
    const input=dialog.querySelector("input");
    const confirm=dialog.querySelector("[data-export]");
    input.onkeydown=event=>{
      if(event.key==="Enter"&&!event.isComposing){event.preventDefault();confirm.click();}
    };
    dialog.querySelector("[data-cancel]").onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    confirm.onclick=()=>{
      prepare?.();
      try{
        lastExport=downloadV39GachaSave(captureProgress(),input.value);
      }catch{
        dialog.querySelector("output").textContent="JSON保存に失敗しました。再試行してください。";
        return;
      }
      dialog.close();
      status.textContent="セーブJSONのダウンロードを開始しました。";
      onSaved();
    };
    screen.append(dialog);
    dialog.showModal();
  }
  // Keep the region active while the dialog hands off to battle and results.
  let musicScene,releaseMusic;
  function setMusicRegion(region){
    const scene=gachaBgmScene(region);
    if(scene===musicScene||!screen?.isConnected)return;
    const previous=releaseMusic;
    releaseMusic=getGameAudioController().overrideBgmScene(scene);
    musicScene=scene;
    previous?.();
  }
  const homeMusic=()=>setMusicRegion("");
  function closeScreen(){
    entry.cancel();
    autosave?.close();
    releaseMusic?.();
    musicScene=null;
    screen.remove();
    screen=null;
    if(app)app.inert=previousInert;
    window.openV39PlayModeSelection?.();
  }
  function runEntry(load,valid,open,onError){
    const host=screen;
    const page=setup.dataset.page;
    const state=captureProgress();
    const current=()=>host===screen&&!setup.hidden&&!reveal&&setup.dataset.page===page&&
      battle===state.battle&&exploration===state.exploration&&units===state.units&&selectedId===state.selectedId&&
      pendingReward===state.pendingReward&&valid();
    return entry.run(load,current,open,onError);
  }
  let reveal=null;
  function finishReveal() {
    if(!reveal)return;
    const restoreFocus=document.activeElement===skip||
      !!document.activeElement?.closest(".v39-gacha-rare-reveal");
    reveal.abort();
    reveal=null;
    for(const slot of result.querySelectorAll("[data-pending]"))slot.removeAttribute("data-pending");
    for(const effect of result.querySelectorAll(".v39-gacha-reveal-effect"))effect.remove();
    setRevealControls(false);
    result.scrollTop=0;
    if(restoreFocus)screen.querySelector("[data-v39-gacha-confirm]:not([hidden]), [data-v39-gacha-ticket-done]:not([hidden])")?.focus({preventScroll:true});
  }
  skip.addEventListener("click",finishReveal);
  draw.addEventListener("click",()=>{
    if(reveal||battle||pendingReward||exploration.starterConfirmed||setup.dataset.page!=="starter")return;
    const drawn=drawV39GachaStarterUnits(getStarterBox(),V39_GACHA_DRAW_COUNT);
    if(!drawn.length){
      status.textContent="召喚できるユニットがありません";
      return;
    }
    units=drawn;
    selectedId="";
    exploration=prepareV39GachaStarterExploration(exploration,units);
    setup.dataset.page="starterResult";
    status.textContent="";
    save();
    void animateDraw(drawn);
  });
  async function animateDraw(drawn){
    const current=new AbortController();
    reveal=current;
    render(true,new Set(drawn.map(unit=>unit.id)),drawn);
    skip.focus({preventScroll:true});
    const slots=[...result.querySelectorAll("[data-pending]")];
    try {
      for(const [index,slot] of slots.entries()){
        const unit=drawn[index];
        if(current.signal.aborted)return;
        const slotBounds=slot.getBoundingClientRect();
        const resultBounds=result.getBoundingClientRect();
        const topOffset=slotBounds.top-resultBounds.top;
        const bottomOffset=slotBounds.bottom-resultBounds.bottom;
        if(topOffset<0)result.scrollTop+=topOffset;
        else if(bottomOffset>0)result.scrollTop+=Math.min(topOffset,bottomOffset);
        await revealSlot(slot,unit.gachaRarity,current.signal);
        if(current.signal.aborted)return;
        slot.removeAttribute("data-pending");
        if(unit.gachaRarity>=3)await revealRareUnit(screen,unit,current.signal,finishReveal);
        else getGameAudioController().playSe("gachaReveal");
        if(unit.gachaRarity===1){
          const fade=slot.firstElementChild.animate([{opacity:0},{opacity:1}],{duration:180,easing:"ease-out"});
          await waitForRevealAnimation(fade,current.signal);
        }
      }
    } catch(error) {
      if(!current.signal.aborted)console.warn("[v39 gacha] reveal effect failed",error);
    } finally {
      if(reveal===current)finishReveal();
    }
  }
  const battleButton=screen.querySelector("[data-v39-gacha-battle]");
  const arenaButton=setup.querySelector("[data-v39-gacha-arena]");
  const streakButton=setup.querySelector("[data-v39-arena-streak]");
  let testOrigin="base";
  arenaButton.addEventListener("click",()=>{
    if(arenaButton.disabled||entry.pending)return;
    status.textContent="";
    showGachaPage("arena");
  });
  function focusBattleEntry(){
    const target=setup.dataset.page==="arena"
      ?setup.querySelector(".v39-arena-actions button:enabled")
      :battle?battleButton:arenaButton;
    (!target||target.disabled||target.hidden?setup.querySelector("[data-v39-gacha-settings-open]"):target).focus({preventScroll:true});
  }
  function openPool(rates){
    const dialog=screen.querySelector("[data-v39-gacha-pool-dialog]");
    const {group,tier}=getTicketSelection();
    const label=setup.dataset.page==="starter"?"初回召喚":`${group.label} ★${tier}`;
    dialog.querySelector("h2").textContent=label+(rates?" · 1回あたりの提供割合（概算）":" · 召喚候補一覧");
    for(const row of dialog.querySelectorAll("[data-rate]"))row.hidden=!rates;
    dialog.showModal();
  }
  screen.querySelector("[data-probabilities]").onclick=()=>openPool(true);
  screen.querySelector("[data-v39-gacha-pool]").addEventListener("click",()=>{
    openPool(false);
  });
  screen.querySelector("[data-v39-gacha-result-back]").addEventListener("click",()=>showGachaPage("starter"));
  screen.querySelector("[data-v39-gacha-review]").addEventListener("click",()=>{
    showGachaPage("starterResult");
    render();
  });
  screen.querySelector("[data-v39-gacha-confirm]").addEventListener("click",()=>{
    if(reveal||setup.dataset.page!=="starterResult"||!units.length)return;
    if(!exploration.starterConfirmed){
      exploration=prepareV39GachaStarterExploration(exploration,units);
      const starters=getV39GachaAutoPartyIds(units);
      exploration.parties[exploration.activeParty]=starters;
      selectedId=starters[0]??"";
      exploration.starterConfirmed=true;
    }
    save();
    showGachaPage("base");
  });
  const ticketTrigger=screen.querySelector("[data-v39-gacha-open-ticket]");
  const canDrawTickets=()=>!reveal&&!battle&&!pendingReward&&!exploration.expedition&&setup.dataset.page==="ticket";
  for(const button of screen.querySelectorAll("[data-v39-gacha-up],[data-v39-gacha-ticket-done]"))
    button.addEventListener("click",()=>{
      const page=setup.dataset.page;
      if(page==="arena")status.textContent="";
      showGachaPage(page==="battleTest"?testOrigin:"base");
      if(page==="arena")arenaButton.focus({preventScroll:true});
    });
  function selectTicket(groupId,tier){
    const resolved=resolveV39GachaTierPreview(groupId,tier);
    screen.dataset.ticketGroup=resolved.group.id;
    screen.dataset.ticketTier=String(resolved.tier);
    status.textContent="";
    setRevealControls(false);
  }
  for(const button of screen.querySelectorAll("[data-v39-gacha-box]"))
    button.addEventListener("click",()=>selectTicket(button.dataset.v39GachaBox,getTicketSelection().tier));
  for(const button of screen.querySelectorAll("[data-v39-gacha-tier]"))
    button.addEventListener("click",()=>selectTicket(getTicketSelection().group.id,Number(button.dataset.v39GachaTier)));
  function finishTicketDraw(drawn,tickets){
    exploration.tickets=tickets;
    units=[...units,...drawn];
    status.textContent=drawn.length===1?`${drawn[0].name} Lv${drawn[0].level}が加入しました。`:`${drawn.length}体が加入しました。`;
    save();
    setup.dataset.page="ticketResult";
    void animateDraw(drawn);
    return true;
  }
  ticketTrigger.addEventListener("click",()=>{
    if(reveal||battle||pendingReward||exploration.expedition||setup.dataset.page!=="base")return;
    status.textContent="";
    showGachaPage("ticket");
  });
  function drawTickets(count){
    if(!canDrawTickets())return false;
    const receipt=drawV39GachaTierTickets(getTicketBox(),exploration,units,{count,testMode});
    if(!receipt)return false;
    return finishTicketDraw(receipt.drawn,receipt.tickets);
  }
  screen.querySelector("[data-v39-gacha-ticket]").addEventListener("click",()=>drawTickets(1));
  const batchDialog=screen.querySelector("[data-v39-gacha-batch-dialog]");
  const batchCount=batchDialog.querySelector("[data-v39-gacha-batch-count]");
  const batchCost=batchDialog.querySelector("[data-v39-gacha-batch-cost]");
  const batchNext=batchDialog.querySelector("[data-v39-gacha-batch-next]");
  const batchConfirm=batchDialog.querySelector("[data-v39-gacha-batch-confirm]");
  const getBatchLimit=(box=getTicketBox())=>canDrawTickets()?getV39GachaTierTicketLimit(box,exploration,units.length,{testMode}):0;
  function updateBatchCost(){
    const box=getTicketBox();
    const max=getBatchLimit(box);
    batchCount.max=String(Math.max(2,max));
    const count=batchCount.valueAsNumber;
    const valid=Number.isInteger(count)&&count>=2&&count<=max;
    batchConfirm.disabled=!valid;
    batchConfirm.textContent=valid?`${count}回召喚`:"召喚";
    batchCost.textContent=valid
      ?`${count}回 ／ ${testMode?"チケット消費なし":`消費 ${count*box.ticketCost}枚（所持 ${exploration.tickets}枚）`}`
      :max>=2?`2〜${max}回を指定してください。`:"まとめて召喚できません。";
  }
  screen.querySelector("[data-v39-gacha-ticket-batch]").addEventListener("click",()=>{
    if(batchDialog.open||getBatchLimit()<2)return;
    batchCount.value="2";
    updateBatchCost();
    batchDialog.showModal();
    batchNext.focus();
  });
  batchCount.addEventListener("input",updateBatchCost);
  batchNext.addEventListener("click",()=>{
    const max=getBatchLimit(),count=batchCount.valueAsNumber;
    batchCount.value=String(Number.isInteger(count)&&count>=2&&count<max?count+1:2);
    updateBatchCost();
  });
  batchDialog.querySelector("[data-v39-gacha-batch-cancel]").addEventListener("click",()=>batchDialog.close());
  batchConfirm.addEventListener("click",()=>{
    if(!batchDialog.open)return;
    updateBatchCost();
    if(batchConfirm.disabled)return;
    const count=batchCount.valueAsNumber;
    batchDialog.close();
    drawTickets(count);
  });
  function returnFromExploration(){
    const returning=exploration.expedition,previous=units;
    if(!returning||returning.encounter)return;
    const tickets=(returning.loot?.tickets??0)+(returning.loot?.defeatTickets??0);
    units=returnV39GachaExploration(exploration,units);
    status.textContent=`拠点へ帰還しました。${tickets?` チケット${tickets}枚を獲得。`:""}`;
    save();
    render();
    showBankedResult(screen,returning,units,previous).addEventListener("close",homeMusic,{once:true});
  }
  function prepareExplorationBattle(){
    const encounter=exploration.expedition?.encounter;
    const members=getV39GachaParty(exploration,units);
    if(!encounter||!members.length)return false;
    battle={kind:"exploration",multiBattle:!testMode&&exploration.multiBattle,roundIndex:0,members,selectedId:members[0].id,rounds:[encounter.enemies],checkpoint:null};
    save();
    setRevealControls(false);
    return true;
  }
  function openBaseDialog(initialTab){
    if(entry.pending||reveal||battle||pendingReward)return;
    try {
      let transferred=false;
      openV39GachaExplorationDialog(screen,{initialTab,testMode,progress:exploration,units,
        onMusicRegion:setMusicRegion,
        onClosed(){if(!transferred)homeMusic();},
        save:()=>{save();setRevealControls(false);},
        start(){if(prepareExplorationBattle()){transferred=true;battleButton.click();}},
        returnToBase(){transferred=true;returnFromExploration();}
      });
    } catch(error) {
      homeMusic();
      console.error("[v39 gacha] base dialog failed",error);
      status.textContent="画面を開けませんでした。";
    }
  }
  for(const duelButton of setup.querySelectorAll("[data-v39-gacha-duel]")){
    duelButton.addEventListener("click",()=>{
      void runEntry(()=>import("./v39-gacha-duel-lobby.js"),
        ()=>setup.dataset.page==="arena"&&!duelButton.disabled,
        ({openGachaDuel})=>{
          openGachaDuel(screen,units,getV39GachaParty(exploration,units),duelButton.dataset.v39GachaDuel,message=>{
            setup.hidden=false;
            status.textContent=message;
            setRevealControls(false);
            duelButton.focus({preventScroll:true});
          });
          setup.hidden=true;
        },error=>{
          console.error("対戦ルームの起動失敗",error);
          status.textContent="対戦ルームを開けませんでした。";
        });
    });
  }
  screen.querySelector("[data-v39-gacha-explore]").addEventListener("click",()=>openBaseDialog("search"));
  for(const button of screen.querySelectorAll("[data-v39-gacha-base-dialog]"))
    button.addEventListener("click",()=>openBaseDialog(button.dataset.v39GachaBaseDialog));
  screen.querySelector("[data-v39-gacha-starter-test]").addEventListener("click",()=>{
    if(reveal||testReturnState||setup.hidden)return;
    testReturnState=captureProgress();
    saveNotice.hidden=true;
    restoreProgress({units:[],selectedId:"",mixedFusionSpecies:[],battle:null,pendingReward:"",
      exploration:normalizeV39GachaExploration(null,[],"")});
    status.textContent="";
    showGachaPage("starter");
    render();
  });
  const settings=setup.querySelector("[data-v39-gacha-settings]");
  const battleMode=settings.querySelector("[data-v39-gacha-mode]");
  const revivalSetting=settings.querySelector("[data-v39-gacha-revival]");
  const revivalLock=settings.querySelector("[data-v39-gacha-revival-lock]");
  const streakCatalogSetting=settings.querySelector("[data-v39-gacha-streak-catalog]");
  function updateGachaSettings(){
    settings.querySelector("[data-v39-gacha-autosave-info]").hidden=!!testReturnState||!autosave||protectSave;
    const locked=!!(exploration.expedition||battle||pendingReward);
    settings.querySelector("[data-v39-gacha-mode-setting]").hidden=!!testReturnState;
    battleMode.value=(battle?battle.multiBattle:exploration.multiBattle)?"multi":"normal";
    battleMode.disabled=locked||readingFile||!!testReturnState;
    revivalSetting.checked=exploration.automaticRevival;
    revivalSetting.disabled=locked||readingFile;
    revivalLock.hidden=!locked;
    streakCatalogSetting.checked=exploration.streakUseSummonCatalog;
    streakCatalogSetting.disabled=readingFile;
  }
  bindV39Settings(setup.querySelector("[data-v39-gacha-settings-open]"),{
    locked:()=>!!reveal||readingFile||!setup.isConnected||setup.hidden,
    contextDialog:settings,openGame:updateGachaSettings
  });
  battleMode.addEventListener("change",()=>{
    if(battleMode.disabled)return;
    exploration.multiBattle=battleMode.value==="multi";
    save();
    setRevealControls(false);
  });
  revivalSetting.addEventListener("change",()=>{
    if(revivalSetting.disabled)return;
    exploration.automaticRevival=revivalSetting.checked;
    save();
  });
  streakCatalogSetting.addEventListener("change",()=>{
    if(streakCatalogSetting.disabled)return;
    exploration.streakUseSummonCatalog=streakCatalogSetting.checked;
    save();
  });
  const fileInput=settings.querySelector("[data-v39-gacha-file]");
  const fileStatus=settings.querySelector("[data-v39-gacha-file-status]");
  const loadButton=settings.querySelector("[data-v39-gacha-load]");
  const resetButton=settings.querySelector("[data-v39-gacha-reset]");
  function lockSettings(locked){
    readingFile=locked;
    loadButton.disabled=resetButton.disabled=locked;
    for(const button of settings.querySelectorAll(".v39-settings-tabs button"))button.disabled=locked;
    settings.querySelector("[data-v39-gacha-save]").disabled=locked||!units.length;
    settings.querySelector("[data-v39-gacha-back]").disabled=locked;
    updateGachaSettings();
  }
  settings.addEventListener("cancel",event=>{if(readingFile)event.preventDefault();});
  setup.querySelector("[data-v39-gacha-save]").addEventListener("click",()=>{
    if(reveal||testReturnState||readingFile||!units.length)return;
    requestExport(()=>settings.close());
  });
  loadButton.addEventListener("click",()=>{
    if(!reveal&&!testReturnState&&!entry.pending&&!readingFile)fileInput.click();
  });
  fileInput.addEventListener("change",async()=>{
    const file=fileInput.files?.[0];
    fileInput.value="";
    if(!file||readingFile||testReturnState||!settings.open)return;
    const host=screen;
    lockSettings(true);
    fileStatus.textContent="読み込み中…";
    try{
      const progress=parseV39GachaSave(await file.text(),{throwOnError:true});
      if(screen!==host||!settings.open||testReturnState)return;

      if((units.length||battle||pendingReward||protectSave)&&!window.confirm("現在の進行を選択したJSONに置き換えますか？ このブラウザの自動保存も更新されます。")){
        fileStatus.textContent="読み込みを取り消しました。";return;
      }
      entry.cancel();
      const normalizedJson=serializeV39GachaSave(progress);
      restoreProgress(progress);
      lastExport=normalizedJson;
      protectSave=false;
      save();
      fileStatus.textContent="";
      settings.close();
      status.textContent="セーブJSONを読み込みました。";
      showInitialPage();
      render();
    }catch(error){
      if(screen===host)fileStatus.textContent=error instanceof Error?error.message:"ファイルを読み込めませんでした。";
    }finally{
      if(screen===host)lockSettings(false);
    }
  });
  resetButton.addEventListener("click",async()=>{
    if(reveal||testReturnState||readingFile||entry.pending)return;
    if(!window.confirm("召喚バトルの進行とこのブラウザの自動保存を削除しますか？ 保存済みのJSONファイルは削除されません。"))return;
    lockSettings(true);
    try{
      await autosave.clear();
    }catch{
      fileStatus.textContent="自動保存を削除できなかったため、リセットを中止しました。";
      return;
    }finally{lockSettings(false);}
    const cleared=clearV39GachaLegacySave();
    entry.cancel();
    restoreProgress(emptyProgress());
    pendingSave=Promise.resolve(true);
    lastExport=null;
    protectSave=false;
    warnSave("");
    fileStatus.textContent="";
    settings.close();
    status.textContent=cleared?"召喚バトルをリセットしました。":"進行をリセットしました。旧端末セーブの削除はできませんでした（自動読込はしません）。";
    showInitialPage();
    render();
  });
  screen.querySelector("[data-v39-gacha-abandon]").addEventListener("click",()=>{
    if(!battle||pendingReward||!window.confirm("進行中の勝ち抜き戦をやめて、戦闘前の編成に戻りますか？"))return;
    battle=null;
    save();
    render();
  });
  function claimPendingReward(){
    if(!pendingReward||battle||screen.querySelector("#v39-gacha-reward-choice-title"))return;
    const name=typeof pendingReward==="string"?pendingReward:"";
    chooseClearReward(screen,(rewards,accessory)=>{
      if(accessory)exploration.inventory=normalizeV39EquipmentInventory([...exploration.inventory,{item:accessory,count:1}]);
      else units=[...units,...rewards];
      pendingReward="";
      const extra=accessory?getV39EquipmentEnhancementDisplay(accessory).name:rewards[0].name+(rewards.length>1?` ×${rewards.length}`:"");
      status.textContent=`${name?`${name}、`:""}${extra}${accessory?"を獲得しました。":"が加入しました。"}`;
      save();
      render();
      focusBattleEntry();
    });
  }
  screen.querySelector("[data-v39-gacha-reward]").addEventListener("click",claimPendingReward);
  const startTest=setup.querySelector("[data-start-test]");
  const terrainSetup=testMode?tests.testTerrain.bind(setup):null;
  if(testMode){
    setup.querySelector("[data-v39-test-quick]").onclick=()=>streakButton.click();
    const presets=setup.querySelector("[data-test-settings]");
    const mode=presets.querySelector("[data-v39-gacha-mode]");
    mode.value="multi";
    const selectedTest=()=>setup.querySelector('[data-battle-test][aria-pressed="true"]').dataset.battleTest;
    const formation=presets.querySelector("[data-large-formation]");
    mode.onchange=formation.onchange=()=>selectBattleTest(selectedTest());
    selectBattleTest(selectedTest());
    for(const button of setup.querySelectorAll("[data-battle-test]"))
      button.onclick=()=>selectBattleTest(button.dataset.battleTest);
    startTest.onclick=()=>{
      if(entry.pending||setup.dataset.page!=="battleTest"||startTest.disabled)return;
      status.textContent="";
      const kind=selectedTest();
      startBattle(undefined,kind==="normal"?null:{
        formationIndex:formation.selectedIndex,
        kind,multiBattle:V39_GACHA_BATTLE_TESTS[kind].fixedMulti||mode.value==="multi",enemyAi:presets.querySelector("[data-opponent]").value==="ai"
      });
    };
  }
  battleButton.addEventListener("click",()=>{
    if(battle)startBattle();
  });
  streakButton.addEventListener("click",()=>{
    if(streakButton.disabled||reveal||entry.pending)return;
    if(testMode){
      testOrigin=setup.dataset.page;
      status.textContent="";
      showGachaPage("battleTest");
      return;
    }
    if(screen.querySelector("[data-v39-streak-difficulty]"))return;
    const dialog=document.createElement("dialog");
    dialog.className="v39-gacha-reward-choice";
    dialog.dataset.v39StreakDifficulty="";
    dialog.setAttribute("aria-labelledby","v39-streak-difficulty-title");
    dialog.innerHTML=`${settingsHeading("勝ち抜きの難易度",'id="v39-streak-difficulty-title"')}
      ${V39_GACHA_BATTLE_DIFFICULTIES.map(row=>`<button type="button" value="${row.id}">${row.label} · 初戦 Lv${row.minLevel}〜${row.maxLevel} · 完走報酬 ★${row.rewardRarity}</button>`).join("")}
      <form method="dialog"><button>戻る</button></form>`;
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    for(const button of dialog.querySelectorAll("button[value]"))button.onclick=()=>{
      if(!dialog.open)return;
      dialog.close();
      startBattle(button.value);
    };
    setup.append(dialog);
    dialog.showModal();
  });
  function startBattle(difficultyId,preset){
    if(entry.pending||setup.hidden||reveal||setup.querySelector("dialog[open]"))return;
    if(setup.dataset.page==="battleTest"){
      if(startTest.disabled)return;
    }else if(battle){
      if(battleButton.hidden)return;
    }else if(setup.dataset.page!=="arena"||streakButton.disabled)return;
    const roster=units;
    const apOrder=!(testMode&&setup.dataset.page==="battleTest"&&screen.querySelector("[data-test-turn-order]")?.value==="round");
    const testField=screen.querySelector("[data-v39-gacha-test-field]")?.value;
    const terrain=terrainSetup?tests.testTerrain.create(terrainSetup):null;
    const testFighter=screen.querySelector("[data-v39-gacha-test-fighter]")?.value;
    try{
      if(testMode&&preset){
        const {allies,opponents}=buildV39GachaBattleTest(preset.kind,preset.multiBattle,preset.formationIndex);
        const preview=createV39GachaBattlePreview(allies,allies[0].id,opponents,()=>{
          preview.remove();
          setup.hidden=false;
          startTest.focus({preventScroll:true});
        },{...preset,apOrder,terrain,showGrid:true,terrainReport:preset.kind==="terrain"?tests.renderV39TerrainTest:null,
          testMagic:getV39GachaTestMagic(),testAreas:V39_GACHA_AREA_TESTS,initialField:testField,allowShrineFields:true,backLabel:"テスト選択へ"});
        setup.hidden=true;
        screen.append(preview);
        preview.querySelector("[data-v39-gacha-back]").focus({preventScroll:true});
        return;
      }
      if(!battle){
        if(pendingReward)return;
        const leader=(testFighter&&roster.find(unit=>unit.id===testFighter&&unit.hp>0))
          ??getV39GachaParty(exploration,roster)[0]??roster.find(unit=>unit.hp>0);
        if(!leader)return;
        selectedId=leader.id;
        const useSummonCatalog=exploration.streakUseSummonCatalog;
        const rounds=buildV39GachaBattleRounds(difficultyId,Math.random,{useSummonCatalog});
        const multiBattle=!testMode&&exploration.multiBattle;
        const members=testMode?[leader,...getV39GachaParty(exploration,roster)
          .filter(unit=>unit.id!==leader.id)].slice(0,V39_GACHA_EXPLORATION.partyLimit)
          :multiBattle?getV39GachaParty(exploration,roster):roster;
        battle={roundIndex:0,multiBattle,members,selectedId,rounds:testMode?rounds.slice(0,1):rounds,checkpoint:null,
          ...(difficultyId?{difficultyId}:{}),useSummonCatalog};
        save();
      }
      function openContinuedEncounter(encounter,previousPreview){
        const members=getV39GachaParty(exploration,units);
        // Position the next opponents while the encounter is still open for party edits.
        const preview=createV39GachaBattlePreview(members,members[0].id,encounter.enemies,()=>false,
          {exploration:true,showGrid:testMode,multiBattle:!testMode&&exploration.multiBattle,initialField:encounter.field,initialWeather:encounter.weather});
        const dialog=document.createElement("dialog");
        dialog.className="v39-gacha-reward-choice";
        dialog.setAttribute("aria-labelledby","v39-expedition-next-enemies");
        dialog.innerHTML=`${settingsHeading((encounter.shrineId?v39ExplorationLocation(encounter):"次の敵")+" · "+encounter.label,'id="v39-expedition-next-enemies"')}
          ${encounter.enemies.map((enemy,index)=>renderV39UnitCard(enemy,{portrait:true,snapshot:true,
            interactive:false,showVitals:false,position:index===0?"先発":"控え"})).join("")}
          <button type="button" data-edit-party>編成変更</button>
          <button type="button" data-start-battle autofocus>戦闘開始</button>`;
        dialog.addEventListener("cancel",event=>event.preventDefault());
        dialog.addEventListener("close",()=>dialog.remove(),{once:true});
        dialog.querySelector("[data-start-battle]").onclick=()=>{
          if(!dialog.open||!prepareExplorationBattle())return;
          dialog.close();
          preview.remove();
          openRound();
        };
        dialog.querySelector("[data-edit-party]").onclick=()=>{
          if(!dialog.open)return;
          dialog.close();
          openV39GachaExplorationDialog(screen,{initialTab:"party",editEncounterOnly:true,testMode,
            progress:exploration,units,save,
            onClosed(){openContinuedEncounter(encounter,preview);}
          });
        };
        previousPreview.remove();
        screen.append(preview,dialog);
        dialog.showModal();
      }
      function openRound(){
        const {roundIndex:index,members,selectedId:initialId,rounds,checkpoint,multiBattle=false}=battle;
        const initialHistory=checkpoint?[]:exploration.pendingFusionSkillLogs??[];
        function saveRoundCheckpoint(latest){
          if(!battle)return;
          battle={...battle,checkpoint:latest};
          // Hand the pending entries to the first checkpoint exactly once.
          if(initialHistory.length&&exploration.pendingFusionSkillLogs===initialHistory)exploration.pendingFusionSkillLogs=[];
          save();
        }
        if(battle.kind==="exploration"){
          const expedition=exploration.expedition;
          const encounter=expedition?.encounter;
          if(!encounter)throw new Error("保存した探索の敵編成が見つかりません。");
          const shrine=V39_GACHA_EXPLORATION.shrines.find(row=>row.id===encounter.shrineId);
          // 洞窟専用背景の導入前は、探索先が洞窟でも戦場は山として保存されていた。
          const cave=encounter.region==="洞窟"&&encounter.field==="山";
          const initialField=cave?"洞窟":encounter.field;
          setMusicRegion(shrine?"神域":encounter.region);
          const activeCheckpoint=checkpoint&&checkpoint.field!==initialField&&
            ((shrine&&checkpoint.field===shrine.name)||(cave&&checkpoint.field===encounter.field))
            ?{...checkpoint,field:initialField}:checkpoint;
          let settled, victoryDialog;
          function settleBattle(latest){
            if(settled)return settled;
            const previous=units,prior=expedition.loot;
            const allies=latest.match.state.players[0].factionState.units;
            const battleEnd=settleV39BattleSplits(allies,members);
            const outcome=settleV39GachaExplorationBattle(exploration,units,allies,Math.random,{
              battleEnemies:testMode?[]:latest.match.state.players[1].factionState.units
            });
            units=outcome.units;
            battle=null;
            save();
            settled={...outcome,previous,prior,battleEnd};
            return settled;
          }
          function closeBattle(){
            preview.remove();
            setup.hidden=false;
            render();
          }
          function showVictory(latest){
            if(victoryDialog?.open)return;
            const {prior}=settleBattle(latest);
            const total=expedition.loot;
            const dialog=document.createElement("dialog");
            victoryDialog=dialog;
            dialog.className="v39-gacha-reward-choice";
            dialog.setAttribute("aria-labelledby","v39-expedition-victory-title");
            dialog.innerHTML=`${settingsHeading(v39ExplorationLocation(expedition)+"　勝利",'id="v39-expedition-victory-title"')}
              ${lootSummary({tickets:total.tickets-(prior?.tickets??0),
                defeatTickets:(total.defeatTickets??0)-(prior?.defeatTickets??0),items:total.items.slice(prior?.items?.length??0),
                recipes:total.recipes.filter(name=>!prior?.recipes?.includes(name))},"今回獲得 · 帰還時に入庫")}
              <output role="status"></output>
              ${expedition.finished?"":'<button type="button" data-continue autofocus>探索を続ける</button>'}
              <button type="button" data-return>拠点へ帰還</button>`;
            dialog.addEventListener("close",()=>dialog.remove(),{once:true});
            dialog.querySelector("[data-return]").onclick=()=>{
              dialog.close();
              closeBattle();
              returnFromExploration();
            };
            const continueButton=dialog.querySelector("[data-continue]");
            if(continueButton)continueButton.onclick=()=>{
              const nextEncounter=scoutV39GachaEncounter({region:expedition.region,depth:expedition.depth},exploration,units,Math.random,{testMode});
              if(!nextEncounter){
                dialog.querySelector("output").textContent="次の敵編成を作れませんでした。";
                return;
              }
              dialog.close();
              save();
              openContinuedEncounter(nextEncounter,preview);
            };
            screen.append(dialog);
            dialog.showModal();
          }
          const preview=createV39GachaBattlePreview(members,initialId,rounds[index],({checkpoint:latest,keepBattle})=>{
            if(keepBattle){
              const suspend=()=>{
                battle={...battle,checkpoint:latest};
                save();
              };
              const exit=()=>{closeBattle();homeMusic();};
              if(testMode){suspend();exit();return;}
              requestExport(exit,suspend);
              return false;
            }
            const result=settleBattle(latest);
            if(result.won){
              showVictory(latest);
              return false;
            }
            status.textContent=`全滅しました。戦闘不能は維持されます。${result.lostExp?` 出撃部隊のEXPを合計${Math.round(result.lostExp)}減らしました。`:""}`;
            closeBattle();
            showBankedResult(screen,expedition,units,result.previous,result.lostExp,result.battleEnd).addEventListener("close",homeMusic,{once:true});
          },{enemyAi:true,exploration:true,multiBattle,initialField,initialWeather:encounter.weather,checkpoint:activeCheckpoint,initialHistory,showDefeatTickets:!testMode,fixedBgmScene:gachaEncounterBgmScene(encounter,shrine),
            showGrid:testMode,allowShrineFields:testMode,allowGroundEditing:testMode,onCheckpoint:saveRoundCheckpoint,onVictory:showVictory});
          setup.hidden=true;
          screen.append(preview);
          return;
        }
        const last=index===rounds.length-1;
        const preview=createV39GachaBattlePreview(members,initialId,rounds[index],({checkpoint:latest,keepBattle,decided})=>{
          function finishRound(){
            if(decided&&!testMode)claimV39GachaRoundDefeatTickets(exploration,battle,latest.match.state.players[1].factionState.units);
            battle=!testMode&&keepBattle?{...battle,checkpoint:latest}:null;
            save();
          }
          function closeRound(){
            preview.remove();
            setup.hidden=false;
            if(battle||pendingReward)setup.dataset.page="base";
            render();
            if(!battle&&pendingReward)claimPendingReward();
            else if(testMode)startTest.focus({preventScroll:true});
            else focusBattleEntry();
          }
          if(keepBattle&&!testMode){
            requestExport(closeRound,finishRound);
            return false;
          }
          finishRound();
          closeRound();
        },{
          round:index+1,totalRounds:rounds.length,enemyAi:true,multiBattle,checkpoint,initialHistory,
          clearReward:pendingReward?(typeof pendingReward==="string"?pendingReward:"報酬の選択権"):"",
          showDefeatTickets:!testMode,fixedBgmScene:!testMode&&last?"boss":null,
          ...(testMode?{apOrder,terrain,showGrid:true,testMagic:getV39GachaTestMagic(),testAreas:V39_GACHA_AREA_TESTS,initialField:testField,allowShrineFields:true,allowGroundEditing:true,backLabel:"テスト選択へ"}:{}),
          onCheckpoint:saveRoundCheckpoint,
          onClear:last&&!testMode?latest=>{
            if(!pendingReward){
              if(battle.difficultyId)pendingReward=rollV39GachaStreakReward(battle.difficultyId,Math.random,
                {useSummonCatalog:battle.useSummonCatalog===true});
              else {
                const earned=buildV39GachaClearReward(units);
                units=[...units,earned];
                pendingReward=earned.name;
              }
            }
            battle={...battle,checkpoint:latest};
            save();
            return typeof pendingReward==="string"?pendingReward:"報酬の選択権";
          }:null,
          onNext:last?null:(battleUnits,lastActiveId,battleEnemies)=>{
            if(!testMode)claimV39GachaRoundDefeatTickets(exploration,battle,battleEnemies);
            const survivors=carryV39GachaRoster(members,battleUnits);
            const next=survivors.find(unit=>unit.id===lastActiveId&&unit.hp>0)??survivors.find(unit=>unit.hp>0);
            battle={...battle,roundIndex:index+1,members:survivors,selectedId:next.id,checkpoint:null};
            save();
            preview.remove();
            openRound();
          }
        });
        setup.hidden=true;
        screen.appendChild(preview);
        preview.querySelector("[data-v39-gacha-back]").focus({preventScroll:true});
      }
      openRound();
    }catch(error){
      homeMusic();
      console.error('[v39 gacha] battle setup failed',error);
      status.textContent='バトル画面を開けませんでした。';
      if(battle&&setup.dataset.page==="arena")setup.dataset.page="base";
      setRevealControls(!!reveal);
    }
  }
  screen.querySelector("[data-v39-gacha-fusion]").addEventListener("click",()=>{
    void runEntry(()=>import('../unit/v39-fusion-modal.js'),
      ()=>!battle&&!pendingReward&&!exploration.expedition&&units.length>=2,({openV39PrebattleFusion})=>{
      openV39PrebattleFusion({
        getPartyIds:()=>exploration.parties[exploration.activeParty],
        getKnownRecipes:()=>exploration.recipes,
        getState:()=>({gachaPreparation:true,gachaTestMode:testMode,gachaExploration:exploration.starterConfirmed,activePlayerId:'gacha-player',activeWorldId:'surface',timeline:{phase:'player',turnNumber:1},
          players:[{id:'gacha-player',factionState:{discoveredFusionKeys:exploration.discoveredFusionKeys,units:units.map((unit,x)=>({...unit,x,y:0,worldId:'surface'}))}}]}),
        ...(testMode?{testMaterials:{
          presets:V39_GACHA_TEST_PRESETS,
          addPreset(id){
            const added=buildV39GachaTestMaterials(id,units);
            units=[...units,...added];
            render();
            return added.length;
          },
          fillSlots(slots,selectedIds,mainSlot,sharedClasses,mainClassRequirement,recipe){
            const result=prepareV39GachaTestRecipeMaterials(slots,units,selectedIds,mainSlot,sharedClasses,mainClassRequirement,recipe);
            if(result){units=[...units,...result.added];render();}
            return result;
          }
        }}:{}),
        commit:(state,materials,acquired)=>{
          exploration.discoveredFusionKeys=state.players[0].factionState.discoveredFusionKeys;
          exploration.inventory=normalizeV39EquipmentInventory([...exploration.inventory,...(state.players[0].factionState.gachaReturnedAccessories??[]).map(item=>({item,count:1}))]);
          mixedFusionSpecies=collectV39GachaMixedFusionSpecies(mixedFusionSpecies,materials);
          units=state.players[0].factionState.units.map(unit=>unit.id===state.players[0].factionState.selectedUnitId
            ? {...unit,gachaRarity:unit.gachaRarity??null,ap:unit.maxAp,currentAp:unit.maxAp}:unit);
          const resultId=state.players[0].factionState.selectedUnitId;
          if(!acquired.expFusion)inheritV39GachaFusionSlots(exploration,materials,resultId);
          if(!units.some(unit=>unit.id===selectedId))selectedId='';
          const recipe=units.find(unit=>unit.id===resultId)?.fusionGrowth?.recipeName;
          if(recipe)exploration.recipes=[...new Set([...exploration.recipes,recipe])];
          recordV39GachaFusionSkillLog(exploration,acquired);
          exploration=normalizeV39GachaExploration(exploration,units,selectedId);
          save();
          render();
        }
      });
    },error=>{
      console.error('[v39 gacha] fusion setup failed',error);
      status.textContent='合成画面を開けませんでした。';
    });
  });
  screen.querySelector("[data-v39-gacha-list]").addEventListener("click",()=>{
    if(units.length)window.openV39CharacterModal?.({roster:units,party:exploration.parties[exploration.activeParty].filter(id=>id!==null),
      equipAllowed:unit=>!!unit&&!unit.splitBody?.generated&&!unit.summon&&!exploration.expedition&&!battle&&!pendingReward,
      equip:exploration.expedition||battle||pendingReward?undefined:(unitId,onUpdated)=>{
        if(exploration.expedition||battle||pendingReward)return;
        openV39GachaExplorationDialog(screen,{initialTab:"loot",initialAccessoryUnitId:unitId,testMode,progress:exploration,units,
          save:()=>{save();setRevealControls(false);},
          onClosed:next=>onUpdated?.(next)});
      }
    });
  });
  setup.querySelector("[data-v39-gacha-back]").addEventListener("click",async()=>{
    if(reveal||readingFile)return;
    if(!testMode&&!testReturnState){
      lockSettings(true);
      const saved=await pendingSave;
      lockSettings(false);
      if(!saved){
        let exported=false;
        try{exported=lastExport===serializeV39GachaSave(captureProgress());}catch{}
        if(!exported&&!window.confirm("自動保存されていない進行があります。JSONを保存せずに離れますか？"))return;
      }
    }
    settings.close();
    if(testReturnState&&!testMode){
      restoreProgress(testReturnState);
      testReturnState=null;
      saveNotice.hidden=!saveNotice.textContent;
      status.textContent="";
      showGachaPage("base");
      render();
      return;
    }
    if(testMode){
      restoreProgress(testReturnState);
      testReturnState=null;
    }else{
      restoreProgress(emptyProgress());
    }
    closeScreen();
  });
  function emptyProgress(){
    return {units:[],selectedId:"",mixedFusionSpecies:[],battle:null,pendingReward:"",
      exploration:normalizeV39GachaExploration(null,[],"")};
  }
  function showInitialPage(){
    showGachaPage(exploration.starterConfirmed||battle||exploration.expedition||pendingReward?"base":units.length?"starterResult":"starter");
    if(setup.dataset.page==="starterResult")render();
  }
  if(app)app.inert=true;
  document.body.appendChild(screen);
  homeMusic();
  if(testMode)showInitialPage();
  else void loadAutosave();
  if(testMode&&openTicketPreview)ticketTrigger.click();
  return true;
}
