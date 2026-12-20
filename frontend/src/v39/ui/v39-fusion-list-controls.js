import {escapeHtml} from "../../lib/escape-html.js";
import {renderV39IconButton} from "./v39-screen-icons.js";
import {compareListRows,sortDirectionLabel} from "./v39-list-sort.js";

const normalize=value=>value.normalize("NFKC").toLowerCase().replace(/\s+/g,"");

export function fusionListButtons(){
  const button=(icon,fallback,label,key)=>renderV39IconButton({icon,fallback,label,
    attributes:`data-list-panel="${key}" aria-expanded="false" aria-controls="fusion-${key}"`});
  return `<output class="fusion-list-count"></output>${button("一覧","▦","表示・並び替え・絞り込み","filters")}${button("検索","🔍","名前・素材名で検索","search")}`;
}

export function fusionListPanels(rows,evolution){
  const select=(key,label,options)=>`<label>${label}<select data-list-option="${key}">${options.map(([id,text])=>
    `<option value="${id}">${text}</option>`).join("")}</select></label>`;
  const ready=evolution?"進化可能":"合成可能";
  const units=rows.some(row=>row.level!=null);
  return `<div class="fusion-list-tools">
    <div id="fusion-search" hidden><input type="search" placeholder="名前・素材名で検索" aria-label="名前・素材名で検索"><button type="button" data-clear-search>クリア</button></div>
    <div id="fusion-filters" hidden>
      ${select("layout","表示",[["card","カード"],["compact","コンパクト"]])}
      ${select("sort","並び替え",[["rank",evolution?"進化可否":"合成可否"],["tier","Tier"],units?["level","Lv"]:["minimum","必要Lv"],["name","名前"]])}
      <button type="button" data-list-direction title="並び順を反転"></button>
      ${select("rank","状態",[["","すべて"],["0",ready],["1","条件不足"],["2","素材不足"]])}
      ${select("tier","Tier",[["","すべて"],...[1,2,3,4,5].map(n=>[n,"★"+n])])}
      ${rows.some(row=>row.created!=null)?select("created","作成状況",[["","すべて"],["true","作成済み"],["false","未作成"]]):""}
      <button type="button" data-clear-filters>絞り込み解除</button>
    </div>
  </div>`;
}

export function fusionRowAttributes(row,index){
  if(row.navigation)return 'data-list-navigation';
  const search=[row.label,row.sharedRequirement,...(row.materials||[]).map(m=>m.label),...(row.searchNames||[])].join(" ");
  return `data-original="${index}" data-rank="${row.rank??(row.ready?0:1)}" data-tier="${row.tier||0}"
    data-minimum="${row.minimum||0}" data-level="${row.level||0}" data-created="${row.created??''}"
    data-name="${escapeHtml(row.label)}" data-search="${escapeHtml(normalize(search))}"`;
}

// Keep typing and sorting local to the already resolved list, including during IME composition.
export function bindFusionList(host,settings){
  const tools=host.querySelector(".fusion-list-tools");
  if(!tools)return;
  const list=host.querySelector(".fusion-recipe-list");
  const items=[...list.querySelectorAll("li[data-original]")];
  const direction=tools.querySelector("[data-list-direction]");
  const buttons=host.querySelectorAll("[data-list-panel]");
  const input=tools.querySelector("input");
  const options=tools.querySelectorAll("select");
  const end=list.querySelector("[data-list-empty]");
  const nav=list.querySelector("[data-list-navigation]");
  const count=host.querySelector(".fusion-list-count");
  function refresh(reset=true){
    const query=normalize(input.value);
    settings.query=input.value;
    for(const control of options)settings[control.dataset.listOption]=control.value;
    const keys=["rank","tier","created"].filter(key=>settings[key]);
    let visible=0;
    for(const item of items){
      item.hidden=!item.dataset.search.includes(query)||keys.some(key=>item.dataset[key]!==settings[key]);
      if(!item.hidden)visible++;
    }
    if(nav)nav.hidden=!!query||keys.length>0;
    end.hidden=visible>0||!!nav&&!nav.hidden;
    count.textContent=`${visible}/${items.length}件`;
    list.dataset.layout=settings.layout;
    const sort=settings.sort,descending=!!settings.descending;
    direction.textContent=sortDirectionLabel(sort,descending);
    const order=sort+descending;
    if(list.dataset.sort!==order){
      items.sort((a,b)=>compareListRows(a.dataset,b.dataset,sort,descending));
      for(const item of items)list.insertBefore(item,nav||end);
      list.dataset.sort=order;
    }
    for(const button of buttons){
      const key=button.dataset.listPanel;
      const open=settings.panel===key;
      tools.querySelector("#fusion-"+key).hidden=!open;
      button.setAttribute("aria-expanded",String(open));
      button.classList.toggle("active",key==="search"?!!query:keys.length>0||sort!=="rank"||descending||settings.layout==="compact");
    }
    if(reset)list.scrollTop=0;
  }
  for(const button of buttons)button.onclick=()=>{
    const key=button.dataset.listPanel;
    settings.panel=settings.panel===key?"":key;
    refresh(false);
    if(settings.panel==="search")input.focus();
  };
  input.value=settings.query||"";
  direction.onclick=()=>{settings.descending=!settings.descending;refresh();};
  input.oninput=()=>refresh();
  tools.querySelector("[data-clear-search]").onclick=()=>{input.value="";refresh();input.focus();};
  tools.querySelector("[data-clear-filters]").onclick=()=>{
    for(const control of options)if(["rank","tier","created"].includes(control.dataset.listOption))control.value="";
    refresh();
  };
  for(const control of options){
    control.value=settings[control.dataset.listOption]??control.options[0].value;
    if(control.selectedIndex<0)control.selectedIndex=0;
    control.onchange=()=>{if(control.dataset.listOption==="sort")settings.descending=false;refresh();};
  }
  refresh(false);
}
