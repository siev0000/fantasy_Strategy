import { escapeHtml } from "../../lib/escape-html.js";
import "../unit/v39-fusion-modal.css";
import {renderV39CompactHeader,renderV39TwoPanes} from "./v39-screen-layout.js";
import {renderV39SettingsButton} from "./v39-quick-settings.js";
import {renderV39IconButton} from "./v39-screen-icons.js";
import {renderV39CatalogCard} from "./v39-catalog-card.js";
import {createV39TitleDialog,showV39TitleDialog} from "./v39-title-dialog.js";
import {fusionListButtons,fusionListPanels,fusionRowAttributes} from "./v39-fusion-list-controls.js";

function materialSummary({materials=[],ready,sharedRequirement}) {
  const rows=sharedRequirement?[{label:sharedRequirement}]:materials;
  if(!rows.length)return "";
  const checkConditions=!ready&&!rows.some(row=>row.owned<row.count);
  return `<span class="fusion-material-summary">${rows.map(({label,owned,count})=>{
    const [mark,reason]=owned<count?["×","素材不足"]:checkConditions?["△","条件を確認"]:["○","素材充足"];
    return `<span data-mark="${mark}" title="${reason}"><b aria-label="${reason}">${mark}</b><span>${escapeHtml(label)}</span>
      ${count==null?"":`<b>${escapeHtml(owned)}/${escapeHtml(count)}</b>`}</span>`;
  }).join("")}</span>`;
}

function recipeCard(recipe,attribute,index) {
  const {label,preview,notes=[],materials=[],readOnly,band,subtitle,tone}=recipe;
  const details=readOnly||materials.length||notes.length;
  const info=[recipe.tier?'★'+recipe.tier:'',subtitle,recipe.minimum?'必要Lv'+recipe.minimum:''].filter(Boolean).join(' ');
  const card=renderV39CatalogCard({name:label,subtitle:info,tier:recipe.tier,band:band||'詳細',tone,wrap:true,picture:preview,footer:materialSummary(recipe)});
  const counts=materials.length?`<div class="fusion-counts">
    <strong>必要素材</strong><strong>所持 / 必要</strong>
    ${materials.map(({label,owned,count})=>`<span>${escapeHtml(label)}</span><b data-enough="${owned>=count}">${escapeHtml(owned)} / ${escapeHtml(count)}</b>`).join("")}
  </div>`:"";
  return `<li ${fusionRowAttributes(recipe,index)}><button type="button" class="fusion-recipe-card"${readOnly?"":dataAttribute(attribute,recipe.id)}${details?' data-recipe-detail aria-haspopup="dialog"':""}>${card}</button>
    ${details?`<div hidden>${counts}${notes.map(note=>`<p>${escapeHtml(note)}</p>`).join("")}</div>`:""}</li>`;
}

export function showV39RecipeDetail(trigger,select) {
  const dialog=createV39TitleDialog("v39-recipe-detail","recipe-detail-title");
  if(!dialog)return;
  dialog.innerHTML=`<header><h2 id="recipe-detail-title">合体条件</h2>${renderV39SettingsButton()}<button type="button" autofocus>一覧に戻る</button></header>
    <div class="catalog-detail-body"><section class="catalog-summary">${trigger.innerHTML}</section>
    <section class="fusion-conditions">${trigger.nextElementSibling.innerHTML}</section></div>
    ${select?'<button type="button" data-select>この内容で次へ</button>':""}`;
  dialog.querySelector("[data-select]")?.addEventListener("click",()=>{
    dialog.close();
    if(trigger.isConnected)select();
  });
  showV39TitleDialog(dialog,dialog.querySelector("header [autofocus]"),trigger);
}

function dataAttribute(name, value = "") {
  return /^data-[a-z][a-z0-9-]*$/.test(name) ? ` ${name}="${escapeHtml(value)}"` : "";
}

function actionButton({attribute, label, ariaLabel, pressed, disabled = false}) {
  return `<button type="button"${dataAttribute(attribute)}${ariaLabel ? ` aria-label="${escapeHtml(ariaLabel)}"` : ""}${pressed === undefined ? "" : ` aria-pressed="${Boolean(pressed)}"`}${disabled ? " disabled" : ""}>${escapeHtml(label)}</button>`;
}

