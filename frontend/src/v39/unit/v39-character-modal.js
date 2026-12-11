import {abilityGauges} from "../ui/v39-gacha-comparison.js";
import { toFiniteNumber as number } from "../../lib/finite-number.js";
import {getV39OfferingPopulationSources,inspectV39SpecialVillageReincarnation,resolveV39SpecialVillage} from '../../lib/v39-special-villages.js';
import {isV39VillageContactUnit} from '../../lib/v39-village-contacts.js';
import { renderV39UnitSkills } from "./v39-unit-skills.js";
import {visualV39CombatUnit} from '../../lib/v39-combat-visual-state.js';
import { openV39EquipmentPicker } from "./v39-equipment-picker.js";
import {canV39ChangeUnitEquipmentSlot} from "../../lib/v39-equipment-rules.js";
import {EQUIPMENT_SLOT_KEYS} from "../../constants/unitCommon.js";
import { currentV39TurnNumber, remainingV39Turns } from "../../lib/v39-turn-timing.js";
import { renderV39UnitAbility, renderV39DetailTabs, renderV39UnitEquipment, renderV39UnitGrowth,renderV39UnitAchievements } from "./v39-unit-detail.js";
import { renderV39UnitCard } from "./v39-unit-card.js";
import {resolveV39ToolSlots,getV39ToolLoadout,getV39ConsumableDefinitions,setV39ToolLoadout} from "../../lib/v39-consumables.js";
import {getV39ClassPromotionOptions,getV39BaseClassAcquisitionOptions,acquireV39UpperClass} from "../../lib/v39-class-progression.js";
import {renderV39SquadCoordination} from './v39-squad-coordination-ui.js';
import {renderV39AnimalArmyControls,openV39AnimalArmyEditor} from './v39-animal-army-ui.js';
import {renderV39UnitHeading} from './v39-unit-heading.js';
import {mountV39UnitCreatePanel} from './v39-unit-create-ui.js';
import {isV39TerritoryUnitGuideActive,renderV39TerritoryUnitListGuide} from '../world/v39-operation-plan-ui.js';
import {renderV39TwoPanes} from '../ui/v39-screen-layout.js';

let activeTab = "character";
let selectedId = "";
let selectedSquadMemberId = "";
let selectedSquadId = "";
let locationFilter = 'all';
const detailUnitId = () => activeTab === 'squad' ? selectedSquadMemberId : selectedId;
let detailTab = "status";
let pinnedResistanceElement = null;
let expandedSkillName = "";
let equipmentMessage = "";
let classAcquisition = null;
let pendingRender = 0;
let rosterView = null;
const renderedMarkup = new WeakMap();

function updateMarkup(host, markup) {
  if (renderedMarkup.get(host) === markup) return false;
  host.innerHTML = markup;
  renderedMarkup.set(host, markup);
  return true;
}

function updateDetailPanel(host, markup, preserveDrafts) {
  if (preserveDrafts && renderedMarkup.get(host) === markup) return;
  const previous = host.querySelector('.v39-char-detail-scroll');
  const scroll = previous?.scrollTop || 0;
  const sections = new Map([...host.querySelectorAll('details')].map((section,index) => [
    section.dataset.v39DetailSection??index,
    section.hasAttribute('data-v39-empty-section')?undefined:section.open
  ]));
  const controls = [...host.querySelectorAll('select,input')];
  const values = preserveDrafts ? controls.map(control => control.value) : [];
  const focusIndex = controls.indexOf(document.activeElement);
  const focusedSkill = host.contains(document.activeElement)
    ? document.activeElement.closest('[data-v39-character-skill]')?.dataset.v39CharacterSkill : undefined;
  if (!preserveDrafts) renderedMarkup.delete(host);
  updateMarkup(host, markup);
  host.querySelectorAll('details').forEach((section,index) => {
    const open=sections.get(section.dataset.v39DetailSection??index);
    if (!section.hasAttribute('data-v39-empty-section') && open!==undefined) section.open=open;
  });
  const nextControls = [...host.querySelectorAll('select,input')];
  nextControls.forEach((control,index) => {
    if (index < values.length) control.value = values[index];
  });
  if (focusIndex >= 0) nextControls[focusIndex]?.focus({preventScroll:true});
  if (focusedSkill !== undefined) [...host.querySelectorAll('[data-v39-character-skill]')]
    .find(card => card.dataset.v39CharacterSkill === focusedSkill)?.focus({preventScroll:true});
  const next = host.querySelector('.v39-char-detail-scroll');
  if (next) next.scrollTop = scroll;
}

function updateList(host, entries) {
  const existing = new Map([...host.children].map(node => [node.dataset.v39RowKey,node]));
  let cursor = host.firstElementChild;
  for (const [key,markup] of entries) {
    let node = existing.get(key);
    existing.delete(key);
    if (!node || renderedMarkup.get(node) !== markup) {
      const template = document.createElement('template');
      template.innerHTML = markup;
      const next = template.content.firstElementChild;
      if (node) {
        for (const attr of [...node.attributes]) if (attr.name !== 'data-v39-row-key') node.removeAttribute(attr.name);
        for (const attr of next.attributes) node.setAttribute(attr.name,attr.value);
        node.innerHTML = next.innerHTML;
      } else node = next;
      node.dataset.v39RowKey = key;
      renderedMarkup.set(node,markup);
    }
    if (node !== cursor) host.insertBefore(node,cursor);
    cursor = node.nextElementSibling;
  }
  for (const node of existing.values()) node.remove();
}

