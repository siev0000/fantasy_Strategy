// Keep the title independent of the game data and audio library until settings are opened.
const actions=new WeakMap();
let active;

export function renderV39SettingsButton(attributes=""){
  return `<button type="button" class="v39-icon-button v39-icon-compact" data-v39-quick-settings
    aria-label="設定" title="設定" aria-haspopup="dialog" data-audio-se="open" ${attributes}><span aria-hidden="true">⚙</span></button>`;
}

export function bindV39Settings(button,options){
  actions.set(button,options);
}

export function refreshV39Settings(button){
  if(active&&active.button===button)active.refresh();
}

if(typeof document!=="undefined"){
  document.addEventListener("click",async event=>{
    const button=event.target.closest?.("[data-v39-quick-settings]");
    if(!button)return;
    if(button.matches("details[open] > summary"))return;
    event.preventDefault();
    event.stopPropagation();
    const {openV39QuickSettings}=await import("./v39-audio-settings.js");
    if(!button.isConnected||button.disabled||active)return;
    const panel=openV39QuickSettings(actions.get(button));
    active={button,...panel};
    panel.dialog.addEventListener("close",()=>{active=null;},{once:true});
  },true);
}
