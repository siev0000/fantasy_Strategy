import { escapeHtml } from "../../lib/escape-html.js";
import {getGameAudioController} from "../../lib/audio-player.js";
import {buildV39GachaBattleRounds,buildV39GachaClearReward,buildV39GachaClearRewardChoice,
  carryV39GachaRoster,collectV39GachaMixedFusionSpecies,drawV39GachaUnits,getV39GachaClearRewardChoices,getV39GachaPoolEntries,
  V39_GACHA_DRAW_COUNT,V39_GACHA_UNIT_LEVEL} from "../../lib/v39-gacha-rules.js";
import {resolveMonsterSheetArtwork} from "../../lib/monster-sheet-artwork.js";
import {resolveEnemyArtwork,resolveUnitArtwork} from "../../lib/map-entity-artwork.js";
import {readV39GachaSave,writeV39GachaSave} from "../../lib/v39-gacha-save.js";
import {drawV39GachaTicketUnit,getV39GachaParty,normalizeV39GachaExploration,returnV39GachaExploration,
  settleV39GachaExplorationBattle,V39_GACHA_EXPLORATION} from "../../lib/v39-gacha-exploration.js";
import {openV39GachaExplorationDialog} from "./v39-gacha-exploration-dialog.js";
import baseBackground from "../../../../assets/images/background/scenery/settlement/village/村_背景.webp";
import gatherLight from "../../../../assets/effect/アニメーション追記/ガチャ・光の収束-v1.webp";
import goldReveal from "../../../../assets/effect/アニメーション追記/ガチャ・金色確定-v1.webp";
import rainbowReveal from "../../../../assets/effect/アニメーション追記/ガチャ・虹色確定-v1.webp";
import "../unit/v39-named-weapon-presentation.css";
import "./v39-gacha-screen.css";
import {renderV39UnitCard} from "../unit/v39-unit-card.js";
import {renderV39ScreenIcon,renderV39IconButton} from "./v39-screen-icons.js";
import {renderV39CompactHeader,renderV39TicketWallet,renderV39TwoPanes} from "./v39-screen-layout.js";
import {V39_SCREEN_HELP_COPY} from "./v39-screen-help-copy.js";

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
let saveLoaded=false;
let testReturnState=null;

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
  screen.querySelector(`[data-v39-gacha-page~="${page}"] button:not([disabled]):not([hidden])`)?.focus({preventScroll:true});
}

function render(revealing=false,revealIds,displayUnits=units) {
  const result=screen.querySelector("[data-v39-gacha-results]");
  const showResults=screen.querySelector("[data-v39-gacha-setup]").dataset.page.endsWith("Result");
  result.innerHTML=showResults?displayUnits.map(unit=>`<div class="v39-gacha-slot"${revealing&&revealIds.has(unit.id)?" data-pending":""}>${renderResultCard(unit,true)}</div>`).join(""):"";
  result.scrollTop=0;
  setRevealControls(revealing);
}

