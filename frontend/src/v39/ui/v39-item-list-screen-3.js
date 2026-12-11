import { escapeHtml } from "../../lib/escape-html.js";
import "../unit/v39-fusion-modal.css";
import {renderV39CompactHeader,renderV39TwoPanes} from "./v39-screen-layout.js";
import {renderV39IconButton} from "./v39-screen-icons.js";

function dataAttribute(name, value = "") {
  return /^data-[a-z][a-z0-9-]*$/.test(name) ? ` ${name}="${escapeHtml(value)}"` : "";
}

function actionButton({attribute, label, ariaLabel, pressed, disabled = false}) {
  return `<button type="button"${dataAttribute(attribute)}${ariaLabel ? ` aria-label="${escapeHtml(ariaLabel)}"` : ""}${pressed === undefined ? "" : ` aria-pressed="${Boolean(pressed)}"`}${disabled ? " disabled" : ""}>${escapeHtml(label)}</button>`;
}

export function renderV39ItemListScreen3({
  title, titleId, closeAction, headerAction, caption, recipes, recipeAttribute, preview = "", controls = "", slots = [],
  slotAttribute, candidates = [], candidateAttribute, candidateHeading, candidateScope, emptyText, detail = "",
  status, actions = [], showCandidates = true, stage, relationship = false
}) {
  const headingId = escapeHtml(titleId);
  const backButton=action=>action.label==="戻る"?renderV39IconButton({icon:"戻る",label:"戻る",attributes:dataAttribute(action.attribute)}):actionButton(action);
  const header=renderV39CompactHeader({title,titleId,trailing:`${caption?`<span class="fusion-header-caption">${escapeHtml(caption)}</span>`:""}${headerAction?actionButton(headerAction):""}${backButton(closeAction)}`});
  if (recipes) {
    return `<section class="fusion-recipe-picker v39-item-list-screen-3" role="dialog" aria-modal="true" aria-labelledby="${headingId}">
      ${header}${controls}
      <div class="fusion-recipe-list">${recipes.map(recipe => {
        const content = `${recipe.preview}<span><strong>${escapeHtml(recipe.label)}</strong>${recipe.notes.map(note => `<small>${escapeHtml(note)}</small>`).join("")}</span>`;
        return recipe.readOnly ? `<div class="fusion-recipe-card">${content}</div>`
          : `<button type="button" class="fusion-recipe-card"${dataAttribute(recipeAttribute, recipe.id)}>${content}</button>`;
      }).join("") || `<p>${escapeHtml(emptyText)}</p>`}</div>
    </section>`;
  }

  const slotBar = slots.length ? `<div class="fusion-slots" role="tablist" aria-label="素材枠">${slots.map(slot =>
    `<button type="button" role="tab" aria-selected="${slot.selected}"${dataAttribute(slotAttribute, slot.id)}>${escapeHtml(slot.label)}</button>`
  ).join("")}</div>` : "";
  const rows = candidates.map(row => candidateAttribute ? `<div class="fusion-candidate${row.reason ? " unavailable" : ""}"${dataAttribute(candidateAttribute, row.id)}>
    ${row.content}${row.reason ? `<small>${escapeHtml(row.reason)}</small>` : ""}
  </div>` : row.content).join("");
  if (stage) {
    const choosing=stage==="candidate", confirming=stage==="confirm";
    const slotList=`<section class="fusion-overview-slots" aria-label="必要素材"><h4>素材枠 <small>${slots.filter(slot=>slot.content).length}/${slots.length}</small></h4><div class="fusion-slot-grid">${slots.map(slot=>{
      const content=`<span class="fusion-slot-label">${escapeHtml(slot.label)}</span>${slot.content||'<span class="fusion-empty-slot">未選択</span>'}`;
      return confirming?`<div class="fusion-slot-card">${content}</div>`:`<button type="button" class="fusion-slot-card v39-choice"${dataAttribute(slotAttribute,slot.id)} aria-label="${escapeHtml(slot.label+(slot.content?" 選択済み":" 未選択"))}">${content}</button>`;
    }).join("")}</div></section>`;
    const candidatePane=`<section class="fusion-material-pane"><div class="fusion-list-heading">${escapeHtml(candidateHeading)}<small>${escapeHtml(candidateScope)}</small></div><div class="squad-member-list" data-fusion-candidates>${rows||(emptyText?`<div class="squad-empty">${escapeHtml(emptyText)}</div>`:"")}</div></section>`;
    const detailPane=`<section class="squad-detail-pane">${detail}</section>`;
    const diagram=relationship&&!choosing;
    const materials=diagram?`<div class="fusion-overview-result v39-fusion-diagram">${slotList}${preview}</div>`:slotList;
    const resultPane=`<section class="fusion-overview-result" aria-label="合体結果">${preview}${detailPane}</section>`;
    return `<section class="v39-item-list-screen-3 fusion-stage fusion-stage-${stage}" role="dialog" aria-modal="true" aria-labelledby="${headingId}">
      ${header}<div class="fusion-stage-body">${choosing||confirming?"":controls}
      ${renderV39TwoPanes(choosing?candidatePane:materials,choosing||diagram?detailPane:resultPane,{className:"fusion-stage-panes"})}</div>
      <footer><div class="fusion-status" role="status">${escapeHtml(status)}</div><div class="fusion-footer-buttons">${actions.map(backButton).join("")}</div></footer>
    </section>`;
  }
  return `<section class="v39-item-list-screen-3" role="dialog" aria-modal="true" aria-labelledby="${headingId}">
    <header><h3 id="${headingId}">${escapeHtml(title)}</h3><span>${escapeHtml(caption)}</span>${headerAction ? actionButton(headerAction) : ""}${actionButton(closeAction)}</header>
    ${preview}<div class="fusion-workspace">${controls}${slotBar}
      <div class="fusion-panes${showCandidates ? "" : " fusion-panes-result"}">${showCandidates ? `<div class="fusion-material-pane">
        <div class="fusion-list-heading">${escapeHtml(candidateHeading)}<small>${escapeHtml(candidateScope)}</small></div>
        <div class="squad-member-list" data-fusion-candidates>${rows || (emptyText ? `<div class="squad-empty">${escapeHtml(emptyText)}</div>` : "")}</div>
      </div>` : ""}<div class="squad-detail-pane">${detail}</div></div>
    </div>
    <footer><div class="fusion-status" role="status">${escapeHtml(status)}</div>
      <div class="fusion-footer-buttons">${actions.map(actionButton).join("")}</div></footer>
  </section>`;
}
