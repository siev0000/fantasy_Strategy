import {soulClassName} from "../../lib/v39-soul-classes.js";
import {lookupKey, text} from "../../lib/artwork-path.js";
import {compareV39MonsterOrder, displayNumber} from "./v39-monster-order.js";
import {escapeHtml} from "../../lib/escape-html.js";
import {classData, enemyCatalogData} from "../../lib/game-data-registry.js";
import {resolveEnemyArtwork, resolveUnitArtwork} from "../../lib/map-entity-artwork.js";
import {isV39InvalidDataToken} from "../../lib/v39-class-rules.js";
import {parseV39EnemyClassColumn, parseV39EnemyClassComposition, resolveV39EnemyClassGrowth} from "../../lib/v39-enemy-class-composition.js";
import {resolveV39EnemyCombatProfile} from "../../lib/v39-enemy-formation.js";
import {parseV39SpawnTerrains} from "../../lib/v39-spawn-terrain-list.js";
import {resolveV39GachaCandidateGroups} from "../../lib/v39-gacha-tier-lineup.js";
import {getV39GachaEquipmentGroups} from "../../lib/v39-gacha-equipment.js";
import {renderV39InitialEquipment} from "./v39-item-list-screen-1.js";
import {applyV39DerivedCharacterData} from "../unit/v39-character-derived-rules.js";
import {renderV39GachaUnitDetail} from "../unit/v39-gacha-unit-detail.js";
import {resolveV39UnitBaseBodyType,resolveV39UnitBodyShape} from "../../lib/v39-body-types.js";
import {renderV39IconButton,renderV39ScreenIcon} from "./v39-screen-icons.js";
import {renderV39TwoPanes} from "./v39-screen-layout.js";
import {renderV39SettingsButton} from "./v39-quick-settings.js";
import {createV39TitleDialog, showV39TitleDialog} from "./v39-title-dialog.js";
import {renderV39CatalogCard} from "./v39-catalog-card.js";
import {renderV39CatalogRadar} from "./v39-catalog-radar.js";

const pageSize = 48;
const groups = {animals:"動物", insects:"蟲", spirits:"精霊", angels:"天使", demons:"悪魔",
  slimes:"粘体", undead:"不死者", demihumans:"亜人"};
const tones = {動物:"earth", 蟲:"leaf", 魔獣:"violet", 魔蟲:"violet", 聖獣:"gold", 聖蟲:"gold",
  天使:"gold", 悪魔:"red", 不死者:"violet", 精霊:"blue", 粘体:"blue", 亜人:"earth"};

function classify(kind, names) {
  if (!names.length) return "―";
  const families = resolveV39GachaCandidateGroups(kind, names);
  if (families.includes("mythic")) {
    const holy = names.some(n=>["ホーリーソウル","ディヴァインソウル"].includes(soulClassName(n)));
    const insect = kind==="蟲" || names.some(n=>n.endsWith("インセクト"));
    return (holy?"聖":"魔") + (insect?"蟲":"獣");
  }
  return groups[families.find(k=>groups[k])] || (kind==="恐竜"?"動物":kind) || "その他";
}

function range(low, high) {
  return low == null ? "―" : low === high ? String(low) : `${low}～${high}`;
}

