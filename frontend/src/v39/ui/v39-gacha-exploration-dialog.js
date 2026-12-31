import {describeV39FusionMaterial} from "../../lib/v39-fusion-material-types.js";
import {changeV39GachaAccessory,V39_GACHA_ACCESSORY_SLOTS} from "../../lib/v39-gacha-equipment.js";
import {canEditPartySlot} from "../../lib/v39-gacha-presentation.js";
import {abilityGauges,teamComparison,selectComparison} from "./v39-gacha-comparison.js";
import {renderV39GachaUnitDetail} from "../unit/v39-gacha-unit-detail.js";
import {escapeHtml as esc} from "../../lib/escape-html.js";
import {scoutV39GachaEncounter,getV39GachaExplorationRecipes,getV39GachaParty,getV39GachaRegionRewardPreview,getV39GachaAutoPartyIds,updateV39GachaParty,
  getV39GachaShrineStages,v39ExplorationLocation,V39_GACHA_EXPLORATION as config} from "../../lib/v39-gacha-exploration.js";
import {getV39EquipmentSlotCandidates,getV39EquipmentEnhancementDisplay} from "../../lib/v39-equipment-rules.js";
import {getV39EquipmentDisplayStats,renderV39EquipmentTile,renderV39EquipmentDisplayRow,compareV39Equipment} from "./v39-equipment-display.js";
import {V39_EQUIPMENT_CATEGORIES,V39_EQUIPMENT_SORT_OPTIONS,filterV39EquipmentList,getV39EquipmentListTypes,sortV39EquipmentList} from "./v39-equipment-list-options.js";
import "./v39-gacha-exploration-dialog.css";
import "./v39-gacha-party-room.css";
import {renderV39RitualSeal} from "./v39-ritual-seal.js";
import {resolveV39UnitExpDisplay} from "../../lib/v39-unit-experience.js";
import {renderV39UnitCard} from "../unit/v39-unit-card.js";
import {bindV39RosterFilters,filterV39Roster,renderV39RosterFilters} from "../unit/v39-roster-filters.js";
import {renderV39IconButton,renderV39ScreenIcon,renderV39TicketWallet} from "./v39-screen-icons.js";
import {renderV39CompactHeader,renderV39TwoPanes,renderV39ChangeComparison} from "./v39-screen-layout.js";
import {renderV39ScreenHelp} from "./v39-screen-help.js";
import {V39_SCREEN_HELP_COPY} from "./v39-screen-help-copy.js";
import {resolveV39GachaFieldArtwork} from "../../lib/v39-gacha-field-artwork.js";
import fieldConfig from "../../../../config/v39-gacha-field.json";

const regionArt=import.meta.glob("../../../../assets/images/background/terrain/昼/{平地,森,荒野,山岳,雪原,火山,洞窟,海}_背景.webp",{eager:true,import:"default"});
const regionPortraits=new Map(Object.entries(regionArt).map(([path,src])=>[path.split("/").at(-1).replace("_背景.webp",""),src]));
const pageTitles={search:"探索先",party:"編成",loot:"所持品"};

