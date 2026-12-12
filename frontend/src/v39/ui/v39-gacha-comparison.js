import {escapeHtml as esc} from "../../lib/escape-html.js";
import {getV39UnitCardVitals,renderV39UnitCard} from "../unit/v39-unit-card.js";
import {renderV39TwoPanes} from "./v39-screen-layout.js";
import "./v39-gacha-comparison.css";

import {abilityKeys,comparisonValues} from "../../lib/v39-gacha-presentation.js";
export function abilityGauges(unit,other,mode="single",{encounter=false}={}){
  const {left,right,percent}=comparisonValues(unit,other,getV39UnitCardVitals,{encounter});
  const bar=(v,side,key,d=0)=>`<b class="gauge-${side} ${d>0?"gain":d<0?"loss":""}" style="--amount:${percent(v,key)}%">${v??"—"}</b>`;
  return `<div class="v39-gauges ${mode}">${abilityKeys.map((k,i)=>{
    if(encounter&&k==="最大AP")return "";
    const a=left[i],b=right[i],d=a==null||b==null?null:Math.round((b-a)*1000)/1000;
    const label=`<span>${k}</span>`;
    return `<div>${mode==="single"?label+bar(a,"right",k):bar(a,"left",k)+label+bar(b,"right",k,mode==="change"?d:0)}${mode==="change"?`<strong class="${d>0?"gain":d<0?"loss":""}">${d==null?"—":d>0?"▲+"+d:d<0?"▼"+d:0}</strong>`:""}</div>`;
  }).join("")}</div>`;
}

// The selection is local to this comparison and can never replace a combatant.
export function teamComparison(teams,selection,caption,{encounter=false,allyAction=""}={}){
  const selected=teams.map((team,i)=>team.find(u=>u.id===selection[i])??team[0]);
  return renderV39TwoPanes(`<section class="v39-expedition-pane"><h3>${esc(caption)}</h3><div class="v39-versus">${teams.map((team,i)=>`<div><div class="v39-versus-team-heading"><strong>${i?"敵":"味方"} · ${team.length}体</strong>${i?"":allyAction}</div>${team.map((u,j)=>renderV39UnitCard(u,{snapshot:true,portrait:true,attribute:"data-compare-unit",id:i+":"+j,selected:selected[i]===u,collapseUnselected:false,position:j?"控え":"先発"})).join("")}</div>`).join("")}</div></section>`,
    `<section class="v39-expedition-pane"><h3>${esc(selected[0]?.name??"—")} VS ${esc(selected[1]?.name??"—")}</h3>${abilityGauges(...selected,"versus",{encounter})}</section>`,{className:"v39-expedition-split v39-team-comparison"});
}
export function selectComparison(button,teams,selection){
  if(!button.dataset.compareUnit)return false;
  const [side,index]=button.dataset.compareUnit.split(":").map(Number);
  const unit=teams[side]?.[index];
  if(!unit)return false;
  selection[side]=unit.id;
  return true;
}