export function buildV39MonsterCatalog() {
  const classes = new Map(classData.map(row=>[text(row.名前),row]));
  const entries = new Map();
  for (const row of enemyCatalogData) {
    const name = text(row.種族名).normalize("NFC");
    if (!name || isV39InvalidDataToken(name)) continue;
    if (!entries.has(name)) entries.set(name,{name, kind:"monster", forms:[]});
    const main = parseV39EnemyClassColumn(row.種族);
    const sub = parseV39EnemyClassColumn(row.サブクラス, {allowZero:true});
    const composition = parseV39EnemyClassComposition(row);
    const members = [...main,...sub].map(x=>x.name);
    const race = main[0]?.name;
    const tiers = members.map(n=>Number(classes.get(n)?.Tire));
    const tier = tiers.length && tiers.every(t=>Number.isInteger(t)&&t>0) ? Math.max(...tiers) : null;
    const family = classify(classes.get(race)?.種類,members);
    const form = {row,main,sub,composition,race,family,tier,terrains:parseV39SpawnTerrains(row.出現地形)};
    const entry = entries.get(name);
    const same = entry.forms.find(f=>["種族","サブクラス","好戦的","編成人数"].every(k=>f.row[k]===row[k]));
    if (same) same.terrains = [...new Set([...same.terrains,...form.terrains])];
    else entry.forms.push(form);
  }
  for (const entry of entries.values()) {
    const {forms,name} = entry;
    forms.sort((a,b)=>(a.composition?.minLevel??Infinity)-(b.composition?.minLevel??Infinity)
      || b.main.length-a.main.length || (a.row.編成人数??1)-(b.row.編成人数??1));
    const first = forms[0];
    // The form with the lowest minimum is not necessarily the one with the highest maximum.
    entry.maxFormIndex = forms.reduce((best,form,i)=>
      (form.composition?.maxLevel??-1)>(forms[best].composition?.maxLevel??-1)?i:best,0);
    // The gacha roster also reads the possible race/class pairs from catalog entries.
    entry.artworkUnits = forms.map(({row,race,main,sub})=>({
      name, race:race||name, className:sub[0]?.name??main[1]?.name??race??name, sourceDefinitionId:row.ID
    }));
    entry.family = first.family;
    entry.tier = first.tier;
    entry.level = range(first.composition?.minLevel,forms[entry.maxFormIndex].composition?.maxLevel);
    entry.search = lookupKey([name,...forms.flatMap(f=>[f.row.種族,f.row.サブクラス])].join(" "));
  }
  return [...entries.values()].sort(compareV39MonsterOrder);
}

function portrait(entry,index=0,bound="min") {
  const {main,sub,composition} = entry.forms[index];
  const unit = {...entry.artworkUnits[index], 種族名:entry.name, level:composition?.[bound+"Level"],
    fusionGrowth:{recipeName:entry.name,gachaCatalogName:entry.name,
      levelsByClass:Object.fromEntries([...main,...sub].map(x=>[x.name,x[bound]??1]))}};
  const primary = resolveUnitArtwork(unit);
  const artwork = primary?.src && primary.type!=="icon" ? primary : resolveEnemyArtwork(unit)||primary;
  if (!artwork || artwork.type === "icon") return '<span class="v39-catalog-portrait v39-catalog-missing">画像未登録</span>';
  const src = escapeHtml(artwork.src);
  const frame = artwork.sheetFrame;
  const flip = artwork.flipX === true ? ' data-v39-artwork-flip="true"' : "";
  if (!frame) return `<img class="v39-catalog-portrait"${flip} src="${src}" alt="" loading="lazy" decoding="async">`;
  const x = frame.column / Math.max(1, frame.columns - 1) * 100;
  const y = frame.row / Math.max(1, frame.rows - 1) * 100;
  return `<span class="v39-catalog-portrait"${flip} aria-hidden="true" style="background-image:url(&quot;${src}&quot;);background-size:${frame.columns * 100}% ${frame.rows * 100}%;background-position:${x}% ${y}%"></span>`;
}


function card(entry) {
  return renderV39CatalogCard({name:entry.name,subtitle:`Lv${entry.level}`,picture:portrait(entry),
    band:entry.family,tier:entry.tier??0,tone:tones[entry.family]||"teal"});
}

