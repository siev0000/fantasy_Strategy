import {readFileSync} from "node:fs";
const runTest = async function(source,audioFiles,officialSeDefaults){
  const created=[];
  let saved=JSON.stringify({muted:true});
  const storage={getItem:()=>saved,setItem:(_key,value)=>{saved=value;}};
  class FakeAudio {
    constructor(src){this.src=src;this.paused=true;this.released=false;this.events=new Map();created.push(this);}
    play(){this.paused=false;return Promise.resolve();}
    pause(){this.paused=true;}
    removeAttribute(key){if(key==="src")this.src="";}
    load(){this.released=this.src==="";}
    cloneNode(){return new FakeAudio(this.src);}
    addEventListener(k,fn){this.events.set(k,fn);}
    removeEventListener(k){this.events.delete(k);}
  }
  const check=(ok,label)=>{if(!ok)throw Error(label);};
  const code=source.replace(/^import .*;\r?$/gm,"").replace(/import\.meta\.env\?\.BASE_URL/g,'"/"').replace(/export\s*\{[\s\S]*?\};\s*$/,"");
  const make=new Function("audioFiles","officialSeDefaults","Audio","globalThis","fetch",code+"\nreturn new GameAudioController();");
  const added="追加/サブフォルダ/テスト曲.MP3";
  const makeController=()=>make(audioFiles,officialSeDefaults,FakeAudio,{window:{localStorage:storage}},
    async()=>({ok:true,json:async()=>({bgm:[...audioFiles.bgm,added]})}));
  const ctrl=makeController();
  const bgm=ctrl.sounds.bgm.battle,se=ctrl.sounds.se.confirm;
  check(!!bgm&&!!se,"default tracks exist");
  await ctrl.startDefaultBgm();ctrl.setBgmScene("field");ctrl.playSe("confirm");await ctrl.previewSound("bgm",bgm);await ctrl.previewSound("se",se);check(ctrl.getSeAudio("confirm")===null&&ctrl.ensureBgm()===null&&created.length===0,"saved mute blocks every media creation");
  const endOverride=ctrl.overrideBgmScene("battle");endOverride();check(created.length===0,"muted scene overrides");
  ctrl.setMuted(false);check(created.length===1&&ctrl.bgmAudio.src.includes(encodeURIComponent(ctrl.sounds.bgm.field)),"unmute starts only current BGM");
  ctrl.playSe("confirm");await ctrl.previewSound("bgm",bgm);const count=created.length;check(count===4,"BGM, SE base/clone and preview created");
  ctrl.setMuted(true);check(created.every(a=>a.released&&a.paused)&&!ctrl.preview&&!ctrl.bgmAudio&&ctrl.seCache.size===0&&ctrl.activeSe.size===0,"mute releases all active and preloaded media");
  ctrl.setBgmScene("battle");ctrl.playSe("confirm");await ctrl.startDefaultBgm();check(created.length===count,"no new media while muted");
  ctrl.setMuted(false);check(created.length===count+1&&ctrl.bgmAudio.src.includes(encodeURIComponent(bgm.split("/").at(-1))),"unmute uses updated scene");
  ctrl.setBgmScene("field");check(created.at(-2).released,"scene change releases previous media");
  await ctrl.previewSound("bgm",bgm);const preview=ctrl.preview.audio;ctrl.stopPreview();check(preview.released&&!ctrl.bgmAudio.paused,"preview stop releases source and resumes BGM");
  check(JSON.parse(saved).muted===false,"mute persisted");
  await ctrl.refreshBgmCatalog();
  ctrl.setSoundSelection("bgm","boss",added);
  check(ctrl.getSoundSelection("bgm","boss")===added,"new BGM available without rebuild");
  const restored=makeController();
  await restored.refreshBgmCatalog();
  check(restored.getSoundSelection("bgm","boss")===added,"runtime BGM selection restored");
  return "Audio regression checks passed (mock media elements)";
};
console.log(await runTest(readFileSync(new URL("../frontend/src/lib/audio-player.js",import.meta.url),"utf8"),JSON.parse(readFileSync(new URL("../config/v39-audio-catalog.json",import.meta.url),"utf8")),JSON.parse(readFileSync(new URL("../config/v39-se-defaults.json",import.meta.url),"utf8"))));
