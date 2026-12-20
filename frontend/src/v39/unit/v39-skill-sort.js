import {escapeHtml} from "../../lib/escape-html.js";
import {compareListRows,sortDirectionLabel} from "../ui/v39-list-sort.js";

const fields={original:"標準",power:"威力",ap:"消費AP",range:"射程",ct:"CT",name:"名前"};
let key="original",descending=false;

export function skillSortControls(){
  return `<div class="technique-sort"><select aria-label="スキルの並び替え">${Object.entries(fields).map(([id,label])=>
    `<option value="${id}"${key===id?" selected":""}>${label}</option>`).join("")}</select>
    <button type="button" title="並び順を反転">${sortDirectionLabel(key,descending)}</button></div>`;
}

export function skillSortAttributes(values){
  return Object.entries(values).map(([name,value])=>`data-${name}="${escapeHtml(value??"")}"`).join(" ");
}

export function sortedSkillMarkup(rows){
  return rows.sort((a,b)=>compareListRows(a.values,b.values,key,descending)).map(row=>row.html).join("");
}

function updateLists(){
  for(const controls of document.querySelectorAll(".technique-sort")){
    controls.querySelector("select").value=key;
    controls.querySelector("button").textContent=sortDirectionLabel(key,descending);
    const list=controls.parentElement;
    for(const group of ["active","passive"]){
      const cards=[...list.querySelectorAll(`:scope > [data-skill-group="${group}"]`)];
      const end=cards.at(-1)?.nextSibling??null;
      cards.sort((a,b)=>compareListRows(a.dataset,b.dataset,key,descending));
      for(const card of cards)list.insertBefore(card,end);
    }
  }
}

globalThis.document?.addEventListener?.("change",event=>{
  if(!event.target.matches?.(".technique-sort select"))return;
  key=event.target.value;
  descending=key==="power"||key==="range";
  updateLists();
});
globalThis.document?.addEventListener?.("click",event=>{
  if(!event.target.closest?.(".technique-sort button"))return;
  descending=!descending;
  updateLists();
});
