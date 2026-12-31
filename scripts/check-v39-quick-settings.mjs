import assert from "node:assert/strict";
import {createServer} from "vite";

// Only exercise the settings bindings. No browser or audio device is needed.
class Control extends EventTarget {
  nodes=new Map();
  dataset={};
  value="";
  setAttribute(key,value){this[key]=value;}
  removeAttribute(key){delete this[key];}
  hasChildNodes(){return !!this.innerHTML;}
  replaceChildren(){}
  append(){}
  add(){}
  remove(){}
  querySelector(selector){
    if(!this.nodes.has(selector)){
      const node=new Control();
      node.nextElementSibling=new Control();
      if(selector==="[data-library-kind]")node.value="se";
      this.nodes.set(selector,node);
    }
    return this.nodes.get(selector);
  }
}
class Dialog extends Control {
  insertAdjacentHTML(position,markup){
    assert.equal(position,"afterbegin");
    this.tabs=Array.from(markup.matchAll(/data-settings-tab="(\w+)"[^>]*>([^<]+)/g),([,key,label])=>{
      const tab=new Control();
      tab.dataset.settingsTab=key;
      tab.textContent=label;
      return tab;
    });
    this.querySelector(".v39-settings-tabs").querySelectorAll=()=>this.tabs;
    this.querySelector("#v39-audio-settings").hidden=true;
  }
  contains(){return true;}
  querySelectorAll(selector){
    assert.match(selector,/^\[data-audio-(tab|panel)\]$/);
    return [];
  }
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatchEvent(new Event("close"));}
  remove(){}
}
const storage=new Map();
globalThis.window={localStorage:{getItem:key=>storage.get(key),setItem:(key,item)=>storage.set(key,item)}};
globalThis.Option=class {};
globalThis.document={createElement:tag=>tag==="dialog"?new Dialog():new Control(),body:{append(){}}};
const vite=await createServer({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try{
  const {openV39QuickSettings}=await vite.ssrLoadModule("/src/v39/ui/v39-audio-settings.js");
  const {getGameAudioController}=await vite.ssrLoadModule("/src/lib/audio-player.js");
  const audio=getGameAudioController();
  for(const contextLabel of ["ゲーム","戦場"]){
    let busy=true,opened=0;
    const contextDialog=new Dialog();
    const context=contextDialog.querySelector("[data-settings-context]");
    context.hidden=true;
    const {dialog,refresh}=openV39QuickSettings({locked:()=>busy,contextDialog,contextLabel,openGame:()=>opened++});
    const [volume,sources,button]=dialog.tabs;
    assert.deepEqual(dialog.tabs.map(tab=>tab.textContent),["音量","音源",contextLabel]);
    const sourcePanel=dialog.querySelector("#v39-audio-settings");
    assert.equal(sourcePanel.hasChildNodes(),false);
    assert.equal(button.disabled,true);
    for(const [key,value] of [["masterVolume",35],["bgmVolume",20],["seVolume",70]]){
      const slider=dialog.querySelector("#v39-quick-volume-"+key);
      slider.value=value;
      slider.dispatchEvent(new Event("input"));
      assert.equal(slider.nextElementSibling.textContent,value+"%");
      assert.equal(audio.getVolumeSettings()[key],value/100);
    }
    const mute=dialog.querySelector("[data-audio-mute]");
    mute.checked=!mute.checked;
    mute.dispatchEvent(new Event("change"));
    assert.equal(audio.getVolumeSettings().muted,mute.checked);
    busy=false;
    refresh();
    assert.equal(button.disabled,false);
    busy=true;
    button.dispatchEvent(new Event("click"));
    assert.equal(opened,0);
    assert.equal(dialog.open,true);
    busy=false;
    refresh();
    button.dispatchEvent(new Event("click"));
    assert.equal(opened,1);
    assert.equal(dialog.open,true);
    assert.equal(context.hidden,false);
    assert.equal(dialog.querySelector("[data-settings-volume]").hidden,true);
    sources.dispatchEvent(new Event("click"));
    assert.equal(context.hidden,true);
    assert.equal(sourcePanel.hidden,false);
    assert.match(sourcePanel.innerHTML,/音源一覧/);
    assert.doesNotMatch(sourcePanel.innerHTML,/全体音量/);
    volume.dispatchEvent(new Event("click"));
    assert.equal(sourcePanel.hidden,true);
    assert.equal(dialog.querySelector("[data-settings-volume]").hidden,false);
    assert.equal(volume["aria-pressed"],"true");
    dialog.close();
  }
  let gameOpened=false;
  const game=openV39QuickSettings({openGame:()=>gameOpened=true});
  game.dialog.tabs[2].dispatchEvent(new Event("click"));
  assert.equal(gameOpened,true);
  assert.equal(game.dialog.open,false);
  const {dialog}=openV39QuickSettings();
  assert.equal(dialog.tabs.length,2);
  assert.equal(dialog.querySelector("#v39-quick-volume-masterVolume").value,35);
  dialog.close();
  console.log("PASS settings tabs, lazy audio, volume, mute, live battle locks and reopen");
}finally{await vite.close();}
