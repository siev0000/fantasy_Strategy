import {escapeHtml} from "../../lib/escape-html.js";
import {bindV39RosterFilters,filterV39Roster,renderV39RosterFilters} from "./v39-roster-filters.js";
import {renderV39UnitCard} from "./v39-unit-card.js";
import {renderV39ScreenIcon} from "../ui/v39-screen-icons.js";
import "./v39-roster-picker.css";

export function renderV39PartySlots(ids,byId,{limit=6,leaderId=ids[0],empty,card}={}){
  const editing=!!empty;
  return `<ol class="v39-party-slots ${editing?"v39-expedition-slots":"v39-duel-slots"}">${Array.from({length:limit},(_,index)=>{
    const unit=byId.get(ids[index]);
    const content=unit?renderV39UnitCard(unit,{
      layout:"tile",snapshot:true,interactive:false,showVitals:editing,...card?.(unit,index)
    }):empty?.(index)??`<span class="v39-duel-empty">${index+1} · 空き</span>`;
    const leader=unit&&unit.id===leaderId?`<span class="v39-expedition-leader-mark" role="img" aria-label="先発" title="先発">${renderV39ScreenIcon("先発")}</span>`:"";
    return `<li class="${editing?"v39-expedition-overview-slot":"v39-duel-slot"}">${content}${leader}</li>`;
  }).join("")}</ol>`;
}

// Only the view is filtered. Eligibility and selection belong to each caller.
export function createV39RosterPicker(units,{state,party,isDead,label,attribute,options,emptyText,heading=label,gridAttribute=""}){
  const filters=state.filters??={};
  const visible=()=>filterV39Roster(units,filters,party,isDead);
  const count=rows=>`${rows.length} / ${units.length}体`;
  const card=unit=>renderV39UnitCard(unit,{
    layout:"icon",snapshot:true,attribute,inParty:party.includes(unit.id),...options(unit)
  });
  const empty=`<div class="v39-unit-icon-empty">${escapeHtml(!units.length&&emptyText?emptyText:"条件に合うユニットがいません。")}</div>`;
  const rows=visible();
  return {
    rows,
    render:()=>`<div class="v39-party-candidate-toolbar">
      <div class="v39-picker-heading"><strong>${escapeHtml(heading)}</strong><span data-picker-count>${count(rows)}</span></div>
      ${renderV39RosterFilters(units,{showCount:false})}</div>
      <div class="v39-unit-icon-grid" role="group" aria-label="${escapeHtml(label)}" data-picker-grid ${gridAttribute}>${rows.map(card).join("")||empty}</div>`,
    bind(pane,onFilter){
      const form=pane.querySelector(".v39-roster-filters");
      const details=form.querySelector("details");
      const grid=pane.querySelector("[data-picker-grid]");
      // Keep portraits and their decoded images while the player types or sorts.
      const nodes=new Map(rows.map((unit,index)=>[unit.id,grid.children[index]]));
      details.open=!!state.expanded;
      details.ontoggle=()=>{state.expanded=details.open;};
      bindV39RosterFilters(form,filters,()=>{
        const next=visible();
        state.expanded=details.open;
        grid.scrollTop=0;
        pane.scrollTop=0;
        if(onFilter?.(next))return;
        pane.querySelector("[data-picker-count]").textContent=count(next);
        if(!next.length){grid.innerHTML=empty;return;}
        const missing=next.filter(unit=>!nodes.has(unit.id));
        if(missing.length){
          const template=document.createElement("template");
          template.innerHTML=missing.map(card).join("");
          missing.forEach((unit,index)=>nodes.set(unit.id,template.content.children[index]));
        }
        grid.replaceChildren(...next.map(unit=>nodes.get(unit.id)));
      });
    }
  };
}
