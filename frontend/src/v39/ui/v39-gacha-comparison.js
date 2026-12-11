import {escapeHtml as esc} from "../../lib/escape-html.js";
import {getV39UnitCardVitals,renderV39UnitCard} from "../unit/v39-unit-card.js";
import {renderV39TwoPanes} from "./v39-screen-layout.js";
import "./v39-gacha-comparison.css";

import {abilityKeys,comparisonValues} from "../../lib/v39-gacha-presentation.js";
export function abilityGauges(unit,other,mode="single"){
  const {left,right,percent}=comparisonValues(unit,other,getV39UnitCardVitals);
  const bar=(v,side,d=0)=>`<b class="gauge-${side} ${d>0?"gain":d<0?"loss":""}" style="--amount:${percent(v)}%">${v??"—"}</b>`;
  return `<div class="v39-gauges ${mode}">${abilityKeys.map((k,i)=>{
    const a=left[i],b=right[i],d=a==null||b==null?null:Math.round((b-a)*1000)/1000;
    const label=`<span>${k}</span>`;
    return `<div>${mode==="single"?label+bar(a,"right"):bar(a,"left")+label+bar(b,"right",mode==="change"?d:0)}${mode==="change"?`<strong class="${d>0?"gain":d<0?"loss":""}">${d==null?"—":d>0?"▲+"+d:d<0?"▼"+d:0}</strong>`:""}</div>`;
  }).join("")}</div>`;
}

// The selection is local to this comparison and can never replace a combatant.
export function teamComparison(teams,selection,caption,{compact=false}={}){
  const selected=teams.map((team,i)=>team.find(u=>u.id===selection[i])??team[0]);
  const [ally,enemy]=selected.map(unit=>esc(unit?.name??"—"));
  const title=compact
    ?`<h3 class="v39-team-comparison-names"><span>味方 · ${ally}</span><span>敵 · ${enemy}</span></h3>`
    :`<h3>${ally} VS ${enemy}</h3>`;
  return renderV39TwoPanes(`<section class="v39-expedition-pane"><h3>${esc(caption)}</h3><div class="v39-versus">${teams.map((team,i)=>`<div><strong>${i?"敵":"味方"} · ${team.length}体</strong>${team.map((u,j)=>renderV39UnitCard(u,{snapshot:true,portrait:true,attribute:"data-compare-unit",id:i+":"+j,selected:selected[i]===u,collapseUnselected:false,position:j?"控え":"先発"})).join("")}</div>`).join("")}</div></section>`,
    `<section class="v39-expedition-pane v39-team-comparison-values">${title}${abilityGauges(...selected,"versus")}</section>`,{className:"v39-expedition-split v39-team-comparison"+(compact?" v39-team-comparison--compact":"")});
}
export function selectComparison(button,teams,selection){
  if(!button.dataset.compareUnit)return false;
  const [side,index]=button.dataset.compareUnit.split(":").map(Number);
  const unit=teams[side]?.[index];
  if(!unit)return false;
  selection[side]=unit.id;
  return true;
}
