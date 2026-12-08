import { escapeHtml } from "../../lib/escape-html.js";
import {getGameAudioController} from "../../lib/audio-player.js";
import {buildV39GachaBattleRounds,buildV39GachaClearReward,buildV39GachaClearRewardChoice,
  carryV39GachaRoster,collectV39GachaMixedFusionSpecies,drawV39GachaUnits,getV39GachaClearRewardChoices,
  V39_GACHA_DRAW_COUNT,V39_GACHA_UNIT_LEVEL} from "../../lib/v39-gacha-rules.js";
import {resolveMonsterSheetArtwork} from "../../lib/monster-sheet-artwork.js";
import {resolveEnemyArtwork,resolveUnitArtwork} from "../../lib/map-entity-artwork.js";
import {readV39GachaSave,writeV39GachaSave} from "../../lib/v39-gacha-save.js";
import {drawV39GachaTicketUnit,getV39GachaParty,normalizeV39GachaExploration,returnV39GachaExploration,
  settleV39GachaExplorationBattle,V39_GACHA_EXPLORATION} from "../../lib/v39-gacha-exploration.js";
import {openV39GachaExplorationDialog} from "./v39-gacha-exploration-dialog.js";
import gatherLight from "../../../../assets/effect/アニメーション追記/ガチャ・光の収束-v1.webp";
import goldReveal from "../../../../assets/effect/アニメーション追記/ガチャ・金色確定-v1.webp";
import rainbowReveal from "../../../../assets/effect/アニメーション追記/ガチャ・虹色確定-v1.webp";
import "../unit/v39-named-weapon-presentation.css";
import "./v39-gacha-screen.css";

const revealEffects = {
  2: {url:gatherLight, frames:14},
  3: {url:goldReveal, frames:16},
  4: {url:rainbowReveal, frames:20}
};
const frameDuration = 45;
const rareRevealDuration = 2000;

let screen=null;
let units=[];
let selectedId="";
let mixedFusionSpecies=new Set();
let battle=null;
let pendingReward="";
let exploration=normalizeV39GachaExploration(null,[],"");
let saveLoaded=false;

function saveProgress(){
  return writeV39GachaSave({units,selectedId,mixedFusionSpecies:[...mixedFusionSpecies],battle,pendingReward,exploration});
}

function renderResultCard(unit) {
  const unitArt=resolveUnitArtwork(unit);
  const art=unitArt?.src&&unitArt.type!=="icon"?unitArt:resolveEnemyArtwork(unit)||unitArt;
  const frame=art?.sheetFrame;
  const style=frame
    ? `background-size:${frame.columns*100}% ${frame.rows*100}%;background-position:${frame.column/Math.max(1,frame.columns-1)*100}% ${frame.row/Math.max(1,frame.rows-1)*100}%`
    : "";
  const derived=unit.derivedCharacter;
  const classes=new Set([
    ...(derived?.classLevels>0?[derived.className||unit.className]:[]),
    ...Object.entries(derived?.prerequisiteClassLevels||{}).filter(([,levels])=>levels>0).map(([name])=>name)
  ]);
  const classLabel=escapeHtml([...classes].filter(Boolean).join(" / ")||"-");
  const name=escapeHtml(unit.name);
  return `<button type="button" class="v39-gacha-result-card" data-v39-gacha-unit="${escapeHtml(unit.id)}" data-rarity="${escapeHtml(unit.gachaRarity??"")}" aria-pressed="${unit.id===selectedId}">
    <span class="v39-gacha-result-art" aria-hidden="true"${art?.src?` style="background-image:url(&quot;${escapeHtml(art.src)}&quot;);${style};${art.flipX ? "scale:-1 1" : ""}"`:""}>${art?.src?"":"◆"}</span>
    <span class="v39-gacha-result-rarity">${unit.gachaClearReward?"報酬":unit.gachaRarity==null?"合体":`★${escapeHtml(unit.gachaRarity)}`}</span>
    <span class="v39-gacha-result-level">Lv${escapeHtml(unit.level)}</span>
    <strong class="v39-gacha-result-name" title="${name}">${name}</strong>
    <span class="v39-gacha-result-classes" title="${classLabel}">${classLabel}</span>
  </button>`;
}

function render(revealing=false,revealIds) {
  const result=screen.querySelector("[data-v39-gacha-results]");
  result.innerHTML=units.length
    ? units.map(unit=>`<div class="v39-gacha-slot"${revealing&&(!revealIds||revealIds.has(unit.id))?" data-pending":""}>${renderResultCard(unit)}</div>`).join("")
    : `<p class="v39-gacha-empty">抽選すると、Lv${V39_GACHA_UNIT_LEVEL}のユニットが${V39_GACHA_DRAW_COUNT}体出ます。</p>`;
  result.scrollTop=0;
  setRevealControls(revealing);
}