function describeForm({row,terrains,composition},multiple) {
  const behavior = row.好戦的===true?"好戦的":row.好戦的===false?"非好戦的":"―";
  return `<dl class="catalog-facts">
    ${multiple?`<dt>出現Lv</dt><dd>${range(composition?.minLevel,composition?.maxLevel)}</dd>`:""}
    <dt>出現地形</dt><dd>${escapeHtml(terrains.join("・")||"―")}</dd>
    <dt>行動</dt><dd>${behavior}</dd>
    <dt>編成人数</dt><dd>${terrains.length?escapeHtml(row.編成人数??1)+"体":"―"}</dd>
  </dl>`;
}

function previewUnit(entry,{composition,row},level) {
  if (!composition) return null;
  const {race,className} = composition;
  const growth = resolveV39EnemyClassGrowth(composition,level,()=>0);
  if (!growth) return null;
  const combatProfile = resolveV39EnemyCombatProfile(row);
  const base = {id:"catalog-preview",name:entry.name,race,className,level,
    ...growth,combatProfile,unitType:combatProfile?"軍隊":"通常ユニット",isMob:true,isNamed:false,
    role:"敵",sourceDefinitionId:row.ID,strongFusionResultName:entry.name};
  const groups = getV39GachaEquipmentGroups(base,{enemyRow:row});
  const equipment = groups.map(({items})=>items[0]);
  const unit = applyV39DerivedCharacterData({...base,equipment});
  if (!unit?.derivedCharacter?.ok) return null;
  return {unit:{...unit,hp:unit.maxHp,ap:unit.maxAp,state:"生存"},
    choices:groups.filter(({items})=>items.length>1)};
}

