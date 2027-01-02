import {getV39MagicSkillRows,magicFilterValue} from "../../lib/v39-magic-skill-list.js";
import {getV39UnitCast} from "../../lib/v39-casting-rules.js";
import {renderV39UnitSkills} from "../unit/v39-unit-skills.js";
import {renderV39SettingsButton} from "./v39-quick-settings.js";

// 召喚テストの範囲確認用。確認後は空配列にすると通常の並び順に戻る。
const prioritySpells=[
  "検証・扇形放電",
  "雷雨","落下火球","地震","氷震","砂塵暴風","火砕サージ",
  "前駆放電","冷気放射","岩屑雪崩","火花放電","炎の雨",
  "炎の嵐","火炎放射","常闇の吸引","高層放電","落雷"
];
const priority=new Map(prioritySpells.map((name,index)=>[name,index]));
const cardOrder=card=>priority.get(card.dataset.v39TechniqueName)??priority.size;

export function openV39MagicListDialog(panel,unit,{rows,state,mapData,canUse,select,areaTest=false,wish=false}){
  const title=wish?"限られた願い（MP150%・CT30ターン）":areaTest?"範囲検証":"魔法リスト";
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-battle-settings v39-magic-list";
  dialog.setAttribute("aria-label",title);
  dialog.innerHTML=`
    <form method="dialog">
      <header><h3>${title} <output aria-live="polite"></output></h3>${renderV39SettingsButton()}<button type="button" data-magic-close>閉じる</button></header>
      ${areaTest?"":`<input type="search" placeholder="名前で検索" aria-label="魔法の名前" autofocus>
      <div class="v39-magic-filters">
        <select aria-label="Rank"><option value="">すべてのRank</option></select>
        <select aria-label="系統"><option value="">すべての系統</option></select>
      </div>`}
    </form>
    <div class="squad-detail-pane"><div class="technique-list"></div></div>`;
  const search=dialog.querySelector("input");
  const [rank,school]=dialog.querySelectorAll("select");
  const list=dialog.querySelector(".technique-list");
  const count=dialog.querySelector("output");
  const byName=new Map(rows.map(row=>[row.名前,row]));
  const available=new Set(rows.filter(canUse).map(row=>row.名前));
  const cast=getV39UnitCast(state,unit.id);
  if(search&&cast?.aimAfterCast&&available.has(cast.skillName))search.value=cast.skillName;
  if(!areaTest)for(const [menu,key] of [[rank,"Rank"],[school,"系統"]]){
    const values=new Set(rows.map(row=>magicFilterValue(row[key])));
    for(const value of [...values].sort((a,b)=>a.localeCompare(b,"ja",{numeric:true}))){
      menu.add(new Option(key==="Rank"&&value!=="未設定"?"Rank "+value:value,value));
    }
  }
  // Compute the unit-specific power, cost and availability only once per opening.
  list.innerHTML=renderV39UnitSkills(unit,{state,mapData,actionChoices:rows,interactive:true,
    fieldActions:false,availableAttackNames:available});
  const cards=[...list.children];
  const order=areaTest?card=>rows.indexOf(byName.get(card.dataset.v39TechniqueName)):cardOrder;
  cards.sort((a,b)=>order(a)-order(b));
  for(const card of cards){
    // The card opens details even when the skill cannot be used.
    const name=card.dataset.v39TechniqueName;
    if(card.disabled||card.getAttribute("aria-disabled")==="true"||!card.dataset.v39AttackName)available.delete(name);
    card.disabled=false;
    card.removeAttribute("aria-disabled");
    card.removeAttribute("aria-pressed");
    card.classList.toggle("unavailable",!available.has(name));
    if(areaTest){
      const row=byName.get(name);
      card.querySelector(".technique-name").textContent=`${row.範囲}｜${row.名前}`;
      const hint=document.createElement("small");
      hint.textContent=row.検証説明;
      card.querySelector(".technique-detail").before(hint);
    }
  }
  let expanded=null;
  const confirm=document.createElement("button");
  confirm.type="button";
  confirm.className="v39-skill-target-confirm";
  function collapse(){
    if(!expanded)return;
    expanded.classList.remove("is-expanded");
    expanded.setAttribute("aria-expanded","false");
    confirm.remove();
    expanded=null;
  }
  function filter(){
    collapse();
    const matches=areaTest?rows:getV39MagicSkillRows({name:search.value,rank:rank.value,school:school.value},rows);
    const names=new Set(matches.map(row=>row.名前));
    count.textContent=`${matches.length} / ${rows.length}件`;
    list.replaceChildren(...cards.filter(card=>names.has(card.dataset.v39TechniqueName)));
    if(!matches.length)list.textContent="該当する魔法がありません";
    list.parentElement.scrollTop=0;
  }
  dialog.querySelector("form").onsubmit=event=>event.preventDefault();
  dialog.querySelector("[data-magic-close]").onclick=()=>dialog.close();
  dialog.querySelector("form").oninput=filter;
  list.onclick=event=>{
    event.stopPropagation();
    const card=event.target===confirm?expanded:event.target.closest("[data-v39-technique-name]");
    if(!card)return;
    const row=byName.get(card.dataset.v39TechniqueName);
    if(!row)return;
    if(card!==expanded){
      collapse();
      expanded=card;
      card.classList.add("is-expanded");
      card.setAttribute("aria-expanded","true");
      confirm.disabled=!available.has(row.名前);
      confirm.textContent=confirm.disabled?"使用不可":"対象を選択";
      card.after(confirm);
      card.scrollIntoView({block:"nearest"});
      confirm.scrollIntoView({block:"nearest"});
      return;
    }
    if(confirm.disabled||!canUse(row))return;
    dialog.close();
    select(row);
  };
  dialog.onclose=()=>dialog.remove();
  filter();
  panel.append(dialog);
  dialog.showModal();
}