function setRevealControls(revealing) {
  const page=screen.querySelector("[data-v39-gacha-setup]").dataset.page;
  for(const panel of screen.querySelectorAll("[data-v39-gacha-page]"))
    panel.hidden=!panel.dataset.v39GachaPage.split(" ").includes(page);
  const field=screen.querySelector(".v39-gacha-field");
  if(page==="base")field.tabIndex=0;
  else field.removeAttribute("tabindex");
  const selecting=page==="starter"||page==="ticket";
  const result=screen.querySelector("[data-v39-gacha-results]");
  result.inert=revealing;
  result.setAttribute("aria-busy",String(revealing));
  screen.querySelector("[data-v39-gacha-wallet]").textContent=`${exploration.tickets}枚`;
  const heading=page==="base"?"待機拠点"
    :page==="ticket"?"チケットガチャ":page.endsWith("Result")?"ガチャ結果":"初回ガチャ";
  screen.querySelector("[data-v39-gacha-heading]").textContent=heading+(testReturnState?"（テスト）":"");
  screen.querySelector("[data-v39-gacha-up]").hidden=page!=="ticket";
  screen.querySelector("[data-v39-gacha-review]").hidden=page!=="starter"||!units.length;
  screen.querySelector("[data-v39-gacha-result-back]").hidden=revealing||page!=="starterResult";
  screen.querySelector("[data-v39-gacha-confirm]").hidden=revealing||page!=="starterResult";
  screen.querySelector("[data-v39-gacha-ticket-done]").hidden=revealing||page!=="ticketResult";
  const locked=!!battle||!!pendingReward;
  const draw=screen.querySelector("[data-v39-gacha-draw]");
  draw.disabled=locked||exploration.starterConfirmed;
  const ticket=screen.querySelector("[data-v39-gacha-ticket]");
  ticket.disabled=locked||!!exploration.expedition||exploration.tickets<V39_GACHA_EXPLORATION.ticketCost;
  ticket.textContent=`1体引く（${V39_GACHA_EXPLORATION.ticketCost}枚）`;
  if(selecting){
    const box=V39_GACHA_EXPLORATION.drawBoxes.find(row=>row.id===exploration.drawBox);
    for(const button of screen.querySelectorAll("[data-v39-gacha-box]"))
      button.setAttribute("aria-pressed",String(button.dataset.v39GachaBox===box.id));
    const banner=screen.querySelector("[data-v39-gacha-banner]");
    if(banner.dataset.box!==box.id){
      const entries=getV39GachaPoolEntries(box.rarities);
      banner.dataset.box=box.id;
      banner.scrollTop=0;
      banner.innerHTML=`<h3>排出ユニット · ${entries.length}種</h3><ul class="v39-gacha-pool-grid">${entries.map(row=>`<li>${renderV39UnitCard({...row,gachaRarity:row.rarity},{layout:"tile",snapshot:true,interactive:false,showLevel:false,showVitals:false,showRarity:true,dead:false})}</li>`).join("")||"<li>抽選できるユニットがありません。</li>"}</ul>`;
      screen.querySelector("[data-v39-gacha-pool-list]").innerHTML=entries.length
        ?entries.map(row=>`<li><span aria-label="レア度${row.rarity}">★${row.rarity}</span> ${escapeHtml(row.name)}</li>`).join("")
        :"<li>抽選できるユニットがありません。</li>";
      screen.querySelector("[data-v39-gacha-pool-title]").textContent=`${box.label}の排出一覧`;
      screen.querySelector("[data-v39-gacha-pool]").disabled=!entries.length;
    }
    if(screen.querySelector("[data-v39-gacha-pool]").disabled)draw.disabled=ticket.disabled=true;
  }
  screen.querySelector("[data-v39-gacha-list]").disabled=locked||!units.length;
  screen.querySelector("[data-v39-gacha-fusion]").disabled=locked||!!exploration.expedition||units.length<2;
  screen.querySelector("[data-v39-gacha-open-ticket]").disabled=locked||!!exploration.expedition;
  const battleButton=screen.querySelector("[data-v39-gacha-battle]");
  battleButton.disabled=!battle&&(!!pendingReward||!units.some(unit=>unit.hp>0));
  battleButton.hidden=!battle&&(!!pendingReward||exploration.started);
  battleButton.textContent=battle?.kind==="exploration"?"探索戦闘を再開":battle?`第${battle.roundIndex+1}戦を再開`:"3戦勝ち抜き";
  const explore=screen.querySelector("[data-v39-gacha-explore]");
  explore.hidden=locked;
  explore.disabled=!units.length;
  const exploreLabel=exploration.expedition?"探索を再開・帰還":"探索先を選ぶ";
  explore.title=exploreLabel;
  explore.setAttribute("aria-label",exploreLabel);
  explore.classList.toggle("v39-icon-button",!exploration.expedition);
  explore.innerHTML=exploration.expedition?escapeHtml(exploreLabel):`<span aria-hidden="true">${renderV39ScreenIcon("探索")}</span>`;
  for(const button of screen.querySelectorAll("[data-v39-gacha-base-dialog]"))
    button.disabled=locked||!units.length;
  if(page==="base"){
    const party=getV39GachaParty(exploration,units);
    const leader=party[0];
    screen.querySelector("[data-v39-gacha-leader]").innerHTML=leader?renderV39UnitCard(leader,{layout:"tile",portrait:true,snapshot:true,interactive:false,showVitals:false,status:"先発"}):"";
    screen.querySelector("[data-v39-gacha-party-summary]").textContent=leader
      ? `編成${exploration.activeParty+1} · ${party.length}体`:"出撃ユニットを編成してください。";
  }
  screen.querySelector("[data-v39-gacha-abandon]").hidden=!battle||!!pendingReward||battle.kind==="exploration";
  screen.querySelector("[data-v39-gacha-reward]").hidden=!pendingReward||!!battle;
  const saveButton=screen.querySelector("[data-v39-gacha-save]");
  saveButton.hidden=!!testReturnState;
  saveButton.disabled=revealing||!units.length;
  screen.querySelector("[data-v39-gacha-starter-test]").hidden=!!testReturnState;
  screen.querySelector("[data-v39-gacha-skip]").hidden=!revealing;
  const back=screen.querySelector("[data-v39-gacha-setup] [data-v39-gacha-back]");
  back.disabled=revealing;
  back.setAttribute("aria-label",testReturnState?"テスト終了":"タイトルへ");
  back.title=back.getAttribute("aria-label");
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

async function revealRareUnit(host, unit, signal) {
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
    <button type="button" autofocus>タップで次へ</button>`;
  dialog.querySelector("strong").textContent=unit.name;
  dialog.querySelector("p").textContent=[
    `★${unit.gachaRarity}`,unit.raceOnly?"":unit.className,`Lv${V39_GACHA_UNIT_LEVEL}`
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

function chooseClearReward(host,claim) {
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-reward-choice";
  dialog.setAttribute("aria-labelledby","v39-gacha-reward-choice-title");
  dialog.innerHTML='<h2 id="v39-gacha-reward-choice-title">追加報酬を選ぶ</h2>';
  const choices=getV39GachaClearRewardChoices(mixedFusionSpecies.size);
  for(const choice of choices){
    const button=document.createElement("button");
    button.type="button";
    button.disabled=!choice.available;
    button.textContent=choice.species+(choice.count>1?` ×${choice.count}`:"");
    if(!choice.available){
      const condition=document.createElement("small");
      condition.textContent=`異種族合体に使った種族 ${mixedFusionSpecies.size}/${choice.mixedSpeciesRequired}`;
      button.append(condition);
    }else{
      button.addEventListener("click",()=>{
        if(!dialog.open)return;
        const rewards=buildV39GachaClearRewardChoice(units,choice.id,mixedFusionSpecies.size);
        if(!rewards.length)return;
        dialog.close();
        dialog.remove();
        claim(rewards);
      });
    }
    dialog.append(button);
  }
  dialog.addEventListener("cancel",event=>event.preventDefault());
  host.append(dialog);
  dialog.showModal();
}

export function openV39GachaScreen() {
  if(screen)return true;
  if(!saveLoaded){
    saveLoaded=true;
    const saved=readV39GachaSave();
    if(saved)restoreProgress(saved);
  }
  const app=document.querySelector(".app");
  const previousInert=app?.inert;
  screen=document.createElement("section");
  screen.className="v39-gacha-screen";
  screen.setAttribute("aria-label","ガチャバトル");
  screen.innerHTML=`
    <div class="v39-gacha-view" data-v39-gacha-setup>
    ${renderV39CompactHeader({titleAttributes:"data-v39-gacha-heading",leading:renderV39IconButton({icon:"戻る",label:"拠点へ",attributes:"data-v39-gacha-up hidden"}),wallet:renderV39TicketWallet(exploration.tickets,"data-v39-gacha-wallet"),trailing:renderV39IconButton({icon:"保存",label:"セーブ",attributes:"data-v39-gacha-save"})+renderV39IconButton({icon:"タイトルへ",label:"タイトルへ",attributes:"data-v39-gacha-back"}),helpTitle:"ガチャバトル",help:V39_SCREEN_HELP_COPY.gacha})}
    <section class="v39-gacha-field" aria-label="ガチャバトルの表示">
      <section class="v39-gacha-box-screen" data-v39-gacha-page="starter ticket">
        ${renderV39TwoPanes(`<section class="v39-gacha-box-choices" tabindex="0" aria-label="排出ボックス"><h3>排出ボックス</h3><nav class="v39-gacha-box-tabs" aria-label="排出ボックス">${V39_GACHA_EXPLORATION.drawBoxes.map(box=>{
          const entries=getV39GachaPoolEntries(box.rarities);
          const representativeName={standard:"スライム",beasts:"タイガー","celestials-demons":"エンジェル"}[box.id];
          const representative=entries.find(row=>row.name===representativeName)??entries[0];
          const rarities=[...new Set(entries.map(row=>row.rarity))].sort((a,b)=>a-b);
          return `<button type="button" class="v39-choice" data-v39-gacha-box="${escapeHtml(box.id)}" aria-pressed="false">${representative?renderUnitPortrait(representative):'<span aria-hidden="true">◇</span>'}<b>${escapeHtml(box.label)}</b><small>${rarities.map(r=>"★"+r).join(" / ")}</small></button>`;
        }).join("")}</nav></section>`,`<section class="v39-gacha-banner" data-v39-gacha-banner tabindex="0" aria-label="排出候補"></section>`,{className:"v39-gacha-box-panes"})}
        ${renderV39IconButton({icon:"一覧",label:"排出一覧（詳細）",attributes:"data-v39-gacha-pool",fallback:"☷"})}
      </section>
      <div class="v39-gacha-results" data-v39-gacha-results data-v39-gacha-page="starterResult ticketResult" aria-live="polite"></div>
      <section class="v39-gacha-base-scene" data-v39-gacha-page="base" style="--gacha-base-background:url(&quot;${escapeHtml(baseBackground)}&quot;)">
        <div class="v39-gacha-base-leader" data-v39-gacha-leader></div>
        <p data-v39-gacha-party-summary></p>
      </section>
    </section>
    <section class="v39-gacha-controls" aria-label="ガチャバトルの操作">
      <div class="v39-gacha-actions v39-gacha-primary-actions" data-v39-gacha-page="starter">
        <button type="button" data-v39-gacha-review hidden>前の結果に戻る</button>
        <button type="button" class="v39-gacha-primary" data-v39-gacha-draw>無料で${V39_GACHA_DRAW_COUNT}体引く</button>
      </div>
      <div class="v39-gacha-actions v39-gacha-primary-actions" data-v39-gacha-page="ticket">
        <button type="button" class="v39-gacha-primary" data-v39-gacha-ticket></button>
      </div>
      <div class="v39-gacha-actions" data-v39-gacha-page="starterResult ticketResult">
        <button type="button" data-v39-gacha-skip hidden>演出をスキップ</button>
        <button type="button" data-v39-gacha-result-back hidden>引き直す</button>
        <button type="button" class="v39-gacha-primary" data-v39-gacha-confirm hidden>この${V39_GACHA_DRAW_COUNT}体で始める</button>
        <button type="button" class="v39-gacha-primary v39-gacha-wide" data-v39-gacha-ticket-done hidden>拠点に戻る</button>
      </div>
      <nav class="v39-gacha-actions v39-gacha-base-actions" data-v39-gacha-page="base" aria-label="拠点の操作">
        ${renderV39IconButton({icon:"部隊",label:"編成",attributes:"data-v39-gacha-base-dialog=\"party\"",fallback:"👥"})}
        <button type="button" class="v39-gacha-primary" data-v39-gacha-explore>探索先を選ぶ</button>
        <button type="button" class="v39-gacha-wide" data-v39-gacha-battle></button>
        <button type="button" class="v39-gacha-primary v39-gacha-wide" data-v39-gacha-reward hidden>報酬を受け取る</button>
        <button type="button" class="v39-gacha-wide" data-v39-gacha-abandon hidden>勝ち抜き戦をやめる</button>
        ${renderV39IconButton({icon:"合体",label:"合体",attributes:"data-v39-gacha-fusion",fallback:"⇄"})}
        ${renderV39IconButton({icon:"ガチャ",label:"ガチャ",attributes:"data-v39-gacha-open-ticket",fallback:"🎁"})}
        ${renderV39IconButton({icon:"一覧",label:"ユニット一覧",attributes:"data-v39-gacha-list",fallback:"☷"})}
        ${renderV39IconButton({icon:"手持ち物資",label:"所持品・レシピ",attributes:"data-v39-gacha-base-dialog=\"loot\"",fallback:"🎒"})}
        <button type="button" data-v39-gacha-starter-test>初回ガチャを試す</button>
      </nav>
      <output data-v39-gacha-status role="status"></output>
    </section>
    <dialog class="v39-gacha-reward-choice v39-gacha-pool-dialog" aria-labelledby="v39-gacha-pool-title" data-v39-gacha-pool-dialog>
      <h2 id="v39-gacha-pool-title" data-v39-gacha-pool-title></h2>
      <ul data-v39-gacha-pool-list></ul>
      <form method="dialog"><button type="submit" autofocus>閉じる</button></form>
    </dialog>
    </div>`;
  const draw=screen.querySelector("[data-v39-gacha-draw]");
  const skip=screen.querySelector("[data-v39-gacha-skip]");
  const status=screen.querySelector("[data-v39-gacha-status]");
  const result=screen.querySelector("[data-v39-gacha-results]");
  const setup=screen.querySelector("[data-v39-gacha-setup]");
  function save({announce=false}={}){
    if(testReturnState)return true;
    const saved=writeV39GachaSave(captureProgress());
    if(!saved)status.textContent="端末にセーブできませんでした。";
    else if(announce)status.textContent="進行を端末にセーブしました。";
    return saved;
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
    const box=V39_GACHA_EXPLORATION.drawBoxes.find(row=>row.id===exploration.drawBox);
    const drawn=drawV39GachaUnits({rarities:box.rarities});
    if(!drawn.length){
      status.textContent="抽選できるユニットがありません";
      return;
    }
    units=drawn;
    selectedId="";
    exploration=normalizeV39GachaExploration({...exploration,parties:null},units,"");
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
        if(unit.gachaRarity>=3)await revealRareUnit(screen,unit,current.signal);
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
  for(const button of screen.querySelectorAll("[data-v39-gacha-box]")){
    button.addEventListener("click",()=>{
      exploration.drawBox=button.dataset.v39GachaBox;
      status.textContent="";
      if(units.length)save();
      setRevealControls(false);
    });
  }
  screen.querySelector("[data-v39-gacha-pool]").addEventListener("click",()=>{
    screen.querySelector("[data-v39-gacha-pool-dialog]").showModal();
  });
  screen.querySelector("[data-v39-gacha-result-back]").addEventListener("click",()=>showGachaPage("starter"));
  screen.querySelector("[data-v39-gacha-review]").addEventListener("click",()=>{
    showGachaPage("starterResult");
    render();
  });
  screen.querySelector("[data-v39-gacha-confirm]").addEventListener("click",()=>{
    if(reveal||setup.dataset.page!=="starterResult"||units.length!==V39_GACHA_DRAW_COUNT)return;
    exploration.starterConfirmed=true;
    selectedId=getV39GachaParty(exploration,units)[0]?.id??"";
    save();
    showGachaPage("base");
  });
  screen.querySelector("[data-v39-gacha-open-ticket]").addEventListener("click",()=>{
    status.textContent="";
    showGachaPage("ticket");
  });
  for(const button of screen.querySelectorAll("[data-v39-gacha-up],[data-v39-gacha-ticket-done]"))
    button.addEventListener("click",()=>showGachaPage("base"));
  screen.querySelector("[data-v39-gacha-ticket]").addEventListener("click",()=>{
    if(reveal||battle||pendingReward||setup.dataset.page!=="ticket")return;
    const unit=drawV39GachaTicketUnit(exploration,units);
    if(!unit){
      status.textContent="抽選できるユニットがありません。";
      return;
    }
    exploration.tickets-=V39_GACHA_EXPLORATION.ticketCost;
    units=[...units,unit];
    status.textContent=`${unit.name} Lv${unit.level}が加入しました。`;
    save();
    setup.dataset.page="ticketResult";
    void animateDraw([unit]);
  });
  function openBaseDialog(initialTab){
    if(reveal||battle||pendingReward)return;
    openV39GachaExplorationDialog(screen,{initialTab,
      progress:exploration,units,save:()=>{save();setRevealControls(false);},
      updateUnits(next){units=next;save();render();},
      start(){
        const encounter=exploration.expedition?.encounter;
        const members=getV39GachaParty(exploration,units);
        if(!encounter||!members.length)return;
        battle={kind:"exploration",roundIndex:0,members,selectedId:members[0].id,rounds:[encounter.enemies],checkpoint:null};
        save();
        setRevealControls(false);
        battleButton.click();
      },
      returnToBase(){
        const tickets=exploration.expedition?.loot?.tickets??0;
        units=returnV39GachaExploration(exploration,units);
        status.textContent=`拠点へ帰還しました。${tickets?` チケット${tickets}枚を獲得。`:""}`;
        save();
        render();
      }
    });
  }
  screen.querySelector("[data-v39-gacha-explore]").addEventListener("click",()=>openBaseDialog("search"));
  for(const button of screen.querySelectorAll("[data-v39-gacha-base-dialog]"))
    button.addEventListener("click",()=>openBaseDialog(button.dataset.v39GachaBaseDialog));
  screen.querySelector("[data-v39-gacha-starter-test]").addEventListener("click",()=>{
    if(reveal||testReturnState||setup.hidden)return;
    testReturnState=captureProgress();
    restoreProgress({units:[],selectedId:"",mixedFusionSpecies:[],battle:null,pendingReward:"",
      exploration:normalizeV39GachaExploration(null,[],"")});
    status.textContent="";
    showGachaPage("starter");
    render();
  });
  screen.querySelector("[data-v39-gacha-save]").addEventListener("click",()=>save({announce:true}));
  screen.querySelector("[data-v39-gacha-abandon]").addEventListener("click",()=>{
    if(!battle||pendingReward||!window.confirm("進行中の勝ち抜き戦をやめて、戦闘前の編成に戻りますか？"))return;
    battle=null;
    save();
    render();
  });
  function claimPendingReward(){
    if(!pendingReward||battle)return;
    const name=pendingReward;
    chooseClearReward(screen,rewards=>{
      units=[...units,...rewards];
      pendingReward="";
      const extra=rewards[0].name+(rewards.length>1?` ×${rewards.length}`:"");
      status.textContent=`${name}、${extra}が加入しました。`;
      save();
      render();
      battleButton.focus({preventScroll:true});
    });
  }
  screen.querySelector("[data-v39-gacha-reward]").addEventListener("click",claimPendingReward);
  battleButton.addEventListener("click",async()=>{
    const host=screen;
    const roster=units;
    battleButton.disabled=true;
    try{
      const {createV39GachaBattlePreview}=await import('./v39-gacha-battle-preview.js');
      if(screen!==host||setup.hidden||reveal||units!==roster)return;
      if(!battle){
        if(pendingReward)return;
        const leader=getV39GachaParty(exploration,roster)[0]??roster.find(unit=>unit.hp>0);
        if(!leader)return;
        selectedId=leader.id;
        battle={roundIndex:0,members:roster,selectedId,rounds:buildV39GachaBattleRounds(),checkpoint:null};
        save();
      }
      function openRound(){
        const {roundIndex:index,members,selectedId:initialId,rounds,checkpoint}=battle;
        if(battle.kind==="exploration"){
          const expedition=exploration.expedition;
          const encounter=expedition?.encounter;
          if(!encounter)throw new Error("保存した探索の敵編成が見つかりません。");
          const preview=createV39GachaBattlePreview(members,initialId,rounds[index],({checkpoint:latest,keepBattle})=>{
            if(keepBattle)battle={...battle,checkpoint:latest};
            else{
              const allies=latest.match.state.players[0].factionState.units;
              const outcome=settleV39GachaExplorationBattle(exploration,units,allies);
              units=outcome.units;
              status.textContent=outcome.won?"勝利。地域探索から続けるか、帰還して報酬を受け取れます。"
                :`全滅しました。戦闘不能は維持されます。${outcome.lostExp?` 出撃部隊のEXPを合計${Math.round(outcome.lostExp)}減らしました。`:""}`;
              battle=null;
            }
            save();
            preview.remove();
            setup.hidden=false;
            render();
            if(!keepBattle&&exploration.expedition)openBaseDialog("search");
          },{enemyAi:true,exploration:true,initialField:encounter.field,checkpoint,
            onCheckpoint(latest){battle={...battle,checkpoint:latest};save();}});
          setup.hidden=true;
          screen.append(preview);
          return;
        }
        const last=index===rounds.length-1;
        const preview=createV39GachaBattlePreview(members,initialId,rounds[index],({checkpoint:latest,keepBattle})=>{
          battle=keepBattle?{...battle,checkpoint:latest}:null;
          save();
          preview.remove();
          setup.hidden=false;
          render();
          if(!battle&&pendingReward)claimPendingReward();
          else battleButton.focus({preventScroll:true});
        },{
          round:index+1,totalRounds:rounds.length,enemyAi:true,checkpoint,clearReward:pendingReward,
          onCheckpoint(latest){
            battle={...battle,checkpoint:latest};
            save();
          },
          onClear:last?latest=>{
            if(!pendingReward){
              const earned=buildV39GachaClearReward(units);
              units=[...units,earned];
              pendingReward=earned.name;
            }
            battle={...battle,checkpoint:latest};
            save();
            return pendingReward;
          }:null,
          onNext:last?null:(battleUnits,lastActiveId)=>{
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
      console.error('[v39 gacha] battle setup failed',error);
      status.textContent='バトル画面を開けませんでした。';
    }finally{setRevealControls(!!reveal);}
  });
  screen.querySelector("[data-v39-gacha-fusion]").addEventListener("click",async()=>{
    const host=screen;
    const roster=units;
    try{
      const {openV39PrebattleFusion}=await import('../unit/v39-fusion-modal.js');
      if(host!==screen||setup.hidden||reveal||battle||pendingReward||exploration.expedition||units!==roster||units.length<2)return;
      openV39PrebattleFusion({
        getState:()=>({gachaPreparation:true,gachaExploration:exploration.starterConfirmed,activePlayerId:'gacha-player',activeWorldId:'surface',timeline:{phase:'player',turnNumber:1},
          players:[{id:'gacha-player',factionState:{units:units.map((unit,x)=>({...unit,x,y:0,worldId:'surface'}))}}]}),
        commit:(state,materials)=>{
          mixedFusionSpecies=collectV39GachaMixedFusionSpecies(mixedFusionSpecies,materials);
          units=state.players[0].factionState.units.map(unit=>unit.id===state.players[0].factionState.selectedUnitId
            ? {...unit,gachaRarity:unit.gachaRarity??null,ap:unit.maxAp,currentAp:unit.maxAp}:unit);
          if(!units.some(unit=>unit.id===selectedId))selectedId='';
          const recipe=units.find(unit=>unit.id===state.players[0].factionState.selectedUnitId)?.fusionGrowth?.recipeName;
          if(recipe)exploration.recipes=[...new Set([...exploration.recipes,recipe])];
          exploration=normalizeV39GachaExploration(exploration,units,selectedId);
          save();
          render();
        }
      });
    }catch(error){
      console.error('[v39 gacha] fusion setup failed',error);
      status.textContent='合体画面を開けませんでした。';
    }
  });
  screen.querySelector("[data-v39-gacha-list]").addEventListener("click",()=>{
    if(units.length)window.openV39CharacterModal?.({roster:units});
  });
  setup.querySelector("[data-v39-gacha-back]").addEventListener("click",()=>{
    if(testReturnState){
      restoreProgress(testReturnState);
      testReturnState=null;
      status.textContent="";
      showGachaPage("base");
      render();
      return;
    }
    reveal?.abort();
    reveal=null;
    if(units.length)save();
    screen.remove();
    screen=null;
    if(app)app.inert=previousInert;
    window.openV39PlayModeSelection?.();
  });
  if(app)app.inert=true;
  document.body.appendChild(screen);
  showGachaPage(exploration.starterConfirmed||battle||exploration.expedition||pendingReward?"base":units.length?"starterResult":"starter");
  if(setup.dataset.page==="starterResult")render();
  return true;
}
