import {audioCatalog,getGameAudioController,gachaBgmFields} from "../../lib/audio-player.js";
import "./v39-audio-settings.css";

const volumeFields = [
  ["masterVolume","全体音量","setMasterVolume"],
  ["bgmVolume","BGM音量","setBgmVolume"],
  ["seVolume","SE音量","setSeVolume"]
];
const soundFields = [
  ["BGM","bgm",[["title","タイトル"],["field","フィールド"],
    ["battle","通常戦闘"],["boss","ボス戦"],["shrine","神域"]]],
  ["召喚バトル BGM","bgm",gachaBgmFields],
  ["SE","se",[["button","ボタン操作"],["open","開く"],["confirm","決定"],["cancel","戻る・閉じる"],["actionCancel","操作のキャンセル"],["equipmentChange","装備変更"],
    ["invalid","操作不可"],["summonStart","召喚バトル・ゲーム開始"],
    ["change","切り替え"],["namedWeapon","ネームド武器生成"],["damage","ダメージ"],
    ["gachaReveal","召喚・通常"],["gachaRare","召喚・大当たり"],
    ["fusionGather","合体・吸い込み"],["fusionSuccess","合体・成立"]]]
];

function volumeControls(prefix){
  return `<fieldset><legend>音量</legend>
    ${volumeFields.map(([key,label])=>`<div class="v39-audio-volume">
      <label for="${prefix}-${key}">${label}</label>
      <input id="${prefix}-${key}" type="range" min="0" max="100">
      <output for="${prefix}-${key}"></output>
    </div>`).join("")}
    <label class="v39-audio-mute"><input type="checkbox" data-audio-mute> 全ミュート</label>
  </fieldset>`;
}

function bindVolumes(dialog,audio,prefix){
  const mute=dialog.querySelector("[data-audio-mute]");
  mute.addEventListener("change",()=>audio.setMuted(mute.checked));
  const sliders=volumeFields.map(([key,,setter])=>{
    const input=dialog.querySelector(`#${prefix}-${key}`);
    const update=()=>{input.nextElementSibling.textContent=`${input.value}%`;};
    input.addEventListener("input",()=>{
      update();
      audio[setter](Number(input.value)/100);
    });
    return volumes=>{input.value=Math.round(volumes[key]*100);update();};
  });
  const refresh=()=>{
    const volumes=audio.getVolumeSettings();
    mute.checked=volumes.muted;
    for(const sync of sliders)sync(volumes);
  };
  refresh();
  return {mute,refresh};
}

export function openV39QuickSettings({openBattle,openGame,locked=()=>false}={}){
  const dialog=document.createElement("dialog");
  dialog.id="v39-quick-settings";
  dialog.setAttribute("aria-labelledby","v39-quick-title");
  dialog.innerHTML=`<header><h2 id="v39-quick-title">設定</h2>
    <button type="button" data-audio-close autofocus>閉じる</button></header>
    <div class="v39-audio-settings-body">
      ${volumeControls("v39-quick-volume")}
      <button type="button" data-audio-more>音源・割り当て設定</button>
      ${openBattle?'<button type="button" data-settings-action>戦場設定</button>':""}
      ${openGame?'<button type="button" data-settings-action>ゲーム設定</button>':""}
    </div>`;
  const {refresh:syncVolumes}=bindVolumes(dialog,getGameAudioController(),"v39-quick-volume");
  const buttons=dialog.querySelectorAll("[data-settings-action]");
  const refresh=()=>{for(const button of buttons)button.disabled=locked();};
  const handlers=[openBattle,openGame].filter(Boolean);
  buttons.forEach((button,index)=>button.addEventListener("click",()=>{
    if(locked()){refresh();return;}
    dialog.close();
    handlers[index]();
  }));
  dialog.querySelector("[data-audio-more]").addEventListener("click",()=>{
    openV39AudioSettings()?.addEventListener("close",syncVolumes,{once:true});
  });
  dialog.querySelector("[data-audio-close]").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("keydown",event=>event.stopPropagation());
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  refresh();
  document.body.append(dialog);
  dialog.showModal();
  return {dialog,refresh};
}

