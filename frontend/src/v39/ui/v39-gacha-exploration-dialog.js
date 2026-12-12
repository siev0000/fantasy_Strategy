import {EQUIPMENT_SLOT_KEYS} from "../../constants/unitCommon.js";
import {canEditPartySlot,abilityKeys} from "../../lib/v39-gacha-presentation.js";
import {abilityGauges,teamComparison,selectComparison} from "./v39-gacha-comparison.js";
import {renderV39GachaUnitDetail} from "../unit/v39-gacha-unit-detail.js";
import {escapeHtml as esc} from "../../lib/escape-html.js";
import {createV39GachaEncounter,equipV39GachaExplorationReward,previewV39GachaExplorationEquipment,getV39GachaExplorationRecipes,getV39GachaParty,updateV39GachaParty,
  V39_GACHA_EXPLORATION as config} from "../../lib/v39-gacha-exploration.js";
import {canV39ChangeUnitEquipmentSlot,getV39EquipmentSlotCandidates} from "../../lib/v39-equipment-rules.js";
import {getV39EquipmentDisplayStats,compareV39Equipment,renderV39EquipmentTile,renderV39EquipmentDisplayRow} from "./v39-equipment-display.js";
import {V39_EQUIPMENT_CATEGORIES,V39_EQUIPMENT_SORT_OPTIONS,filterV39EquipmentList,getV39EquipmentListTypes,sortV39EquipmentList} from "./v39-equipment-list-options.js";
import "./v39-gacha-exploration-dialog.css";
import {resolveV39UnitExpDisplay} from "../../lib/v39-unit-experience.js";
import {getV39UnitCardVitals,renderV39UnitCard} from "../unit/v39-unit-card.js";
import {renderV39IconButton,renderV39ScreenIcon} from "./v39-screen-icons.js";
import {renderV39CompactHeader,renderV39TicketWallet,renderV39TwoPanes,renderV39ChangeComparison} from "./v39-screen-layout.js";
import {renderV39ScreenHelp} from "./v39-screen-help.js";
import {V39_SCREEN_HELP_COPY} from "./v39-screen-help-copy.js";
import {resolveV39GachaFieldArtwork} from "../../lib/v39-gacha-field-artwork.js";
import fieldConfig from "../../../../config/v39-gacha-field.json";

const regionArt=import.meta.glob("../../../../assets/images/background/terrain/昼/{平地,森,荒野,山岳,雪原,火山,洞窟,海}_背景.webp",{eager:true,import:"default"});
const regionPortraits=new Map(Object.entries(regionArt).map(([path,src])=>[path.split("/").at(-1).replace("_背景.webp",""),src]));
const pageTitles={search:"探索先",party:"編成",loot:"所持品"};

