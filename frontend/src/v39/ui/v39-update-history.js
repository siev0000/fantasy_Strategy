import history from "../../../../config/v39-update-history.json";
import {renderV39CompactHeader} from "./v39-screen-layout.js";
import {createV39TitleDialog, showV39TitleDialog} from "./v39-title-dialog.js";
import {groupV39UpdateHistory} from "./v39-update-history-data.mjs";
import "./v39-update-history.css";

const DIALOG_ID = "v39-update-history";

export function closeV39UpdateHistory() {
  const dialog = document.getElementById(DIALOG_ID);
  if (dialog?.open) dialog.close();
}

export function openV39UpdateHistory(trigger) {
  const dialog = createV39TitleDialog(DIALOG_ID, DIALOG_ID+"-title");
  if (!dialog) return;
  dialog.innerHTML = renderV39CompactHeader({
    title:"更新情報", titleId:DIALOG_ID+"-title",
    trailing:'<button type="button" data-v39-history-close aria-label="閉じる" title="閉じる" autofocus>×</button>'
  }) + '<div class="v39-update-history-scroll" tabindex="0" role="region" aria-label="更新履歴"><p class="v39-update-history-note">開発版の更新履歴（掲載は2026年12月11日以降の主な変更）</p></div>';
  const body = dialog.querySelector(".v39-update-history-scroll");
  const groups = groupV39UpdateHistory(history);
  if (!groups.length) {
    const empty = document.createElement("p");
    empty.textContent = "更新情報はありません。";
    body.append(empty);
  }
  for (const {date,entries} of groups) {
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    const time = document.createElement("time");
    time.dateTime = date;
    time.textContent = date.replaceAll("-", "/");
    heading.append(time);
    const list = document.createElement("ul");
    for (const {category,description} of entries) {
      const item = document.createElement("li");
      const label = document.createElement("strong");
      label.textContent = category;
      const text = document.createElement("span");
      text.textContent = description;
      item.append(label,text);
      list.append(item);
    }
    section.append(heading,list);
    body.append(section);
  }
  showV39TitleDialog(dialog, dialog.querySelector("[data-v39-history-close]"), trigger);
}
