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
  const make=new Function("audioFiles","officialSeDefaults","Audio","globalThis","fetch",code+"\nreturn Object.assign(new GameAudioController(),{gachaBgmScene,gachaEncounterBgmScene,getButtonSound});");
  const added="追加/サブフォルダ/テスト曲.MP3";
  const makeController=()=>make(audioFiles,officialSeDefaults,FakeAudio,{window:{localStorage:storage}},
    async()=>({ok:true,json:async()=>({bgm:[...audioFiles.bgm,added]})}));
  const ctrl=makeController();
  const sound=(textContent,selector,audioSe)=>ctrl.getButtonSound({
    dataset:{audioSe},textContent,matches:s=>selector && s.includes(selector),hasAttribute:()=>false,getAttribute:()=>null
  });
  check(sound("ゲーム開始",null,"summonStart")==="summonStart" && sound("試聴",null,"off")===null,"explicit sound");
  check(sound("素材")==="button" && sound("変更確定")==="confirm" && sound("閉じる")==="cancel","operation sounds");
  check(sound("編成",".v39-gacha-base-actions")==="open" && sound("能力",'[role="tab"]')==="change","navigation sounds");
  check(sound("スキル",'[aria-disabled="true"]')==="invalid","unavailable action");
  for (const key of ["summonStart","invalid","button","open","change","cancel","confirm"]) {
    const id=ctrl.sounds.se[key];
    check(id===officialSeDefaults.se[key] && audioFiles.se.includes(id),"registered "+key);
    check(readFileSync(new URL("../assets/audio/se/"+id,import.meta.url)).length>0,"file "+key);
    ctrl.playSe(key);
  }
  const bgm=ctrl.sounds.bgm.battle,se=ctrl.sounds.se.confirm;
  check(!!bgm&&!!se,"default tracks exist");
  await ctrl.startDefaultBgm();ctrl.setBgmScene("field");ctrl.playSe("confirm");await ctrl.previewSound("bgm",bgm);await ctrl.previewSound("se",se);check(ctrl.getSeAudio("confirm")===null&&ctrl.ensureBgm()===null&&created.length===0,"saved mute blocks every media creation");
  const endOverride=ctrl.overrideBgmScene("battle");endOverride();check(created.length===0,"muted scene overrides");
  ctrl.setMuted(false);check(created.length===1&&ctrl.bgmAudio.src.includes(encodeURIComponent(ctrl.sounds.bgm.field)),"unmute starts only current BGM");
  ctrl.playSe("confirm");await ctrl.previewSound("bgm",bgm);const count=created.length;check(count===4,"BGM, SE base/clone and preview created");
  ctrl.setMasterVolume(.5);ctrl.setSeVolume(.6);ctrl.setBgmVolume(.3);
  check(ctrl.bgmAudio.volume===.15&&ctrl.preview.audio.volume===.15&&[...ctrl.activeSe][0].volume===.3,"active audio follows sliders without restarting");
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
  check(restored.masterVolume===.5&&restored.seVolume===.6&&restored.bgmVolume===.3,"slider values persisted");
  await restored.refreshBgmCatalog();
  check(restored.getSoundSelection("bgm","boss")===added,"runtime BGM selection restored");
  const scene=ctrl.gachaBgmScene;
  for(const [region,id] of Object.entries({"":"HOME01",平地:"EXP01",森:"EXP02",荒野:"EXP03",山岳:"EXP03",山:"EXP03",
    雪山:"EXP04",洞窟:"EXP04",火山:"EXP05",海域:"EXP06",海辺:"EXP06",神域:"SHR01"})){
    const path="決定BGM/"+id+".m4a";
    check(audioFiles.bgm.includes(path)&&ctrl.getSoundSelection("bgm",scene(region))===path,"gacha "+region);
  }
  const home=ctrl.overrideBgmScene(scene(""));
  const forest=ctrl.overrideBgmScene(scene("森"));
  const playing=ctrl.bgmAudio;
  playing.currentTime=27;
  const fight=ctrl.overrideBgmScene(scene("森"));
  fight();
  check(ctrl.bgmAudio===playing&&playing.currentTime===27&&!playing.paused&&playing.loop,"explore, fight and results keep position");
  const boss=ctrl.overrideBgmScene("boss");
  check(playing.released&&ctrl.activeBgmScene==="boss","boss takes priority");
  boss();
  const encounterScene=ctrl.gachaEncounterBgmScene;
  for(const threat of [0,1,2]){
    check(encounterScene({threat})===null,"wild encounters keep the regional track");
    const key=encounterScene({faction:"アンデッド",threat});
    const track=threat?"戦闘用/最強の竜人.mp3":"戦闘用/桜の剣士.mp3";
    check(key===(threat?"gachaFactionStrong":"gachaFaction"),"faction threat "+threat);
    check(audioFiles.bgm.includes(track)&&ctrl.getSoundSelection("bgm",key)===track,"independent default "+key);
    const end=ctrl.overrideBgmScene(key);
    const combat=ctrl.bgmAudio;
    check(combat.loop&&!combat.paused&&ctrl.activeBgmScene===key,"faction music loops");
    end();
    check(combat.released&&ctrl.activeBgmScene===scene("森")&&!ctrl.bgmAudio.paused,"return to regional music");
  }
  const shrine={id:"seiryu",stages:["外部","内部","上部"]};
  check(encounterScene({shrineDepth:2},shrine)===null,"shrine approach");
  check(encounterScene({shrineDepth:3},shrine)==="gachaGuardian1","guardian battle");
  check(encounterScene({final:true})==="gachaFinal","final battle");
  ctrl.setSoundSelection("bgm","gachaFaction",added);
  ctrl.setSoundSelection("bgm","gachaFactionStrong",bgm);
  forest();
  check(ctrl.activeBgmScene==="gachaHome","return to base");
  const waste=ctrl.overrideBgmScene(scene("荒野")), shared=ctrl.bgmAudio;
  const mountain=ctrl.overrideBgmScene(scene("山"));
  waste();
  check(ctrl.bgmAudio===shared,"shared track continues");
  ctrl.setSoundSelection("bgm",scene("山"),added);
  const reloaded=makeController();
  await reloaded.refreshBgmCatalog();
  check(reloaded.getSoundSelection("bgm","gachaFaction")===added&&reloaded.getSoundSelection("bgm","gachaFactionStrong")===bgm,"faction selections persist separately");
  check(reloaded.getSoundSelection("bgm","battle")===bgm&&reloaded.getSoundSelection("bgm","boss")===added,"common battle settings unchanged");
  check(shared.released&&reloaded.getSoundSelection("bgm",scene("山岳"))===added,"custom mountain persists");
  check(ctrl.getSoundSelection("bgm",scene("荒野"))!==added,"separate region settings");
  ctrl.setMuted(true);
  mountain();
  home();
  check(!ctrl.bgmAudio&&ctrl.activeBgmScene==="field","muted exit restores underlying scene");
  return "Audio regression checks passed (mock media elements)";
};
console.log(await runTest(readFileSync(new URL("../frontend/src/lib/audio-player.js",import.meta.url),"utf8"),JSON.parse(readFileSync(new URL("../config/v39-audio-catalog.json",import.meta.url),"utf8")),JSON.parse(readFileSync(new URL("../config/v39-se-defaults.json",import.meta.url),"utf8"))));