function setRevealControls(revealing) {
  const result=screen.querySelector("[data-v39-gacha-results]");
  result.inert=revealing;
  result.setAttribute("aria-busy",String(revealing));
  screen.querySelector("[data-v39-gacha-draw]").disabled=revealing||!!battle||!!pendingReward||exploration.started;
  screen.querySelector("[data-v39-gacha-draw]").textContent=units.length?`${V39_GACHA_DRAW_COUNT}体引き直す`:`${V39_GACHA_DRAW_COUNT}体引く`;
  screen.querySelector("[data-v39-gacha-list]").disabled=revealing||!units.length;
  screen.querySelector("[data-v39-gacha-fusion]").disabled=revealing||!!battle||!!pendingReward||!!exploration.expedition||units.length<2;
  const battleButton=screen.querySelector("[data-v39-gacha-battle]");
  battleButton.disabled=revealing||(!battle&&(!selectedId||!!pendingReward||exploration.started));
  battleButton.hidden=exploration.started&&battle?.kind!=="exploration";
  battleButton.textContent=battle?.kind==="exploration"?"探索戦闘を再開":battle?`第${battle.roundIndex+1}戦を再開`:"3戦勝ち抜き";
  const explore=screen.querySelector("[data-v39-gacha-explore]");
  explore.disabled=revealing||!units.length||!!battle||!!pendingReward;
  explore.textContent=exploration.expedition?"探索を再開・帰還":"地域探索・編成";
  const ticket=screen.querySelector("[data-v39-gacha-ticket]");
  const box=screen.querySelector("[data-v39-gacha-ticket-box]");
  box.closest("label").hidden=!exploration.started;
  box.disabled=revealing||!!battle||!!exploration.expedition;
  box.value=exploration.drawBox;
  ticket.hidden=!exploration.started;
  ticket.disabled=revealing||!!battle||!!exploration.expedition||exploration.tickets<V39_GACHA_EXPLORATION.ticketCost;
  ticket.textContent=`チケットで1体引く（${exploration.tickets}枚）`;
  screen.querySelector("[data-v39-gacha-abandon]").hidden=!battle||!!pendingReward||battle.kind==="exploration";
  screen.querySelector("[data-v39-gacha-reward]").hidden=!pendingReward||!!battle;
  screen.querySelector("[data-v39-gacha-save]").disabled=revealing||!units.length;
  screen.querySelector("[data-v39-gacha-skip]").hidden=!revealing;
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

async function revealRareUnit(host, unit, skip, signal) {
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
    <button type="button" autofocus>スキップ</button>`;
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
  dialog.querySelector("button").addEventListener("click",skip);
  dialog.addEventListener("cancel",event=>{
    event.preventDefault();
    skip();
  });
  const sprite=new AbortController();
  const close=()=>{
    sprite.abort();
    if(dialog.open)dialog.close();
    dialog.remove();
  };
  signal.addEventListener("abort",close,{once:true});
  try {
    host.appendChild(dialog);
    dialog.showModal();
    getGameAudioController().playSe("gachaRare");
    void revealSlot(stage,unit.gachaRarity,sprite.signal).catch(error=>{
      if(!sprite.signal.aborted)console.warn("[v39 gacha] rare sprite failed",error);
    });
    const animation=dialog.animate(
      [{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.92},{opacity:0}],
      {duration:rareRevealDuration}
    );
    await waitForRevealAnimation(animation,signal);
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
    if(saved){
      ({units,selectedId,battle,pendingReward,exploration}=saved);
      mixedFusionSpecies=new Set(saved.mixedFusionSpecies);
    }
  }
  const app=document.querySelector(".app");
  const previousInert=app?.inert;
  screen=document.createElement("section");
  screen.className="v39-gacha-screen";
  screen.setAttribute("aria-label","ガチャバトル");
  screen.innerHTML=`
    <div class="v39-gacha-view" data-v39-gacha-setup>
    <section class="v39-gacha-field">
      <h2>ガチャバトル</h2>
      <div class="v39-gacha-results" data-v39-gacha-results aria-live="polite"></div>
    </section>
    <section class="v39-gacha-controls" aria-label="ガチャ操作">
      <div class="v39-gacha-actions">
        <button type="button" data-v39-gacha-draw></button>
        <button type="button" data-v39-gacha-skip hidden>スキップ</button>
        <button type="button" data-v39-gacha-list>ユニット一覧</button>
        <button type="button" data-v39-gacha-fusion>合体</button>
        <button type="button" data-v39-gacha-explore>地域探索・編成</button>
        <label class="v39-gacha-box-label" hidden>排出ボックス
          <select data-v39-gacha-ticket-box>${V39_GACHA_EXPLORATION.drawBoxes.map(box=>
            `<option value="${escapeHtml(box.id)}">${escapeHtml(box.label)}</option>`).join("")}</select>
        </label>
        <button type="button" data-v39-gacha-ticket hidden></button>
        <button type="button" data-v39-gacha-battle>バトル画面へ</button>
        <button type="button" data-v39-gacha-reward hidden>報酬を受け取る</button>
        <button type="button" data-v39-gacha-abandon hidden>勝ち抜き戦をやめる</button>
      </div>
      <output data-v39-gacha-status role="status"></output>
      <button type="button" data-v39-gacha-save>セーブ</button>
      <button type="button" data-v39-gacha-back>タイトルへ戻る</button>
    </section>
    </div>`;
  const draw=screen.querySelector("[data-v39-gacha-draw]");
  const skip=screen.querySelector("[data-v39-gacha-skip]");
  const status=screen.querySelector("[data-v39-gacha-status]");
  const result=screen.querySelector("[data-v39-gacha-results]");
  function save({announce=false}={}){
    const saved=saveProgress();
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
    if(restoreFocus)result.querySelector("[data-v39-gacha-unit]")?.focus({preventScroll:true});
  }
  skip.addEventListener("click",finishReveal);
  draw.addEventListener("click",()=>{
    if(reveal||battle||pendingReward||exploration.started)return;
    const drawn=drawV39GachaUnits();
    if(!drawn.length){
      status.textContent="抽選できるユニットがありません";
      return;
    }
    units=drawn;
    selectedId="";
    exploration=normalizeV39GachaExploration(null,units,"");
    status.textContent="";
    save();
    void animateDraw(drawn);
  });
  async function animateDraw(drawn){
    const current=new AbortController();
    reveal=current;
    render(true,new Set(drawn.map(unit=>unit.id)));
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
        if(unit.gachaRarity>=3)await revealRareUnit(screen,unit,finishReveal,current.signal);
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
  const setup=screen.querySelector("[data-v39-gacha-setup]");
  const battleButton=screen.querySelector("[data-v39-gacha-battle]");
  screen.querySelector("[data-v39-gacha-ticket-box]").addEventListener("change",event=>{
    exploration.drawBox=event.currentTarget.value;
    save();
  });
  screen.querySelector("[data-v39-gacha-ticket]").addEventListener("click",()=>{
    if(reveal||battle)return;
    const unit=drawV39GachaTicketUnit(exploration,units);
    if(!unit)return;
    exploration.tickets-=V39_GACHA_EXPLORATION.ticketCost;
    units=[...units,unit];
    status.textContent=`${unit.name} Lv${unit.level}が加入しました。`;
    save();
    void animateDraw([unit]);
  });
  screen.querySelector("[data-v39-gacha-explore]").addEventListener("click",()=>{
    if(reveal||battle||pendingReward)return;
    openV39GachaExplorationDialog(screen,{progress:exploration,units,save:()=>{save();setRevealControls(false);},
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
  result.addEventListener("click",event=>{
    const button=event.target.closest("[data-v39-gacha-unit]");
    if(!button||reveal||battle||pendingReward)return;
    selectedId=button.dataset.v39GachaUnit;
    for(const card of result.querySelectorAll("[data-v39-gacha-unit]")){
      const selected=card===button;
      card.classList.toggle("selected",selected);
      card.setAttribute("aria-pressed",String(selected));
    }
    setRevealControls(false);
    save();
  });
  battleButton.addEventListener("click",async()=>{
    const host=screen;
    const roster=units;
    battleButton.disabled=true;
    try{
      const {createV39GachaBattlePreview}=await import('./v39-gacha-battle-preview.js');
      if(screen!==host||setup.hidden||reveal||units!==roster)return;
      if(!battle){
        if(pendingReward||!units.some(row=>row.id===selectedId&&row.hp>0))return;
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
        getState:()=>({gachaPreparation:true,gachaExploration:exploration.started,activePlayerId:'gacha-player',activeWorldId:'surface',timeline:{phase:'player',turnNumber:1},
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
  screen.querySelector("[data-v39-gacha-back]").addEventListener("click",()=>{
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
  render();
  draw.focus({preventScroll:true});
  return true;
}