export function openV39GachaExplorationDialog(screen,{initialTab="search",initialAccessoryUnitId="",editEncounterOnly=false,lastResult,onClosed,onMusicRegion,progress,units,save,start,returnToBase,testMode=false}) {
  if(screen.querySelector(".v39-gacha-expedition"))return;
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-expedition";
  dialog.setAttribute("aria-labelledby","v39-gacha-expedition-title");
  dialog.innerHTML=`${renderV39CompactHeader({titleId:"v39-gacha-expedition-title",titleAttributes:'tabindex="-1"',leading:renderV39IconButton({icon:"戻る",label:"拠点へ",attributes:'data-action="close"'}),navigation:`<nav aria-label="出撃準備" class="v39-gacha-expedition-tabs">${renderV39IconButton({icon:"部隊",label:"編成",showLabel:true,className:"v39-choice",attributes:'data-page="party"'})}${renderV39IconButton({icon:"探索",label:"探索先",showLabel:true,className:"v39-choice",attributes:'data-page="search"'})}</nav>`,wallet:renderV39TicketWallet(progress.tickets),helpTitle:initialTab==="loot"?"所持品":"編成・探索",help:V39_SCREEN_HELP_COPY.gachaExpedition})}
    <div class="v39-gacha-expedition-body"></div><output role="status"></output>
    <footer class="v39-gacha-expedition-actions" hidden></footer>`;
  const body=dialog.querySelector(".v39-gacha-expedition-body");
  const status=dialog.querySelector("output");
  const title=dialog.querySelector("h2"), tabs=dialog.querySelector("nav"), actions=dialog.querySelector("footer");
  const searchTabButton=tabs.querySelector('[data-page="search"]');
  let page=initialTab, searchTab="region";
  let selectedShrine=null,region="", depth=null;
  let editIndex=null, candidateId=null, editingEncounter=editEncounterOnly?progress.expedition?.encounter:null;
  let lootTab="inventory", accessory=null;
  let accessoryType="",accessorySort="type";
  let lootCategory="",lootType="",lootSort="type";
  const party=()=>getV39GachaParty(progress,units);
  const isEncounterEdit=()=>!!editingEncounter&&progress.expedition?.encounter===editingEncounter&&!progress.expedition.finished;
  const partyLocked=()=>!!progress.expedition&&!isEncounterEdit();
  const dead=unit=>unit.hp<=0||unit.state==="死亡";
  const split=(summary,choices)=>renderV39TwoPanes(summary,choices,{className:"v39-expedition-split"});
  const heading=(label,count)=>`<h3 class="v39-expedition-heading">${label}<span class="v39-expedition-count">${count}</span></h3>`;
  const disabled=condition=>condition?" disabled":"";
  const unitCard=(unit,role,selected=false,showVitals=false)=>renderV39UnitCard(unit,{layout:"tile",portrait:true,snapshot:true,interactive:false,showVitals,status:role,selected});
  const unitRow=(unit,role,buttons="",selected=false,showVitals=false)=>`<li class="v39-expedition-unit">${unitCard(unit,role,selected,showVitals)}${buttons?'<div class="v39-expedition-unit-actions">'+buttons+'</div>':""}</li>`;
  const partyLabel=(members)=>members.length?`編成${progress.activeParty+1} · ${members.length}体`:"出撃可能なユニットがいません";
  const leaderLabel=(members)=>members.length?`先発 ${esc(members[0].name)} Lv${esc(members[0].level)}`:"編成でユニットを追加してください";

  const comparison=[];
  let viewedId="",detailTab="status",skillName="",stockSelection="";
  function renderEncounter(encounter){
    return teamComparison([party(),encounter.enemies],comparison,`${v39ExplorationLocation(encounter)} · ${encounter.label}`,{
      encounter:true,
      allyAction:encounter&&!progress.expedition.finished?'<button type="button" data-action="encounter-party">編成変更</button>':""
    });
  }
  function partyDetail(unit,index,locked){
    if(!unit)return "<p>自動編成でまとめて入れるか、空き枠からユニットを追加してください。</p>";
    return renderV39GachaUnitDetail(unit,{
      tab:detailTab,skillName,tabAttribute:"data-party-detail",
      headerAction:`<button type="button" data-edit-slot="${index}"${disabled(locked)}>編成変更</button>`,
      equipmentAction:`<button type="button" data-accessory-open-unit="${esc(unit.id)}"${disabled(!!progress.expedition||!eligibleAccessoryUnit(unit))}>装備変更</button>`,
    });
  }
  function renderRewardPreview(reward){
    const {minEnemies,maxEnemies,defeatTicketsPerEnemy,byThreat,regionalRecipes,fallbackRecipes,tier2Recipes,accessoryQualityRates}=reward;
    const minDefeatTickets=minEnemies*defeatTicketsPerEnemy,maxDefeatTickets=maxEnemies*defeatTicketsPerEnemy;
    const defeated=minDefeatTickets===maxDefeatTickets?String(minDefeatTickets):`${minDefeatTickets}〜${maxDefeatTickets}`;
    const hasRecipes=regionalRecipes.length>0||fallbackRecipes.length>0;
    const recipeList=(label,names)=>names.length
      ?`<details><summary>${label}（${names.length}件）</summary><ul>${names.map(name=>`<li>${esc(name)}</li>`).join("")}</ul></details>`
      :"";
    return `<section class="v39-expedition-reward-preview" aria-label="探索報酬">
      <h3>探索報酬</h3>
      <p><strong>確定</strong> 撃破1体につきチケット${defeatTicketsPerEnemy}枚（全撃破で${defeated}枚）</p>
      <table><thead><tr><th scope="col">戦闘</th><th scope="col">勝利チケット</th><th scope="col">レシピ</th><th scope="col">Tier 2追加</th><th scope="col">装飾品</th></tr></thead>
        <tbody>${byThreat.map(({label,tickets,recipeChance,tier2Chance,accessoryChance})=>`<tr><th scope="row">${esc(label)}</th><td>${tickets}枚</td><td>${hasRecipes?`${Math.round(recipeChance*100)}%`:"―"}</td><td>${tier2Recipes.length?Math.round(tier2Chance*100)+"%":"―"}</td><td>${Math.round(accessoryChance*100)}%</td></tr>`).join("")}</tbody></table>
      <p>装飾品の品質（入手時）：C ${Math.round(accessoryQualityRates.common*100)}% / U ${Math.round(accessoryQualityRates.uncommon*100)}% / R ${Math.round(accessoryQualityRates.rare*100)}%</p>
      ${hasRecipes?`<p>通常枠とTier 2追加枠で未入手のレシピを最大2件。実際に遭遇した敵と手持ちを素材にできるレシピを優先し、該当がなければ共通候補から抽選します。</p>
        ${recipeList("この地域・深度の敵が素材になる候補",regionalRecipes)}
        ${recipeList("Tier 2追加枠の候補",tier2Recipes)}
        ${recipeList("共通の抽選候補",fallbackRecipes)}`:"<p>未入手のレシピ候補はありません。</p>"}
    </section>`;
  }
  function renderSearch() {
    const expedition=progress.expedition;
    if(expedition?.encounter)return renderEncounter(expedition.encounter);
    if(expedition){
      const loot=expedition.loot;
      const members=expedition.partyIds.map(id=>units.find(u=>u.id===id)).filter(Boolean);
      return split(`<section class="v39-expedition-pane"><p class="v39-expedition-meta">${esc(v39ExplorationLocation(expedition))} 攻略</p>
        <h3>${expedition.finished?"攻略完了 · 帰還してください":lastResult?"勝利":"探索中"} · 生存 ${members.filter(u=>!dead(u)).length} / ${members.length}</h3>
        <small>${lastResult?"戦闘終了時のHP / AP":"現在のHP / AP"}</small>
        ${members.map(u=>{
          const end=lastResult?.battleEnd.find(v=>v.id===u.id);
          const before=lastResult?.previous.find(v=>v.id===u.id);
          const diff=Number.isFinite(u.totalExp)&&Number.isFinite(before?.totalExp)?u.totalExp-before.totalExp:null;
          const role=[dead(u)?"戦闘不能":u.id===party()[0]?.id?"先発":"控え",diff==null?"":"EXP "+(diff>0?"+":"")+diff,before&&u.level>before.level?`Lv${before.level} → ${u.level}`:""].filter(Boolean).join(" · ");
          return renderV39UnitCard(end??u,{attribute:"data-result-unit",portrait:true,snapshot:true,position:role,collapseUnselected:false});
        }).join("")}</section>`,
        `<section class="v39-expedition-pane">${lastResult?.html??""}<h3>持ち帰り予定</h3><ul class="v39-expedition-rewards"><li>チケット <strong>${loot?.tickets??0}枚</strong></li>
        ${loot?.defeatTickets?`<li>撃破チケット <strong>${esc(loot.defeatTickets)}枚</strong></li>`:""}
        ${(loot?.items??[]).map(item=>`<li><span>${esc(getV39EquipmentEnhancementDisplay(item.item??item).name)} ${esc(item.qualityLabel||"")}</span><strong>×${esc(item.count??1)}</strong></li>`).join("")}
        ${(loot?.recipes??[]).map(name=>`<li>合成情報 · ${esc(name)}</li>`).join("")}</ul></section>`);
    }
    const members=party();
    const partyInfo=`<div class="v39-expedition-party-summary"><div><strong>${partyLabel(members)}</strong><small>${leaderLabel(members)}</small></div>
      <button type="button" data-page="party">編成を確認</button></div>`;
    const searchLayout=(choices,summary)=>renderV39TwoPanes(choices,summary,{className:"v39-expedition-split v39-expedition-search-layout"});
    const category=`<div class="v39-expedition-pills" role="group" aria-label="探索先の種類">
      <button type="button" class="v39-choice" data-search-tab="region" aria-pressed="${searchTab==="region"}">地域</button>
      <button type="button" class="v39-choice" data-search-tab="shrine" aria-pressed="${searchTab==="shrine"}">神域</button></div>`;
    const depthPane=(name,image,options)=>`<section class="v39-expedition-pane v39-expedition-choices v39-expedition-depth-pane" aria-label="深度の選択">
      ${image?`<img class="v39-expedition-depth-art" src="${esc(image)}" alt="">`:""}
      <div class="v39-expedition-depth-controls">
        <div class="v39-gacha-section-title"><h3>${esc(name)}の深度</h3>${renderV39ScreenHelp("深度",V39_SCREEN_HELP_COPY.gachaDepth)}</div>
        <div class="v39-expedition-depth" role="group" aria-label="深度">
          ${options.map(({depth:value,name:stage,open=true,completed})=>
            `<button type="button" class="v39-choice" data-depth="${value}" aria-label="深度${value}${esc(stage??"")}${completed?" 攻略済み":""}" aria-pressed="${value===depth}"${disabled(!open)}>${value}${stage?" "+esc(stage):""}${completed?" ✓":""}</button>`).join("")}
        </div><button type="button" data-action="choose-region">${selectedShrine?"神域":"地域"}を選び直す</button></div></section>`;
    if(searchTab==="shrine"){
      if(selectedShrine){
        const stages=getV39GachaShrineStages(selectedShrine,progress,{testMode});
        const stage=stages.find(row=>row.depth===depth);
        const image=resolveV39GachaFieldArtwork(fieldConfig,stage?.field??selectedShrine.name,import.meta.env.BASE_URL).background;
        return searchLayout(depthPane(selectedShrine.name,image,stages),
          `<section class="v39-expedition-pane v39-expedition-summary" aria-label="探索概要">
            <div class="v39-expedition-summary-title">${heading(esc(selectedShrine.name),stage?"深度"+depth+" · "+esc(stage.name):"深度を選択")}
              <small>${stages.filter(row=>row.completed).length} / ${stages.length} 攻略済み</small></div>
            ${stage?`<dl class="v39-expedition-forecast">
              <div><dt>配下</dt><dd>Lv${stage.level} ×${stage.count}</dd></div>
              <div><dt>ボス</dt><dd>${stage.boss?esc(selectedShrine.guardian)+" Lv40":"なし"}</dd></div>
              <div><dt>勝利で</dt><dd>${stage.boss?"神域攻略":esc(stages[depth].name)+"へ"}</dd></div></dl>`:""}
            ${partyInfo}</section>`);
      }
      const shrines=config.shrines.map(shrine=>{
        const max=config.regions[shrine.region].max;
        const stages=getV39GachaShrineStages(shrine,progress,{testMode});
        const open=stages[0].open;
        const cleared=stages.filter(row=>row.completed).length;
        const image=resolveV39GachaFieldArtwork(fieldConfig,shrine.name,import.meta.env.BASE_URL).background;
        return `<button type="button" data-shrine="${esc(shrine.id)}"${disabled(!open||!members.length)}>${image?`<img src="${esc(image)}" alt="" loading="lazy">`:""}<strong>${esc(shrine.name)}</strong>
          ${renderV39UnitCard({name:shrine.guardian,race:shrine.guardian,className:shrine.guardian},{layout:"tile",showLevel:false,showVitals:false,portrait:true,interactive:false,snapshot:true,dead:false})}
          <span>${esc(shrine.guardian)} Lv40</span>
          <small>${open?`深度 ${cleared} / ${stages.length} 攻略済み`:`${esc(shrine.region)} 深度${max}の攻略で解放`}</small>
          <small>${open?"深度選択へ":"未解放"}</small></button>`;
      }).join("");
      const clearedShrines=config.shrines.filter(shrine=>progress.shrines.includes(shrine.id)).length;
      return searchLayout(`<section class="v39-expedition-pane v39-expedition-choices" aria-label="探索先の選択">${category}
          <div class="v39-expedition-shrines">${shrines}</div>
          ${testMode||(!progress.cleared&&clearedShrines>=config.shrines.length)
            ?`<button type="button" data-action="final"${disabled(!config.finalBoss||!members.length)}>最終決戦 Lv50 · 遭遇確認へ</button>
              ${config.finalBoss?"":"<p>最終決戦の敵編成は未設定です。</p>"}`:progress.cleared?"<p>ゲームクリア</p>":`<p>四神をすべて攻略すると最終決戦が解放されます（${clearedShrines}/${config.shrines.length}）。</p>`}</section>`,
        `<section class="v39-expedition-pane v39-expedition-summary" aria-label="探索概要">${heading("神域攻略",clearedShrines+" / "+config.shrines.length)}
          ${partyInfo}</section>`);
    }
    const terrain=config.regions[region];
    const completed=progress.clearedDepths[region];
    const forecast=depth===null?[]:(config.depths[depth]??[]);
    const [min,max,strong,minCount,maxCount]=forecast;
    const reward=forecast.length?getV39GachaRegionRewardPreview(region,depth,progress.recipes):null;
    const summary=`<section class="v39-expedition-pane v39-expedition-summary" aria-label="探索概要">
      ${terrain?`<div class="v39-expedition-summary-title">${heading(esc(region),depth===null?"深度を選択":"深度"+depth)}<small>${completed==null?"未攻略":`深度${completed}まで攻略済み`}</small></div>`:""}
      ${forecast.length?`<dl class="v39-expedition-forecast"><div><dt>通常の敵</dt><dd>Lv${min}〜${max}</dd></div>
        <div><dt>強敵</dt><dd>Lv${strong}</dd></div><div><dt>敵の数</dt><dd>${minCount}〜${maxCount}体</dd></div></dl>`:""}
      ${reward?renderRewardPreview(reward):""}
      ${partyInfo}</section>`;
    const regionImage=regionPortraits.get(terrain?.terrain);
    const choices=terrain
      ?depthPane(region,regionImage,Array.from({length:terrain.max-terrain.min+1},(_,index)=>({depth:terrain.min+index})))
      :`<section class="v39-expedition-pane v39-expedition-choices" aria-label="探索先の選択">${category}
        <div class="v39-expedition-region-grid" role="group" aria-label="地域">${Object.entries(config.regions).map(([name,row])=>{
          const cleared=progress.clearedDepths[name], image=regionPortraits.get(row.terrain);
          return `<button type="button" class="v39-choice" data-region="${esc(name)}">${image?`<img src="${esc(image)}" alt="" loading="lazy">`:""}<strong>${esc(name)}</strong>
            <small>深度${row.min}〜${row.max}</small><small>${cleared==null?"未攻略":`深度${cleared}済`}</small></button>`;
        }).join("")}</div></section>`;
    return searchLayout(choices,summary);
  }

  function renderParty() {
    const ids=progress.parties[progress.activeParty], locked=partyLocked();
    const byId=new Map(units.map(unit=>[unit.id,unit]));
    const leader=party()[0];
    const role=unit=>dead(unit)?"戦闘不能":unit.id===leader?.id?"先発":ids.includes(unit.id)?"控え":"未編成";
    if(editIndex!==null&&!locked)return renderPartyComparison(ids,byId,role);
    const viewed=byId.get(ids.find(id=>id===viewedId))??leader??byId.get(ids[0]);
    viewedId=viewed?.id;
    return split(`<section class="v39-expedition-pane v39-expedition-party-overview">${heading("出撃編成",ids.filter(id=>id!==null).length+" / "+config.partyLimit+"体")}
      <div class="v39-expedition-presets" role="group" aria-label="編成パターン">${progress.parties.map((_,index)=>
        `<button type="button" class="v39-choice" data-party="${index}" aria-pressed="${index===progress.activeParty}"${disabled(!!progress.expedition)} aria-label="編成${index+1}" title="編成${index+1}">${index+1}</button>`).join("")}</div>
      <ol class="v39-expedition-slots">${Array.from({length:config.partyLimit},(_,index)=>{
        const unit=byId.get(ids[index]);
        const portraitUnderlay=unit&&!dead(unit)
          ?renderV39RitualSeal("formation")+(unit===viewed?renderV39RitualSeal("selected"):""):"";
        return `<li class="v39-expedition-overview-slot">${unit
          ?renderV39UnitCard(unit,{layout:"tile",snapshot:true,portrait:true,portraitUnderlay,attribute:"data-view-slot",id:index,interactive:true,showVitals:true,selected:unit===viewed})+(unit.id===leader?.id?`<span class="v39-expedition-leader-mark" role="img" aria-label="先発" title="先発">${renderV39ScreenIcon("先発")}</span>`:"")
          :`<button type="button" class="v39-expedition-empty-slot" data-edit-slot="${index}"${disabled(!canEditPartySlot(index,ids.length,config.partyLimit,locked))} aria-label="空き枠${index+1}に追加">${renderV39RitualSeal("formation")}<strong>＋</strong><small>空き枠</small></button>`}</li>`;
      }).join("")}</ol>
      ${locked?"<small>探索中は編成を変更できません。</small>":""}</section>`,
      `<section class="v39-expedition-pane v39-party-detail squad-detail-pane">${partyDetail(viewed,ids.indexOf(viewedId),locked)}</section>`);
  }
  function validCandidate(ids,unit){
    return canEditPartySlot(editIndex,ids.length,config.partyLimit,partyLocked())&&unit&&!dead(unit)&&ids[editIndex]!==unit.id;
  }
  function renderPartyComparison(ids,byId,role){
    const before=byId.get(ids[editIndex]), after=byId.get(candidateId);
    const placeholder=text=>`<div class="v39-change-placeholder">${esc(text)}</div>`;
    const comparisonCard=unit=>renderV39UnitCard(unit,{
      layout:"tile",snapshot:true,interactive:false,showVitals:false,showLevel:false,
      meta:`Lv${resolveV39UnitExpDisplay(unit).level}`,status:role(unit)
    });
    return renderV39ChangeComparison({before:before?comparisonCard(before):placeholder("空き枠"),after:after?comparisonCard(after):placeholder("候補を選択"),gauges:abilityGauges(before,after,"change")});
  }

  function showPartyChange(comparison){
    const current=body.querySelector(".v39-party-change .v39-change-comparison");
    if(current){
      // 絞り込みの入力状態・スクロール位置・候補カードを維持する。
      current.outerHTML=comparison;
      return;
    }
    const ids=progress.parties[progress.activeParty];
    body.innerHTML=`<div class="v39-change-layout v39-expedition-change-layout v39-party-change">
      <section class="v39-expedition-pane v39-change-candidates">
        <div class="v39-party-candidate-toolbar">${heading("所持ユニット",units.length+" / "+units.length+"体")}
          ${renderV39RosterFilters(units,{showCount:false})}</div>
        <div class="v39-unit-icon-grid" role="group" aria-label="変更候補">${units.map(unit=>renderV39UnitCard(unit,{
          layout:"icon",snapshot:true,attribute:"data-change-candidate",selected:unit.id===candidateId,inParty:ids.includes(unit.id)
        })).join("")}</div>
      </section>${comparison}</div>`;
    const pane=body.querySelector(".v39-change-candidates");
    const grid=pane.querySelector(".v39-unit-icon-grid");
    const cards=new Map([...grid.children].map(card=>[card.dataset.changeCandidate,card]));
    const filters={search:""};
    bindV39RosterFilters(pane.querySelector(".v39-roster-filters"),filters,()=>{
      const visible=filterV39Roster(units,filters,ids,dead);
      pane.querySelector(".v39-expedition-count").textContent=`${visible.length} / ${units.length}体`;
      grid.replaceChildren(...visible.map(unit=>cards.get(String(unit.id))));
      if(!visible.length)grid.innerHTML='<div class="v39-unit-icon-empty">条件に合うユニットがいません。</div>';
      pane.scrollTop=0;
      if(candidateId!==null&&!visible.some(unit=>unit.id===candidateId)){
        const old=cards.get(candidateId);
        old?.classList.remove("selected");
        old?.setAttribute("aria-pressed","false");
        candidateId=null;
        render();
      }
    });
  }
  function finishPartyChange(){
    const slot=editIndex;
    editIndex=null;candidateId=null;
    render({reset:true});
    (body.querySelector(`[data-view-slot="${slot}"],[data-edit-slot="${slot}"]:not(:disabled)`)??title).focus({preventScroll:true});
  }
  function returnToEncounter(){
    if(editEncounterOnly){dialog.close();return;}
    editingEncounter=null;editIndex=null;candidateId=null;page="search";
    render({reset:true});
    (body.querySelector('[data-action="encounter-party"]')??title).focus({preventScroll:true});
  }
  function commitPartyChange(action){
    if(partyLocked()||page!=="party"||editIndex===null)return;
    const ids=progress.parties[progress.activeParty], before=units.find(unit=>unit.id===ids[editIndex]);
    let next;
    if(action==="party-confirm"){
      const after=units.find(unit=>unit.id===candidateId);
      if(!validCandidate(ids,after))return;
      next=[...ids];
      const from=ids.indexOf(after.id);
      if(from>=0)next[from]=before?.id??null;
      next[editIndex]=after.id;
    }else if(action==="party-remove"&&before){
      next=ids.filter(id=>id!==before.id);
    }else if(action==="party-leader"&&before&&!dead(before)&&party()[0]?.id!==before.id){
      next=[before.id,...ids.filter(id=>id!==before.id)];
    }else return;
    viewedId=action==="party-confirm"?candidateId:action==="party-leader"?before.id:next[editIndex];
    if(!updateV39GachaParty(progress,units,next,{encounter:editingEncounter}))return;
    save();
    if(isEncounterEdit()&&!editEncounterOnly)returnToEncounter();
    else finishPartyChange();
  }
  function equippedRows(){
    return units.flatMap(unit=>(unit.equipment??[]).map(item=>({unitId:unit.id,slot:item.slot,item})));
  }
  function lootFilters(rows){
    const select=(key,label,options,value)=>`<select data-loot-option="${key}" aria-label="${label}">${options.map(([id,name])=>`<option value="${esc(id)}"${id===value?" selected":""}>${esc(name)}</option>`).join("")}</select>`;
    return `<div class="v39-loot-filters">${select("category","分類",[["","すべて"],...V39_EQUIPMENT_CATEGORIES.map(v=>[v,v])],lootCategory)}
      ${select("type","装備種",[["","すべての装備種"],...getV39EquipmentListTypes(rows,lootCategory).map(v=>[v,v])],lootType)}
      ${select("sort","並び替え",V39_EQUIPMENT_SORT_OPTIONS,lootSort)}</div>`;
  }
  function stockTiles(rows){
    const matching=sortV39EquipmentList(filterV39EquipmentList(rows,{category:lootCategory,type:lootType}),lootSort);
    return `<div class="v39-loot-grid v39-equip-grid">${matching.map(row=>renderV39EquipmentTile(row,{selected:row.key===stockSelection,keyAttribute:"data-loot-item",showName:true,disabled:false})).join("")||"<p>該当する装備がありません。</p>"}</div>`;
  }
  function equipmentPreview(item){
    return item?renderV39EquipmentDisplayRow(item,{slot:" "})+`<small>${esc([...(item.traits??[]),...(item.enchantments??[])].join("・"))}</small>`:'<div class="v39-change-placeholder">なし</div>';
  }
  function eligibleAccessoryUnit(unit){return !!unit&&!unit.splitBody?.generated&&!unit.summon;}
  function beginAccessory(mode,{unitId="",key="",slot="装飾1"}={},external=false){
    if(progress.expedition)return;
    const unit=units.find(u=>u.id===unitId);
    const row=progress.inventory.find(r=>r.key===key);
    if(mode==="unit"&&!eligibleAccessoryUnit(unit))return;
    if(mode==="item"&&(!row||!V39_GACHA_ACCESSORY_SLOTS.some(s=>getV39EquipmentSlotCandidates(row.item.source).includes(s))))return;
    const active=document.activeElement;
    const origin=external?null:{
      bodyTop:body.scrollTop,
      paneTops:Array.from(body.querySelectorAll(".v39-expedition-pane"),p=>p.scrollTop),
      focus:body.contains(active)?Object.entries(active.dataset).filter(([key])=>key.startsWith("accessoryOpen")):[]
    };
    const allowed=row?getV39EquipmentSlotCandidates(row.item.source):V39_GACHA_ACCESSORY_SLOTS;
    accessory={mode,unitId,key,slot:allowed.includes(slot)?slot:V39_GACHA_ACCESSORY_SLOTS.find(s=>allowed.includes(s)),tab:"equipment",remove:false,origin,external,fixedRow:row};
    accessoryType="";accessorySort="type";
    render({reset:true});title.focus({preventScroll:true});
  }
  function finishAccessory(){
    const a=accessory;if(!a)return;
    accessory=null;
    if(a.external){dialog.close();return;}
    render({reset:true});
    if(a.origin){
      body.scrollTop=a.origin.bodyTop;
      body.querySelectorAll(".v39-expedition-pane").forEach((p,i)=>p.scrollTop=a.origin.paneTops[i]??0);
      const keys=a.origin.focus??[];
      const target=keys.length?[...body.querySelectorAll("button,select")].find(n=>!n.disabled&&keys.every(([key,value])=>n.dataset[key]===value)):null;
      (target??title).focus({preventScroll:true});
    }
  }
  function accessorySelection(){
    const a=accessory;
    const unit=units.find(u=>u.id===a.unitId);
    const row=progress.inventory.find(r=>r.key===a.key);
    const before=unit?.equipment?.find(i=>i.slot===a.slot);
    const ready=eligibleAccessoryUnit(unit)&&!!a.slot&&(a.remove||!!a.key);
    const preview=ready?(!a.remove&&(!row||row.count<=0)?{ok:false,reason:"在庫がありません。"}:changeV39GachaAccessory(progress,units,{unitId:a.unitId,slot:a.slot,inventoryKey:a.remove?"":a.key})):null;
    return {unit,row,before,preview};
  }
  function accessoryDeltaRows(before,after,prefix=""){
    return [...new Set([...Object.keys(before??{}),...Object.keys(after??{})])]
      .filter(k=>Number.isFinite(Number(before?.[k]??0))&&Number.isFinite(Number(after?.[k]??0))&&Number(before?.[k]??0)!==Number(after?.[k]??0))
      .map(k=>({label:prefix+k,from:Number(before?.[k]??0),to:Number(after?.[k]??0)}));
  }
  function renderAccessoryChange({unit,row,before,preview}){
    const a=accessory;
    const fixedRow=row??a.fixedRow;
    const fixed=a.mode==="unit"
      ? renderV39UnitCard(unit,{layout:"row",snapshot:true,portrait:true,interactive:false,showVitals:false,showPosition:false,collapseUnselected:false})
      : fixedRow?equipmentPreview(fixedRow.item)+`<small>所持数 ×${row?.count??0}</small>`:"<p>在庫がありません。</p>";
    const slots=V39_GACHA_ACCESSORY_SLOTS.map(slot=>{
      const item=unit?.equipment?.find(i=>i.slot===slot);
      const allowed=a.mode==="unit"||!!fixedRow&&getV39EquipmentSlotCandidates(fixedRow.item.source).includes(slot);
      return `<button type="button" class="v39-choice" data-accessory-slot="${esc(slot)}" aria-pressed="${a.slot===slot}"${disabled(!unit||!allowed)}><small>${esc(slot)}</small>${unit?(item?renderV39EquipmentDisplayRow(item,{slot:" ",inline:true}):"<span>未装備</span>"):"<span>ユニット未選択</span>"}</button>`;
    }).join("");
    let candidates;
    if(a.mode==="unit"){
      const available=progress.inventory.filter(r=>r.count>0&&getV39EquipmentSlotCandidates(r.item.source).includes(a.slot));
      const types=getV39EquipmentListTypes(available,"");
      const select=(key,label,options,value)=>`<select data-accessory-filter="${key}" aria-label="${label}">${options.map(([id,name])=>`<option value="${esc(id)}"${id===value?" selected":""}>${esc(name)}</option>`).join("")}</select>`;
      const filtered=sortV39EquipmentList(filterV39EquipmentList(available,{category:"",type:accessoryType}),accessorySort);
      candidates=`<div class="v39-accessory-toolbar">${heading("装備候補",filtered.length+"件")}<div class="v39-loot-filters">${select("type","装備種",[["","すべての装備種"],...types.map(t=>[t,t])],accessoryType)}${select("sort","並び替え",V39_EQUIPMENT_SORT_OPTIONS,accessorySort)}</div></div><div class="v39-loot-grid v39-equip-grid">${filtered.map(r=>renderV39EquipmentTile(r,{selected:!a.remove&&r.key===a.key,keyAttribute:"data-accessory-candidate",showName:true})).join("")||"<p>装備できる在庫がありません。</p>"}</div>`;
    }else{
      const available=units.filter(eligibleAccessoryUnit);
      candidates=`${heading("ユニット候補",available.length+"体")}<small class="v39-accessory-selected-unit">${unit?esc(unit.name)+" Lv"+esc(resolveV39UnitExpDisplay(unit).level):"ユニット未選択"}</small><div class="v39-unit-icon-grid" role="group" aria-label="装備対象ユニット">${available.map(u=>renderV39UnitCard(u,{layout:"icon",snapshot:true,attribute:"data-accessory-unit",selected:u.id===a.unitId,inParty:party().some(p=>p.id===u.id)})).join("")||"<p>装備可能なユニットがいません。</p>"}</div>`;
    }
    const after=a.remove?null:row?.item;
    const pairBefore=unit?equipmentPreview(before):'<div class="v39-change-placeholder">ユニット未選択</div>';
    const pairAfter=a.remove?equipmentPreview(null):after?equipmentPreview(after):a.mode==="item"&&fixedRow?equipmentPreview(fixedRow.item):'<div class="v39-change-placeholder">装備候補を選択</div>';
    const tabs=`<div class="v39-expedition-pills" role="group" aria-label="比較項目">${[["equipment","装備差分"],["ability","能力・技能"]].map(([key,label])=>`<button type="button" class="v39-choice" data-accessory-tab="${key}" aria-pressed="${a.tab===key}">${label}</button>`).join("")}</div>`;
    const rows=preview?.ok?(a.tab==="equipment"
      ?compareV39Equipment(before,after).map(r=>({label:r.label,from:r.before,to:r.after,delta:r.delta,suffix:r.suffix??""}))
      :[...accessoryDeltaRows(unit.skillLevels,preview.unit.skillLevels,"技能："),...accessoryDeltaRows(unit.resistances,preview.unit.resistances,"耐性：")]):[];
    const reason=preview?.ok?"":preview?.reason??(!unit?"ユニットを選択してください。":"装備候補を選択してください。");
    const comparison=renderV39ChangeComparison({before:pairBefore,after:pairAfter,controls:tabs,gauges:preview?.ok&&a.tab==="ability"?abilityGauges(unit,preview.unit,"change"):"",rows,emptyText:reason||"数値差分なし"});
    return `<div class="v39-accessory-change"><div class="v39-accessory-fixed"><div class="v39-accessory-target">${fixed}</div><div class="v39-accessory-slots" role="group" aria-label="装飾品の装備枠">${slots}</div></div><div class="v39-two-panes v39-accessory-panes"><section class="v39-expedition-pane v39-change-candidates">${candidates}</section>${comparison}</div></div>`;
  }
  function handleAccessoryClick(button,action){
    const a=accessory;
    if(action==="close"||action==="accessory-back"){finishAccessory();return true;}
    if(button.dataset.accessorySlot!==undefined){
      const slot=button.dataset.accessorySlot;
      if(!V39_GACHA_ACCESSORY_SLOTS.includes(slot))return true;
      a.slot=slot;a.remove=false;
      if(a.mode==="unit"){a.key="";accessoryType="";}
      render();return true;
    }
    if(button.dataset.accessoryUnit!==undefined){
      if(a.mode!=="item"||!eligibleAccessoryUnit(units.find(u=>u.id===button.dataset.accessoryUnit)))return true;
      a.unitId=button.dataset.accessoryUnit;a.remove=false;render();return true;
    }
    if(button.dataset.accessoryCandidate!==undefined){
      if(a.mode!=="unit")return true;
      a.key=button.dataset.accessoryCandidate;a.remove=false;render();return true;
    }
    if(button.dataset.accessoryTab){a.tab=button.dataset.accessoryTab;render();return true;}
    if(action==="accessory-remove"){
      a.remove=!a.remove;render();return true;
    }
    if(action==="accessory-confirm"){
      const {preview}=accessorySelection();
      if(!preview?.ok){status.textContent=preview?.reason??"装備対象を選択してください。";return true;}
      const index=units.findIndex(u=>u.id===preview.unit.id);
      if(index<0)return true;
      units[index]=preview.unit;progress.inventory=preview.inventory;
      save();a.remove=false;
      if(a.mode==="unit")a.key="";
      render();status.textContent="装飾品を変更しました。";return true;
    }
    return true;
  }
  function renderLoot(){
      const stockCount=progress.inventory.reduce((total,row)=>total+row.count,0);
      const knownRecipes=new Set(progress.recipes);
      const recipes=getV39GachaExplorationRecipes().filter(row=>knownRecipes.has(row.合成結果));
      const equipped=equippedRows();
      const tabs=[["inventory","装備 "+stockCount],["equipped","装備中 "+equipped.filter(r=>r.item).length],["recipes","レシピ "+recipes.length]];
      let contents;
      if(lootTab==="recipes")contents=`<ul class="v39-loot-recipes">${recipes.map(row=>`<li><strong>${esc(row.合成結果)}</strong><small>${esc(row.素材||row.requirements.map(r=>describeV39FusionMaterial(r)+" ×"+r.count).join("、"))}</small></li>`).join("")||"<li>発見したレシピはありません。</li>"}</ul>`;
      else if(lootTab==="equipped")contents=`<ul class="v39-loot-equipped">${equipped.map(({unitId,slot,item})=>`<li><small>${esc(units.find(u=>u.id===unitId)?.name)} · ${esc(slot)}</small>${renderV39EquipmentDisplayRow(item,{inline:true,slot:" "})}${V39_GACHA_ACCESSORY_SLOTS.includes(slot)&&!progress.expedition&&eligibleAccessoryUnit(units.find(u=>u.id===unitId))?`<button type="button" data-accessory-open-unit="${esc(unitId)}" data-accessory-open-slot="${esc(slot)}">変更・取り外し</button>`:""}</li>`).join("")||"<li>装備中の品はありません。</li>"}</ul>`;
      else {
        const filtered=sortV39EquipmentList(filterV39EquipmentList(progress.inventory,{category:lootCategory,type:lootType}),lootSort);
        const row=filtered.find(r=>r.key===stockSelection)??filtered[0];
        stockSelection=row?.key??"";
        contents=split(`<section class="v39-expedition-pane">${lootFilters(progress.inventory)}${stockTiles(progress.inventory)}</section>`,
          `<section class="v39-expedition-pane">${row?`<h3>${esc(row.name)} · ${esc(row.qualityLabel??row.quality)} ×${row.count}</h3>
            ${equipmentPreview(row.item)}<p>${esc(getV39EquipmentSlotCandidates(row.item.source||row.name).join(" / "))}</p>
            <div class="v39-loot-stats">${getV39EquipmentDisplayStats(row.item).map(([label,n,suffix])=>`<span>${esc(label)} <b>${esc(n)}${esc(suffix??"")}</b></span>`).join("")}</div>
            <p>${esc(row.item.source?.説明??"")}</p>${getV39EquipmentSlotCandidates(row.item.source).some(slot=>V39_GACHA_ACCESSORY_SLOTS.includes(slot))?(progress.expedition?"<p>探索中は装備変更できません。</p>":`<button type="button" data-accessory-open-item="${esc(row.key)}">装備するユニットを選択</button>`):"<p>固定装備は変更できません。</p>"}`:"装備を選択してください。"}</section>`);
      }
      return `<section class="v39-expedition-pane v39-loot-overview"><div class="v39-expedition-pills" role="group" aria-label="所持品の種類">${tabs.map(([key,label])=>`<button type="button" class="v39-choice" data-loot-tab="${key}" aria-pressed="${lootTab===key}">${label}</button>`).join("")}</div>
        ${contents}</section>`;
  }
  function render({reset=false}={}){
    const expedition=progress.expedition, encounter=expedition?.encounter;
    const search=page==="search", members=party();
    onMusicRegion?.(expedition?.shrineId?"神域":expedition?.region??(search?(searchTab==="shrine"?"神域":region):""));
    const active=document.activeElement;
    const focusKey=body.contains(active)?(Object.entries(active.dataset).find(([key])=>key.startsWith("accessory"))??Object.entries(active.dataset).find(([key])=>key!=="pane")):null;
    const focusPane=active?.dataset?.pane;
    const previousPaneTops=reset?[]:Array.from(body.querySelectorAll(".v39-expedition-pane,.v39-change-comparison"),pane=>pane.scrollTop);
    if(partyLocked()||page!=="party"){editIndex=null;candidateId=null;}
    const editing=page==="party"&&editIndex!==null;
    dialog.dataset.view=page;
    dialog.dataset.editing=String(editing||!!accessory);
    dialog.dataset.accessory=String(!!accessory);
    title.textContent=accessory?"装備変更":editing?"ユニット変更":search&&expedition?(encounter?"遭遇確認":"探索結果"):pageTitles[page];
    const back=dialog.querySelector('[data-action="close"]');
    back.title=accessory?"元の画面へ戻る":isEncounterEdit()&&!editing?(editEncounterOnly?"次の敵へ戻る":"遭遇確認へ戻る"):search&&!expedition&&(selectedShrine||region)?(selectedShrine?"神域選択へ戻る":"地域選択へ戻る"):search&&encounter?"拠点へ（探索を保持）":editing?"編成へ戻る":"拠点へ";
    back.setAttribute("aria-label",back.title);
    tabs.hidden=!!accessory||editing||isEncounterEdit()||page==="loot"||(!!expedition&&page!=="party");
    const searchLabel=expedition?"探索を確認":"探索先";
    searchTabButton.title=searchLabel;
    searchTabButton.setAttribute("aria-label",searchLabel);
    searchTabButton.querySelector(".v39-icon-label").textContent=searchLabel;
    tabs.querySelectorAll("[data-page]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.page===page)));
    const accessoryView=accessory?accessorySelection():null;
    if(editing&&!accessory)showPartyChange(renderParty());
    else body.innerHTML=accessory?renderAccessoryChange(accessoryView):page==="party"?renderParty():page==="loot"?renderLoot():renderSearch();
    const panes=body.querySelectorAll(".v39-expedition-pane,.v39-change-comparison");
    panes.forEach((pane,index)=>{
      pane.tabIndex=0;
      if(!reset)pane.scrollTop=previousPaneTops[index]??0;
    });
    if(reset)body.scrollTop=0;
    else {
      if(focusKey&&!body.contains(active)){
        const [key,value]=focusKey;
        const candidates=[...body.querySelectorAll("button,input,select")].filter(node=>!node.disabled&&node.dataset[key]===value);
        const target=candidates.find(node=>node.dataset.pane===focusPane)??candidates[0];
        (target??body.querySelector('[data-roster-filter="search"]')??title).focus({preventScroll:true});
      }
    }
    const footerCopy=(main,detail)=>`<div class="v39-expedition-footer-copy"><strong>${main}</strong><small>${detail}</small></div>`;
    const primary=(action,label,blocked=false)=>`<button type="button" class="v39-expedition-primary" data-action="${action}"${disabled(blocked)}>${label}</button>`;
    let footer="";
    if(accessory){
      const {before,preview}=accessoryView;
      const reason=preview?.ok?"確定するまで装備・在庫は変わりません。":preview?.reason??"ユニットと装備候補を選択してください。";
      footer=`<small class="v39-change-reason">${esc(reason)}</small><div class="v39-change-footer-buttons"><button type="button" data-action="accessory-back">戻る</button><button type="button" data-action="accessory-remove" aria-pressed="${accessory.remove}"${disabled(!before||!!progress.expedition)}>${accessory.remove?"外すのを取消":"外す"}</button>${primary("accessory-confirm",accessory.remove?"取り外し確定":"変更確定",!preview?.ok)}</div>`;
    }else if(editing){
      const ids=progress.parties[progress.activeParty],before=units.find(unit=>unit.id===ids[editIndex]),after=units.find(unit=>unit.id===candidateId);
      const swapping=after&&ids.includes(after.id)&&before?.id!==after.id;
      const reason=after&&!validCandidate(ids,after)?dead(after)?"戦闘不能のユニットです。":after===before?"現在の枠と同じユニットです。":"変更できません。":"";
      footer=`<small class="v39-change-reason">${esc(reason||(!after?"候補を選択してください。":"変更を確定するまで編成は変わりません。"))}</small><div class="v39-change-footer-buttons">${before?renderV39IconButton({icon:"外す",label:"編成から外す",showLabel:true,attributes:'data-action="party-remove"'+disabled(isEncounterEdit()&&!dead(before)&&members.length===1)}):""}${before&&!dead(before)&&party()[0]?.id!==before.id?renderV39IconButton({icon:"先発",label:"先発にする",showLabel:true,attributes:'data-action="party-leader"'}):""}${primary("party-confirm",swapping?"位置交換":before?"変更確定":"追加確定",!validCandidate(ids,after))}</div>`;
    }else if(page==="party"&&!expedition){
      footer=footerCopy(`編成${progress.activeParty+1}`,"Lv順・同Lvは★順で組み直します")+
        primary("party-auto","自動編成（Lv順）",!units.some(unit=>!dead(unit)&&unit.hp>0));
    }else if(search&&encounter){
      footer=footerCopy(esc(v39ExplorationLocation(encounter)),`敵${encounter.enemies.length}体 · 味方${members.length}体`)+
        primary("battle","戦闘開始",!members.length);
    }else if(search&&expedition){
      footer=(expedition.finished?"":primary("continue","探索を続ける"))+'<button type="button" data-action="return">拠点へ帰還</button>';
    }else if(search&&depth!==null){
      footer=footerCopy(`${esc(selectedShrine?.name??region)} · 深度${depth}`,members.length?"":"編成でユニットを追加してください")+
        primary("scout","探索する",!members.length);
    }
    if(search&&!expedition&&searchTab==="shrine"&&!selectedShrine)footer=members.length?"":"出撃できるユニットを編成してください。";
    if(search&&encounter)footer=`<button data-action="close">拠点へ（探索を保持）</button>`+footer;
    actions.innerHTML=footer;
    actions.hidden=!footer;
  }
  function chooseRegion(){
    const previous=selectedShrine?.id??region;
    const key=selectedShrine?"shrine":"region";
    selectedShrine=null;region="";depth=null;
    render({reset:true});
    const choice=[...body.querySelectorAll(`[data-${key}]`)].find(button=>button.dataset[key]===previous);
    (choice??title).focus();
  }
  function scout(request){
    if(!party().length||progress.expedition?.encounter)return;
    comparison.length=0;lastResult=null;
    const encounter=scoutV39GachaEncounter(request,progress,units,Math.random,{testMode});
    if(!encounter){status.textContent="この条件で出現する敵編成を作れませんでした。";return;}
    save();
    render({reset:true});
    title.focus({preventScroll:true});
  }
  dialog.addEventListener("change",event=>{
    const target=event.target;
    if(accessory&&target.matches("[data-accessory-filter]")){
      if(target.dataset.accessoryFilter==="type")accessoryType=target.value;
      if(target.dataset.accessoryFilter==="sort")accessorySort=target.value;
      render();return;
    }
    if(target.matches("[data-loot-option]")){
      if(target.dataset.lootOption==="category"){lootCategory=target.value;lootType="";}
      if(target.dataset.lootOption==="type")lootType=target.value;
      if(target.dataset.lootOption==="sort")lootSort=target.value;
      render();return;
    }
  });
  dialog.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button||button.disabled||button.closest(".v39-screen-help"))return;
    status.textContent="";
    const {action,shrine}=button.dataset;
    if(accessory){handleAccessoryClick(button,action);return;}
    if(button.dataset.accessoryOpenUnit!==undefined){beginAccessory("unit",{unitId:button.dataset.accessoryOpenUnit,slot:button.dataset.accessoryOpenSlot});return;}
    if(page==="loot"&&button.dataset.accessoryOpenItem!==undefined){beginAccessory("item",{key:button.dataset.accessoryOpenItem});return;}
    if(page==="search"&&progress.expedition?.encounter&&selectComparison(button,[party(),progress.expedition.encounter.enemies],comparison)){render();return;}
    if(action==="encounter-party"&&page==="search"&&progress.expedition?.encounter&&!progress.expedition.finished){
      editingEncounter=progress.expedition.encounter;
      viewedId=comparison[0]??"";detailTab="status";skillName="";page="party";
      render({reset:true});title.focus({preventScroll:true});return;
    }
    if(button.dataset.resultUnit){
      viewedId=button.dataset.resultUnit;page="party";detailTab="status";render({reset:true});return;
    }
    if(button.dataset.viewSlot!==undefined){
      viewedId=progress.parties[progress.activeParty][Number(button.dataset.viewSlot)];skillName="";render();return;
    }
    if(button.dataset.partyDetail){detailTab=button.dataset.partyDetail;render();return;}
    if(button.dataset.v39CharacterSkill){skillName=skillName===button.dataset.v39CharacterSkill?"":button.dataset.v39CharacterSkill;render();return;}
    if(button.dataset.editSlot!==undefined){
      const slot=Number(button.dataset.editSlot);
      if(page!=="party"||!canEditPartySlot(slot,progress.parties[progress.activeParty].length,config.partyLimit,partyLocked()))return;
      editIndex=slot;candidateId=null;
      render({reset:true});title.focus({preventScroll:true});return;
    }
    if(button.dataset.changeCandidate!==undefined){
      if(editIndex===null||partyLocked())return;
      const old=body.querySelector("[data-change-candidate].selected");
      old?.classList.remove("selected");
      old?.setAttribute("aria-pressed","false");
      button.classList.add("selected");
      button.setAttribute("aria-pressed","true");
      candidateId=button.dataset.changeCandidate;
      render();return;
    }
    if(action==="party-auto"){
      if(page!=="party"||editIndex!==null||progress.expedition)return;
      const next=getV39GachaAutoPartyIds(units);
      if(!next.length||!updateV39GachaParty(progress,units,next))return;
      viewedId=next[0];detailTab="status";skillName="";
      save();
      render();
      status.textContent=`${next.length}体を自動編成しました。`;
      actions.querySelector('[data-action="party-auto"]')?.focus({preventScroll:true});
      return;
    }
    if(action==="party-confirm"||action==="party-remove"||action==="party-leader"){commitPartyChange(action);return;}
    if(action==="close"&&editIndex!==null){finishPartyChange();return;}
    if(action==="close"&&isEncounterEdit()){returnToEncounter();return;}
    if(button.dataset.page){
      const next=button.dataset.page;
      if(page!==next){
        page=next;editIndex=null;candidateId=null;
        render({reset:true});
        if(!tabs.hidden&&tabs.contains(button))button.focus({preventScroll:true});
        else title.focus({preventScroll:true});
      }
      return;
    }
    if(button.dataset.party!==undefined){
      if(progress.expedition||editIndex!==null)return;
      progress.activeParty=Number(button.dataset.party);viewedId="";skillName="";
      save();render();return;
    }
    if(button.dataset.searchTab){
      searchTab=button.dataset.searchTab;
      render({reset:true});
      body.querySelector('[data-search-tab][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if(button.dataset.region||shrine){
      selectedShrine=shrine?config.shrines.find(row=>row.id===shrine):null;
      region=button.dataset.region??"";
      depth=null;
      render({reset:true});
      body.querySelector("[data-depth]")?.focus({preventScroll:true});
      return;
    }
    if(!progress.expedition&&page==="search"&&(selectedShrine||region)&&(action==="choose-region"||action==="close")){
      chooseRegion();return;
    }
    if(button.dataset.depth!==undefined){
      const value=Number(button.dataset.depth), terrain=config.regions[region];
      if(selectedShrine){
        if(!getV39GachaShrineStages(selectedShrine,progress,{testMode}).some(row=>row.depth===value&&row.open))return;
      }else if(!terrain||!Number.isInteger(value)||value<terrain.min||value>terrain.max)return;
      depth=value;render();
      body.querySelector('[data-depth][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if(page==="loot"){
      if(button.dataset.lootTab){lootTab=button.dataset.lootTab;render({reset:true});return;}
      if(button.dataset.lootItem!==undefined&&progress.inventory.some(item=>item.key===button.dataset.lootItem)){
        stockSelection=button.dataset.lootItem;render();return;
      }
    }
    if(action==="close")dialog.close();
    if(action==="scout"&&depth!==null)scout(selectedShrine?{shrineId:selectedShrine.id,shrineDepth:depth}:{region,depth});
    if(action==="final")scout({final:true});
    if(action==="continue")scout({region:progress.expedition.region,depth:progress.expedition.depth});
    if(action==="return"){dialog.close();returnToBase();}
    if(action==="battle"){dialog.close();start();}
  });
  dialog.addEventListener("cancel",event=>{
    if(accessory){event.preventDefault();finishAccessory();}
    else if(editIndex!==null){event.preventDefault();finishPartyChange();}
    else if(isEncounterEdit()){event.preventDefault();returnToEncounter();}
    else if(!progress.expedition&&page==="search"&&(selectedShrine||region)){event.preventDefault();chooseRegion();}
  });
  dialog.addEventListener("close",()=>{dialog.remove();onClosed?.(units);},{once:true});
  screen.append(dialog);
  try {
    render();
    dialog.showModal();
    if(initialAccessoryUnitId){
      if(!eligibleAccessoryUnit(units.find(u=>u.id===initialAccessoryUnitId))||progress.expedition){dialog.close();return;}
      beginAccessory("unit",{unitId:initialAccessoryUnitId},true);
    }
    title.focus({preventScroll:true});
  } catch(error) {
    dialog.remove();
    throw error;
  }
}
