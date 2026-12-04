import { escapeHtml } from "../../lib/escape-html.js";
import {getGameAudioController} from "../../lib/audio-player.js";
import {buildV39GachaBattleRounds,buildV39GachaClearReward,buildV39GachaClearRewardChoice,
  carryV39GachaRoster,collectV39GachaMixedFusionSpecies,drawV39GachaUnits,getV39GachaClearRewardChoices,
  V39_GACHA_DRAW_COUNT,V39_GACHA_UNIT_LEVEL} from "../../lib/v39-gacha-rules.js";
import {resolveMonsterSheetArtwork} from "../../lib/monster-sheet-artwork.js";
import {resolveEnemyArtwork,resolveUnitArtwork} from "../../lib/map-entity-artwork.js";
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
    <span class="v39-gacha-result-art" aria-hidden="true"${art?.src?` style="background-image:url(&quot;${escapeHtml(art.src)}&quot;);${style}"`:""}>${art?.src?"":"◆"}</span>
    <span class="v39-gacha-result-rarity">${unit.gachaClearReward?"報酬":unit.gachaRarity==null?"合体":`★${escapeHtml(unit.gachaRarity)}`}</span>
    <span class="v39-gacha-result-level">Lv${escapeHtml(unit.level)}</span>
    <strong class="v39-gacha-result-name" title="${name}">${name}</strong>
    <span class="v39-gacha-result-classes" title="${classLabel}">${classLabel}</span>
  </button>`;
}

function render(revealing=false) {
  const result=screen.querySelector("[data-v39-gacha-results]");
  result.innerHTML=units.length
    ? units.map(unit=>`<div class="v39-gacha-slot"${revealing ? " data-pending" : ""}>${renderResultCard(unit)}</div>`).join("")
    : `<p class="v39-gacha-empty">抽選すると、Lv${V39_GACHA_UNIT_LEVEL}のユニットが${V39_GACHA_DRAW_COUNT}体出ます。</p>`;
  result.scrollTop=0;
  setRevealControls(revealing);
}

function setRevealControls(revealing) {
  const result=screen.querySelector("[data-v39-gacha-results]");
  result.inert=revealing;
  result.setAttribute("aria-busy",String(revealing));
  screen.querySelector("[data-v39-gacha-draw]").disabled=revealing;
  screen.querySelector("[data-v39-gacha-draw]").textContent=units.length?`${V39_GACHA_DRAW_COUNT}体引き直す`:`${V39_GACHA_DRAW_COUNT}体引く`;
  screen.querySelector("[data-v39-gacha-list]").disabled=revealing||!units.length;
  screen.querySelector("[data-v39-gacha-fusion]").disabled=revealing||units.length<2;
  screen.querySelector("[data-v39-gacha-battle]").disabled=revealing||!selectedId;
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
        <button type="button" data-v39-gacha-battle>バトル画面へ</button>
      </div>
      <output data-v39-gacha-status role="status"></output>
      <button type="button" data-v39-gacha-back>タイトルへ戻る</button>
    </section>
    </div>`;
  const draw=screen.querySelector("[data-v39-gacha-draw]");
  const skip=screen.querySelector("[data-v39-gacha-skip]");
  const status=screen.querySelector("[data-v39-gacha-status]");
  const result=screen.querySelector("[data-v39-gacha-results]");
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
  draw.addEventListener("click",async()=>{
    if(reveal)return;
    const drawn=drawV39GachaUnits();
    if(!drawn.length){
      status.textContent="抽選できるユニットがありません";
      return;
    }
    units=drawn;
    selectedId="";
    status.textContent="";
    const current=new AbortController();
    reveal=current;
    render(true);
    skip.focus({preventScroll:true});
    const slots=[...result.children];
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
  });
  const setup=screen.querySelector("[data-v39-gacha-setup]");
  const battleButton=screen.querySelector("[data-v39-gacha-battle]");
  result.addEventListener("click",event=>{
    const button=event.target.closest("[data-v39-gacha-unit]");
    if(!button||reveal)return;
    selectedId=button.dataset.v39GachaUnit;
    for(const card of result.querySelectorAll("[data-v39-gacha-unit]")){
      const selected=card===button;
      card.classList.toggle("selected",selected);
      card.setAttribute("aria-pressed",String(selected));
    }
    battleButton.disabled=false;
  });
  battleButton.addEventListener("click",async()=>{
    const host=screen;
    const roster=units;
    battleButton.disabled=true;
    try{
      const {createV39GachaBattlePreview}=await import('./v39-gacha-battle-preview.js');
      if(screen!==host||setup.hidden||reveal||units!==roster)return;
      if(!units.some(row=>row.id===selectedId))return;
      const rounds=buildV39GachaBattleRounds();
      function openRound(index,members,initialId){
        const last=index===rounds.length-1;
        let clearReward;
        const preview=createV39GachaBattlePreview(members,initialId,rounds[index],()=>{
          preview.remove();
          setup.hidden=false;
          if(clearReward){
            chooseClearReward(host,rewards=>{
              units=[...units,...rewards];
              render();
              const extra=rewards[0].name+(rewards.length>1?` ×${rewards.length}`:"");
              status.textContent=`${clearReward.name}、${extra}が加入しました。`;
              battleButton.focus({preventScroll:true});
            });
          }else battleButton.focus({preventScroll:true});
        },{
          round:index+1,totalRounds:rounds.length,enemyAi:true,
          onClear:last?()=>{
            clearReward??=buildV39GachaClearReward(units);
            if(!units.some(unit=>unit.id===clearReward.id))units=[...units,clearReward];
            return clearReward.name;
          }:null,
          onNext:last?null:(battleUnits,lastActiveId)=>{
            const survivors=carryV39GachaRoster(members,battleUnits);
            const next=survivors.find(unit=>unit.id===lastActiveId&&unit.hp>0)??survivors.find(unit=>unit.hp>0);
            preview.remove();
            openRound(index+1,survivors,next.id);
          }
        });
        setup.hidden=true;
        screen.appendChild(preview);
        preview.querySelector("[data-v39-gacha-back]").focus({preventScroll:true});
      }
      openRound(0,roster,selectedId);
    }catch(error){
      console.error('[v39 gacha] battle setup failed',error);
      status.textContent='バトル画面を開けませんでした。';
    }finally{battleButton.disabled=!!reveal||!selectedId;}
  });
  screen.querySelector("[data-v39-gacha-fusion]").addEventListener("click",async()=>{
    const host=screen;
    const roster=units;
    try{
      const {openV39PrebattleFusion}=await import('../unit/v39-fusion-modal.js');
      if(host!==screen||setup.hidden||reveal||units!==roster||units.length<2)return;
      openV39PrebattleFusion({
        getState:()=>({gachaPreparation:true,activePlayerId:'gacha-player',activeWorldId:'surface',timeline:{phase:'player',turnNumber:1},
          players:[{id:'gacha-player',factionState:{units:units.map((unit,x)=>({...unit,x,y:0,worldId:'surface'}))}}]}),
        commit:(state,materials)=>{
          mixedFusionSpecies=collectV39GachaMixedFusionSpecies(mixedFusionSpecies,materials);
          units=state.players[0].factionState.units.map(unit=>unit.id===state.players[0].factionState.selectedUnitId
            ? {...unit,gachaRarity:unit.gachaRarity??null,ap:unit.maxAp,currentAp:unit.maxAp}:unit);
          if(!units.some(unit=>unit.id===selectedId))selectedId='';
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