function openDetail(matches, position, onReturn) {
  const dialog = createV39TitleDialog("v39-catalog-detail","catalog-detail-name");
  if (!dialog) return;
  const picture='<div class="catalog-picture"></div>';
  const stats=`<section class="catalog-stats">
    <div class="catalog-navigation">
      <button type="button" data-catalog-step="-1" aria-label="前のモンスター">‹</button>
      <div data-catalog-levels></div>
      <button type="button" data-catalog-step="1" aria-label="次のモンスター">›</button>
    </div>
    <div class="squad-detail-pane v39-party-detail"></div></section>`;
  dialog.innerHTML = `<header><div class="catalog-heading-info" aria-live="polite">
    <h2 id="catalog-detail-name"></h2><div class="catalog-meta"></div>
    </div>
    ${renderV39SettingsButton()}<button type="button" data-back autofocus>一覧に戻る</button></header>
    ${renderV39TwoPanes(picture,stats,{className:"catalog-monster-panes"})}`;
  const pane = dialog.querySelector(".v39-party-detail");
  const levels=dialog.querySelector("[data-catalog-levels]");
  const steps=dialog.querySelectorAll("[data-catalog-step]");
  let entry, highest, lowest, preferredLevel="max";
  let activeLevel="max", showRadar=false;
  let tab="status", skillName="", unit, choices, catalog;
  function showEntry(index) {
    if(index<0||index>=matches.length)return;
    position=index;
    entry=matches[position];
    const no=displayNumber(entry);
    dialog.querySelector("#catalog-detail-name").textContent=`No.${Number.isFinite(no)?String(no).padStart(3,"0"):"―"}　${entry.name}`;
    for(const button of steps)button.disabled=!matches[position+Number(button.dataset.catalogStep)];
    const min=entry.forms[0].composition?.minLevel;
    const max=entry.forms[entry.maxFormIndex].composition?.maxLevel;
    levels.innerHTML=min===max
      ?`<p>${max==null?"Lv―":`Lv${max}（固定）`}</p>`
      :`<div class="catalog-levels" role="group" aria-label="表示レベル">
          <button type="button" data-catalog-level="min">最低Lv${min}</button>
          <button type="button" data-catalog-level="max">最大Lv${max}</button>
        </div>`;
    highest=previewUnit(entry,entry.forms[entry.maxFormIndex],max);
    lowest=min===max?highest:previewUnit(entry,entry.forms[0],min);
    selectLevel(min===max?"max":preferredLevel);
  }
  function renderStatusGrid(grid) {
    return `<div data-catalog-values${showRadar?" hidden":""}>${grid}</div>
    <div class="catalog-radar-host"${showRadar?"":" hidden"}></div>`;
  }
  function updateStatusView() {
    const host=pane.querySelector(".catalog-radar-host");
    if(!host)return;
    const toggle=pane.querySelector("[data-catalog-view]");
    const label=showRadar?"基礎ステータスを表示":"レーダーチャートを表示";
    toggle.title=label;
    toggle.setAttribute("aria-label",label);
    toggle.firstElementChild.innerHTML=showRadar?(renderV39ScreenIcon("一覧")||"☷"):
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 2 22 9 18 21H6L2 9Z M12 2V12L2 9 M22 9 12 12 6 21 M18 21 12 12"/><path fill="currentColor" fill-opacity=".45" d="M12 5 19 10 14 16 8 18 7 10Z"/></svg>';
    pane.querySelector("[data-catalog-values]").hidden=showRadar;
    host.hidden=!showRadar;
    if(showRadar){
      if(!host.firstChild)host.innerHTML=renderV39CatalogRadar(lowest?.unit,highest?.unit,activeLevel);
      const scroll=pane.querySelector(".v39-char-detail-scroll");
      const heading=toggle.closest("summary");
      scroll.scrollTop+=heading.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
    }
  }
  function renderDetail() {
    const equipmentAction = tab==="equipment"&&choices?.length ? renderV39InitialEquipment(choices) : "";
    const statusAction=tab==="status"?renderV39IconButton({icon:"一覧",label:"ステータス表示切り替え",attributes:"data-catalog-view"}):"";
    pane.innerHTML = renderV39GachaUnitDetail(unit,{tab,skillName,tabAttribute:"data-catalog-tab",equipmentAction,catalog,renderStatusGrid,statusAction});
    if(tab==="status")updateStatusView();
  }
  function selectLevel(bound) {
    activeLevel=bound;
    const index=bound==="max"?entry.maxFormIndex:0;
    const form=entry.forms[index];
    ({unit,choices}=(bound==="max"?highest:lowest)??{});
    skillName="";
    for(const button of levels.querySelectorAll("[data-catalog-level]"))button.setAttribute("aria-pressed",String(button.dataset.catalogLevel===bound));
    dialog.querySelector(".catalog-picture").innerHTML=portrait(entry,index,bound);
    dialog.dataset.tier=String(form.tier??0);
    dialog.querySelector(".catalog-meta").textContent=`Tier ${form.tier??"―"}　${form.family}　出現Lv${entry.level}`;
    const body=unit??{race:form.race,sourceDefinitionId:form.row.ID,strongFusionResultName:entry.name};
    catalog={
      basic:`<dl class="catalog-facts">
        <dt>体分類</dt><dd>${escapeHtml(body.race?resolveV39UnitBaseBodyType(body):"―")}</dd>
        <dt>体型</dt><dd>${escapeHtml(resolveV39UnitBodyShape(body)||"―")}</dd>
      </dl>${entry.forms.map(f=>describeForm(f,entry.forms.length>1)).join("")}`,
      classes:new Map([...form.main,...form.sub].map(item=>[item.name,{
        type:form.main.includes(item)?"種族":"サブクラス",
        range:item.min!==item.max?range(item.min,item.max):""
      }]))
    };
    renderDetail();
  }
  for(const button of steps)button.onclick=()=>showEntry(position+Number(button.dataset.catalogStep));
  levels.addEventListener("click",event=>{
    const button=event.target.closest("[data-catalog-level]");
    if(!button||button.getAttribute("aria-pressed")==="true")return;
    preferredLevel=button.dataset.catalogLevel;
    selectLevel(preferredLevel);
  });
  pane.addEventListener("click",event=>{
    const button = event.target.closest("button");
    if (!button) return;
    const {catalogTab,v39CharacterSkill} = button.dataset;
    if(button.hasAttribute("data-catalog-view")){
      event.preventDefault();
      showRadar=!showRadar;
      button.closest("details").open=true;
      updateStatusView();
      return;
    }
    if (catalogTab) { tab=catalogTab; skillName=""; }
    else if (v39CharacterSkill) skillName=skillName===v39CharacterSkill?"":v39CharacterSkill;
    else return;
    const scroll = pane.querySelector(".v39-char-detail-scroll")?.scrollTop;
    renderDetail();
    if (v39CharacterSkill && scroll) pane.querySelector(".v39-char-detail-scroll").scrollTop=scroll;
  });
  showEntry(position);
  showV39TitleDialog(dialog,dialog.querySelector("[data-back]"),null);
  dialog.addEventListener("close",()=>onReturn(position),{once:true});
}

