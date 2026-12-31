import assert from "node:assert/strict";
import {createServer} from "vite";

// Only exercise the settings bindings. No browser or audio device is needed.
class Dialog extends EventTarget {
  nodes=new Map();
  setAttribute(){}
  set innerHTML(markup){
    this.actions=Array.from(markup.matchAll(/data-settings-action/g),()=>new EventTarget());
  }
  querySelectorAll(selector){
    assert.equal(selector,"[data-settings-action]");
    return this.actions;
  }
  querySelector(selector){
    if(!this.nodes.has(selector))this.nodes.set(selector,Object.assign(new EventTarget(),{nextElementSibling:{}}));
    return this.nodes.get(selector);
  }
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatchEvent(new Event("close"));}
  remove(){}
}
const storage=new Map();
globalThis.window={localStorage:{getItem:key=>storage.get(key),setItem:(key,item)=>storage.set(key,item)}};
globalThis.document={createElement:()=>new Dialog(),body:{append(){}}};
const vite=await createServer({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try{
  const {openV39QuickSettings}=await vite.ssrLoadModule("/src/v39/ui/v39-audio-settings.js");
  const {getGameAudioController}=await vite.ssrLoadModule("/src/lib/audio-player.js");
  const audio=getGameAudioController();
  for(const action of ["openGame","openBattle"]){
    let busy=true,opened=0;
    const {dialog,refresh}=openV39QuickSettings({locked:()=>busy,[action]:()=>opened++});
    const [button]=dialog.actions;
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
    assert.equal(dialog.open,false);
  }
  const {dialog}=openV39QuickSettings();
  assert.equal(dialog.actions.length,0);
  assert.equal(dialog.querySelector("#v39-quick-volume-masterVolume").value,35);
  dialog.close();
  console.log("PASS volume, mute, live battle locks and reopen");
}finally{await vite.close();}