const text = (value, fallback = "") => String(value ?? "").trim() || fallback;
const escapeHtml = (value) => text(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");
const isDead = (unit) => text(unit?.state) === "死亡" || number(unit?.hp, unit?.currentHp) <= 0;
const storageOf = unit => unit?.characterStorage || unit?.reserveEntry?.corpseStorage;
const storageLabel = unit => {
  const storage=storageOf(unit);
  return storage ? `${storage.facilityName} (${storage.tileKey})${storage.worldId&&storage.worldId!=='surface'?' / 洞窟':''}` : '';
};

function characterRows(current) {
  const field=current.units.filter(unit=>!isDead(visualV39CombatUnit(unit)));
  const stored=(current.facilityStorage||[]).filter(entry=>entry.unit?.id).map(entry=>({...entry.unit,characterStorage:entry}));
  const corpses=(current.deadUnitReserve||[]).filter(entry=>entry.corpseStorage&&entry.unit?.id).map(entry=>({...entry.unit,reserveEntry:entry}));
  return [...new Map([...field,...stored,...corpses].map(unit=>[unit.id,unit])).values()];
}

function unitListRow(unit, id, selected) {
  return renderV39UnitCard(unit, {id,selected,character:true,portrait:true,dead:isDead(unit),...(storageOf(unit)?{position:storageLabel(unit)}:{})});
}
function faction() {
  return window.getV39ActiveFactionState?.() || null;
}

function rowsForTab(current) {
  if (activeTab === "character") return characterRows(current).filter(unit=>locationFilter==='all'
    ||locationFilter==='field'&&!storageOf(unit)
    ||locationFilter==='facility'&&unit.characterStorage
    ||locationFilter==='mausoleum'&&unit.reserveEntry?.corpseStorage);
  if (activeTab === "squad") return current.squads;
  if (activeTab === "corpse") return current.units.filter(isDead);
  if (activeTab === "dead") return current.deadUnitReserve.map((entry) => ({ ...entry.unit, reserveEntry:entry }));
  return [];
}

function statusPanel(unit) {
  const stored=storageOf(unit);
  return `<div class="squad-detail-tab-panel v39-char-detail-scroll">${renderV39UnitAbility(unit, {statusMarkup:rosterView?abilityGauges(unit):undefined,mapData:stored||rosterView?null:window.__v39FieldRuntime?.mapData,state:rosterView?null:undefined,interactive:!stored&&!rosterView})}</div>`;
}
function skillsPanel(unit) {
  return `<div class="squad-detail-tab-panel v39-char-detail-scroll"><div class="technique-list v39-char-technique-list">${renderV39UnitSkills(unit, {mapData:storageOf(unit)||rosterView?null:window.__v39FieldRuntime?.mapData,state:rosterView?null:undefined,expandedName:rosterView?.skillName??expandedSkillName})}</div></div>`;
}
function equipmentPanel(unit) {
  if(rosterView)return `<div class="squad-detail-tab-panel v39-char-detail-scroll">${rosterView.equip?`<button data-roster-equip ${isDead(unit)?"disabled":""}>装備変更</button>`:""}${renderV39UnitEquipment(unit)}</div>`;
  if(storageOf(unit))return `<div class="squad-detail-tab-panel v39-char-detail-scroll"><p class="v39-char-note">保管中は閲覧のみです。変更する場合は施設から取り出してください。</p>${renderV39UnitEquipment(unit)}</div>`;
  const fixed = isDead(unit) || !EQUIPMENT_SLOT_KEYS.some(slot=>canV39ChangeUnitEquipmentSlot(unit,slot));
  return `<div class="squad-detail-tab-panel v39-char-detail-scroll">
    <p class="v39-char-note">${fixed ? "このユニットの装備は変更できません。" : "装備を押して変更候補と性能を比較"}</p>
    ${renderV39UnitEquipment(unit,{readOnly:false,disabled:fixed})}
    <section class="v39-char-tool-settings"><h4>道具枠 ${resolveV39ToolSlots(unit)} / デフォルト携帯</h4>
      <p class="v39-char-note">上から優先して補充。設定だけでは道具を支給しません。枠外の在庫は消えず、拠点へ預けられます。</p>
      ${Array.from({length:resolveV39ToolSlots(unit)},(_,index)=>{
        const row=getV39ToolLoadout(unit)[index];
        return `<div data-v39-tool-setting-row><select data-v39-tool-setting-name aria-label="道具枠${index+1}"${isDead(unit)?" disabled":""}><option value="">なし</option>${getV39ConsumableDefinitions().map(item=>`<option value="${escapeHtml(item.名前)}"${item.名前===row?.name?" selected":""}>${escapeHtml(item.名前)}（在庫${number(unit.toolStockByType?.[item.名前],0)}）</option>`).join('')}</select><input type="number" data-v39-tool-setting-count aria-label="携帯個数${index+1}" min="1" value="${row?.count || 1}"${isDead(unit)?" disabled":""}></div>`;
      }).join('') || '<p class="v39-char-note">胴装備なしでは携帯できません。</p>'}
      <button type="button" class="v39-char-squad-action" data-v39-tool-settings-save${isDead(unit)?" disabled":""}>携帯設定を保存</button>
    </section><output class="v39-char-note" aria-live="polite">${escapeHtml(equipmentMessage)}</output>
  </div>`;
}
function classAcquisitionSummary(unit) {
  if (classAcquisition?.unitId !== unit.id) return "";
  const {previousClassName,previousClassLevel,className,classLevel,newSkills} = classAcquisition;
  const skills = newSkills.map(name=>`<li>${escapeHtml(name)}</li>`).join("");
  return `<section class="v39-char-acquisition-result" role="status" aria-atomic="true">
    <h4>${escapeHtml(className)}を獲得</h4>
    <p>${escapeHtml(previousClassName)} Lv${previousClassLevel} ＋ ${escapeHtml(className)} Lv${classLevel}</p>
    ${skills ? `<strong>新しく習得したスキル</strong><ul>${skills}</ul>` : "<p>今回の新規習得スキルなし</p>"}
  </section>`;
}

function growthPanel(unit) {
  if(storageOf(unit))return `<div class="v39-char-detail-scroll"><h4>成長</h4>${renderV39UnitGrowth(unit)}<p class="v39-char-note">保管中は閲覧のみです。</p></div>`;
  const state=window.getV39GameState({includeWorlds:false}),options=getV39ClassPromotionOptions(state,state.activePlayerId,unit);
  const player=state.players.find(row=>row.id===state.activePlayerId);
  const sources=getV39OfferingPopulationSources(player);
  const races=player&&(state.activeWorldId||'surface')==='surface'?(state.neutralVillages||[]).flatMap(village=>{
    if(!resolveV39SpecialVillage(village)?.reincarnation?.enabled||!isV39VillageContactUnit(unit,village))return [];
    const inspect=request=>inspectV39SpecialVillageReincarnation(state,player.id,village.id,{unitId:unit.id,...request});
    const initial=inspect({});
    if(initial.available)return [initial];
    const candidates=sources.flatMap(source=>source.races.filter(race=>race.count>=initial.cost)
      .map(race=>({settlementId:source.id,race:race.race})));
    for(const candidate of candidates){
      const result=inspect(candidate);
      if(result.available)return [result];
    }
    return [initial];
  }):[];
  const canAcquireBase=getV39BaseClassAcquisitionOptions(state,state.activePlayerId,unit).some(option=>option.available);
  const available=options.filter(option=>option.available);
  const blocked=options.filter(option=>!option.available);
  const classRows=available.map(option=>`<button type="button" class="v39-char-promotion-option" data-v39-class-acquire="${escapeHtml(option.row.名前)}"><b>${escapeHtml(option.row.ルビ||option.row.名前)}</b><span>${escapeHtml(unit.className)} Lv${option.retainedLevels} ＋ ${escapeHtml(option.row.名前)} Lv${option.surplus}</span></button>`).join('');
  const raceRows=races.filter(option=>option.available).map(option=>`<p class="v39-char-note"><b>${escapeHtml(option.targetRace)} Lv${option.targetLevel}</b> / ${escapeHtml(option.village.name)}の交流から転生</p>`).join('');
  const blockedRows=[...blocked.map(option=>({name:option.row.ルビ||option.row.名前,reasons:option.reasons})),
    ...races.filter(option=>!option.available).map(option=>({name:option.targetRace,reasons:option.reasons}))]
    .map(option=>`<details class="v39-char-promotion"><summary><b>${escapeHtml(option.name)}</b></summary><p>${escapeHtml(option.reasons.join(' / '))}</p></details>`).join('');
  return `<div class="v39-char-detail-scroll">
    ${classAcquisitionSummary(unit)}
    <button type="button" class="v39-char-promotion-option" data-v39-base-class-acquire ${canAcquireBase?'':'disabled'}>新規獲得</button>
    <h4>獲得可能なクラス・種族</h4>
    ${classRows+raceRows||'<p class="v39-char-note">現在取得できる候補はありません。</p>'}
    ${equipmentMessage?`<p role="status">${escapeHtml(equipmentMessage)}</p>`:''}
    <h4>条件未達の候補</h4>
    ${blockedRows||'<p class="v39-char-note">条件未達の候補はありません。</p>'}
    <h4>成長</h4>
    ${renderV39UnitGrowth(unit)}
    ${unit.fusionGrowth?'<p class="v39-char-note">合体後のEXPは、基礎と追加クラスへ配分されます。EXPゲージは基礎分です。</p>':''}
    <details class="v39-char-note"><summary>Lvの内訳について</summary><p>種族Lvの表示は初期種族ボーナスLv5を含まない値です。</p></details>
  </div>`;
}

function detailTabs(unit) {
  const tabs = [["status", "能力"], ["skills", "スキル"], ["equipment", "装備"], ["growth", "成長"]];
  if(!rosterView)tabs.push(['achievements','実績']);
  const coordination=rosterView||activeTab==='corpse'||activeTab==='dead'||storageOf(unit)?'':renderV39SquadCoordination(unit,faction());
  if(coordination)tabs.splice(1,0,['basic','基本']);
  const requested=rosterView?.tab??detailTab;
  const active=tabs.some(([key])=>key===requested)?requested:'status';
  const panel = active === "skills" ? skillsPanel(unit)
    : active === "basic" ? `<div class="v39-char-detail-scroll">${coordination}</div>`
    : active === "equipment" ? equipmentPanel(unit)
    : active === "growth" ? rosterView
      ? `<div class="squad-detail-tab-panel v39-char-detail-scroll">${renderV39UnitGrowth(unit)}</div>` : growthPanel(unit)
    : active === "achievements" ? `<div class="squad-detail-tab-panel v39-char-detail-scroll">${renderV39UnitAchievements(unit)}</div>`
    : statusPanel(unit);
  return `${renderV39DetailTabs(tabs, active, "data-v39-character-detail-tab")}
    <div class="squad-detail-tab-content v39-char-detail-panel">${panel}</div>`;
}
function unitDetail(unit,current=faction()) {
  if (!unit) return '<div class="detail-pane squad-detail-pane"><p>表示対象がありません。</p></div>';
  const remainingTurns = remainingV39Turns(unit?.deadExpireTurn, currentV39TurnNumber());
  return `<div class="detail-pane squad-detail-pane v39-char-unit-detail">
    <div class="v39-char-unit-head">
      ${rosterView
        ? renderV39UnitCard(unit,{interactive:false,portrait:true,snapshot:true,collapseUnselected:false,position:""})
        : `<div class="squad-detail-minihead v39-char-unit-meta">${renderV39UnitHeading(unit)}</div>`}
      ${!rosterView&&activeTab === "corpse" ? `<p>消滅まで ${remainingTurns}ターン / 座標 (${number(unit.x)}, ${number(unit.y)})</p>` : ""}
      ${!rosterView&&activeTab === "dead"&&!storageOf(unit) ? `<p>回収: ${new Date(number(unit?.reserveEntry?.storedAtMs, Date.now())).toLocaleTimeString("ja-JP")}</p>` : ""}
      ${storageOf(unit)?`<p class="v39-char-storage-location">${escapeHtml(storageLabel(unit))}${isDead(unit)?' / 遺体保管・消滅停止':' / 施設格納中'}</p>`:''}
      ${!rosterView&&!isDead(unit)&&activeTab!=='dead'?renderV39AnimalArmyControls(unit):''}
    </div>
    ${detailTabs(unit)}
  </div>`;
}

function squadDetail(squad, current) {
  if (!squad) return '<div class="detail-pane"><p>表示対象がありません。</p></div>';
  const ids = Array.isArray(squad.unitIds) ? squad.unitIds : Array.isArray(squad.memberIds) ? squad.memberIds : [];
  const members = current.units.filter((unit) => ids.includes(unit.id));
  const member = members.find(unit => unit.id === selectedSquadMemberId) || members[0];
  selectedSquadMemberId = member?.id || "";
  return `<div class="v39-char-squad-detail">${unitDetail(member,current)}</div>`;
}

// The roster is read-only. Its selection and detail tab belong to this modal.
function renderRoster(body) {
  const {units,filters,party}=rosterView;
  const visible=units.filter(u=>u.name.toLowerCase().includes(filters.search.trim().toLowerCase())&&
    (!filters.race||u.race===filters.race)&&(!filters.className||u.className===filters.className)&&
    (!filters.star||String(u.gachaRarity??"合体")===filters.star)&&
    (!filters.life||isDead(u)===(filters.life==="dead"))&&(!filters.state||party.includes(u.id)===(filters.state==="party")));
  const metric=u=>Number(u[filters.sort]??u.status?.[filters.sort]??0);
  if(filters.sort)visible.sort((a,b)=>metric(b)-metric(a));
  const select=(key,label,values)=>`<select aria-label="${label}" data-roster-filter="${key}"><option value="">${label}</option>${values.map(([id,name])=>`<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`).join("")}</select>`;
  const options=key=>[...new Set(units.map(u=>u[key]).filter(Boolean))].map(v=>[v,v]);
  const selected=visible.find(unit=>unit.id===rosterView.selectedId)||visible[0];
  if(rosterView.selectedId!==selected?.id)rosterView.skillName="";
  rosterView.selectedId=selected?.id??"";
  if(!rosterView.initialized||!body.querySelector(".v39-roster-layout")){
    renderedMarkup.delete(body);
    updateMarkup(body,renderV39TwoPanes(
      `<section class="v39-roster-browser"><form class="v39-roster-filters">
         <input type="search" placeholder="名前検索" aria-label="名前検索" data-roster-filter="search">
         ${select("sort","並べ替え",[["level","Lv順"],["gachaRarity","★順"],["maxHp","最大HP"],["maxAp","最大AP"],...["攻撃","防御","魔力","精神","命中","速度","SIZ","移動"].map(k=>[k,k+"順"])])}
         <details><summary>絞り込み</summary><small>編成状態は選択中の編成のみ</small>${select("race","種族",options("race"))}${select("className","クラス",options("className"))}
         ${select("star","レア度",[...new Set(units.map(u=>String(u.gachaRarity??"合体")))].map(v=>[v,v==="合体"?v:"★"+v]))}
         ${select("life","生存状態",[["alive","生存"],["dead","戦闘不能"]])}${select("state","編成状態",[["party","編成中"],["bench","未編成"]])}
         <button type="reset">解除</button></details><output></output></form>
         <div class="list-pane" data-v39-list-pane aria-label="所持ユニット一覧"></div></section>`,
      '<div class="v39-roster-detail-host" data-v39-detail-pane aria-label="ユニット詳細"></div>',
      {className:"v39-roster-layout"}));
    const form=body.querySelector(".v39-roster-filters");
    form.onsubmit=e=>e.preventDefault();
    form.oninput=e=>{
      const key=e.target.dataset.rosterFilter;
      if(!key)return;
      filters[key]=e.target.value;
      renderRoster(body);
      body.querySelector("[data-v39-list-pane]").scrollTop=0;
    };
    form.onreset=()=>{for(const k in filters)filters[k]="";renderRoster(body);};
    body.querySelector("[data-v39-detail-pane]").onclick=e=>{
      if(!e.target.closest("[data-roster-equip]"))return;
      const view=rosterView;
      view.equip?.(view.selectedId,next=>{
        if(rosterView!==view)return;
        view.units=next;
        body.querySelector("[data-v39-detail-pane]").dataset.detailKey="";
        renderRoster(body);
      });
    };
    rosterView.initialized=true;
  }
  const layout=body.querySelector(".v39-roster-layout");
  layout.querySelector("output").textContent=`${visible.length} / ${units.length}体`;
  const list=layout.querySelector("[data-v39-list-pane]");
  const host=layout.querySelector("[data-v39-detail-pane]");
  const entries=visible.map(unit=>[`roster:${unit.id}`,renderV39UnitCard(unit,{
    character:true,portrait:true,snapshot:true,selected:unit===selected,collapseUnselected:false,
    dead:isDead(unit),
    position:[
      unit.gachaRarity==null?"合体":`★${unit.gachaRarity}`,
      party.includes(unit.id)?"編成中":"未編成",
      isDead(unit)?"戦闘不能":"",
      unit===selected?"選択中":"",
      unit.raceOnly?"":unit.className
    ].filter(Boolean).join(" · ")
  })]);
  if(!entries.length)entries.push(["empty",'<div class="char-row">条件に合うユニットがいません。</div>']);
  updateList(list,entries);
  for(const row of list.querySelectorAll("[data-v39-character-row]")){
    row.setAttribute("aria-pressed",String(row.dataset.v39CharacterRow===rosterView.selectedId));
  }
  const key=JSON.stringify([rosterView.selectedId,rosterView.tab]);
  const markup=unitDetail(selected,null);
  if(host.dataset.detailKey!==key){
    renderedMarkup.delete(host);
    updateMarkup(host,markup);
    host.dataset.detailKey=key;
    const panel=host.querySelector(".v39-char-detail-scroll");
    if(panel)panel.scrollTop=0;
  }else updateDetailPanel(host,markup,true);
  return true;
}

function selectRosterUnit(row){
  const id=text(row.dataset.v39CharacterRow);
  if(!rosterView?.units.some(unit=>unit.id===id))return;
  rosterView.selectedId=id;
  rosterView.skillName="";
  render();
}

function render({preserveDrafts=true} = {}) {
  if (pendingRender) cancelAnimationFrame(pendingRender);
  pendingRender = 0;
  const modal = document.getElementById("characterModal");
  const body = modal?.querySelector(".modal-body");
  if (!(body instanceof HTMLElement)) return false;
  if(rosterView)return renderRoster(body);
  const current = faction();
  if (!current) {
    updateMarkup(body, '<div class="detail-pane v39-char-empty-panel"><p class="v39-char-empty">ゲーム開始後にキャラクター情報を表示します。</p></div>');
    return false;
  }
  const rows = rowsForTab(current);
  const idFor = (row, index) => text(row?.id, `row-${index}`);
  if (!rows.some((row, index) => idFor(row, index) === selectedId)) selectedId = idFor(rows[0], 0);
  const selected = rows.find((row, index) => idFor(row, index) === selectedId) || null;
  const tabs = [["character", "キャラクター"], ["squad", "部隊"], ['create','作成・訓練'],["corpse", "死体回収"], ["dead", "死亡者一覧"]];
  if (!body.querySelector('[data-v39-character-detail-host]')) {
    body.innerHTML = `<div class="v39-char-modal-nav"><div class="v39-territory-guide-caption" data-v39-unit-list-guide hidden></div><div class="modal-tabs">${tabs.map(([key,label]) => `<button data-v39-character-tab="${key}">${label}</button>`).join('')}</div></div><div class="v39-char-squad-toolbar" hidden></div>
      <div class="character-layout"><div class="list-pane"></div><div data-v39-character-detail-host style="display:contents"></div></div><div id="v39-character-create-host" hidden></div>`;
    renderedMarkup.delete(body);
  }
  for (const button of body.querySelectorAll('[data-v39-character-tab]')) button.classList.toggle('active',button.dataset.v39CharacterTab === activeTab);
  const toolbar=body.querySelector('.v39-char-squad-toolbar');
  const creation=activeTab==='create';
  const guide=body.querySelector('[data-v39-unit-list-guide]');
  const guideMarkup=creation?'':renderV39TerritoryUnitListGuide();
  updateMarkup(guide,guideMarkup);
  guide.hidden=!guideMarkup;
  body.querySelector('.character-layout').hidden=creation;
  body.querySelector('#v39-character-create-host').hidden=!creation;
  mountV39UnitCreatePanel(body.querySelector('#v39-character-create-host'),creation);
  toolbar.hidden=activeTab!=='squad';
  if(creation)return true;
  if(activeTab==='squad'){
    selectedSquadId=selected?.id||'';
    updateMarkup(toolbar,`<select data-v39-character-squad-select aria-label="表示する部隊">${rows.map(squad=>`<option value="${escapeHtml(squad.id)}"${squad.id===selectedId?' selected':''}>${escapeHtml(squad.name||squad.label||'部隊')} / ${current.units.filter(u=>(squad.unitIds||squad.memberIds||[]).includes(u.id)).length}体</option>`).join('')}</select><button type="button" class="v39-char-squad-action" id="v39-squad-edit" data-v39-character-squad-edit="">新規部隊</button>${selected&&!['solo','単独'].includes(selected.id)?`<button type="button" class="v39-char-squad-action" data-v39-character-squad-edit="${escapeHtml(selected.id)}">編制変更</button>`:''}`);
  }
  const list = body.querySelector('.list-pane');
  if (activeTab === 'squad') {
    const ids = selected?.unitIds || selected?.memberIds || [];
    if (!ids.includes(selectedSquadMemberId)) selectedSquadMemberId = ids[0] || '';
  }
  const entries = (activeTab==='squad'?(selected?[selected]:[]):rows).flatMap((row,index) => {
    const id = idFor(row,index);
    if (activeTab !== 'squad') return [[`${activeTab}:${id}`,unitListRow(row,id,id === selectedId)]];
    const ids = row.unitIds || row.memberIds || [];
    const members = current.units.filter(unit=>ids.includes(unit.id));
    return members.map(unit=>[`member:${id}:${unit.id}`,renderV39UnitCard(unit,{character:true,portrait:true,attribute:'data-v39-squad-member',selected:id===selectedId&&unit.id===selectedSquadMemberId})]);
  });
  if (!entries.length) entries.push(['empty','<div class="char-row">該当なし</div>']);
  if(activeTab==='character') {
    const all=characterRows(current),counts={all:all.length,field:all.filter(u=>!storageOf(u)).length,facility:all.filter(u=>u.characterStorage).length,mausoleum:all.filter(u=>u.reserveEntry?.corpseStorage).length};
    entries.unshift(['location-filter',`<select data-v39-character-location aria-label="保管場所で絞り込み">${[['all','すべて'],['field','活動中'],['facility','施設内'],['mausoleum','霊廟']].map(([key,label])=>`<option value="${key}"${locationFilter===key?' selected':''}>${label} ${counts[key]}</option>`).join('')}</select>`]);
  }
  updateList(list,entries);
  const host = body.querySelector('[data-v39-character-detail-host]');
  const key = JSON.stringify([window.getV39ActivePlayerId?.(),activeTab,selectedId,selectedSquadMemberId,detailTab]);
  if (host.dataset.detailKey !== key) {
    // Identical equipment on a different unit must not inherit an unsaved draft.
    renderedMarkup.delete(host);
    updateMarkup(host,activeTab === 'squad' ? squadDetail(selected,current) : unitDetail(selected,current));
    host.dataset.detailKey = key;
    for (const part of host.querySelectorAll('.v39-char-unit-head,.v39-char-detail-panel')) renderedMarkup.set(part,part.innerHTML);
  } else if (activeTab === 'squad' || !selected) {
    updateMarkup(host,activeTab === 'squad' ? squadDetail(selected,current) : unitDetail(selected,current));
  } else {
    const template = document.createElement('template');
    const markup = unitDetail(selected,current);
    if (renderedMarkup.get(host) !== markup || !preserveDrafts) {
      template.innerHTML = markup;
      const head = host.querySelector('.v39-char-unit-head');
      updateMarkup(head,template.content.querySelector('.v39-char-unit-head').innerHTML);
      updateDetailPanel(host.querySelector('.v39-char-detail-panel'),template.content.querySelector('.v39-char-detail-panel').innerHTML,preserveDrafts);
      renderedMarkup.set(host,markup);
    }
  }
  requestAnimationFrame(() => window.refreshV39SquadCardVitals?.());
  return true;
}

function openCharacterModal(options={}) {
  const modal = document.getElementById("characterModal");
  if (!(modal instanceof HTMLElement)) return false;
  rosterView=Array.isArray(options.roster)
    ? {units:options.roster,filters:{search:""},party:options.party??[],equip:options.equip,selectedId:options.roster[0]?.id,tab:"status",skillName:"",initialized:false} : null;
  const heading=modal.querySelector(".modal-head h2");
  if(heading)heading.textContent=rosterView?`ユニット一覧 ${rosterView.units.length}体`:"ユニット一覧";
  if(rosterView){
    const settlement=modal.querySelector("#v39-create-settlement-host");
    if(settlement)settlement.hidden=true;
  }
  if(options.tab&&['character','squad','create','corpse','dead'].includes(options.tab))activeTab=options.tab;
  if (!modal.classList.contains("open")) classAcquisition = null;
  modal.classList.add("open");
  render();
  return true;
}

function installStyles() {
  if (document.getElementById("v39-character-modal-style")) return;
  const style = document.createElement("style");
  style.id = "v39-character-modal-style";
  style.textContent = `
    #characterModal .v39-char-tool-settings{margin-top:10px;border-top:1px solid #38535d;padding-top:6px}#characterModal [data-v39-tool-setting-row]{display:grid;grid-template-columns:minmax(0,1fr) 60px;gap:4px;margin-bottom:5px}#characterModal [data-v39-tool-setting-row] select,#characterModal [data-v39-tool-setting-row] input{min-width:0;min-height:32px;padding:4px;border:1px solid #53717c;border-radius:5px;font-size:var(--font-body);background:#172d35;color:#e8efec}
    #characterModal .v39-char-squad-action{font-size:var(--font-body);min-height:34px;padding:6px 10px;border:1px solid #53717c;border-radius:6px;background:#172d35;color:#e8efec;margin-bottom:6px}
    #characterModal .v39-char-unit-detail{display:grid;grid-template-rows:auto auto minmax(0,1fr);height:100%;min-height:0;overflow:hidden}
    #characterModal .v39-char-squad-detail{display:grid;grid-template-rows:minmax(0,1fr);height:100%;min-height:0;min-width:0;overflow:hidden}
    #characterModal .v39-char-squad-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:4px;min-width:0}
    #characterModal .v39-char-squad-toolbar[hidden]{display:none}
    #characterModal .v39-char-squad-toolbar select{min-width:0;width:100%;min-height:34px;font:inherit;background:#172d35;color:#e8efec;border:1px solid #53717c;border-radius:5px}
    #characterModal .v39-char-squad-toolbar .v39-char-squad-action{margin:0;padding:5px 7px}
    #characterModal .v39-char-squad-header{display:flex;justify-content:space-between;align-items:center;gap:6px}
    #characterModal .v39-char-group-heading{font:inherit;min-height:30px;padding:4px 0;border:0;border-bottom:1px solid #40575e;background:transparent;color:#a8dfe5;text-align:left;overflow-wrap:anywhere}
    #characterModal button.v39-char-promotion-option{width:100%;display:grid;gap:3px;text-align:left;padding:7px;margin-bottom:4px;background:#18343c;color:#eef5f3;border:1px solid #53717c;border-radius:6px;cursor:pointer} #characterModal button.v39-char-promotion-option:is(:hover,:focus-visible){background:#25464d;border-color:#8dcfd1}
    #characterModal .v39-char-acquisition-result{margin-bottom:8px;padding:8px;border:1px solid #78ccc9;border-radius:6px;background:#18343c;color:#eef5f3;overflow-wrap:anywhere}
    #characterModal .v39-char-acquisition-result p,#characterModal .v39-char-acquisition-result ul{margin:4px 0}
    #characterModal .v39-char-acquisition-result ul{padding-inline-start:20px}
    #characterModal .v39-char-promotion{border-bottom:1px solid #40575e;padding:5px 0}
    #characterModal .v39-char-promotion summary{cursor:pointer;padding:5px 0;overflow-wrap:anywhere}
    #characterModal .v39-char-promotion summary span{display:block;color:#a9bbbf;font-size:var(--font-secondary)}
    #characterModal .char-row{min-width:0;overflow-wrap:anywhere}
    #characterModal .v39-char-unit-head{padding-bottom:8px}
    #characterModal [data-v39-character-location]{position:sticky;top:0;z-index:1;width:100%;min-width:0;min-height:32px;font:inherit;background:#172d35;color:#e8efec;border:1px solid #53717c;border-radius:5px}
    #characterModal .v39-char-storage-location{margin:4px 0;font-size:var(--font-secondary);color:#a8dfe5;overflow-wrap:anywhere}
    #characterModal .v39-char-unit-row .squad-pos{white-space:normal;overflow-wrap:anywhere}
    #characterModal .modal{width:min(900px,96vw);height:min(780px,94svh)}
    #characterModal .modal-body{display:grid;grid-template-rows:auto auto minmax(0,1fr);min-height:0;overflow:hidden;gap:7px}
    #characterModal .character-layout[hidden],#v39-character-create-host[hidden]{display:none!important}
    #v39-character-create-host{min-width:0;min-height:0;height:100%;overflow:hidden}
    #v39-character-create-host>.v39-unit-create-panel{height:100%;box-sizing:border-box;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden;padding:0;gap:6px}
    #v39-character-create-host .v39-unit-create-pane{overflow:auto;min-height:0;padding:2px 3px}
    #v39-character-create-host #v39-create-pane{overflow:hidden;grid-template-rows:auto minmax(0,1fr);align-content:stretch}
    #v39-character-create-host .v39-unit-create-head{padding:2px 3px;gap:4px}
    #v39-create-settlement-host{margin-inline-start:auto;min-width:0;max-width:52%}
    #v39-create-settlement-host[hidden]{display:none!important}
    #v39-create-settlement-host:not([hidden])+.close{margin-inline-start:0}
    #v39-create-settlement-host select{width:100%;min-height:30px;min-width:0;border:1px solid #425860;border-radius:5px;background:#101c21;color:#edf5f3;padding:4px;font-size:var(--font-body)}
    #v39-character-create-host .v39-unit-create-tabs{gap:4px}
    #v39-character-create-host .v39-unit-create-panel footer{padding:4px 3px}
    #characterModal .modal-tabs{display:flex;flex-wrap:nowrap;overflow-x:auto;min-width:0;gap:4px}
    #characterModal .modal-tabs button{flex:0 0 auto;white-space:nowrap}
    #characterModal .modal-body:has(.v39-char-squad-toolbar[hidden]){grid-template-rows:auto minmax(0,1fr)}
    #characterModal .modal-body:has(.v39-roster-layout){grid-template-rows:minmax(0,1fr)}
    #characterModal .v39-roster-layout .list-pane{
      min-height:0;overflow:auto;overscroll-behavior:contain;display:grid;
      grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;
    }
    #characterModal .v39-roster-layout .list-pane > .char-row{grid-column:1/-1}
    #characterModal .v39-roster-layout .squad-pos{white-space:normal;overflow-wrap:anywhere}
    #characterModal .v39-roster-detail-host{min-width:0;min-height:0;overflow:hidden}
    #characterModal .v39-roster-detail-host .squad-pos:empty{display:none}
    #characterModal .v39-roster-layout .v39-char-unit-detail{padding:5px;box-sizing:border-box;min-width:0}
    #characterModal .v39-roster-layout .v39-char-unit-row{box-sizing:border-box;min-width:0}
    #characterModal .v39-roster-layout .v39-char-unit-row:focus-visible{outline:2px dashed #fff;outline-offset:-3px}
    #characterModal .v39-char-detail-scroll{height:100%;overflow:auto;padding:8px}
    #characterModal .v39-char-detail-scroll h4{margin:5px 0 7px}
    #v39ResistancePopover{position:fixed;z-index:100000;display:none;max-width:min(220px,calc(100vw - 24px));padding:5px 9px;border:1px solid rgba(112,144,153,.9);border-radius:6px;background:#0d171b;color:#eef7f6;box-shadow:0 5px 16px rgba(0,0,0,.36);font-size:var(--font-compact);font-weight:800;line-height:1.2;white-space:pre-line;pointer-events:none;transform:translate(-50%,-100%)}
    #characterModal .v39-char-equipment-list,#characterModal .v39-char-growth-list{display:grid;gap:6px}
    #characterModal .v39-char-equipment-row,#characterModal .v39-char-growth-row{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid #31464d;border-radius:6px;background:#17252a;padding:7px 9px;min-width:0}
    #characterModal .v39-char-equipment-row span,#characterModal .v39-char-growth-row span{color:#a8b8ba}
    #characterModal .v39-char-equipment-row{width:100%;font:inherit;color:inherit;text-align:left;cursor:pointer}
    #characterModal .v39-char-equipment-row:disabled{opacity:.65;cursor:default}
    #characterModal .v39-char-equipment-row b{overflow-wrap:anywhere;text-align:right}
    #characterModal .v39-char-note,#characterModal .v39-char-empty{color:#9eafb2;font-size:var(--font-secondary)}
    #characterModal .v39-char-empty-panel{display:grid;place-items:center;min-height:160px}
    #characterModal .character-layout{grid-template-columns:minmax(150px,190px) minmax(0,1fr);height:100%;min-height:0;gap:7px}
    #characterModal .list-pane{display:grid;grid-auto-rows:max-content;align-content:start;gap:5px;padding:4px;overflow:auto;min-width:0}
    #characterModal .v39-char-unit-row{margin:0;width:100%;color:#e6efed}
    #characterModal .v39-char-unit-row.dead{opacity:.65;border-color:#b86860}
    @media(max-width:760px){
      #characterModal{padding:0}
      #characterModal .modal{box-sizing:border-box;width:100vw;height:100svh;max-height:100svh;border-radius:0}
      #characterModal .modal-body{padding:6px}
      #characterModal .modal-tabs{display:flex;gap:3px}
      #characterModal .modal-tabs button{min-width:0;padding:4px 8px;font-size:var(--font-body)}
      #characterModal .character-layout{grid-template-columns:minmax(116px,40%) minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:5px}
      #characterModal .v39-char-unit-detail{padding:5px}

    }
    @media(max-width:430px){

    }`;
  document.head.appendChild(style);
}

function resistancePopoverElement() {
  let popover = document.getElementById("v39ResistancePopover");
  if (popover instanceof HTMLElement) return popover;
  popover = document.createElement("div");
  popover.id = "v39ResistancePopover";
  popover.setAttribute("role", "tooltip");
  document.body.appendChild(popover);
  return popover;
}

function showResistancePopover(element) {
  if (!(element instanceof HTMLElement)) return;
  const label = text(element.dataset.v39ResistanceLabel);
  if (!label) return;
  const popover = resistancePopoverElement();
  const rect = element.getBoundingClientRect();
  const useBottom = rect.top < 52;
  const current = element.getAttribute("aria-label") || label;
  const detail = element.dataset.v39ResistanceDetail;
  popover.textContent = detail ? current + "\n" + detail : current;
  popover.style.left = `${Math.max(12, Math.min(window.innerWidth - 12, rect.left + rect.width / 2))}px`;
  popover.style.top = `${useBottom ? rect.bottom + 7 : rect.top - 7}px`;
  popover.style.transform = useBottom ? "translate(-50%,0)" : "translate(-50%,-100%)";
  popover.style.display = "block";
}

function hideResistancePopover() {
  const popover = document.getElementById("v39ResistancePopover");
  if (popover instanceof HTMLElement) popover.style.display = "none";
}

function install() {
  installStyles();
  document.addEventListener('change',event=>{
    if(event.target.matches?.('#characterModal [data-v39-character-squad-select]')){
      selectedId=event.target.value;selectedSquadId=selectedId;selectedSquadMemberId='';equipmentMessage='';expandedSkillName='';render();return;
    }
    if(!event.target.matches?.('#characterModal [data-v39-character-location]'))return;
    locationFilter=event.target.value;selectedId='';equipmentMessage='';expandedSkillName='';render();
  });

  document.addEventListener("pointerover", (event) => {
    const element = event.target instanceof Element ? event.target : null;
    const resistance = element?.closest("[data-v39-resistance-label]");
    if (resistance && resistance !== pinnedResistanceElement) showResistancePopover(resistance);
  });

  document.addEventListener("pointerout", (event) => {
    const element = event.target instanceof Element ? event.target : null;
    const resistance = element?.closest("[data-v39-resistance-label]");
    if (!resistance || resistance === pinnedResistanceElement) return;
    const next = event.relatedTarget instanceof Element ? event.relatedTarget : null;
    if (next && resistance.contains(next)) return;
    hideResistancePopover();
  });

  document.addEventListener("focusin", (event) => {
    const element = event.target instanceof Element ? event.target : null;
    const resistance = element?.closest("[data-v39-resistance-label]");
    if (resistance) showResistancePopover(resistance);
  });

  document.addEventListener("focusout", (event) => {
    const element = event.target instanceof Element ? event.target : null;
    const resistance = element?.closest("[data-v39-resistance-label]");
    if (resistance && resistance !== pinnedResistanceElement) hideResistancePopover();
  });

  document.addEventListener("click", (event) => {
    const army=event.target.closest?.('#characterModal [data-animal-army-open]');
    if(army){openV39AnimalArmyEditor(army.dataset.animalArmyOpen,openCharacterModal);return;}
    const promotion=event.target instanceof Element?event.target.closest('[data-v39-class-acquire],[data-v39-base-class-acquire]'):null;
    if(promotion?.closest('#characterModal')) {
      const state=window.getV39GameState();
      const unitId=detailUnitId(),playerId=state.activePlayerId,turn=state.timeline?.turnNumber;
      const unit=state.players.find(player=>player.id===playerId)?.factionState.units.find(row=>row.id===unitId);
      if(!unit)return;
      const baseAcquisition=promotion.hasAttribute('data-v39-base-class-acquire');
      const options=baseAcquisition?getV39BaseClassAcquisitionOptions(state,playerId,unit):getV39ClassPromotionOptions(state,playerId,unit);
      const choices=options.filter(option=>option.available).map(option=>option.row.名前);
      const preferred=promotion.dataset.v39ClassAcquire;
      window.openV39AcquisitionPicker?.({kind:'class',race:unit.race,
        choices:[preferred,...choices.filter(name=>name!==preferred)].filter(name=>choices.includes(name)),
        unmet:options.filter(option=>!option.available).map(option=>({name:option.row.名前,reasons:option.reasons})),
        subtitle:`${unit.name}の${baseAcquisition?'基礎クラス':'上位職'}を選択（${baseAcquisition?"現在職の超過Lvを移します":"現在職から最大10Lvを移します"}）`,
        onConfirm:className=>{
          const current=window.getV39GameState();
          if(current.activePlayerId!==playerId||current.timeline?.turnNumber!==turn)return;
          const result=acquireV39UpperClass(current,playerId,unitId,className,{baseAcquisition});
          classAcquisition=result.ok?result.acquisition:null;
          equipmentMessage=result.ok?"":result.reason;
          if(result.ok)window.setV39GameState({players:result.state.players},{reason:'class-promotion'});
          window.refreshV39SquadDerivedUI?.();render();
          if(result.ok){
            const panel=document.querySelector("#characterModal .v39-char-acquisition-result")?.parentElement;
            if(panel)panel.scrollTop=0;
          }
        }});
      return;
    }
    const element = event.target instanceof Element ? event.target : null;
    const resistance = element?.closest("[data-v39-resistance-label]");
    if (resistance) {
      if (pinnedResistanceElement === resistance) {
        pinnedResistanceElement = null;
        hideResistancePopover();
      } else {
        pinnedResistanceElement = resistance;
        showResistancePopover(resistance);
      }
      return;
    }
    if (pinnedResistanceElement) {
      pinnedResistanceElement = null;
      hideResistancePopover();
    }
    if (element?.closest('[data-open="character"]')) {
      const guided=element.closest('#v39-squad-main')&&isV39TerritoryUnitGuideActive();
      window.setTimeout(() => openCharacterModal(guided ? {tab:'character'} : {}), 0);
      return;
    }
    const squadEdit = element?.closest("[data-v39-character-squad-edit]");
    if (squadEdit) {
      window.openV39SquadEditor?.({squadId:squadEdit.dataset.v39CharacterSquadEdit,
        onClose:openCharacterModal});
      return;
    }
    const skill = element?.closest("[data-v39-character-skill]");
    if (skill) {
      const selectedSkill=(rosterView?.skillName??expandedSkillName)===skill.dataset.v39CharacterSkill
        ? "" : skill.dataset.v39CharacterSkill;
      if(rosterView)rosterView.skillName=selectedSkill;
      else expandedSkillName=selectedSkill;
      for (const card of skill.parentElement.querySelectorAll("[data-v39-character-skill]")) {
        const expanded = card.dataset.v39CharacterSkill === selectedSkill;
        card.classList.toggle("is-expanded", expanded);
        card.setAttribute("aria-expanded", String(expanded));
      }
      return;
    }
    const equipment = element?.closest("[data-v39-character-equip-open]");
    if (equipment) {
      openV39EquipmentPicker(detailUnitId(), equipment.dataset.v39CharacterEquipOpen, () => {
        equipmentMessage = "装備を更新しました";
        render();
      });
      return;
    }
    if(element?.closest('[data-v39-tool-settings-save]')) {
      if(window.isV39MapInputLocked?.())return;
      const state=window.getV39GameState(),rows=[...document.querySelectorAll('#characterModal [data-v39-tool-setting-row]')];
      const loadout=rows.map(row=>({name:row.querySelector('select').value,count:Number(row.querySelector('input').value)})).filter(row=>row.name);
      const result=setV39ToolLoadout(state,state.activePlayerId,detailUnitId(),loadout);
      if(result.ok)window.setV39GameState({players:result.state.players},{reason:'tool-loadout'});
      equipmentMessage=result.ok?'携帯設定を保存しました':result.reason;render({preserveDrafts:!result.ok});return;
    }
    const tab = element?.closest("[data-v39-character-tab]");
    const member = element?.closest('[data-v39-squad-member]');
    if (member) {
      selectedSquadMemberId = member.dataset.v39SquadMember;
      selectedId = faction()?.squads?.find(squad=>(squad.unitIds || squad.memberIds || []).includes(selectedSquadMemberId))?.id || selectedId;
      expandedSkillName = ''; equipmentMessage = ''; render(); return;
    }
    if (tab) {
      activeTab = text(tab.dataset.v39CharacterTab, "character");
      selectedId = activeTab==='squad'?selectedSquadId:"";
      expandedSkillName = "";
      equipmentMessage = "";
      render();
      return;
    }
    const detail = element?.closest("[data-v39-character-detail-tab]");
    if (detail) {
      const tabName=text(detail.dataset.v39CharacterDetailTab, "status");
      if(rosterView)rosterView.tab=tabName;
      else detailTab=tabName;
      render();
      return;
    }
    const row = element?.closest("[data-v39-character-row]");
    if (row) {
      if(rosterView){
        if(row.closest("#characterModal .v39-roster-layout"))selectRosterUnit(row);
        return;
      }
      selectedId = text(row.dataset.v39CharacterRow);
      expandedSkillName = "";
      equipmentMessage = "";
      render();
    }
  });
  window.addEventListener("v39:game-state-changed", (event) => {
    if (event.detail?.reason === 'activity-log' || pendingRender) return;
    if (document.getElementById("characterModal")?.classList.contains("open")) pendingRender = requestAnimationFrame(() => {
      pendingRender = 0;
      if (document.getElementById("characterModal")?.classList.contains("open")) render();
    });
  });
  window.addEventListener('v39:combat-visual-hp-released',()=>{
    if(document.getElementById('characterModal')?.classList.contains('open'))render();
  });
  window.openV39CharacterModal = openCharacterModal;
  window.renderV39CharacterModal = render;
}

install();
