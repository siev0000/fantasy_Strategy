import {escapeHtml} from "../../lib/escape-html.js";
import {renderV39ScreenIcon} from "./v39-screen-icons.js";
import {renderV39ScreenHelp} from "./v39-screen-help.js";
import "./v39-screen-layout.css";
// Slots and attributes are trusted markup from the caller; escape dynamic values at their source.
export function renderV39CompactHeader({title="",titleId="",titleAttributes="",leading="",navigation="",wallet="",trailing="",helpTitle="",help=[]}={}){
  return `<header class="v39-gacha-base-header v39-compact-header">${leading}<h2${titleId?` id="${escapeHtml(titleId)}"`:""} ${titleAttributes}>${escapeHtml(title)}</h2>${navigation}${wallet}${trailing}${helpTitle?renderV39ScreenHelp(helpTitle,help):""}</header>`;
}
export function renderV39TicketWallet(count,attributes=""){
  return `<div class="v39-gacha-wallet" title="チケット"><span aria-hidden="true">${renderV39ScreenIcon("チケット")}</span><strong ${attributes}>${escapeHtml(count)}枚</strong></div>`;
}
export function renderV39TwoPanes(first,second,{className=""}={}){
  return `<div class="v39-two-panes ${escapeHtml(className)}">${first}${second}</div>`;
}

// Generic before/after presentation. Callers own the candidate, metric source,
 // validation, and commit; this component never mutates domain state.
export function renderV39ChangeComparison({before="",after="",rows=[],beforeLabel="変更前",afterLabel="変更後"}={}){
  const esc=escapeHtml;
  const numeric=value=>value!=null&&value!==""&&Number.isFinite(Number(value));
  const format=value=>numeric(value)?String(Number(value)):"—";
  const delta=(a,b)=>{
    if(!numeric(a)||!numeric(b))return "—";
    const n=Math.round((Number(b)-Number(a))*1000)/1000;
    return n>0?"+"+n:String(n);
  };
  return `<section class="v39-change-comparison" aria-label="変更前後の比較">
    <div class="v39-change-pair"><div><small>${esc(beforeLabel)}</small>${before}</div><span aria-hidden="true">→</span><div><small>${esc(afterLabel)}</small>${after}</div></div>
    <table class="v39-change-metrics"><thead><tr><th scope="col">能力</th><th scope="col">変更前</th><th scope="col">変更後</th><th scope="col">増減</th></tr></thead>
    <tbody>${rows.map(({label,from,to})=>`<tr><th scope="row">${esc(label)}</th><td>${esc(format(from))}</td><td>${esc(format(to))}</td><td>${esc(delta(from,to))}</td></tr>`).join("")}</tbody></table></section>`;
}
