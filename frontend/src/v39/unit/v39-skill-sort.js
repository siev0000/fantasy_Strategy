import {escapeHtml} from "../../lib/escape-html.js";
import {compareListRows,sortDirectionLabel} from "../ui/v39-list-sort.js";

const fields={original:"標準",power:"威力",ap:"消費AP",range:"射程",ct:"CT",name:"名前"};
let key="original",descending=false;

export function skillSortControls(){
  return `<button type="button" class="skill-sort-toggle" aria-label="スキルの並び替え" title="スキルの並び替え" aria-expanded="false">⇅</button>`;
}

export function skillSortAttributes(values){
  return Object.entries(values).map(([name,value])=>`data-${name}="${escapeHtml(value??"")}"`).join(" ");
}

export function sortedSkillMarkup(rows){
  return rows.sort((a,b)=>compareListRows(a.values,b.values,key,descending)).map(row=>row.html).join("");
}

function updateLists(){
  const lists=new Set([...document.querySelectorAll(".technique-card[data-skill-group]")].map(card=>card.parentElement));
  for(const list of lists){
    for(const group of ["active","passive"]){
      const cards=[...list.querySelectorAll(`:scope > [data-skill-group="${group}"]`)];
      const end=cards.at(-1)?.nextSibling??null;
      cards.sort((a,b)=>compareListRows(a.dataset,b.dataset,key,descending));
      for(const card of cards)list.insertBefore(card,end);
    }
  }
}

globalThis.document?.addEventListener?.("click",event=>{
  const trigger=event.target.closest?.(".skill-sort-toggle");
  if(!trigger)return;
  if(trigger.getAttribute("aria-expanded")==="true"){
    document.querySelector(".technique-sort:popover-open")?.hidePopover();
    return;
  }
  const menu=document.createElement("div");
  menu.className="technique-sort";
  menu.setAttribute("popover","auto");
  menu.innerHTML=`<select aria-label="スキルの並び替え">${Object.entries(fields).map(([id,label])=>
    `<option value="${id}"${key===id?" selected":""}>${label}</option>`).join("")}</select>
    <button type="button" title="並び順を反転">${sortDirectionLabel(key,descending)}</button>`;
  const direction=menu.querySelector("button");
  function apply(){
    direction.textContent=sortDirectionLabel(key,descending);
    updateLists();
  }
  menu.querySelector("select").onchange=event=>{
    key=event.target.value;
    descending=key==="power"||key==="range";
    apply();
  };
  direction.onclick=()=>{descending=!descending;apply();};
  menu.addEventListener("toggle",event=>{
    if(event.newState==="closed"){
      trigger.setAttribute("aria-expanded","false");
      menu.remove();
    }
  });
  (trigger.closest("dialog[open]")||document.body).append(menu);
  const rect=trigger.getBoundingClientRect();
  menu.showPopover({source:trigger});
  trigger.setAttribute("aria-expanded","true");
  menu.style.left=Math.max(4,Math.min(innerWidth-4,rect.right)-menu.offsetWidth)+"px";
  menu.style.top=Math.max(4,rect.bottom+menu.offsetHeight+4<innerHeight?rect.bottom+2:rect.top-menu.offsetHeight-2)+"px";
},true);