export function openV39MonsterCatalog() {
  const dialog = createV39TitleDialog("v39-monster-catalog", "v39-monster-catalog-title");
  if (!dialog) return;
  const entries = buildV39MonsterCatalog();
  const families = [...new Set(entries.map(entry=>entry.family))].sort((a,b)=>a.localeCompare(b,"ja"));
  dialog.innerHTML = `
    <header><h2 id="v39-monster-catalog-title">モンスター図鑑</h2>${renderV39SettingsButton()}<button type="button" data-catalog-close autofocus>タイトルに戻る</button></header>
    <div class="v39-catalog-controls">
      <input type="search" aria-label="名前で検索" placeholder="名前で検索">
      <select aria-label="分類"><option value="">すべての分類</option>
        ${families.map(f=>`<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join("")}</select>
    </div>
    <div class="v39-catalog-scroll"><ul class="v39-catalog-grid"></ul><p data-catalog-empty hidden>該当するモンスターがいません。</p></div>
    <footer><button type="button" data-catalog-prev>前へ</button><output role="status"></output><button type="button" data-catalog-next>次へ</button></footer>`;
  const family = dialog.querySelector("select");
  const search = dialog.querySelector('input[type="search"]');
  const scroll = dialog.querySelector(".v39-catalog-scroll");
  const grid = dialog.querySelector("ul");
  const previous = dialog.querySelector("[data-catalog-prev]");
  const next = dialog.querySelector("[data-catalog-next]");
  let page = 0, matches = [];
  function render() {
    const query = lookupKey(search.value);
    matches = entries.filter(entry => (!family.value || entry.family === family.value) && entry.search.includes(query));
    const start = page * pageSize;
    const pageEntries = matches.slice(start, start + pageSize);
    grid.innerHTML = pageEntries.map((entry,index) =>
      `<li><button type="button" data-entry="${index}" aria-haspopup="dialog">${card(entry)}</button></li>`).join("");
    dialog.querySelector("[data-catalog-empty]").hidden = matches.length > 0;
    dialog.querySelector("output").textContent = matches.length
      ? `${start + 1}–${start + pageEntries.length} / ${matches.length}件` : "0件";
    previous.disabled = page === 0;
    next.disabled = start + pageSize >= matches.length;
    scroll.scrollTop = 0;
  }
  grid.addEventListener("click", event=>{
    const button = event.target.closest("[data-entry]");
    if (!button) return;
    openDetail(matches,page*pageSize+Number(button.dataset.entry),position=>{
      const targetPage=Math.floor(position/pageSize);
      if(page!==targetPage){
        page=targetPage;
        render();
      }
      const target=grid.querySelector(`[data-entry="${position%pageSize}"]`);
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:"nearest"});
    });
  });
  function resetPage() { page = 0; render(); }
  family.addEventListener("change", resetPage);
  search.addEventListener("input", resetPage);
  previous.addEventListener("click", () => { page--; render(); });
  next.addEventListener("click", () => { page++; render(); });
  render();
  showV39TitleDialog(dialog, dialog.querySelector("[data-catalog-close]"));
}