export function openV39GachaExplorationDialog(screen,{initialTab="search",initialUnitId="",lastResult,onClosed,progress,units,save,start,returnToBase,updateUnits,testMode=false}) {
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
  let page=initialTab, searchTab="region", unassignedOnly=false, equipmentKey="";
  let region="", depth=null;
  let editIndex=null, candidateId=null, editingEncounter=null;
  let lootTab="inventory",lootMode="",lootTarget=null,lootRemove=false,lootComparison="equipment";
  let lootCategory="",lootType="",lootSort="type",lootOverviewTop=0;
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
  let viewedId="",detailTab="status",skillName="",stockSelection="",savedFilters,ownerId=initialUnitId,fromParty=false;
  if(ownerId)lootTab="equipped";
  function renderEncounter(encounter){
    return teamComparison([party(),encounter.enemies],comparison,`${encounter.region} · 深度${encounter.depth} · ${encounter.label}`,{
      encounter:true,
      allyAction:encounter&&!progress.expedition.finished?'<button type="button" data-action="encounter-party">編成変更</button>':""
    });
  }
  function partyDetail(unit,index,locked){
    if(!unit)return "<p>空き枠からユニットを追加してください。</p>";
    return renderV39GachaUnitDetail(unit,{
      tab:detailTab,skillName,tabAttribute:"data-party-detail",
      headerAction:`<button type="button" data-edit-slot="${index}"${disabled(locked)}>編成変更</button>`,
      equipmentAction:`<button type="button" data-action="party-equipment"${disabled(!!progress.expedition||dead(unit))}>装備変更</button>`
    });
  }
  function renderSearch() {
    const expedition=progress.expedition;
    if(expedition?.encounter)return renderEncounter(expedition.encounter);
    if(expedition){
      const loot=expedition.loot;
      const members=expedition.partyIds.map(id=>units.find(u=>u.id===id)).filter(Boolean);
      return split(`<section class="v39-expedition-pane"><p class="v39-expedition-meta">${esc(expedition.region)} · 深度${expedition.depth} 攻略</p>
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
        ${(loot?.items??[]).map(item=>`<li><span>${esc(item.name)} ${esc(item.qualityLabel||"")}</span><strong>×${esc(item.count??1)}</strong></li>`).join("")}
        ${(loot?.recipes??[]).map(name=>`<li>合成情報 · ${esc(name)}</li>`).join("")}</ul></section>`);
    }
    const members=party();
    const partyInfo=`<div class="v39-expedition-party-summary"><div><strong>${partyLabel(members)}</strong><small>${leaderLabel(members)}</small></div>
      <button type="button" data-page="party">編成を確認</button></div>`;
    const searchLayout=(choices,summary)=>renderV39TwoPanes(choices,summary,{className:"v39-expedition-split v39-expedition-search-layout"});
    const category=`<div class="v39-expedition-pills" role="group" aria-label="探索先の種類">
      <button type="button" class="v39-choice" data-search-tab="region" aria-pressed="${searchTab==="region"}">地域</button>
      <button type="button" class="v39-choice" data-search-tab="shrine" aria-pressed="${searchTab==="shrine"}">神域</button></div>`;
    if(searchTab==="shrine"){
      const shrines=config.shrines.map(shrine=>{
        const max=config.regions[shrine.region].max;
        const open=testMode||progress.clearedDepths[shrine.region]>=max;
        const done=progress.shrines.includes(shrine.id);
        const image=resolveV39GachaFieldArtwork(fieldConfig,shrine.name,import.meta.env.BASE_URL).background;
        return `<button type="button" data-shrine="${esc(shrine.id)}"${disabled(!open||!members.length)}>${image?`<img src="${esc(image)}" alt="" loading="lazy">`:""}<strong>${esc(shrine.name)}</strong>
          ${renderV39UnitCard({name:shrine.guardian,race:shrine.guardian,className:shrine.guardian},{layout:"tile",showLevel:false,showVitals:false,portrait:true,interactive:false,snapshot:true,dead:false})}
          <span>${esc(shrine.guardian)} Lv40</span>
          <small>${open?`配下 Lv${config.shrineMinionLevel} ×${config.shrineMinionCount}`:`${esc(shrine.region)} 深度${max}の攻略で解放`}</small>
          <small>${done?"攻略済み":open?"解放済み":"未解放"}${open&&members.length?" · 遭遇確認へ":""}</small></button>`;
      }).join("");
      const clearedShrines=config.shrines.filter(shrine=>progress.shrines.includes(shrine.id)).length;
      return searchLayout(`<section class="v39-expedition-pane v39-expedition-choices" aria-label="探索先の選択">${category}
          <div class="v39-expedition-shrines">${shrines}</div>
          ${testMode||(!progress.cleared&&progress.shrines.length>=config.shrines.length)
            ?`<button type="button" data-action="final"${disabled(!config.finalBoss||!members.length)}>最終決戦 Lv50 · 遭遇確認へ</button>
              ${config.finalBoss?"":"<p>最終決戦の敵編成は未設定です。</p>"}`:progress.cleared?"<p>ゲームクリア</p>":`<p>四神をすべて攻略すると最終決戦が解放されます（${clearedShrines}/${config.shrines.length}）。</p>`}</section>`,
        `<section class="v39-expedition-pane v39-expedition-summary" aria-label="探索概要">${heading("神域攻略",clearedShrines+" / "+config.shrines.length)}
          ${partyInfo}</section>`);
    }
    const terrain=config.regions[region];
    const completed=progress.clearedDepths[region];
    const forecast=depth===null?[]:(config.depths[depth]??[]);
    const [min,max,strong,minCount,maxCount]=forecast;
    const summary=`<section class="v39-expedition-pane v39-expedition-summary" aria-label="探索概要">
      ${terrain?`<div class="v39-expedition-summary-title">${heading(esc(region),depth===null?"深度を選択":"深度"+depth)}<small>${completed==null?"未攻略":`深度${completed}まで攻略済み`}</small></div>`:""}
      ${forecast.length?`<dl class="v39-expedition-forecast"><div><dt>通常の敵</dt><dd>Lv${min}〜${max}</dd></div>
        <div><dt>強敵</dt><dd>Lv${strong}</dd></div><div><dt>敵の数</dt><dd>${minCount}〜${maxCount}体</dd></div></dl>`:""}
      ${partyInfo}</section>`;
    const regionImage=regionPortraits.get(terrain?.terrain);
    const choices=terrain
      ?`<section class="v39-expedition-pane v39-expedition-choices v39-expedition-depth-pane" aria-label="深度の選択">
        ${regionImage?`<img class="v39-expedition-depth-art" src="${esc(regionImage)}" alt="">`:""}
        <div class="v39-expedition-depth-controls">
        <div class="v39-gacha-section-title"><h3>${esc(region)}の深度</h3>${renderV39ScreenHelp("深度",V39_SCREEN_HELP_COPY.gachaDepth)}</div>
        <div class="v39-expedition-depth" role="group" aria-label="深度">
          ${Array.from({length:terrain.max-terrain.min+1},(_,index)=>terrain.min+index).map(value=>
            `<button type="button" class="v39-choice" data-depth="${value}" aria-label="深度${value}" aria-pressed="${value===depth}">${value}</button>`).join("")}
        </div><button type="button" data-action="choose-region">地域を選び直す</button></div></section>`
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
    if(editIndex!==null&&!locked)return renderPartyChange(ids,byId,role);
    const viewed=byId.get(ids.find(id=>id===viewedId))??leader??byId.get(ids[0]);
    viewedId=viewed?.id;
    return split(`<section class="v39-expedition-pane v39-expedition-party-overview">${heading("出撃編成",ids.length+" / "+config.partyLimit+"体")}
      <div class="v39-expedition-presets" role="group" aria-label="編成パターン">${progress.parties.map((_,index)=>
        `<button type="button" class="v39-choice" data-party="${index}" aria-pressed="${index===progress.activeParty}"${disabled(!!progress.expedition)} aria-label="編成${index+1}" title="編成${index+1}">${index+1}</button>`).join("")}</div>
      <ol class="v39-expedition-slots">${Array.from({length:config.partyLimit},(_,index)=>{
        const unit=byId.get(ids[index]);
        return `<li class="v39-expedition-overview-slot">${unit
          ?renderV39UnitCard(unit,{layout:"tile",snapshot:true,portrait:true,attribute:"data-view-slot",id:index,interactive:true,showVitals:true,selected:unit===viewed})+(unit.id===leader?.id?`<span class="v39-expedition-leader-mark" role="img" aria-label="先発" title="先発">${renderV39ScreenIcon("先発")}</span>`:"")
          :`<button type="button" class="v39-expedition-empty-slot" data-edit-slot="${index}"${disabled(!canEditPartySlot(index,ids.length,config.partyLimit,locked))} aria-label="空き枠${index+1}に追加"><strong>＋</strong><small>空き枠</small></button>`}</li>`;
      }).join("")}</ol>
      ${locked?"<small>探索中は編成を変更できません。</small>":""}</section>`,
      `<section class="v39-expedition-pane v39-party-detail squad-detail-pane">${partyDetail(viewed,ids.indexOf(viewedId),locked)}</section>`);
  }
  function validCandidate(ids,unit){
    return canEditPartySlot(editIndex,ids.length,config.partyLimit,partyLocked())&&unit&&!dead(unit)&&!ids.includes(unit.id);
  }
  function renderPartyChange(ids,byId,role){
    const before=byId.get(ids[editIndex]), after=byId.get(candidateId);
    const visible=unassignedOnly?units.filter(unit=>!ids.includes(unit.id)):units;
    const placeholder=text=>`<div class="v39-change-placeholder">${esc(text)}</div>`;
    const comparisonCard=unit=>renderV39UnitCard(unit,{
      layout:"tile",snapshot:true,interactive:false,showVitals:false,showLevel:false,
      meta:`Lv${resolveV39UnitExpDisplay(unit).level}`,status:role(unit)
    });
    return `<div class="v39-change-layout v39-expedition-change-layout v39-party-change">
      <section class="v39-expedition-pane v39-change-candidates"><div class="v39-party-candidate-toolbar">${heading("所持ユニット",visible.length+"体")}
        <div class="v39-expedition-pills" role="group" aria-label="所持ユニットの絞り込み">
          <button type="button" class="v39-choice" data-filter="all" aria-pressed="${!unassignedOnly}">すべて</button>
          <button type="button" class="v39-choice" data-filter="unassigned" aria-pressed="${unassignedOnly}">未編成</button></div></div>
        <div class="v39-unit-icon-grid" role="group" aria-label="変更候補">${visible.map(unit=>renderV39UnitCard(unit,{
          layout:"icon",snapshot:true,attribute:"data-change-candidate",selected:unit.id===candidateId,inParty:ids.includes(unit.id)
        })).join("")||'<div class="v39-unit-icon-empty">該当するユニットがいません。</div>'}</div></section>
      ${renderV39ChangeComparison({before:before?comparisonCard(before):placeholder("空き枠"),after:after?comparisonCard(after):placeholder("候補を選択"),gauges:abilityGauges(before,after,"change")})}
    </div>`;
  }
  function finishPartyChange(){
    const slot=editIndex;
    editIndex=null;candidateId=null;
    render({reset:true});
    (body.querySelector(`[data-view-slot="${slot}"],[data-edit-slot="${slot}"]:not(:disabled)`)??title).focus({preventScroll:true});
  }
  function returnToEncounter(){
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
      next=[...ids];if(editIndex<ids.length)next[editIndex]=after.id;else next.push(after.id);
    }else if(action==="party-remove"&&before){
      next=ids.filter(id=>id!==before.id);
    }else if(action==="party-leader"&&before&&!dead(before)&&party()[0]?.id!==before.id){
      next=[before.id,...ids.filter(id=>id!==before.id)];
    }else return;
    viewedId=action==="party-confirm"?candidateId:action==="party-leader"?before.id:next[editIndex];
    if(!updateV39GachaParty(progress,units,next,{encounter:editingEncounter}))return;
    save();
    if(isEncounterEdit())returnToEncounter();
    else finishPartyChange();
  }
  function equipmentTargets(item){
    if(!item)return [];
    const slots=getV39EquipmentSlotCandidates(item.item.source||item.name);
    return units.flatMap(unit=>!dead(unit)?slots.filter(slot=>canV39ChangeUnitEquipmentSlot(unit,slot,{allowHero:true}))
      .map(slot=>({unitId:unit.id,slot})):[]);
  }
  function equippedRows(){
    if(ownerId){
      const owner=units.find(u=>u.id===ownerId);
      if(!owner||dead(owner))return [];
      return EQUIPMENT_SLOT_KEYS.filter(slot=>canV39ChangeUnitEquipmentSlot(owner,slot,{allowHero:true}))
        .map(slot=>({unitId:ownerId,slot,item:owner.equipment?.find(row=>row.slot===slot)}));
    }
    return units.flatMap(unit=>(unit.equipment??[]).filter(item=>canV39ChangeUnitEquipmentSlot(unit,item.slot,{allowHero:true}))
      .map(item=>({unitId:unit.id,slot:item.slot,item})));
  }
  function compatibleStock(){
    if(lootMode!=="slot")return progress.inventory;
    return progress.inventory.filter(row=>getV39EquipmentSlotCandidates(row.item.source||row.name).includes(lootTarget?.slot));
  }
  function equipmentContext(){
    if(!lootMode||progress.expedition)return {};
    const item=progress.inventory.find(row=>row.key===equipmentKey);
    const unit=units.find(row=>row.id===lootTarget?.unitId);
    const before=unit?.equipment?.find(row=>row.slot===lootTarget?.slot);
    if(!unit||!lootTarget)return {item,unit,before};
    if(dead(unit)&&!lootRemove)return {item,unit,before,reason:"戦闘不能のユニットです。"};
    if(lootMode==="item"&&!equipmentTargets(item).some(row=>row.unitId===lootTarget.unitId&&row.slot===lootTarget.slot))return {item,unit,before,reason:"この部位には装備できません。"};
    if(!lootRemove&&(!item||!compatibleStock().includes(item)))return {item,unit,before,reason:"装備候補を選択してください。"};
    if(lootRemove&&!before)return {item,unit,before,reason:"装備がありません。"};
    const request={unitId:unit.id,slot:lootTarget.slot,...(lootRemove?{}:{inventoryKey:item.key,name:item.name,rarity:item.quality})};
    const result=previewV39GachaExplorationEquipment(progress,units,request);
    const updated=result.units?.find(row=>row.id===unit.id);
    return {item,unit,before,request,result,updated,after:updated?.equipment?.find(row=>row.slot===lootTarget.slot),
      reason:result.ok?"":result.reason};
  }
  function lootFilters(rows){
    const select=(key,label,options,value)=>`<select data-loot-option="${key}" aria-label="${label}">${options.map(([id,name])=>`<option value="${esc(id)}"${id===value?" selected":""}>${esc(name)}</option>`).join("")}</select>`;
    return `<div class="v39-loot-filters">${select("category","分類",[["","すべて"],...V39_EQUIPMENT_CATEGORIES.map(v=>[v,v])],lootCategory)}
      ${select("type","装備種",[["","すべての装備種"],...getV39EquipmentListTypes(rows,lootCategory).map(v=>[v,v])],lootType)}
      ${select("sort","並び替え",V39_EQUIPMENT_SORT_OPTIONS,lootSort)}</div>`;
  }
  function stockTiles(rows){
    const matching=sortV39EquipmentList(filterV39EquipmentList(rows,{category:lootCategory,type:lootType}),lootSort);
    return `<div class="v39-loot-grid v39-equip-grid">${matching.map(row=>renderV39EquipmentTile(row,{selected:row.key===(lootMode?equipmentKey:stockSelection),keyAttribute:"data-loot-item",showName:true,disabled:false})).join("")||"<p>該当する装備がありません。</p>"}</div>`;
  }
  function equipmentPreview(item){
    return item?renderV39EquipmentDisplayRow(item,{slot:" "})+`<small>${esc([...(item.traits??[]),...(item.enchantments??[])].join("・"))}</small>`:'<div class="v39-change-placeholder">なし</div>';
  }
  function unitEffectRows(before,after){
    if(!before||!after)return [];
    const a=getV39UnitCardVitals(before),b=getV39UnitCardVitals(after);
    const rows=[{label:"最大HP",from:a.hp.max,to:b.hp.max},{label:"最大AP",from:a.ap.max,to:b.ap.max}];
    for(const group of ["status","skillLevels","resistances"]){
      const old=before[group]??{},next=after[group]??{};
      for(const key of new Set([...Object.keys(old),...Object.keys(next)])){
        if(group==="status"&&["HP","AP"].includes(key))continue;
        const from=old[key],to=next[key];
        if(from==null||to==null||from===""||to===""||!Number.isFinite(Number(from))||!Number.isFinite(Number(to)))continue;
        rows.push({label:group==="resistances"?key+"耐性":key,from,to});
      }
    }
    return rows.filter(row=>Number(row.from)!==Number(row.to));
  }
  function renderLoot(c){
    const recipes=getV39GachaExplorationRecipes().filter(row=>progress.recipes.includes(row.合成結果));
    if(!lootMode){
      const stockCount=progress.inventory.reduce((total,row)=>total+row.count,0);
      const equipped=equippedRows();
      const tabs=[["inventory","装備 "+stockCount],["equipped","装備中 "+equipped.filter(r=>r.item).length],["recipes","レシピ "+recipes.length]];
      let contents;
      if(lootTab==="recipes")contents=`<ul class="v39-loot-recipes">${recipes.map(row=>`<li><strong>${esc(row.合成結果)}</strong><small>${esc(row.素材)}</small></li>`).join("")||"<li>発見したレシピはありません。</li>"}</ul>`;
      else if(lootTab==="equipped")contents=`<ul class="v39-loot-equipped">${equipped.map(({unitId,slot,item},index)=>`<li><button type="button" data-loot-equipped="${index}"${disabled(!!progress.expedition)}><small>${esc(units.find(u=>u.id===unitId)?.name)} · ${esc(slot)}</small>${item?renderV39EquipmentDisplayRow(item,{inline:true,slot:" "}):"空き"}</button></li>`).join("")||"<li>変更可能な装備はありません。</li>"}</ul>`;
      else {
        const filtered=sortV39EquipmentList(filterV39EquipmentList(progress.inventory,{category:lootCategory,type:lootType}),lootSort);
        const row=filtered.find(r=>r.key===stockSelection)??filtered[0];
        stockSelection=row?.key??"";
        contents=split(`<section class="v39-expedition-pane">${lootFilters(progress.inventory)}${stockTiles(progress.inventory)}</section>`,
          `<section class="v39-expedition-pane">${row?`<h3>${esc(row.name)} · ${esc(row.qualityLabel??row.quality)} ×${row.count}</h3>
            ${equipmentPreview(row.item)}<p>${esc(getV39EquipmentSlotCandidates(row.item.source||row.name).join(" / "))}</p>
            <div class="v39-loot-stats">${getV39EquipmentDisplayStats(row.item).map(([label,n,suffix])=>`<span>${esc(label)} <b>${esc(n)}${esc(suffix??"")}</b></span>`).join("")}</div>
            <p>${esc(row.item.source?.説明??"")}</p>`:"装備を選択してください。"}</section>`);
      }
      return `<section class="v39-expedition-pane v39-loot-overview"><div class="v39-expedition-pills" role="group" aria-label="所持品の種類">${tabs.map(([key,label])=>`<button type="button" class="v39-choice" data-loot-tab="${key}" aria-pressed="${lootTab===key}">${label}</button>`).join("")}</div>
        ${progress.expedition?"<small>探索中は装備を変更できません。</small>":""}${contents}</section>`;
    }
    const targets=equipmentTargets(c.item);
    const targetList=targets.map(({unitId,slot},index)=>{
      const unit=units.find(row=>row.id===unitId),selected=lootTarget?.unitId===unitId&&lootTarget?.slot===slot;
      return `<li class="v39-expedition-unit">${unitCard(unit,selected?"選択中":null,selected)}<button type="button" class="v39-choice" data-loot-target="${index}" aria-pressed="${selected}">${esc(slot)}に装備</button></li>`;
    }).join("");
    const candidateContent=lootMode==="item"
      ?`${c.item?equipmentPreview(c.item.item):""}<h3>装備するユニット・部位</h3><ul class="v39-expedition-unit-list">${targetList||"<li>装備可能なユニットがいません。</li>"}</ul>`
      :`<h3>${esc(c.unit?.name)} · ${esc(lootTarget?.slot)}</h3><button type="button" class="v39-choice" data-action="loot-remove" aria-pressed="${lootRemove}"${disabled(!c.before)}>装備を外す</button>${lootFilters(compatibleStock())}${stockTiles(compatibleStock())}`;
    const valid=c.result?.ok&&c.updated;
    const rows=!valid?[]:lootComparison==="equipment"?compareV39Equipment(c.before,c.after).map(({label,before,after,delta,suffix})=>({label,from:before,to:after,delta,suffix})):unitEffectRows(c.unit,c.updated).filter(r=>!abilityKeys.includes(r.label));
    const effects=item=>new Set([...(item?.traits??[]),...(item?.enchantments??[])].map(v=>typeof v==="string"?v:v.name??v.名前).filter(Boolean));
    const oldEffects=effects(c.before),newEffects=effects(c.after);
    const changes=[...[...oldEffects].filter(v=>!newEffects.has(v)).map(v=>"− "+v),...[...newEffects].filter(v=>!oldEffects.has(v)).map(v=>"＋ "+v)];
    const controls=`${valid&&changes.length?`<p>${esc(changes.join(" / "))}</p>`:""}<div class="v39-expedition-pills" role="group" aria-label="比較項目"><button type="button" class="v39-choice" data-loot-compare="equipment" aria-pressed="${lootComparison==="equipment"}">装備差分</button><button type="button" class="v39-choice" data-loot-compare="unit" aria-pressed="${lootComparison==="unit"}">能力・技能</button></div>`;
    return `<div class="v39-change-layout v39-expedition-change-layout"><section class="v39-expedition-pane v39-change-candidates">${candidateContent}</section>
      ${renderV39ChangeComparison({before:equipmentPreview(c.before),after:valid?equipmentPreview(c.after):'<div class="v39-change-placeholder">候補を選択</div>',rows,controls,gauges:valid&&lootComparison!=="equipment"?abilityGauges(c.unit,c.updated,"change"):"",emptyText:valid&&lootComparison==="equipment"?"数値の変化なし":"",beforeLabel:"変更前の装備",afterLabel:"変更後の装備"})}</div>`;
  }
  function beginLootChange(mode,itemKey="",target=null){
    if(progress.expedition||page!=="loot")return;
    savedFilters={lootCategory,lootType,lootSort};
    lootOverviewTop=body.querySelector(".v39-loot-overview .v39-expedition-pane, .v39-loot-overview:not(:has(.v39-two-panes))")?.scrollTop||body.scrollTop;lootMode=mode;equipmentKey=itemKey;lootTarget=target;lootRemove=false;lootComparison="equipment";
    if(mode==="slot"){lootCategory="";lootType="";}
    render({reset:true});title.focus({preventScroll:true});
  }
  function finishLootChange(){
    const lastTarget=lootTarget;
    if(savedFilters)({lootCategory,lootType,lootSort}=savedFilters);
    lootMode="";lootTarget=null;lootRemove=false;equipmentKey="";
    render({reset:true});body.scrollTop=lootOverviewTop;const pane=body.querySelector(".v39-loot-overview .v39-expedition-pane")??body.querySelector(".v39-loot-overview");
    if(pane)pane.scrollTop=lootOverviewTop;
    const index=equippedRows().findIndex(row=>row.unitId===lastTarget?.unitId&&row.slot===lastTarget?.slot);
    (pane?.querySelector(`[data-loot-equipped="${index}"],[data-loot-item][aria-pressed="true"]`)??pane?.querySelector("button:not(:disabled)")??title).focus({preventScroll:true});
  }
  function commitLootChange(){
    const c=equipmentContext();
    if(page!=="loot"||!lootMode||!c.result?.ok||!c.updated)return;
    const result=equipV39GachaExplorationReward(progress,units,c.request);
    if(!result.ok){status.textContent=result.reason;return;}
    units=result.units;updateUnits(units);
    finishLootChange();
    status.textContent=c.after?"装備を変更しました。":"外した装備を所持品へ戻しました。";
  }
  function render({reset=false}={}){
    const expedition=progress.expedition, encounter=expedition?.encounter;
    const search=page==="search", members=party();
    const active=document.activeElement;
    const focusKey=body.contains(active)?Object.entries(active.dataset).find(([key])=>key!=="pane"):null;
    const focusPane=active?.dataset?.pane;
    const previousPaneTops=reset?[]:Array.from(body.querySelectorAll(".v39-expedition-pane,.v39-change-comparison"),pane=>pane.scrollTop);
    if(partyLocked()||page!=="party"){editIndex=null;candidateId=null;}
    if(expedition||page!=="loot"){lootMode="";lootTarget=null;lootRemove=false;equipmentKey="";}
    const editing=page==="party"&&editIndex!==null,lootEditing=page==="loot"&&!!lootMode;
    const lootContext=lootEditing?equipmentContext():{};
    dialog.dataset.view=page;
    dialog.dataset.editing=String(editing||lootEditing);
    title.textContent=lootEditing?"装備変更":editing?"ユニット変更":search&&expedition?(encounter?"遭遇確認":"探索結果"):pageTitles[page];
    const back=dialog.querySelector('[data-action="close"]');
    back.title=isEncounterEdit()&&!editing?"遭遇確認へ戻る":search&&!expedition&&searchTab==="region"&&region?"地域選択へ戻る":search&&encounter?"拠点へ（探索を保持）":fromParty&&!lootEditing?"編成へ戻る":lootEditing?"所持品へ戻る":editing?"編成へ戻る":"拠点へ";
    back.setAttribute("aria-label",back.title);
    tabs.hidden=editing||isEncounterEdit()||page==="loot"||(!!expedition&&page!=="party");
    const searchLabel=expedition?"探索を確認":"探索先";
    searchTabButton.title=searchLabel;
    searchTabButton.setAttribute("aria-label",searchLabel);
    searchTabButton.querySelector(".v39-icon-label").textContent=searchLabel;
    tabs.querySelectorAll("[data-page]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.page===page)));
    body.innerHTML=page==="party"?renderParty():page==="loot"?renderLoot(lootContext):renderSearch();
    const panes=body.querySelectorAll(".v39-expedition-pane,.v39-change-comparison");
    panes.forEach((pane,index)=>{
      pane.tabIndex=0;
      if(!reset)pane.scrollTop=previousPaneTops[index]??0;
    });
    if(reset)body.scrollTop=0;
    else {
      if(focusKey){
        const [key,value]=focusKey;
        const candidates=[...body.querySelectorAll("button,input,select")].filter(node=>!node.disabled&&node.dataset[key]===value);
        const target=candidates.find(node=>node.dataset.pane===focusPane)??candidates[0];
        (target??body.querySelector('[data-filter][aria-pressed="true"]')??title).focus({preventScroll:true});
      }
    }
    const footerCopy=(main,detail)=>`<div class="v39-expedition-footer-copy"><strong>${main}</strong><small>${detail}</small></div>`;
    const primary=(action,label,blocked=false)=>`<button type="button" class="v39-expedition-primary" data-action="${action}"${disabled(blocked)}>${label}</button>`;
    let footer="";
    if(lootEditing){
      footer=`<small class="v39-change-reason">${esc(lootContext.reason||"確定するまで装備と所持数は変わりません。")}</small><div class="v39-change-footer-buttons">${primary("loot-confirm",lootRemove?"外す（確定）":"装備変更確定",!lootContext.result?.ok||!lootContext.updated)}</div>`;
    }else if(page==="loot"&&lootTab==="inventory"){
      const row=progress.inventory.find(r=>r.key===stockSelection);
      const allowed=equipmentTargets(row).length>0;
      footer=`<small>${expedition?"探索中は変更できません":!allowed?"装備できる対象がありません":""}</small>`+primary("choose-owner","装備するユニットを選択",!!expedition||!allowed);
    }else if(editing){
      const ids=progress.parties[progress.activeParty],before=units.find(unit=>unit.id===ids[editIndex]),after=units.find(unit=>unit.id===candidateId);
      const reason=after&&!validCandidate(ids,after)?dead(after)?"戦闘不能のユニットです。":ids.includes(after.id)?"すでに出撃編成にいます。":"変更できません。":"";
      footer=`<small class="v39-change-reason">${esc(reason||(!after?"候補を選択してください。":"変更を確定するまで編成は変わりません。"))}</small><div class="v39-change-footer-buttons">${before?renderV39IconButton({icon:"外す",label:"編成から外す",showLabel:true,attributes:'data-action="party-remove"'+disabled(isEncounterEdit()&&!dead(before)&&members.length===1)}):""}${before&&!dead(before)&&party()[0]?.id!==before.id?renderV39IconButton({icon:"先発",label:"先発にする",showLabel:true,attributes:'data-action="party-leader"'}):""}${primary("party-confirm",before?"変更確定":"追加確定",!validCandidate(ids,after))}</div>`;
    }else if(search&&encounter){
      footer=footerCopy(`${esc(encounter.region)} · 深度${encounter.depth}`,`敵${encounter.enemies.length}体 · 味方${members.length}体`)+
        primary("battle","戦闘開始",!members.length);
    }else if(search&&expedition){
      footer=(expedition.finished?"":primary("continue","探索を続ける"))+'<button type="button" data-action="return">拠点へ帰還</button>';
    }else if(search&&searchTab==="region"&&depth!==null){
      footer=footerCopy(`${esc(region)} · 深度${depth}`,members.length?"":"編成でユニットを追加してください")+
        primary("scout","探索する",!members.length);
    }
    if(search&&!expedition&&searchTab==="shrine")footer=members.length?"":"出撃できるユニットを編成してください。";
    if(search&&encounter)footer=`<button data-action="close">拠点へ（探索を保持）</button>`+footer;
    actions.innerHTML=footer;
    actions.hidden=!footer;
  }
  function chooseRegion(){
    const previous=region;
    region="";depth=null;
    render({reset:true});
    const choice=[...body.querySelectorAll("[data-region]")].find(button=>button.dataset.region===previous);
    (choice??title).focus();
  }
  function scout(request){
    if(!party().length||progress.expedition?.encounter)return;
    comparison.length=0;lastResult=null;
    const encounter=createV39GachaEncounter(request,progress,Math.random,{testMode});
    if(!encounter){status.textContent="この条件で出現する敵編成を作れませんでした。";return;}
    progress.started=true;
    progress.expedition={...progress.expedition,region:encounter.region,depth:encounter.depth,
      partyIds:progress.expedition?.partyIds??party().map(unit=>unit.id),encounter};
    save();
    render({reset:true});
    title.focus({preventScroll:true});
  }
  dialog.addEventListener("change",event=>{
    const target=event.target;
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
    if(action==="party-equipment"&&!progress.expedition){
      fromParty=true;ownerId=viewedId;page="loot";lootTab="equipped";render({reset:true});return;
    }
    if(action==="close"&&fromParty&&!lootMode){fromParty=false;ownerId="";page="party";render();return;}
    if(button.dataset.editSlot!==undefined){
      const slot=Number(button.dataset.editSlot);
      if(page!=="party"||!canEditPartySlot(slot,progress.parties[progress.activeParty].length,config.partyLimit,partyLocked()))return;
      editIndex=slot;candidateId=null;unassignedOnly=true;
      render({reset:true});title.focus({preventScroll:true});return;
    }
    if(button.dataset.changeCandidate!==undefined){
      if(editIndex===null||partyLocked())return;
      candidateId=button.dataset.changeCandidate;
      render();return;
    }
    if(action==="party-confirm"||action==="party-remove"||action==="party-leader"){commitPartyChange(action);return;}
    if(action==="close"&&editIndex!==null){finishPartyChange();return;}
    if(action==="close"&&isEncounterEdit()){returnToEncounter();return;}
    if(action==="close"&&lootMode){finishLootChange();return;}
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
    if(button.dataset.filter){
      unassignedOnly=button.dataset.filter==="unassigned";
      render();return;
    }
    if(button.dataset.searchTab){
      searchTab=button.dataset.searchTab;
      render({reset:true});
      body.querySelector('[data-search-tab][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if(button.dataset.region){
      region=button.dataset.region;
      depth=null;
      render({reset:true});
      body.querySelector("[data-depth]")?.focus({preventScroll:true});
      return;
    }
    if(!progress.expedition&&page==="search"&&searchTab==="region"&&region&&(action==="choose-region"||action==="close")){
      chooseRegion();return;
    }
    if(button.dataset.depth!==undefined){
      const value=Number(button.dataset.depth), terrain=config.regions[region];
      if(!terrain||!Number.isInteger(value)||value<terrain.min||value>terrain.max)return;
      depth=value;render();
      body.querySelector('[data-depth][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if(page==="loot"){
      if(action==="choose-owner"&&!lootMode&&!progress.expedition&&stockSelection){beginLootChange("item",stockSelection);return;}
      if(button.dataset.lootTab){ownerId="";lootTab=button.dataset.lootTab;render({reset:true});return;}
      if(button.dataset.lootItem!==undefined){
        const row=compatibleStock().find(item=>item.key===button.dataset.lootItem);
        if(!row)return;
        if(lootMode==="slot"){equipmentKey=row.key;lootRemove=false;render();}
        else if(!lootMode){stockSelection=row.key;render();}
        return;
      }
      if(button.dataset.lootEquipped!==undefined&&!lootMode&&!progress.expedition){
        const row=equippedRows()[Number(button.dataset.lootEquipped)];
        if(row)beginLootChange("slot","",{unitId:row.unitId,slot:row.slot});return;
      }
      if(button.dataset.lootTarget!==undefined&&lootMode==="item"&&!progress.expedition){
        const item=progress.inventory.find(row=>row.key===equipmentKey),target=equipmentTargets(item)[Number(button.dataset.lootTarget)];
        if(target){lootTarget=target;render();}return;
      }
      if(button.dataset.lootCompare){lootComparison=button.dataset.lootCompare;render();return;}
      if(action==="loot-remove"&&lootMode==="slot"&&!progress.expedition){lootRemove=true;equipmentKey="";render();return;}
      if(action==="loot-confirm"){commitLootChange();return;}
    }
    if(shrine){scout({shrineId:shrine});return;}
    if(action==="close")dialog.close();
    if(action==="scout"&&region&&depth!==null)scout({region,depth});
    if(action==="final")scout({final:true});
    if(action==="continue")scout({region:progress.expedition.region,depth:progress.expedition.depth});
    if(action==="return"){dialog.close();returnToBase();}
    if(action==="battle"){dialog.close();start();}
  });
  dialog.addEventListener("cancel",event=>{
    if(fromParty&&!lootMode){event.preventDefault();fromParty=false;ownerId="";page="party";render();}
    else if(editIndex!==null){event.preventDefault();finishPartyChange();}
    else if(isEncounterEdit()){event.preventDefault();returnToEncounter();}
    else if(lootMode){event.preventDefault();finishLootChange();}
    else if(!progress.expedition&&page==="search"&&searchTab==="region"&&region){event.preventDefault();chooseRegion();}
  });
  dialog.addEventListener("close",()=>{dialog.remove();onClosed?.(units);},{once:true});
  screen.append(dialog);
  render();
  dialog.showModal();
  title.focus({preventScroll:true});
}
