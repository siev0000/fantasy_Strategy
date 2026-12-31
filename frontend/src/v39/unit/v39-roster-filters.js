import {escapeHtml} from "../../lib/escape-html.js";

const sortOptions=[["level","Lv順"],["gachaRarity","★順"],["maxHp","最大HP"],["maxAp","最大AP"],
  ...["攻撃","防御","魔力","精神","命中","速度","SIZ","移動"].map(key=>[key,key+"順"])];

export function filterV39Roster(units,filters,party,isDead){
  const query=(filters.search??"").trim().toLowerCase();
  const visible=units.filter(u=>u.name.toLowerCase().includes(query)&&
    (!filters.race||u.race===filters.race)&&(!filters.className||u.className===filters.className)&&
    (!filters.star||String(u.gachaRarity??"合体")===filters.star)&&
    (!filters.life||isDead(u)===(filters.life==="dead"))&&(!filters.state||party.includes(u.id)===(filters.state==="party")));
  const metric=u=>Number(u[filters.sort]??u.status?.[filters.sort]??0);
  if(filters.sort)visible.sort((a,b)=>metric(b)-metric(a));
  return visible;
}

export function renderV39RosterFilters(units,{showCount=true}={}){
  const select=(key,label,values)=>`<select aria-label="${label}" data-roster-filter="${key}"><option value="">${label}</option>${values.map(([id,name])=>`<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`).join("")}</select>`;
  const options=key=>[...new Set(units.map(u=>u[key]).filter(Boolean))].map(v=>[v,v]);
  return `<form class="v39-roster-filters">
    <input type="search" placeholder="名前検索" aria-label="名前検索" data-roster-filter="search">
    ${select("sort","並べ替え",sortOptions)}
    <details><summary>絞り込み</summary><small>編成状態は選択中の編成のみ</small>
      <span class="v39-roster-options">
      ${select("race","種族",options("race"))}${select("className","クラス",options("className"))}
      ${select("star","レア度",[...new Set(units.map(u=>String(u.gachaRarity??"合体")))].map(v=>[v,v==="合体"?v:"★"+v]))}
      ${select("life","生存状態",[["alive","生存"],["dead","戦闘不能"]])}
      ${select("state","編成状態",[["party","編成中"],["bench","未編成"]])}
      <button type="reset">解除</button></span></details>${showCount?"<output></output>":""}</form>`;
}

export function bindV39RosterFilters(form,filters,refresh){
  for(const input of form.querySelectorAll("[data-roster-filter]")){
    const key=input.dataset.rosterFilter;
    const value=filters[key]??"";
    if(input.value!==value)input.value=value;
  }
  form.onsubmit=event=>event.preventDefault();
  form.oninput=event=>{
    const key=event.target.dataset.rosterFilter;
    if(!key)return;
    filters[key]=event.target.value;
    refresh();
  };
  form.onreset=()=>{
    for(const key in filters)filters[key]="";
    refresh();
  };
}
