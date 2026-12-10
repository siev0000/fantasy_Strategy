import {escapeHtml as esc} from "../../lib/escape-html.js";
import {createV39GachaEncounter,equipV39GachaExplorationReward,getV39GachaExplorationRecipes,getV39GachaParty,
  V39_GACHA_EXPLORATION as config} from "../../lib/v39-gacha-exploration.js";
import {canV39ChangeUnitEquipmentSlot,getV39EquipmentSlotCandidates} from "../../lib/v39-equipment-rules.js";
import "./v39-gacha-exploration-dialog.css";
import {getV39UnitCardVitals,renderV39UnitCard} from "../unit/v39-unit-card.js";
import {renderV39IconButton} from "./v39-screen-icons.js";
import {renderV39CompactHeader,renderV39TicketWallet,renderV39TwoPanes,renderV39ChangeComparison} from "./v39-screen-layout.js";
import {V39_SCREEN_HELP_COPY} from "./v39-screen-help-copy.js";

const regionArt=import.meta.glob("../../../../assets/images/background/terrain/昼/{平地,森,荒野,山岳,雪原,火山,洞窟,海}_背景.webp",{eager:true,import:"default"});
const regionPortraits=new Map(Object.entries(regionArt).map(([path,src])=>[path.split("/").at(-1).replace("_背景.webp",""),src]));
const pageTitles={search:"探索先",party:"編成",loot:"所持品・レシピ"};