export function renderV39ItemListScreen3({
  title, titleId, closeAction, headerAction, caption, recipes, recipeAttribute, preview = "", controls = "", slots = [],
  slotAttribute, candidates = [], candidateHeading, candidateScope, candidatePicker = "", emptyText, detail = "",
  status, progress = "", tabs = "", actions = [], showCandidates = true, stage, relationship = false, multipleMaterials = false, listMode=""
}) {
  const headingId = escapeHtml(titleId);
  const backButton=action=>action.label==="戻る"?renderV39IconButton({icon:"戻る",label:"戻る",attributes:dataAttribute(action.attribute)}):actionButton(action);
  const compactHeader=renderV39CompactHeader({title,titleId,trailing:`${caption?`<span class="fusion-header-caption">${escapeHtml(caption)}</span>`:""}${headerAction?actionButton(headerAction):""}${listMode?fusionListButtons():""}${backButton(closeAction)}`});
  const header=tabs?`<div>${compactHeader}${tabs}</div>`:compactHeader;
  if (recipes) {
    return `<section class="fusion-recipe-picker v39-item-list-screen-3" role="dialog" aria-modal="true" aria-labelledby="${headingId}">
      ${header}${controls}
      <div class="fusion-list-body">${listMode?fusionListPanels(recipes,listMode==='evolve'):""}
        <ul class="fusion-recipe-list v39-catalog-grid">${recipes.map((recipe,i)=>recipeCard(recipe,recipeAttribute,i)).join("")}
          <li data-list-empty${recipes.length?' hidden':''}>${recipes.length?'条件に合う候補がありません。':escapeHtml(emptyText)}</li>
        </ul>
      </div>
    </section>`;
  }

  const slotBar = slots.length ? `<div class="fusion-slots" role="tablist" aria-label="素材枠">${slots.map(slot =>
    `<button type="button" role="tab" aria-selected="${slot.selected}"${dataAttribute(slotAttribute, slot.id)}>${escapeHtml(slot.label)}</button>`
  ).join("")}</div>` : "";
  const candidateGrid=`<div class="v39-unit-icon-grid" role="group" aria-label="素材候補" data-fusion-candidates>${candidates.join("")||(emptyText?`<div class="v39-unit-icon-empty squad-empty">${escapeHtml(emptyText)}</div>`:"")}</div>`;
  if (stage) {
    const choosing=stage==="candidate", confirming=stage==="confirm";
    const slotList=`<section class="fusion-overview-slots${multipleMaterials?' fusion-overview-multiple':''}" aria-label="必要素材"><h4>素材枠 <small>${slots.filter(slot=>slot.content).length}/${slots.length}</small></h4><div class="fusion-slot-grid">${slots.map(slot=>{
      const content=slot.content||`<span class="fusion-slot-label">${escapeHtml(slot.label)}</span><span class="fusion-empty-slot">未選択</span>`;
      return confirming?`<div class="fusion-slot-card">${content}</div>`:`<button type="button" class="fusion-slot-card v39-choice"${dataAttribute(slotAttribute,slot.id)} aria-label="${escapeHtml(slot.label+(slot.content?" 選択済み":" 未選択"))}">${content}</button>`;
    }).join("")}</div></section>`;
    const candidatePane=`<section class="fusion-material-pane">${candidatePicker||`<div class="fusion-list-heading">${escapeHtml(candidateHeading)}<small>${escapeHtml(candidateScope)}</small></div>${candidateGrid}`}</section>`;
    const detailPane=`<section class="squad-detail-pane">${detail}</section>`;
    const diagram=relationship&&!choosing;
    const materials=diagram?`<div class="fusion-overview-result v39-fusion-diagram">${slotList}${preview}</div>`:slotList;
    const resultPane=`<section class="fusion-overview-result" aria-label="合体結果">${preview}${detailPane}</section>`;
    return `<section class="v39-item-list-screen-3 fusion-stage fusion-stage-${stage}" role="dialog" aria-modal="true" aria-labelledby="${headingId}">
      ${header}<div class="fusion-stage-body">${choosing||confirming?"":controls}
      ${renderV39TwoPanes(choosing?candidatePane:materials,choosing||diagram?detailPane:resultPane,{className:"fusion-stage-panes"})}</div>
      <footer>${progress}<div class="fusion-status" role="status">${escapeHtml(status)}</div><div class="fusion-footer-buttons">${actions.map(backButton).join("")}</div></footer>
    </section>`;
  }
  return `<section class="v39-item-list-screen-3" role="dialog" aria-modal="true" aria-labelledby="${headingId}">
    <header><h3 id="${headingId}">${escapeHtml(title)}</h3><span>${escapeHtml(caption)}</span>${headerAction ? actionButton(headerAction) : ""}${renderV39SettingsButton()}${actionButton(closeAction)}</header>
    ${preview}<div class="fusion-workspace">${controls}${slotBar}
      <div class="fusion-panes${showCandidates ? "" : " fusion-panes-result"}">${showCandidates ? `<div class="fusion-material-pane">
        <div class="fusion-list-heading">${escapeHtml(candidateHeading)}<small>${escapeHtml(candidateScope)}</small></div>
        ${candidateGrid}
      </div>` : ""}<div class="squad-detail-pane">${detail}</div></div>
    </div>
    <footer>${progress}<div class="fusion-status" role="status">${escapeHtml(status)}</div>
      <div class="fusion-footer-buttons">${actions.map(actionButton).join("")}</div></footer>
  </section>`;
}
