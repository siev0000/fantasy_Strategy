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