export function openV39GachaExplorationDialog(screen,{initialTab="search",progress,units,save,start,returnToBase,updateUnits}) {
  if(screen.querySelector(".v39-gacha-expedition"))return;
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-expedition";
  dialog.setAttribute("aria-labelledby","v39-gacha-expedition-title");
  dialog.innerHTML=`${renderV39CompactHeader({titleId:"v39-gacha-expedition-title",titleAttributes:'tabindex="-1"',leading:renderV39IconButton({icon:"戻る",label:"拠点へ",attributes:'data-action="close"'}),navigation:`<nav aria-label="出撃準備" class="v39-gacha-expedition-tabs">${renderV39IconButton({icon:"部隊",label:"編成",className:"v39-choice",attributes:'data-page="party"'})}${renderV39IconButton({icon:"探索",label:"探索先",className:"v39-choice",attributes:'data-page="search"'})}</nav>`,wallet:renderV39TicketWallet(progress.tickets),helpTitle:"編成・探索",help:V39_SCREEN_HELP_COPY.gachaExpedition})}
    <div class="v39-gacha-expedition-body"></div><output role="status"></output>
    <footer class="v39-gacha-expedition-actions" hidden></footer>`;
  const body=dialog.querySelector(".v39-gacha-expedition-body");
  const status=dialog.querySelector("output");
  const title=dialog.querySelector("h2"), tabs=dialog.querySelector("nav"), actions=dialog.querySelector("footer");
  let page=initialTab, searchTab="region", unassignedOnly=false, equipmentKey="";
  let region=Object.keys(config.regions)[0], depth=config.regions[region].min;
  let editIndex=null, candidateId=null;
  const party=()=>getV39GachaParty(progress,units);
  const dead=unit=>unit.hp<=0||unit.state==="死亡";
  const split=(summary,choices)=>renderV39TwoPanes(summary,choices,{className:"v39-expedition-split"});
  const heading=(label,count)=>`<h3 class="v39-expedition-heading">${label}<span class="v39-expedition-count">${count}</span></h3>`;
  const disabled=condition=>condition?" disabled":"";
  const unitCard=(unit,role,selected=false,showVitals=false)=>renderV39UnitCard(unit,{layout:"tile",portrait:true,snapshot:true,interactive:false,showVitals,status:role,selected});
  const unitRow=(unit,role,buttons="",selected=false,showVitals=false)=>`<li class="v39-expedition-unit">${unitCard(unit,role,selected,showVitals)}${buttons?'<div class="v39-expedition-unit-actions">'+buttons+'</div>':""}</li>`;
  const partyLabel=(members)=>members.length?`編成${progress.activeParty+1} · ${members.length}体`:"出撃可能なユニットがいません";
  const leaderLabel=(members)=>members.length?`先発 ${esc(members[0].name)} Lv${esc(members[0].level)}`:"編成でユニットを追加してください";

  function renderEncounter(encounter){
    const allies=party(), enemies=encounter.enemies;
    return split(
      `<section class="v39-expedition-pane"><div class="v39-expedition-preview"><small>${esc(encounter.region)} · 深度${encounter.depth}</small>
        <h3>${esc(encounter.label)}</h3></div>${heading("敵編成",enemies.length+"体")}
        <ul class="v39-expedition-unit-list">${enemies.map((unit,index)=>unitRow(unit,index===0?"先発":"控え","",false,true)).join("")}</ul></section>`,
      `<section class="v39-expedition-pane">${heading("味方編成",allies.length+"体")}
        <small>探索中は編成を変更できません。</small>
        <ul class="v39-expedition-unit-list">${allies.map((unit,index)=>unitRow(unit,index===0?"先発":"控え","",false,true)).join("")}</ul></section>`);
  }

  function renderSearch() {
    const expedition=progress.expedition;
    if(expedition?.encounter)return renderEncounter(expedition.encounter);
    if(expedition){
      const loot=expedition.loot;
      return `<p class="v39-expedition-meta">${esc(expedition.region)} · 深度${expedition.depth} 攻略</p>
        <h3>持ち帰り予定</h3><ul><li>チケット ${loot?.tickets??0}枚</li>
        ${(loot?.items??[]).map(item=>`<li>${esc(item.name)} · ${esc(item.qualityLabel||"")}</li>`).join("")}
        ${(loot?.recipes??[]).map(name=>`<li>合成情報 · ${esc(name)}</li>`).join("")}</ul>`;
    }
    const members=party();
    const partyInfo=`<div class="v39-expedition-party-summary"><div><strong>${partyLabel(members)}</strong><small>${leaderLabel(members)}</small></div>
      <button type="button" data-page="party">編成を確認</button></div>`;
    const category=`<div class="v39-expedition-pills" role="group" aria-label="探索先の種類">
      <button type="button" class="v39-choice" data-search-tab="region" aria-pressed="${searchTab==="region"}">地域</button>
      <button type="button" class="v39-choice" data-search-tab="shrine" aria-pressed="${searchTab==="shrine"}">神域</button></div>`;
    if(searchTab==="shrine"){
      const shrines=config.shrines.map(shrine=>{
        const max=config.regions[shrine.region].max;
        const open=progress.clearedDepths[shrine.region]>=max;
        const done=progress.shrines.includes(shrine.id);
        return `<button type="button" data-shrine="${esc(shrine.id)}"${disabled(!open||!members.length)}><strong>${esc(shrine.name)}</strong>
          <span>${esc(shrine.guardian)} Lv40${done?" · 攻略済み":""}</span>
          <small>${open?`配下 Lv${config.shrineMinionLevel} ×${config.shrineMinionCount}`:`${esc(shrine.region)} 深度${max}の攻略で解放`}</small></button>`;
      }).join("");
      return split(`<section class="v39-expedition-pane v39-expedition-summary"><h3>神域</h3>${partyInfo}</section>`,
        `<section class="v39-expedition-pane v39-expedition-choices"><h3>探索先を選ぶ</h3>${category}
          <div class="v39-expedition-shrines">${shrines}</div>
          ${progress.cleared?"<p>ゲームクリア</p>":progress.shrines.length>=config.shrines.length
            ?`<button type="button" data-action="final"${disabled(!config.finalBoss||!members.length)}>最終決戦 Lv50</button>
              ${config.finalBoss?"":"<p>最終決戦の敵編成は未設定です。</p>"}`:""}</section>`);
    }
    const terrain=config.regions[region], [min,max,strong,minCount,maxCount]=config.depths[depth];
    const art=regionPortraits.get(terrain.terrain), completed=progress.clearedDepths[region];
    const summary=`<section class="v39-expedition-pane v39-expedition-summary">
      <div class="v39-expedition-preview">${art?`<img src="${esc(art)}" alt="">`:""}
        ${heading(esc(region),"深度"+depth)}<small>${completed==null?"未攻略":`深度${completed}まで攻略済み`}</small></div>
      <dl class="v39-expedition-forecast"><div><dt>通常の敵</dt><dd>Lv${min}〜${max}</dd></div>
        <div><dt>強敵</dt><dd>Lv${strong}</dd></div><div><dt>敵の数</dt><dd>${minCount}〜${maxCount}体</dd></div></dl>
      ${partyInfo}</section>`;
    const choices=`<section class="v39-expedition-pane v39-expedition-choices"><h3>探索先を選ぶ</h3>${category}
      <div class="v39-expedition-region-grid" role="group" aria-label="地域">${Object.entries(config.regions).map(([name,row])=>{
        const cleared=progress.clearedDepths[name], image=regionPortraits.get(row.terrain);
        return `<button type="button" class="v39-choice" data-region="${esc(name)}" aria-pressed="${name===region}">${image?`<img src="${esc(image)}" alt="" loading="lazy">`:""}<strong>${esc(name)}</strong>
          <small>深度${row.min}〜${row.max}</small><small>${name===region?"選択中":cleared==null?"未攻略":`深度${cleared}済`}</small></button>`;
      }).join("")}</div>
      <h3>${esc(region)}の深度</h3><div class="v39-expedition-depth" role="group" aria-label="深度">
        ${Array.from({length:terrain.max-terrain.min+1},(_,index)=>terrain.min+index).map(value=>
          `<button type="button" class="v39-choice" data-depth="${value}" aria-label="深度${value}" aria-pressed="${value===depth}">${value}</button>`).join("")}</div></section>`;
    return split(summary,choices);
  }

  function renderParty() {
    const ids=progress.parties[progress.activeParty], locked=!!progress.expedition;
    const byId=new Map(units.map(unit=>[unit.id,unit]));
    const leader=party()[0];
    const role=unit=>dead(unit)?"戦闘不能":unit.id===leader?.id?"先発":ids.includes(unit.id)?"控え":"未編成";
    if(editIndex!==null&&!locked)return renderPartyChange(ids,byId,role);
    return `<section class="v39-expedition-pane v39-expedition-party-overview">${heading("出撃編成",ids.length+" / "+config.partyLimit+"体")}
      <div class="v39-expedition-presets" role="group" aria-label="編成パターン">${progress.parties.map((_,index)=>
        `<button type="button" class="v39-choice" data-party="${index}" aria-pressed="${index===progress.activeParty}"${disabled(locked)} aria-label="編成${index+1}" title="編成${index+1}">${index+1}</button>`).join("")}</div>
      <ol class="v39-expedition-slots">${Array.from({length:config.partyLimit},(_,index)=>{
        const unit=byId.get(ids[index]), lead=unit&&unit.id===leader?.id;
        return `<li class="v39-expedition-overview-slot">${unit
          ?renderV39UnitCard(unit,{layout:"tile",snapshot:true,portrait:true,attribute:"data-edit-slot",id:index,interactive:!locked,showVitals:false,status:role(unit),selected:lead})
          :`<button type="button" class="v39-expedition-empty-slot" data-edit-slot="${index}"${disabled(locked)} aria-label="空き枠${index+1}に追加"><strong>＋</strong><small>空き枠</small></button>`}</li>`;
      }).join("")}</ol>
      <small>${locked?"探索中は編成を変更できません。":"ユニットまたは空き枠を選んで変更"}</small>
      <label class="v39-expedition-revival"><input type="checkbox" data-revival${progress.automaticRevival?" checked":""}${disabled(locked)}>帰還時自動復活</label></section>`;
  }
  function validCandidate(ids,unit){
    return !progress.expedition&&editIndex!==null&&editIndex>=0&&editIndex<config.partyLimit&&unit&&!dead(unit)&&!ids.includes(unit.id)&&(editIndex<ids.length||ids.length<config.partyLimit);
  }
  function renderPartyChange(ids,byId,role){
    const before=byId.get(ids[editIndex]), after=byId.get(candidateId);
    const visible=unassignedOnly?units.filter(unit=>!ids.includes(unit.id)):units;
    const placeholder=text=>`<div class="v39-change-placeholder">${esc(text)}</div>`;
    const comparisonCard=unit=>unitCard(unit,role(unit));
    const metrics=unit=>{
      if(!unit)return {};
      const {hp,ap}=getV39UnitCardVitals(unit);
      const values={"最大HP":hp.max,"最大AP":ap.max};
      for(const key of ["攻撃","防御","魔力","精神","命中","速度","SIZ","移動"])values[key]=unit.status?.[key]??unit[key];
      return values;
    };
    const oldStats=metrics(before),newStats=metrics(after);
    const rows=["最大HP","最大AP","攻撃","防御","魔力","精神","命中","速度","SIZ","移動"].map(label=>({label,from:oldStats[label],to:newStats[label]}));
    return `<div class="v39-change-layout v39-expedition-change-layout">
      <section class="v39-expedition-pane v39-change-candidates">${heading("所持ユニット",visible.length+"体")}
        <div class="v39-expedition-pills" role="group" aria-label="所持ユニットの絞り込み">
          <button type="button" class="v39-choice" data-filter="all" aria-pressed="${!unassignedOnly}">すべて</button>
          <button type="button" class="v39-choice" data-filter="unassigned" aria-pressed="${unassignedOnly}">未編成</button></div>
        <ul class="v39-expedition-unit-list">${visible.map(unit=>`<li class="v39-expedition-unit">${renderV39UnitCard(unit,{layout:"tile",snapshot:true,portrait:true,attribute:"data-change-candidate",showVitals:false,status:role(unit),selected:unit.id===candidateId})}</li>`).join("")||"<li>該当するユニットがいません。</li>"}</ul></section>
      ${renderV39ChangeComparison({before:before?comparisonCard(before):placeholder("空き枠"),after:after?comparisonCard(after):placeholder("候補を選択"),rows})}
    </div>`;
  }
  function finishPartyChange(){
    const slot=editIndex;
    editIndex=null;candidateId=null;
    render({reset:true});
    (body.querySelector(`[data-edit-slot="${slot}"]`)??title).focus({preventScroll:true});
  }
  function commitPartyChange(action){
    if(progress.expedition||page!=="party"||editIndex===null)return;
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
    progress.parties[progress.activeParty]=next;
    save();finishPartyChange();
  }
  function renderLoot() {
    const recipes=getV39GachaExplorationRecipes().filter(row=>progress.recipes.includes(row.合成結果));
    const selected=progress.inventory.find(item=>item.key===equipmentKey);
    const slots=selected?getV39EquipmentSlotCandidates(selected.item.source||selected.name):[];
    const candidates=units.flatMap(unit=>unit.hp>0?slots.filter(slot=>canV39ChangeUnitEquipmentSlot(unit,slot,{allowHero:true}))
      .map(slot=>({id:unit.id,name:unit.name,slot})):[]);
    const equip=selected&&!progress.expedition?`<label>装備先<select data-equip-target>${candidates.map(({id,name,slot})=>
      `<option value="${esc(id)}" data-slot="${esc(slot)}">${esc(name)} · ${esc(slot)}</option>`).join("")}</select></label>
      <button type="button" data-action="equip"${candidates.length?"":" disabled"}>装備する</button>`:"";
    const equipped=units.flatMap(unit=>(unit.equipment??[]).filter(item=>canV39ChangeUnitEquipmentSlot(unit,item.slot,{allowHero:true}))
      .map(item=>`<li><span>${esc(unit.name)} · ${esc(item.slot)} · ${esc(item.name)}</span>
        <button type="button" data-unit="${esc(unit.id)}" data-unequip="${esc(item.slot)}">外す</button></li>`));
    return `<h3>装備</h3><ul>${progress.inventory.map(item=>`<li><button type="button" data-item="${esc(item.key)}" aria-pressed="${equipmentKey===item.key}"${progress.expedition?" disabled":""}>
        ${esc(item.name)} · ${esc(item.qualityLabel)} ×${item.count}</button></li>`).join("")||"<li>なし</li>"}</ul>${equip}
      ${!progress.expedition&&equipped.length?`<h3>装備中</h3><ul>${equipped.join("")}</ul>`:""}
      <h3>発見した合成レシピ</h3><ul>${recipes.map(row=>`<li>${esc(row.合成結果)} · ${esc(row.素材)}</li>`).join("")||"<li>なし</li>"}</ul>`;
  }
  function render({reset=false}={}){
    const expedition=progress.expedition, encounter=expedition?.encounter;
    const search=page==="search", members=party();
    const active=document.activeElement;
    const focusKey=body.contains(active)?Object.entries(active.dataset).find(([key])=>key!=="pane"):null;
    const focusPane=active?.dataset?.pane;
    const previousPaneTops=reset?[]:Array.from(body.querySelectorAll(".v39-expedition-pane"),pane=>pane.scrollTop);
    if(expedition||page!=="party"){editIndex=null;candidateId=null;}
    const editing=page==="party"&&editIndex!==null;
    dialog.dataset.view=page;
    dialog.dataset.editing=String(editing);
    title.textContent=editing?"ユニット変更":search&&expedition?(encounter?"遭遇確認":"探索結果"):pageTitles[page];
    const back=dialog.querySelector('[data-action="close"]');
    back.title=editing?"編成へ戻る":"拠点へ";
    back.setAttribute("aria-label",back.title);
    tabs.hidden=editing||page==="loot"||!!expedition;
    tabs.querySelectorAll("[data-page]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.page===page)));
    body.innerHTML=page==="party"?renderParty():page==="loot"?renderLoot():renderSearch();
    const panes=body.querySelectorAll(".v39-expedition-pane");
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
    if(editing){
      const ids=progress.parties[progress.activeParty],before=units.find(unit=>unit.id===ids[editIndex]),after=units.find(unit=>unit.id===candidateId);
      const reason=after&&!validCandidate(ids,after)?dead(after)?"戦闘不能のユニットです。":ids.includes(after.id)?"すでに出撃編成にいます。":"変更できません。":"";
      footer=`<small class="v39-change-reason">${esc(reason||(!after?"候補を選択してください。":"変更を確定するまで編成は変わりません。"))}</small><div class="v39-change-footer-buttons">${before?renderV39IconButton({icon:"外す",label:"編成から外す",attributes:'data-action="party-remove"'}):""}${before&&!dead(before)&&party()[0]?.id!==before.id?renderV39IconButton({icon:"先発",label:"先発にする",attributes:'data-action="party-leader"'}):""}${primary("party-confirm",before?"変更確定":"追加確定",!validCandidate(ids,after))}</div>`;
    }else if(page==="party"){
      footer=footerCopy(partyLabel(members),leaderLabel(members))+
        `<button type="button" class="v39-expedition-primary" data-page="search">${expedition?"探索を確認":"探索先へ"}</button>`;
    }else if(search&&encounter){
      footer=footerCopy(`${esc(encounter.region)} · 深度${encounter.depth}`,`敵${encounter.enemies.length}体 · 味方${members.length}体`)+
        primary("battle","戦闘開始",!members.length);
    }else if(search&&expedition){
      footer=(expedition.finished?"":primary("continue","探索を続ける"))+'<button type="button" data-action="return">拠点へ帰還</button>';
    }else if(search&&searchTab==="region"){
      footer=footerCopy(`${esc(region)} · 深度${depth}`,members.length?"次に敵編成を確認":"編成でユニットを追加してください")+
        primary("scout","探索する",!members.length);
    }
    actions.innerHTML=footer;
    actions.hidden=!footer;
  }
  function scout(request){
    if(!party().length)return;
    const encounter=createV39GachaEncounter(request,progress);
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
    if(target.matches("[data-equip-target]"))return;
    if(target.matches("[data-revival]")){progress.automaticRevival=target.checked;save();}
    render();
  });
  dialog.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button||button.disabled)return;
    status.textContent="";
    const {action,shrine}=button.dataset;
    if(button.dataset.editSlot!==undefined){
      const slot=Number(button.dataset.editSlot);
      if(page!=="party"||progress.expedition||!Number.isInteger(slot)||slot<0||slot>=config.partyLimit)return;
      editIndex=slot;candidateId=null;unassignedOnly=true;
      render({reset:true});title.focus({preventScroll:true});return;
    }
    if(button.dataset.changeCandidate!==undefined){
      if(editIndex===null||progress.expedition)return;
      candidateId=button.dataset.changeCandidate;
      render();return;
    }
    if(action==="party-confirm"||action==="party-remove"||action==="party-leader"){commitPartyChange(action);return;}
    if(action==="close"&&editIndex!==null){finishPartyChange();return;}
    if(button.dataset.page){
      const next=button.dataset.page;
      if(page!==next){
        page=next;editIndex=null;candidateId=null;
        render({reset:true});
        if(tabs.contains(button))button.focus({preventScroll:true});
        else title.focus({preventScroll:true});
      }
      return;
    }
    if(button.dataset.party!==undefined){
      if(progress.expedition||editIndex!==null)return;
      progress.activeParty=Number(button.dataset.party);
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
      depth=config.regions[region].min;
      render();
      body.querySelector('[data-region][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if(button.dataset.depth!==undefined){
      depth=Number(button.dataset.depth);render();
      body.querySelector('[data-depth][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if(button.dataset.item){equipmentKey=button.dataset.item;render();return;}
    if(action==="equip"||button.dataset.unequip){
      const target=body.querySelector("[data-equip-target]")?.selectedOptions[0];
      const item=progress.inventory.find(row=>row.key===equipmentKey);
      const removal=button.dataset.unequip;
      if(!removal&&(!target||!item))return;
      const result=equipV39GachaExplorationReward(progress,units,removal?{unitId:button.dataset.unit,slot:removal}
        :{unitId:target.value,slot:target.dataset.slot,name:item.name,rarity:item.quality,inventoryKey:item.key});
      if(!result.ok){status.textContent=result.reason;return;}
      units=result.units;
      updateUnits(units);
      status.textContent=removal?"外した装備を所持品へ戻しました。":`${item.name}を装備しました。`;
      render();return;
    }
    if(shrine){scout({shrineId:shrine});return;}
    if(action==="close")dialog.close();
    if(action==="scout")scout({region,depth});
    if(action==="final")scout({final:true});
    if(action==="continue")scout({region:progress.expedition.region,depth:progress.expedition.depth});
    if(action==="return"){dialog.close();returnToBase();}
    if(action==="battle"){dialog.close();start();}
  });
  dialog.addEventListener("cancel",event=>{if(editIndex!==null){event.preventDefault();finishPartyChange();}});
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  screen.append(dialog);
  render();
  dialog.showModal();
  title.focus({preventScroll:true});
}
