import {getV39MagicSkillRows,magicFilterValue} from "../../lib/v39-magic-skill-list.js";
import {getV39UnitCast} from "../../lib/v39-casting-rules.js";
import {renderV39UnitSkills} from "../unit/v39-unit-skills.js";

// 召喚テストの範囲確認用。確認後は空配列にすると通常の並び順に戻る。
const prioritySpells=[
  "検証・扇形放電",
  "雷雨","落下火球","地震","氷震","砂塵暴風","火砕サージ",
  "前駆放電","冷気放射","岩屑雪崩","火花放電","炎の雨",
  "炎の嵐","火炎放射","常闇の吸引","高層放電","落雷"
];
const priority=new Map(prioritySpells.map((name,index)=>[name,index]));
const cardOrder=card=>priority.get(card.dataset.v39TechniqueName)??priority.size;

export function openV39MagicListDialog(panel,unit,{rows,state,mapData,canUse,select}){
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-battle-settings v39-magic-list";
  dialog.setAttribute("aria-label","魔法リスト");
  dialog.innerHTML=`
    <form method="dialog">
      <header><h3>魔法リスト <output aria-live="polite"></output></h3><button type="button">閉じる</button></header>
      <input type="search" placeholder="名前で検索" aria-label="魔法の名前" autofocus>
      <div class="v39-magic-filters">
        <select aria-label="Rank"><option value="">すべてのRank</option></select>
        <select aria-label="系統"><option value="">すべての系統</option></select>
      </div>
    </form>
    <div class="squad-detail-pane"><div class="technique-list"></div></div>`;
  const search=dialog.querySelector("input");
  const [rank,school]=dialog.querySelectorAll("select");
  const list=dialog.querySelector(".technique-list");
  const count=dialog.querySelector("output");
  const byName=new Map(rows.map(row=>[row.名前,row]));
  const available=new Set(rows.filter(canUse).map(row=>row.名前));
  const cast=getV39UnitCast(state,unit.id);
  if(cast?.aimAfterCast&&available.has(cast.skillName))search.value=cast.skillName;
  for(const [menu,key] of [[rank,"Rank"],[school,"系統"]]){
    const values=new Set(rows.map(row=>magicFilterValue(row[key])));
    for(const value of [...values].sort((a,b)=>a.localeCompare(b,"ja",{numeric:true}))){
      menu.add(new Option(key==="Rank"&&value!=="未設定"?"Rank "+value:value,value));
    }
  }
  // Compute the unit-specific power, cost and availability only once per opening.
  list.innerHTML=renderV39UnitSkills(unit,{state,mapData,actionChoices:rows,interactive:true,
    fieldActions:false,availableAttackNames:available});
  const cards=[...list.children].sort((a,b)=>cardOrder(a)-cardOrder(b));
  for(const card of cards)if(card.getAttribute("aria-disabled")==="true")card.disabled=true;
  function filter(){
    const matches=getV39MagicSkillRows({name:search.value,rank:rank.value,school:school.value},rows);
    const names=new Set(matches.map(row=>row.名前));
    count.textContent=`${matches.length} / ${rows.length}件`;
    list.replaceChildren(...cards.filter(card=>names.has(card.dataset.v39TechniqueName)));
    if(!matches.length)list.textContent="該当する魔法がありません";
    list.parentElement.scrollTop=0;
  }
  dialog.querySelector("form").onsubmit=event=>event.preventDefault();
  dialog.querySelector("button").onclick=()=>dialog.close();
  dialog.querySelector("form").oninput=filter;
  list.onclick=event=>{
    event.stopPropagation();
    const card=event.target.closest("[data-v39-attack-name]");
    if(!card)return;
    const row=byName.get(card.dataset.v39AttackName);
    if(!row||!available.has(row.名前))return;
    dialog.close();
    select(row);
  };
  dialog.onclose=()=>dialog.remove();
  filter();
  panel.append(dialog);
  dialog.showModal();
}