export function openV39AudioSettings() {
  if (document.getElementById("v39-audio-settings")) return;
  const audio = getGameAudioController();
  const dialog = document.createElement("dialog");
  dialog.id = "v39-audio-settings";
  dialog.setAttribute("aria-labelledby","v39-audio-settings-title");
  dialog.innerHTML = `
    <header>
      <h2 id="v39-audio-settings-title">音量設定</h2>
      <button type="button" data-audio-close>閉じる</button>
    </header>
    <nav class="v39-audio-tabs" aria-label="音量設定の表示">
      <button type="button" data-audio-tab="settings" aria-pressed="true">音量・割り当て</button>
      <button type="button" data-audio-tab="library" aria-pressed="false">音源一覧</button>
    </nav>
    <div class="v39-audio-settings-body" data-audio-panel="settings">
      ${volumeControls("v39-audio-volume")}
      ${soundFields.map(([legend,kind,entries])=>`<fieldset><legend>${legend}</legend>
        ${entries.map(([key,label])=>`<div class="v39-audio-selection">
          <label for="v39-audio-${kind}-${key}">${label}</label>
          <select id="v39-audio-${kind}-${key}"></select>
          <button type="button" data-audio-se="off" aria-label="${label}の音を試聴">試聴</button>
        </div>`).join("")}
        ${kind === "se" ? '<button type="button" data-audio-export-se data-audio-se="off">SE設定を書き出す</button> <button type="button" data-audio-reset-se data-audio-se="off">SEを共通設定に戻す</button>' : ""}
      </fieldset>`).join("")}
    </div>
    <div class="v39-audio-library" data-audio-panel="library" hidden>
      <div class="v39-audio-library-controls">
        <select aria-label="音源の種類" data-library-kind>
          <option value="se">SE</option>
          <option value="bgm">BGM</option>
        </select>
        <input type="search" aria-label="音源を検索" placeholder="音源を検索" data-library-search>
      </div>
      <div class="v39-audio-library-panes">
        <div data-library-list role="group" aria-label="音源一覧"></div>
        <section data-library-detail aria-label="選択した音源" hidden>
          <strong data-library-name></strong>
          <small data-library-path></small>
          <button type="button" data-library-preview data-audio-se="off">試聴</button>
          <label>用途メモ<textarea data-library-note rows="3"></textarea></label>
          <fieldset data-library-assignments><legend>ゲーム内の割り当て</legend></fieldset>
        </section>
      </div>
    </div>
    <footer>
      <output data-audio-status role="status"></output>
      <button type="button" data-audio-stop data-audio-se="off">試聴停止</button>
    </footer>`;

  const status = dialog.querySelector("[data-audio-status]");
  const {mute}=bindVolumes(dialog,audio,"v39-audio-volume");
  let previewRequest = 0;
  async function previewSound(kind,id) {
    const request = ++previewRequest;
    status.textContent = "";
    if (!await audio.previewSound(kind,id) && request === previewRequest && dialog.open && !mute.checked) {
      status.textContent = "音源を試聴できませんでした。";
    }
  }

  mute.addEventListener("change",()=>{
    status.textContent = "";
  });

  const updateBgmOptions=[];
  const settingsSelections = {bgm:new Map(),se:new Map()};
  for (const [,kind,entries] of soundFields) {
    for (const [key] of entries) {
      const select = dialog.querySelector(`#v39-audio-${kind}-${key}`);
      const preview = select.nextElementSibling;
      const fillOptions=()=>{
        select.replaceChildren(new Option("無音",""));
        for (const choice of audioCatalog[kind]) select.add(new Option(choice.label,choice.id));
      };
      fillOptions();
      if(kind==="bgm")updateBgmOptions.push(fillOptions);
      select.value = audio.getSoundSelection(kind,key);
      const syncPreview = () => { preview.disabled = mute.checked || !select.value; };
      syncPreview();
      settingsSelections[kind].set(key,()=>{
        select.value = audio.getSoundSelection(kind,key);
        syncPreview();
      });
      mute.addEventListener("change",syncPreview);
      select.addEventListener("change",()=>{
        audio.setSoundSelection(kind,key,select.value);
        syncPreview();
        status.textContent = "";
        if (select.value && !mute.checked) void previewSound(kind,select.value);
        else audio.stopPreview();
      });
      preview.addEventListener("click",()=>previewSound(kind,select.value));
    }
  }
  const refreshLibrary=bindAudioLibrary(dialog,audio,mute,settingsSelections,previewSound);
  void audio.refreshBgmCatalog().then(()=>{
    if(!dialog.open)return;
    for(const fill of updateBgmOptions)fill();
    for(const sync of settingsSelections.bgm.values())sync();
    refreshLibrary();
  });
  dialog.querySelector("[data-audio-reset-se]").addEventListener("click",()=>{
    audio.stopPreview();
    audio.resetSeAssignments();
    for (const sync of settingsSelections.se.values()) sync();
    status.textContent = "SEを現在の共通設定に戻しました。";
  });
  dialog.querySelector("[data-audio-export-se]").addEventListener("click",()=>{
    const json = JSON.stringify(audio.getSeAssignmentSnapshot(),null,2) + "\n";
    const url = URL.createObjectURL(new Blob([json],{type:"application/json;charset=utf-8"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "v39-se-defaults.json";
    dialog.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    status.textContent = "SEの割り当てを書き出しました。";
  });
  dialog.querySelector("[data-audio-stop]").addEventListener("click",()=>{
    audio.stopPreview();
    status.textContent = "";
  });
  dialog.querySelector("[data-audio-close]").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("keydown",event=>{ if (event.key === "Escape") event.stopPropagation(); });
  dialog.addEventListener("close",()=>{
    audio.stopPreview();
    dialog.remove();
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

function bindAudioLibrary(dialog,audio,mute,settingsSelections,previewSound) {
  const tabs = [...dialog.querySelectorAll("[data-audio-tab]")];
  const panels = [...dialog.querySelectorAll("[data-audio-panel]")];
  const kindSelect = dialog.querySelector("[data-library-kind]");
  const search = dialog.querySelector("[data-library-search]");
  const list = dialog.querySelector("[data-library-list]");
  const detail = dialog.querySelector("[data-library-detail]");
  const name = dialog.querySelector("[data-library-name]");
  const path = dialog.querySelector("[data-library-path]");
  const preview = dialog.querySelector("[data-library-preview]");
  const note = dialog.querySelector("[data-library-note]");
  const assignments = dialog.querySelector("[data-library-assignments]");
  let selected = null;

  function renderDetail() {
    detail.hidden = !selected;
    if (!selected) return;
    const {id,label} = selected;
    const kind = kindSelect.value;
    name.textContent = label;
    path.textContent = id;
    note.value = audio.getSoundNote(kind,id);
    preview.disabled = mute.checked;

    const legend = assignments.firstElementChild;
    assignments.replaceChildren(legend);
    const entries = soundFields.flatMap(([legend,group,fields])=>group !== kind ? [] :
      fields.map(([key,label])=>[key,legend===kind.toUpperCase()?label:legend+"・"+label]));
    for (const [key,fieldLabel] of entries) {
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = audio.getSoundSelection(kind,key) === id;
      checkbox.addEventListener("change",()=>{
        audio.stopPreview();
        audio.setSoundSelection(kind,key,checkbox.checked ? id : "");
        settingsSelections[kind].get(key)();
      });
      label.append(checkbox,fieldLabel);
      assignments.append(label);
    }
  }

  function renderList() {
    const query = search.value.trim().toLowerCase();
    const choices = audioCatalog[kindSelect.value].filter(({id,label})=>
      id.toLowerCase().includes(query) || label.toLowerCase().includes(query)
    );
    if (!choices.includes(selected)) selected = choices.find(choice=>choice.id===selected?.id) ?? choices[0] ?? null;
    list.replaceChildren();
    if (!choices.length) list.textContent = "該当する音源がありません。";
    for (const choice of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      button.title = choice.id;
      button.dataset.audioSe = "off";
      button.setAttribute("aria-pressed",String(choice === selected));
      button.addEventListener("click",()=>{
        if (choice !== selected) {
          list.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed","false");
          selected = choice;
          button.setAttribute("aria-pressed","true");
          renderDetail();
        }
        if (!mute.checked) void previewSound(kindSelect.value,choice.id);
      });
      list.append(button);
    }
    renderDetail();
  }

  for (const tab of tabs) {
    tab.addEventListener("click",()=>{
      if (tab.getAttribute("aria-pressed") === "true") return;
      audio.stopPreview();
      for (const item of tabs) item.setAttribute("aria-pressed",String(item === tab));
      for (const panel of panels) panel.hidden = panel.dataset.audioPanel !== tab.dataset.audioTab;
      if (tab.dataset.audioTab === "library") renderDetail();
    });
  }
  kindSelect.addEventListener("change",()=>{
    audio.stopPreview();
    selected = null;
    list.scrollTop = 0;
    renderList();
  });
  search.addEventListener("input",()=>{
    audio.stopPreview();
    list.scrollTop = 0;
    renderList();
  });
  mute.addEventListener("change",()=>{ preview.disabled = mute.checked; });
  note.addEventListener("input",()=>{
    if (selected) audio.setSoundNote(kindSelect.value,selected.id,note.value);
  });
  preview.addEventListener("click",()=>{
    if (selected) void previewSound(kindSelect.value,selected.id);
  });
  renderList();
  return ()=>{if(kindSelect.value==="bgm")renderList();};
}
