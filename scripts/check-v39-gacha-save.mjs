import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createServer} from 'vite';
import {resolveEffectPowerAxes,resolveEffectSheetLayout} from '../配布用/アニメーション再生機能/phaser-effect-player.mjs';
globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage={data:new Map(),getItem(key){return this.data.get(key)??null},setItem(key,v){this.data.set(key,v)}};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
window.localStorage=globalThis.localStorage;
const originalRandom=Math.random;
let randomSeed=20261205;
Math.random=()=>{randomSeed=(Math.imul(1664525,randomSeed)+1013904223)>>>0;return randomSeed/4294967296;};
try {
 // A deployment can remove old hashed files while the player is in the arena.
 // The battle entry must already be available when the summon screen opens.
 const screen=await vite.transformRequest('/src/v39/ui/v39-gacha-screen.js',{ssr:true});
 const battleEntry='/src/v39/ui/v39-gacha-battle-preview.js';
 assert(screen.deps.includes(battleEntry),'Load battle entry with the summon screen');
 assert(!screen.dynamicDeps.includes(battleEntry),'Do not fetch battle entry on difficulty selection');
 const [matchModule,rules,save,unit,exploration]=await Promise.all(['/src/v39/combat/v39-gacha-match.js','/src/lib/v39-gacha-rules.js','/src/lib/v39-gacha-save.js','/src/lib/v39-unit-creation-rules.js','/src/lib/v39-gacha-exploration.js'].map(path=>vite.ssrLoadModule(path)));
 {
   const summon=await vite.ssrLoadModule('/src/lib/v39-summon-rules.js');
   const {getGameDataRows}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
   const {getV39FusionRecipes}=await vite.ssrLoadModule('/src/lib/v39-monster-fusion.js');
   const checkSkill=(unit,name)=>{
     assert.equal(unit.acquiredSkillNames.filter(skill=>skill===name).length,1);
     assert.equal(unit.techniques.filter(row=>row.name===name&&row.source).length,1);
   };
   const catalog=getGameDataRows('召喚モンスターリスト').find(row=>row.名称==='ヘルハウンド');
   const entry={catalog,spec:{target:catalog.名称,level:Number(catalog.総Lv)}};
   const preview=summon.buildV39SummonPreview(entry);
   checkSkill(preview,'獄炎牙');
   checkSkill(summon.createV39SummonedUnit(entry,preview),'獄炎牙');
   const box=exploration.V39_GACHA_EXPLORATION.drawBoxes.find(box=>box.id==='celestials-demons');
   const pool=rules.getV39GachaPoolEntries(box).filter(row=>row.rarity===2);
   const roll=(pool.findIndex(row=>row.name==='バイコーン')+.5)/pool.length;
   const [drawn]=rules.drawV39GachaUnits({...box,forcedRarity:2,count:1,random:()=>roll});
   assert.equal(drawn.name,'バイコーン');
   checkSkill(drawn,'呪角');
   assert(getV39FusionRecipes({}).find(row=>row.合成結果===drawn.name).acquiredSkills.includes('呪角'));
   const old=structuredClone(drawn);
   for(const data of [old,old.derivedCharacter]){
     data.acquiredSkillNames=data.acquiredSkillNames.filter(name=>name!=='呪角');
     data.techniques=data.techniques.filter(row=>row.name!=='呪角');
   }
   old.techniques.push({name:'検証用追加技'});
   old.currentHp=--old.hp;
   const progress={units:[old],selectedId:old.id,mixedFusionSpecies:[]};
   const [restored]=save.parseV39GachaSave(save.serializeV39GachaSave(progress)).units;
   checkSkill(restored,'呪角');
   checkSkill(restored.derivedCharacter,'呪角');
   assert.equal(restored.hp,old.hp);
   assert(restored.techniques.some(row=>row.name==='検証用追加技'));
 }
 const {createV39GachaMatch}=matchModule;
 {
   const build=(id,race)=>unit.buildV39UnitEntity({id,race,className:race,raceOnly:true,level:10,isNamed:false});
   const match=createV39GachaMatch([build('a','ライオン')],'a',build('b','ウルフ'),()=>{});
   for(const side of [0,1]){
     const actor=match.active(side);
     actor.hp=actor.currentHp=50;
     actor.status.再生=side*30;
   }
   match.nextTurn();
   assert.equal(match.active(0).hp,50);
   assert.equal(match.active(1).hp,51);
 }
 {
   const {addV39PeriodicStatus}=await vite.ssrLoadModule('/src/lib/v39-periodic-status.js');
   const {formatV39SkillTriggerLog}=await vite.ssrLoadModule('/src/lib/v39-skill-triggers.js');
   const {renderV39UnitConditions}=await vite.ssrLoadModule('/src/v39/unit/v39-unit-detail.js');
   const poisonValue=33.0732;
   const poisoned=addV39PeriodicStatus({},'毒',poisonValue,2,1);
   assert.match(renderV39UnitConditions(poisoned),/次回 約11ダメージ \/ 残り2T/);
   assert.equal(poisoned.periodicDamage[0].value,poisonValue);
   assert.equal(formatV39SkillTriggerLog({kind:'periodic-damage',status:'毒',damage:33,entries:[{kind:'毒',damage:poisonValue}]}),'毒：33ダメージ');
   assert.equal(formatV39SkillTriggerLog({kind:'periodic-state',status:'毒',amount:poisonValue}),'毒：+33');
   assert.equal(formatV39SkillTriggerLog({kind:'periodic-damage',status:'出血・毒',damage:5,
     entries:[{kind:'出血',damage:2.4},{kind:'毒',damage:2.4}]}),'出血・毒：5ダメージ（内訳の目安 出血2＋毒2）');
 }
 {
   const {getGameDataRows}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
   const {resolveV39AttackPreview,playV39MapEffect}=await vite.ssrLoadModule('/src/v39/combat/v39-effect-player.js');
   // The first frame reports the real duration after the texture is loaded.
   {
     const scene={},delays=[];
     const player={play(request){
       assert.equal(request.shortEffectSpeedPercent,200);
       const schedule=globalThis.setTimeout;
       try{
         globalThis.setTimeout=(_,ms)=>{delays.push(ms);return 0;};
         request.onFrame({shortClipMs:140});
       }finally{globalThis.setTimeout=schedule;}
       return false;
     }};
     await playV39MapEffect({skillRow:{名前:'斬撃',行動:'A',攻撃手段:'剣'},attacker:{id:'test'},
       tileX:2,tileY:0,previewPlaybackSpeedPercent:200,power:1},{getScene:()=>scene,player});
     assert.deepEqual(delays,[105],'short clip damage uses 75% of 140 ms');
   }
   const {resolveV39EffectBeam,resolveV39BreathOrigin}=await vite.ssrLoadModule('/src/lib/v39-effect-transform.js');
   const origin={x:20,y:24}, breathTarget={x:180,y:24};
   assert.deepEqual(resolveV39BreathOrigin(origin,breathTarget,40),{x:40,y:24});
   assert.deepEqual(resolveV39BreathOrigin(origin,breathTarget,40,{x:60,y:24}),{x:80,y:24});
   assert.deepEqual(resolveV39BreathOrigin(breathTarget,origin,40,{x:140,y:24}),{x:120,y:24});
   assert.deepEqual(resolveV39BreathOrigin(origin,{x:60,y:24},40),{x:40,y:24});
   const breathChecks=[
     ['火炎の直進する吐息','炎／大きい直線','beam-x'],
     ['火炎の拡散する吐息','炎／大きい拡散','beam-x'],
     ['暗黒の直進する吐息','闇・暗黒弾・暗黒霧／大きい直線','beam-x'],
     ['暗黒の拡散する吐息','闇・暗黒弾・暗黒霧／大きい拡散','beam-x'],
     ['雷の吐息','雷・電撃球・連続放電／吐息','beam-x'],
     ['闇の吐息','闇・暗黒弾・暗黒霧／吐息','beam-x'],
     ['石礫の吐息','地・石礫／吐息','beam-x'],
     ['地の吐息','地・岩石／吐息','beam-x'],
     ['太陽の吐息','炎／吐息','beam-x']
   ];
   for(const [system,stem,family] of [['闇','闇','闇・暗黒弾・暗黒霧'],['地','砂','地・砂'],['毒','毒霧','毒・毒霧']]){
     for(const [suffix,form,frames] of [['の吐息','吐息',18],['の拡散する吐息','大きい拡散',25]]){
       const row={名前:stem+suffix,系統:system,行動:'A',攻撃手段:'吐息',範囲:'放射'};
       const result=resolveV39AttackPreview(row);
       assert(result.effect.effectName.startsWith(family+'／'+form+'（'),row.名前);
       assert.equal(result.descriptor.placementMode,'beam-x',row.名前);
       const source=result.descriptor.sequenceSources[0];
       const {width,height,columns,fps,file}=source.sheet;
       assert.deepEqual([width,height,columns,fps],[128,128,frames,12],row.名前);
       assert(decodeURIComponent(source.src).endsWith(file),row.名前);
     }
   }
   for(const [name,prefix,placement] of breathChecks){
     const row=getGameDataRows('スキル一覧').find(skill=>skill.名前===name);
     const result=resolveV39AttackPreview(row);
     assert(result?.effect.effectName.startsWith(prefix),name);
     assert.equal(result.descriptor.placementMode,placement,name);
     assert(decodeURIComponent(result.descriptor.sequenceSources[0].src).includes(prefix),name);
     if(placement==='beam-x'){
       const source=result.descriptor.sequenceSources[0];
       assert.equal(source.sourceScaleMultiplier,1,name);
       const frames=prefix.includes("／大きい")?25:18;
       const layout=resolveEffectSheetLayout(128*frames,128);
       assert.equal(layout.frameWidth,128,name);
       assert.equal(layout.frameCount,frames,name);
       assert.equal(result.descriptor.powerScaleAxis,'x',name);
       for(const distance of [40,200]){
         const beam=resolveV39EffectBeam(result.descriptor,{x:0,y:0},{x:distance,y:0});
         assert.equal(beam.stretchLengthPx,distance,name);
         assert.equal(beam.stretchAxis,'x',name);
         assert.deepEqual(resolveEffectPowerAxes({...result.descriptor,...beam,powerScale:2}),{x:1,y:1},name);
       }
     }
   }

   const {resolveV39CombatEffect}=await vite.ssrLoadModule('/src/lib/v39-combat-effect-rules.js');
   const {getV39EffectCategories,updateV39EffectCategory,resetV39EffectCategory}=await vite.ssrLoadModule('/src/lib/v39-effect-category-settings.js');
   const {tileCenter}=await vite.ssrLoadModule('/src/v39/combat/v39-combat-tile-center.js');
   const {resolveAttackRange}=await vite.ssrLoadModule('/src/lib/v39-combat-engine.js');
   const groundBreath=getGameDataRows('スキル一覧').find(row=>row.名前==='地の吐息');
   assert.equal(groundBreath.射程,20);
   const tiger=unit.buildV39UnitEntity({id:'breath-tiger',race:'タイガー',className:'タイガー',level:10,raceOnly:true,isNamed:false});
   tiger.techniques.push({name:groundBreath.名前,source:groundBreath});
   const bee=unit.buildV39UnitEntity({id:'breath-bee',race:'ビー',className:'ビー',level:10,raceOnly:true,isNamed:false});
   // 横幅のある攻撃者の前端から測る。照準は奥に置き、途中の敵で止まる場合も確認する。
   for(const blocked of [false,true]){
     const breathRequests=[];
     const breathMatch=createV39GachaMatch([tiger],tiger.id,bee,()=>{},{playEffect:request=>breathRequests.push(request)});
     const attacker=breathMatch.active(0);
     const front=Math.max(...breathMatch.footprint(attacker).map(tile=>tile.x));
     const aimColumn=front+4;
     const impact=blocked?front+1:aimColumn;
     breathMatch.active(1).x=impact;
     assert.equal(resolveAttackRange(groundBreath,attacker,{},breathMatch.state),2);
     assert.equal(resolveAttackRange(groundBreath,attacker,{isUnderground:true},breathMatch.state),4);
     const summonRange=breathMatch.range(0,groundBreath);
     assert(summonRange.has(`${aimColumn},0`));
     assert(!summonRange.has(`${aimColumn+1},0`));
     assert(breathMatch.attack(0,groundBreath,aimColumn));
     const breathRequest=breathRequests.find(request=>request.skillRow?.名前===groundBreath.名前);
     assert.equal(breathRequest.tileX,impact);
     assert.deepEqual(breathRequest.aimedTile,{x:aimColumn,y:0,z:0});
     assert.deepEqual(breathRequest.effectRangeEnd,{x:impact,y:0,z:0});
     assert.deepEqual(breathRequest.effectAreaTiles.map(tile=>tile.x),blocked?[front+1]:[front+1,front+2,front+3,front+4]);
   }
   updateV39EffectCategory('breath',{placementMode:'target'});
   try {
     for(const [from,to] of [[2,4],[2,6],[6,2]]){
       const scene={};
       let playback;
       await playV39MapEffect({
         skillRow:groundBreath,attackerTile:{x:from,y:0},aimedTile:{x:to,y:0},
         tileX:(from+to)/2,tileY:0,power:1
       },{getScene:()=>scene,player:{play(request){playback=request;return false;}}});
       const tileWidth=tileCenter(1,0).x-tileCenter(0,0).x;
       const front=tileCenter(from,0).x+Math.sign(to-from)*tileWidth/2;
       const end=tileCenter(to,0).x;
       assert.equal(playback.x,(front+end)/2);
       assert.equal(playback.stretchLengthPx,Math.abs(end-front));
       assert.equal(playback.angleDeg,to>from?0:180);
       assert.equal(playback.sequenceSources.length,1);
       assert.equal(playback.instances,undefined);
     }
   } finally {
     resetV39EffectCategory('breath');
   }
   const spit=getGameDataRows('スキル一覧').find(row=>row.名前==='炎の唾');
   const spell={名前:'検証・飛翔魔法',行動:'A',攻撃手段:'魔法',判定:'魔力',対象:'敵',炎:20,射程:20};
   const flightScene={add:{},textures:{}};
   const playToAim=async (skillRow,areaOptions={})=>{
     const calls=[];
     await playV39MapEffect({skillRow,attackerTile:{x:2,y:0},aimedTile:{x:6,y:0},
       tileX:4,tileY:0,power:1,...areaOptions},{getScene:()=>flightScene,player:{play(request){calls.push(request);return false;}}});
     return calls;
   };
   for(const row of [spit,spell]){
     const [request]=await playToAim(row);
     assert.equal(request.x,tileCenter(6,0).x);
     assert.equal(request.flight.from.x,(tileCenter(2,0).x+tileCenter(3,0).x)/2);
     assert.equal(request.stretchLengthPx,undefined);
   }
   const effectAreaTiles=[3,4,5,6].map(x=>({x,y:0}));
   const [carrier,impact]=await playToAim({...spell,範囲:'放射'},{effectAreaTiles,areaTiles:[{x:4,y:0}]});
   const [,wholeImpact]=await playToAim({...spell,範囲:'放射'},{effectAreaTiles,areaTiles:effectAreaTiles});
   assert(carrier.flight);
   assert(impact.fitDiameterPx>0);
   assert.equal(impact.fitDiameterPx,wholeImpact.fitDiameterPx);
   const [fullBreath]=await playToAim(groundBreath,{aimedTile:{x:4,y:0},effectRangeEnd:{x:6,y:0},effectAreaTiles});
   assert.equal(fullBreath.x+fullBreath.stretchLengthPx/2,tileCenter(6,0).x);
   const {getV39MagicEffectSpells}=await vite.ssrLoadModule('/src/lib/v39-magic-effect-settings.js');
   const breathSpell=getV39MagicEffectSpells().find(spell=>spell.name==='雷の吐息');
   assert(breathSpell,'吐息が魔法一覧に表示される');
   const editedCategories=getV39EffectCategories().map(category=>category.id==='breath'
     ? {...category,placementMode:'beam-y',powerScaleAxis:'y',scaleMultiplierPercent:80}
     : category);
   const editedBreath=resolveV39CombatEffect(breathSpell.row,{},editedCategories);
   assert.equal(editedBreath.settings.placementMode,'beam-y');
   assert.equal(editedBreath.settings.powerScaleAxis,'y');
   assert.equal(editedBreath.settings.scaleMultiplierPercent,80);
   const namedSheet=resolveV39AttackPreview({名前:'超音波',行動:'A',攻撃手段:'吐息',系統:'炎'});
   assert.equal(namedSheet.effect.effectName,'超音波 [magic-cs-372]');
   assert(namedSheet.effect.dedicated);
   assert(decodeURIComponent(namedSheet.descriptor.sequenceSources[0].src).endsWith('/超音波.webp'));
   const sameMethod=resolveV39AttackPreview({名前:'カウンター（1回）',行動:'A',攻撃手段:'カウンター（1回）'});
   const noMethod=resolveV39AttackPreview({名前:'カウンター（1回）',行動:'A'});
   assert.equal(sameMethod.effect.effectName,'カウンター（1回）');
   assert.equal(noMethod.effect.effectName,sameMethod.effect.effectName);

   // 星の唾は系統専用のシートがなく、プレビューと同じ属性設定から炎を選ぶ。
   const {getV39EffectAttributes}=await vite.ssrLoadModule('/src/lib/v39-effect-attribute-settings.js');
   const spitSheets={
     炎:'炎',氷:'氷・氷片・冷気',雷:'雷・電撃球・連続放電',毒:'毒・毒液',
     水:'水・水弾・水流',風:'風・圧縮風・風噴流',地:'地・岩石',
     重力:'重力・重力球・収縮波',星:'炎',
     光:'光・光弾・光線',闇:'闇・暗黒弾・暗黒霧',音:'音・音波・振動',太陽:'炎',月:'氷・氷片・冷気'
   };
   const spits=getGameDataRows('スキル一覧').filter(row=>row.名前.endsWith('の唾'));
   for(const system of Object.keys(spitSheets))assert(spits.some(row=>row.系統===system),system);
   const defaultBreath=getV39EffectCategories().find(category=>category.id==='breath').baseEffect;
   const unmatched=resolveV39AttackPreview({名前:'検証の唾',系統:'未登録',行動:'A',攻撃手段:'吐息',アニメ:'未登録画像'});
   assert.equal(unmatched.effect.effectName,defaultBreath);
   assert(unmatched.descriptor.sequenceSources.length);
   for(const row of spits){
     const expected=spitSheets[row.系統]?spitSheets[row.系統]+'／唾（玉）':defaultBreath;
     const preview=resolveV39AttackPreview(row);
     assert(preview?.effect.effectName.startsWith(expected),row.名前);
     assert.equal(preview.descriptor.placementMode,'target',row.名前);
     assert(decodeURIComponent(preview.descriptor.sequenceSources[0].src).includes(expected),row.名前);
     if(!spitSheets[row.系統])continue;
     const withCustomBreath=resolveV39CombatEffect(row,{},[
       {id:'breath',name:'吐息',baseEffect:'青熱戦',customized:true,artworkCustomized:true}
     ],getV39EffectAttributes());
     assert.equal(withCustomBreath.effectName,preview.effect.effectName,row.名前);
   }

   const breathRows=getGameDataRows('スキル一覧').filter(row=>/の(?:直進|拡散)する吐息$/.test(row.名前));
   for(const system of ['闇','炎','音','光','水','地','毒','氷','風','雷']){
     for(const form of ['直進','拡散'])assert(breathRows.some(row=>row.系統===system&&row.名前.includes(form)),system+form);
   }
   for(const row of breathRows){
     const form=row.名前.includes("直進")?"大きい直線":"大きい拡散";
     assert(decodeURIComponent(resolveV39AttackPreview(row).descriptor.sequenceSources[0].src).includes('／'+form),row.名前);
   }

   const build=(id,race)=>unit.buildV39UnitEntity({id,race,className:race,level:10,raceOnly:true,isNamed:false});
   const fighter=build('unarmed-lock','マンティス'),target=build('unarmed-target','ウルフ');
   const strike={名前:'検証・素手',行動:'A',攻撃手段:'素手',対象:'敵',AP消費:5,射程:60,打撃:1};
   fighter.techniques.push({name:strike.名前,source:strike});
   const match=createV39GachaMatch([fighter],fighter.id,target,()=>{});
   const claw=match.actions(0).find(row=>row.名前==='爪');
   const clawSkill=match.actions(0).find(row=>row.攻撃手段==='爪'&&row.名前!=='爪');
   assert(claw&&clawSkill);
   assert(match.canAim(0,claw)&&match.canAim(0,clawSkill));
   assert(match.attack(0,strike,match.active(1).x));
   assert(!match.canAim(0,claw)&&!match.canAim(0,clawSkill));
   assert(!match.attack(0,claw,match.active(1).x));
   match.state.timeline.turnNumber++;
   assert(match.canAim(0,claw)&&match.canAim(0,clawSkill));

   for(const action of [claw,clawSkill]){
     const reverse=createV39GachaMatch([fighter],fighter.id,target,()=>{});
     reverse.active(1).x=reverse.active(0).x+1;
     assert(reverse.canAim(0,strike));
     assert(reverse.attack(0,action,reverse.active(1).x),action.名前);
     Object.assign(reverse.active(0),{ap:100,currentAp:100,actionPoint:100});
     assert(!reverse.canAim(0,strike),action.名前);
     assert(!reverse.attack(0,strike,reverse.active(1).x),action.名前);
     reverse.state.timeline.turnNumber++;
     assert(reverse.canAim(0,strike),action.名前);
   }
 }
 {
   const {audioCatalog,getGameAudioController}=await vite.ssrLoadModule('/src/lib/audio-player.js');
   const tracks=audioCatalog.bgm.filter(track=>track.id.startsWith('戦闘用/'));
   assert(tracks.some(track=>track.id.endsWith('.m4a')));
   for(const track of tracks){
     assert(statSync(new URL('../assets/audio/bgm/'+track.id,import.meta.url)).isFile());
     assert(track.src.includes(encodeURIComponent('戦闘用')+'/'));
   }
   const audio=getGameAudioController();
   for(const scene of ['battle','boss','shrine'])assert(tracks.some(track=>track.id===audio.getSoundSelection('bgm',scene)));
   audio.setBgmScene('field');
   const leaveBattle=audio.overrideBgmScene('battle');
   const leaveShrine=audio.overrideBgmScene('shrine');
   leaveBattle();
   assert.equal(audio.activeBgmScene,'shrine');
   audio.setBgmScene('title');
   assert.equal(audio.activeBgmScene,'shrine');
   leaveShrine();
   assert.equal(audio.activeBgmScene,'title');
   assert.deepEqual(audio.getVolumeSettings(),{masterVolume:.25,bgmVolume:.10,seVolume:.50,muted:false});

   const previousStorage=window.localStorage;
   const stored=new Map();
   window.localStorage={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value)};
   try{
     audio.setMasterVolume(.35);
     audio.setBgmVolume(0);
     audio.setSeVolume(.65);
     audio.setMuted(true);
     audio.setSoundSelection('bgm','battle',tracks[0].id);
     const {getGameAudioController:getReloadedAudio}=await vite.ssrLoadModule('/src/lib/audio-player.js?audio-settings-reload');
     const reloaded=getReloadedAudio();
     assert.deepEqual(reloaded.getVolumeSettings(),{masterVolume:.35,bgmVolume:0,seVolume:.65,muted:true});
     assert.equal(reloaded.getSoundSelection('bgm','battle'),tracks[0].id);
   }finally{
     window.localStorage=previousStorage;
     audio.setMasterVolume(.25);audio.setBgmVolume(.10);audio.setSeVolume(.50);audio.setMuted(false);
     audio.setSoundSelection('bgm','battle','戦闘用/桜の剣士.mp3');
   }
 }
 {
  const {resolveV39TargetFullExpReward,resolveV39UnitTotalExpForLevel,resolveV39UnitRaceCategory,grantV39UnitExperience}
    =await vite.ssrLoadModule('/src/lib/v39-unit-experience.js');
  const wolf=id=>unit.buildV39UnitEntity({id,name:id,race:'ウルフ',className:'ウルフ',level:10,raceOnly:true});
  const front=wolf('xp-front'),reserve=wolf('xp-reserve'),fallen={...wolf('xp-fallen'),hp:0,state:'死亡'};
  const foe={...wolf('xp-foe'),hp:100,currentHp:100,maxHp:100};
  for(const [name,power] of [['xp-chip',1],['xp-kill',10000]]){
    front.techniques.push({name,source:{名前:name,行動:'A',対象:'敵',切断:power,射程:60,AP消費:1}});
  }
  const start=savedMatch=>createV39GachaMatch([front,reserve,fallen],front.id,foe,()=>{},{exploration:true,savedMatch});
  const match=start();
  const base=resolveV39TargetFullExpReward(foe).exp;
  const total=u=>u.totalExp??resolveV39UnitTotalExpForLevel(u.level,resolveV39UnitRaceCategory(u));
  const attack=name=>{
    const row=match.actions(0).find(action=>action.名前===name);
    assert(match.attack(0,row,match.active(1).x));
  };
  const random=Math.random;
  Math.random=()=>0;
  try{
    attack('xp-chip');
    assert(match.active(1).hp>0);
    assert.equal(total(match.active(0)),total(front));
    attack('xp-kill');
    assert.equal(match.active(1).hp,0);
  }finally{Math.random=random;}
  const [active,bench,dead]=match.faction(0).units;
  assert.equal(total(active),total(grantV39UnitExperience(front,base*2).unit));
  assert.equal(total(bench),total(grantV39UnitExperience(reserve,base).unit));
  assert.equal(total(dead),total(fallen));
  const checkpoint=JSON.parse(JSON.stringify(match.snapshot()));
  const resume=start(checkpoint);
  assert.deepEqual(resume.snapshot().rewardedDefeats,[foe.id]);
  Object.assign(resume.active(1),{hp:100,currentHp:100,state:''});
  Math.random=()=>0;
  try{
    resume.nextTurn();
    Object.assign(resume.active(0),{ap:100,currentAp:100,actionPoint:100,techniques:front.techniques});
    const skill=resume.actions(0).find(action=>action.名前==='xp-kill');
    assert(skill);
    assert(resume.attack(0,skill,resume.active(1).x));
    assert.equal(resume.active(1).hp,0);
  }finally{Math.random=random;}
  assert.deepEqual(resume.faction(0).units.map(total),[active,bench,dead].map(total));
 }
 {
  const [engine,equipment,registry,skills]=await Promise.all(['/src/lib/v39-combat-engine.js',
    '/src/lib/v39-equipment-rules.js','/src/lib/game-data-registry.js','/src/v39/unit/v39-unit-skills.js'].map(path=>vite.ssrLoadModule(path)));
  const row=registry.getGameDataRows('スキル一覧').find(skill=>skill.名前==='塵風');
  assert.equal(row.攻撃タイプ,'加算');
  const sword=equipment.createV39EquipmentEntry('長剣',undefined,'武器2');
  const spear=equipment.createV39EquipmentEntry('槍',undefined,'武器1');
  assert(sword&&spear);
  const attacker={id:'sword-test',name:'剣技検証',level:30,hp:100,maxHp:100,equipment:[spear,sword],
    status:{攻撃:284,命中:100},techniques:[{name:row.名前,source:row}]};
  const power=unit=>engine.resolveAttackPower(row,unit);
  const skillOnly=power({...attacker,equipment:[spear]});
  const weaponPower=engine.resolveAttackPower(engine.buildWeaponAttackRow(sword),attacker);
  assert.equal(power(attacker),skillOnly+weaponPower);
  assert.equal(skillOnly,96);
  const target={id:'sword-target',level:10,hp:1000,status:{防御:0,速度:0},resistances:{}};
  const result=engine.computeAttackDamage({attacker,target,skillRow:row,random:()=>0});
  assert(Math.abs(result.detail.basePower-power(attacker))<1);
  const markup=skills.renderV39UnitSkills(attacker);
  assert(markup.includes('威'+power(attacker)));
  assert.equal(engine.resolveAttackApCost(row,attacker),100);
  assert.equal(engine.resolveAttackApCost(row,{...attacker,equipment:[spear]}),60);
  assert(markup.includes('class="technique-ap">AP 100'));

  // 未完成・名前のみの技は選択、詳細展開、並べ替えの対象外。使用条件は分類に影響しない。
  const missing={name:'未登録技',source:null,action:'',detail:'スキル一覧に未登録のため、名前のみ保持しています。効果はありません。'};
  const held={name:'保留技',source:{名前:'保留技',行動:'未完成',未完成:true,元行動:'A'}};
  const blank={name:'空の技',source:{名前:'空の技',行動:'A',AP消費:30,射程:10,効果:''}};
  const passive={name:'常時強化',source:{名前:'常時強化',行動:'P',防御:8}};
  const prep={name:'準備技',source:{名前:'準備技',行動:'Q',AP消費:20,攻撃手段:'剣',威力:10}};
  const mixedUnit={...attacker,ap:0,techniques:[missing,held,passive,blank,prep,...attacker.techniques]};
  for(const interactive of [true,false]){
    const list=skills.renderV39UnitSkills(mixedUnit,{interactive,fieldActions:false,expandedName:missing.name,availableAttackNames:new Set()});
    const [ready,pending]=list.split(/(?=<div class="technique-unimplemented">)/,2);
    assert.ok(pending);
    const tail=list.slice(ready.length);
    assert.equal((tail.match(/>未実装</g)??[]).length,3);
    assert.doesNotMatch(tail,/button|data-v39-|data-skill-group|technique-ap|technique-range|technique-detail|tabindex/);
    assert.match(tail,/未登録技[\s\S]*保留技[\s\S]*空の技/);
    const [actions,passives]=ready.split('>パッシブ</div>');
    for(const name of ['長剣','塵風','準備技'])assert.ok(actions.includes(name));
    assert.ok(passives.includes('常時強化'));
    if(interactive)assert.ok(actions.includes('data-v39-attack-name="塵風"'));
  }
  const onlyMissing=skills.renderV39UnitSkills({...attacker,equipment:[],techniques:[missing]});
  assert.match(onlyMissing,/>パッシブ<[^]*未登録技[^]*未実装/);

  const stomp=registry.getGameDataRows('スキル一覧').find(skill=>skill.名前==='踏みつけ');
  const dinosaur=unit.buildV39UnitEntity({id:'stomp-test',race:'ブラキオサウルス',className:'ブラキオサウルス',level:12,raceOnly:true});
  assert.equal(stomp.攻撃タイプ,'加算');
  const bareDinosaur={...dinosaur,techniques:[...dinosaur.techniques,{name:'素手',source:registry.findGameDataRow('スキル一覧','名前','素手')}]};
  const unarmed=engine.resolveAttackRows(bareDinosaur).find(skill=>skill.名前==='素手');
  assert(unarmed);
  const stompPower=engine.resolveAttackPower(stomp,dinosaur);
  assert(stompPower>engine.resolveAttackPower(unarmed,dinosaur));
  const stompResult=engine.computeAttackDamage({attacker:dinosaur,target,skillRow:stomp,random:()=>0});
  assert(Math.abs(stompResult.detail.basePower-stompPower)<1);
  const dinosaurMarkup=skills.renderV39UnitSkills(dinosaur);
  assert(dinosaurMarkup.includes('威'+stompPower));
  assert.equal(engine.resolveAttackApCost(stomp,dinosaur),100);
  assert(dinosaurMarkup.includes('class="technique-ap">AP 100'));
  assert.equal(engine.resolveAttackApCost(unarmed,dinosaur),40);

  const mantis=unit.buildV39UnitEntity({id:'claw-ap-test',race:'マンティス',className:'マンティス',level:10,raceOnly:true});
  const clawSkill=registry.getGameDataRows('スキル一覧').find(skill=>skill.名前==='鎌爪');
  assert.equal(engine.resolveAttackApCost(clawSkill,mantis),80);
  const wolf=unit.buildV39UnitEntity({id:'claw-ap-target',race:'ウルフ',className:'ウルフ',level:10,raceOnly:true});
  const clawMatch=createV39GachaMatch([mantis],mantis.id,wolf,()=>{});
  clawMatch.active(1).x=clawMatch.active(0).x+1;
  assert.equal(clawMatch.active(0).ap,100);
  assert(clawMatch.attack(0,clawSkill,clawMatch.active(1).x));
  assert.equal(clawMatch.active(0).ap,20);
  for(const method of ['素手','肉体','蹴り']){
    const addedSkill={名前:'新規加算技',行動:'A',対象:'相手',攻撃タイプ:'加算',攻撃手段:method,判定:'攻撃',打撃:4,AP消費:40};
    const baseEquipment=registry.getGameDataRows('装備').find(row=>row.装備名===(method==='肉体'?'素手':method));
    assert.equal(engine.resolveAttackApCost(addedSkill,dinosaur),40+baseEquipment.攻撃AP,method);
    const skillOnly=engine.resolveAttackPower({...addedSkill,攻撃タイプ:'独立'},dinosaur);
    const power=engine.resolveAttackPower(addedSkill,dinosaur);
    assert(power>skillOnly,method);
    assert(Math.abs(engine.computeAttackDamage({attacker:dinosaur,target,skillRow:addedSkill,random:()=>0}).detail.basePower-power)<1);
  }
 }
 {
  const [keys,engine,passive,stats]=await Promise.all(['/src/lib/v39-reduction-keys.js','/src/lib/v39-combat-engine.js',
    '/src/lib/v39-passive-rules.js','/src/composables/unitStatusUtils.js'].map(path=>vite.ssrLoadModule(path)));
  assert.equal(keys.combineV39Resistance('炎耐性',0,-20),-20);
  assert.equal(keys.combineV39Resistance('炎耐性',40,60,0),60);
  assert.equal(keys.combineV39Resistance('炎耐性',200,40),100);
  assert.equal(keys.combineV39Resistance('物理軽減',120,50),170);
  assert.equal(stats.buildUnitResistances({炎耐性:60},[{炎耐性:40},{炎耐性:70}],
    {resistanceFields:['炎耐性']}).炎耐性,70);
  assert.equal(passive.collectV39PassiveBonuses([{炎耐性:50},{炎耐性:60}]).resistances.炎耐性,60);
  const base={status:{},resistances:{炎耐性:40,氷耐性:-15}};
  const effects=[{stackGroup:'transformation',modifiers:{炎耐性:60,氷耐性:0}},
    {stackGroup:'oneTurn',modifiers:{炎耐性:130}}];
  assert.deepEqual(engine.applyV39ActiveCombatEffects(base,effects).resistances,{炎耐性:100,氷耐性:-15});
  assert.equal(engine.applyV39ActiveCombatEffects(base,effects.slice(0,1)).resistances.炎耐性,60);
  assert.equal(keys.readV39UnitResistance({status:{炎耐性:0},resistances:{炎耐性:130}},'炎耐性'),100);
  const fighter=unit.buildV39UnitEntity({id:'resist-save',race:'只人',className:'ファイター',level:10});
  fighter.resistanceOverrides={炎耐性:60};
  fighter.resistances.炎耐性=90;
  const restored=save.parseV39GachaSave(save.serializeV39GachaSave({units:[fighter],
    selectedId:fighter.id,mixedFusionSpecies:[]}));
  assert.equal(restored.units[0].resistances.炎耐性,60);
  assert.equal(restored.units[0].hp,fighter.hp);
 }
 {
  const {computeSkillScaledTriplet}=await vite.ssrLoadModule('/src/lib/skill-power.js');
  const scaled=computeSkillScaledTriplet({判定:'攻撃',切断:20,ガード:20,追加威力:'指揮'},
    {攻撃:200,防御:50,指揮:100});
  assert.equal(scaled.power,72);
  assert.equal(scaled.guard,36);

  const {getGameDataRows}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
  const {resolveV39StateInfliction,resolveSkillHealing}=await vite.ssrLoadModule('/src/lib/v39-combat-engine.js');
  const gaze=getGameDataRows('スキル一覧').find(row=>row.名前==='恐怖の視線');
  assert.equal(gaze.追加威力,'-APP');
  const target={level:10,status:{精神:0},resistances:{}};
  const appCases=[-50,0,50,undefined].map(APP=>({level:10,status:{APP,魔力:100}}));
  assert.deepEqual(appCases.map(actor=>computeSkillScaledTriplet(gaze,actor.status).bonusValue),[50,0,-50,0]);
  const [strong,normal,weak,missing]=appCases.map(actor=>resolveV39StateInfliction(actor,target,gaze,'精神攻撃'));
  assert(strong>normal&&normal>weak);
  assert.equal(missing,normal);
  assert.deepEqual(appCases.map(actor=>resolveSkillHealing({回復:100,追加威力:'-APP'},actor)),[110,100,90,100]);

  const ally=unit.buildV39UnitEntity({id:'bounty-ally',race:'ウルフ',className:'ウルフ',level:10,raceOnly:true});
  const originals=[{id:'e1',hp:10},{id:'e2',hp:10}];
  const enemies=[{...originals[0],hp:0},originals[1],{id:'summoned',hp:0},{...originals[0],hp:0}];
  const progress=exploration.normalizeV39GachaExploration({tickets:2},[ally],ally.id);
  const battle={roundIndex:0,rounds:[originals]};
  assert.equal(rules.claimV39GachaRoundDefeatTickets(progress,battle,enemies),1);
  assert.equal(rules.claimV39GachaRoundDefeatTickets(progress,JSON.parse(JSON.stringify(battle)),enemies),0);
  assert.equal(progress.tickets,3);

  for(const threat of [0,1,2]){
    const loot=exploration.rollV39GachaExplorationLoot({depth:2,threat},[],()=>0);
    assert.equal(loot.tickets,2+threat);
    assert.equal(loot.recipes.length,2);
    assert.notEqual(...loot.recipes);
    assert.equal(loot.items.length,1);
    assert.equal(loot.items[0].quality,"common");
    assert.equal(exploration.rollV39GachaExplorationLoot({depth:2,threat},[],()=>.99).items.length,0);
  }
  const shallow=exploration.getV39GachaRegionRewardPreview('平地',0);
  const deep=exploration.getV39GachaRegionRewardPreview('海域',8);
  assert.deepEqual([shallow.minEnemies,shallow.maxEnemies,shallow.defeatTicketsPerEnemy],[1,2,1]);
  assert.deepEqual([deep.minEnemies,deep.maxEnemies,deep.defeatTicketsPerEnemy],[3,5,1]);
  assert.deepEqual(shallow.byThreat.map(row=>row.recipeChance),[.1,.3,1]);
   assert.deepEqual(shallow.byThreat.map(row=>row.accessoryChance),[.05,.15,.35]);
   for(const [depth,qualityRoll,expected] of [[0,.99,"common"],[3,.69,"common"],[3,.70,"uncommon"],[3,.95,"rare"],[6,.39,"common"],[6,.40,"uncommon"],[8,.80,"rare"]]){
     const values=[.9,.99,0,qualityRoll];
     const loot=exploration.rollV39GachaExplorationLoot({depth,threat:0},[],()=>values.shift()??0);
     assert.equal(loot.items.length,1);
     assert.equal(loot.items[0].quality,expected);
   }
   for(const [threat,chance] of [[0,.05],[1,.15],[2,.35]]){
     const rolls=threat===2?[.99,0,.99,0,chance]:[.99,.99,chance];
     assert.equal(exploration.rollV39GachaExplorationLoot({depth:2,threat},[],()=>rolls.shift()??.99).items.length,0);
   }
  for(const [depth,preview] of [[0,shallow],[8,deep]]){
    preview.byThreat.forEach(({tickets,recipeChance},threat)=>{
      const loot=exploration.rollV39GachaExplorationLoot({depth,threat},[],()=>0);
      assert.equal(tickets,loot.tickets);
      assert(preview.fallbackRecipes.includes(loot.recipes[0]));
      assert(preview.tier2Recipes.includes(loot.recipes[1]));
    });
  }
  assert(shallow.regionalRecipes.length&&deep.regionalRecipes.length);
  assert.notDeepEqual(shallow.regionalRecipes,deep.regionalRecipes);
  assert.deepEqual(shallow.byThreat.map(row=>row.tier2Chance),[.5,.75,1]);
  assert(shallow.tier2Recipes.includes('ユニコーン'));
  shallow.byThreat.forEach(({recipeChance,tier2Chance},threat)=>{
    const roll=(normal,extra,known=[])=>{
      const rolls=[normal,extra];
      return exploration.rollV39GachaExplorationLoot({depth:0,threat},known,()=>rolls.shift()??0).recipes;
    };
    assert.deepEqual(roll(recipeChance,tier2Chance),[]);
    const [only,...rest]=roll(recipeChance,tier2Chance-.001);
    assert(shallow.tier2Recipes.includes(only)&&!rest.length);
    assert.deepEqual(roll(recipeChance,0,shallow.tier2Recipes),[]);
    assert(!roll(0,0,[only]).includes(only));
  });
  const learned=[...shallow.regionalRecipes,...shallow.fallbackRecipes,...shallow.tier2Recipes];
  const filtered=exploration.getV39GachaRegionRewardPreview('平地',0,learned);
  assert.deepEqual(filtered.regionalRecipes,[]);
  assert.deepEqual(filtered.fallbackRecipes,[]);
  assert.deepEqual(filtered.tier2Recipes,[]);
  assert.equal(exploration.getV39GachaRegionRewardPreview('平地',5),null);
  const material=(id,race)=>unit.buildV39UnitEntity({id,race,className:race,level:10,raceOnly:true,isNamed:false});
  const stone=material('reward-stone','ストーンゴーレム');
  const air=material('reward-air','エアエレメンタル');
  const earth=material('reward-earth','アースエレメンタル');
  const encounter={depth:0,threat:2,enemies:[earth]};
  const targetedRecipe='ロックフォートゴーレム';
  const roster=[stone,air];
  assert.equal(exploration.rollV39GachaExplorationLoot(encounter,[],()=>.9,roster).recipes[0],targetedRecipe);
  assert(!exploration.rollV39GachaExplorationLoot(encounter,[targetedRecipe],()=>.9,roster).recipes.includes(targetedRecipe));
  const {getV39GachaFusionRecipeList,matchesV39EncounterFusionMaterials}=await vite.ssrLoadModule('/src/lib/v39-monster-fusion.js');
  const recipeState=units=>({gachaPreparation:true,activePlayerId:'p',players:[{id:'p',factionState:{units}}]});
  assert(!getV39GachaFusionRecipeList(recipeState(roster),'p').some(recipe=>recipe.合成結果===targetedRecipe));
  const discovered=getV39GachaFusionRecipeList({...recipeState([stone]),gachaExploration:true},'p',['ユニコーン']);
  assert(discovered.some(row=>row.合成結果==='ユニコーン'&&row.materialFailure));
  const missingRecipe=getV39GachaFusionRecipeList(recipeState(roster),'p',[targetedRecipe])
    .find(recipe=>recipe.合成結果===targetedRecipe);
  assert.equal(missingRecipe?.materialFailure,'不足：アースエレメンタル ×1');
  const readyRecipe=getV39GachaFusionRecipeList(recipeState([stone,earth]),'p',[targetedRecipe])
    .find(recipe=>recipe.合成結果===targetedRecipe);
  assert(readyRecipe&&!readyRecipe.materialFailure&&!readyRecipe.levelFailure);
  const pairRecipe={requirements:[{name:'ストーンゴーレム',count:1},{name:'アースエレメンタル',count:2}]};
  assert(!matchesV39EncounterFusionMaterials(pairRecipe,[stone],[earth]));
  assert(matchesV39EncounterFusionMaterials(pairRecipe,[stone,material('reward-earth-owned','アースエレメンタル')],[earth]));
  assert(!matchesV39EncounterFusionMaterials(pairRecipe,[stone,earth,material('reward-earth-owned','アースエレメンタル')],[air]));
  assert.deepEqual(exploration.rollV39GachaExplorationLoot({...encounter,threat:0},[],()=>.9,roster).recipes,[]);

  const {createV39EquipmentEntry,rollV39AccessoryReward}=await vite.ssrLoadModule('/src/lib/v39-equipment-rules.js');
   const {changeV39GachaAccessory,applyV39GachaEquipment}=await vite.ssrLoadModule('/src/lib/v39-gacha-equipment.js');
   const accessory=rollV39AccessoryReward('common',()=>0);
   const gearProgress=exploration.normalizeV39GachaExploration({inventory:[{item:accessory,count:1}]},[ally],ally.id);
   const key=gearProgress.inventory[0].key;
   assert(!changeV39GachaAccessory(gearProgress,[ally],{unitId:ally.id,slot:'武器1',inventoryKey:key}).ok);
   assert(!changeV39GachaAccessory({...gearProgress,expedition:{}},[ally],{unitId:ally.id,slot:'装飾1',inventoryKey:key}).ok);
   const equipped=changeV39GachaAccessory(gearProgress,[ally],{unitId:ally.id,slot:'装飾1',inventoryKey:key});
   assert(equipped.ok);assert(equipped.inventory.every(row=>row.key!==key));
   assert(applyV39GachaEquipment(equipped.unit).equipment.some(item=>item.slot==='装飾1'&&item.name===accessory.name));
   const removed=changeV39GachaAccessory({...gearProgress,inventory:equipped.inventory},[equipped.unit],{unitId:ally.id,slot:'装飾1'});
   assert(removed.ok);assert.equal(removed.inventory.find(row=>row.key===key).count,1);
   assert(!applyV39GachaEquipment(removed.unit).equipment.some(item=>item.slot==='装飾1'));
  const previousEquipment=createV39EquipmentEntry('長剣');
  assert(previousEquipment);
  const merged=exploration.mergeV39GachaExplorationLoot({tickets:0,recipes:[],items:[previousEquipment]},
    exploration.rollV39GachaExplorationLoot({depth:0,threat:0},[],()=>0));
  const legacy=exploration.normalizeV39GachaExploration({},[ally],ally.id);
  exploration.bankV39GachaExplorationLoot(legacy,merged);
  assert(legacy.inventory.some(item=>item.name===previousEquipment.name));

  for(const won of [true,false]){
    const expedition={partyIds:[ally.id],encounter:{region:'平地',depth:0,threat:0,enemies:originals}};
    const progress=exploration.normalizeV39GachaExploration({tickets:0,expedition},[ally],ally.id);
    const allies=[won?ally:{...ally,hp:0,state:'死亡'}];
    const battleEnemies=won?originals.map(enemy=>({...enemy,hp:0})):enemies;
    const result=exploration.settleV39GachaExplorationBattle(progress,[ally],allies,()=>.99,{battleEnemies});
    assert.equal(result.won,won);
    if(won){
      assert.deepEqual([expedition.loot.tickets,expedition.loot.defeatTickets,progress.tickets],[1,2,0]);
      const restored=save.parseV39GachaSave(save.serializeV39GachaSave({units:result.units,
        selectedId:ally.id,exploration:progress,mixedFusionSpecies:[]}));
      exploration.returnV39GachaExploration(restored.exploration,restored.units);
      exploration.returnV39GachaExploration(restored.exploration,restored.units);
      assert.equal(restored.exploration.tickets,3);
      const continuation=save.parseV39GachaSave(save.serializeV39GachaSave({units:result.units,
        selectedId:ally.id,exploration:progress,mixedFusionSpecies:[]}));
      const request={region:'平地',depth:0};
      const pending=continuation.exploration;
      const next=exploration.scoutV39GachaEncounter(request,pending,continuation.units,()=>.5);
      assert(next?.enemies.length);
      assert.deepEqual(pending.expedition.partyIds,[ally.id]);
      assert.equal(pending.expedition.loot.defeatTickets,2);
      assert.equal(pending.tickets,0);
      assert.equal(exploration.scoutV39GachaEncounter(request,pending,continuation.units,()=>.5),null);
      assert.equal(pending.expedition.encounter,next);
      const replacement={...ally,id:'continue-party-replacement'};
      const nextRoster=[...continuation.units,replacement];
      assert(exploration.updateV39GachaParty(pending,nextRoster,[replacement.id],{encounter:next}));
      assert.deepEqual(exploration.getV39GachaParty(pending,nextRoster).map(unit=>unit.id),[replacement.id]);
      assert.equal(pending.expedition.encounter,next);
      assert.equal(pending.expedition.loot.defeatTickets,2);
      pending.expedition={...pending.expedition,finished:true,encounter:null};
      assert.equal(exploration.scoutV39GachaEncounter(request,pending,continuation.units,()=>.5),null);
    }else{
      assert.equal(progress.expedition,null);
      assert.equal(progress.tickets,1);
    }
  }
 }
 {
  const guardRows=[25,30].map(value=>({名前:`検証ガード${value}`,行動:'A',対象:'自身',ガード:value,AP消費:10}));
  const {resolveV39GachaEquipment}=await vite.ssrLoadModule('/src/lib/v39-gacha-equipment.js');
  const definition={id:'guard-test',name:'ガード検証',race:'只人',className:'ファイター',level:1};
  const fighter=unit.buildV39UnitEntity({...definition,equipment:resolveV39GachaEquipment(definition)});
  assert(fighter.equipment.some(item=>item.slot==='武器1'));
  const old=save.serializeV39GachaSave({units:[{...fighter,equipment:[]}],selectedId:fighter.id,mixedFusionSpecies:[]});
  assert.deepEqual(save.parseV39GachaSave(old).units[0].equipment.map(item=>[item.slot,item.name,item.quality]),
    fighter.equipment.map(item=>[item.slot,item.name,item.quality]));
  const wolf=resolveV39GachaEquipment({name:'ウルフ',race:'ウルフ',className:'ウルフ'});
  assert.equal(wolf.length,0);
  fighter.status.防御=0;
  fighter.techniques=guardRows.map(source=>({source}));
  const enemy={...fighter,id:'guard-opponent'};
  for(const values of [[25,30],[30,25]]){
    const match=createV39GachaMatch([fighter],fighter.id,enemy,()=>{});
    const use=value=>{
      const row=match.actions(0).find(action=>action.名前===`検証ガード${value}`);
      assert(match.attack(0,row,match.active(0).x));
    };
    use(values[0]);
    assert.equal(match.active(0).guard,values[0]);
    use(values[1]);
    assert.equal(match.active(0).guard,30);
  }
  const depleted={...fighter,guard:10,guardExpiresAtTurn:2};
  const match=createV39GachaMatch([depleted],depleted.id,enemy,()=>{});
  const row=match.actions(0).find(action=>action.名前==='検証ガード25');
  assert(match.attack(0,row,match.active(0).x));
  assert.equal(match.active(0).guard,25);
 }
 {
  const {planV39SlimeSplit,settleV39BattleSplits,recoverV39SplitSize}=await vite.ssrLoadModule('/src/lib/v39-slime-split.js');
  const {applyV39DerivedCharacterData}=await vite.ssrLoadModule('/src/v39/unit/v39-character-derived-rules.js');
  const {createV39CombatRuntime}=await vite.ssrLoadModule('/src/v39/combat/v39-combat.js');
  const {resolveV39TargetFullExpReward}=await vite.ssrLoadModule('/src/lib/v39-unit-experience.js');
  const {createV39SkillTriggerFieldFixture}=await vite.ssrLoadModule('/src/v39/dev/v39-skill-trigger-test.js');
  window.isV39TestMode=()=>true;
  const field=createV39SkillTriggerFieldFixture({id:'p',factionState:{}});
  const source=field.players[0].factionState.units.find(u=>u.id==='trigger-test-slime');
  assert(source.status.SIZ>=250,JSON.stringify(source.status));
  const caster={...source,hp:151,currentHp:151,maxHp:201,status:{...source.status,HP:201,SIZ:500},cargo:{items:['test']}};
  const enemy={...caster,id:'enemy'};
  const start=savedMatch=>createV39GachaMatch([caster],caster.id,enemy,()=>{},{savedMatch});
  for(const [name,count] of [['分裂',1],['多重分裂',2],['大量分裂',4],['独立分裂',1],['群体生成',2]]){
    const match=start(),x=match.active(0).x;
    const action=match.actions(0).find(row=>row.名前===name);
    assert(action&&match.canAim(0,action),name);
    const shares=Array(count).fill(25);
    for(const invalid of [[],[0],[-5],[1.5],[150],[...shares,25]]){
      assert(!match.attack(0,action,x,invalid));
      assert.equal(match.active(0).hp,151);
      assert.equal(match.active(0).ap,100);
    }
    assert(match.attack(0,action,x,shares),name);
    const [parent,...parts]=match.faction(0).units;
    const totalReward=match.faction(0).units.reduce((n,u)=>n+resolveV39TargetFullExpReward(u).exp,0);
    assert(Math.abs(totalReward-resolveV39TargetFullExpReward(caster).exp)<1e-6);
    assert.equal(parent.ap,0);
    assert.equal(parts.length,count);
    assert.equal(parent.hp+parts.reduce((sum,p)=>sum+p.hp,0),151);
    assert.equal(parent.status.SIZ+parts.reduce((sum,p)=>sum+p.status.SIZ,0),500);
    for(const part of parts){
      assert.equal(part.worldId,'gacha-reserve');
      assert(part.ap===0&&!part.cargo&&!part.equipment.length&&part.level===parent.level);
      const restored=applyV39DerivedCharacterData(part);
      assert.deepEqual([restored.hp,restored.maxHp,restored.status.SIZ],[part.hp,part.maxHp,part.status.SIZ]);
    }
    const independent=['独立分裂','群体生成'].includes(name);
    if(independent){
      assert.equal(parent.maxHp,201);
      assert.equal(recoverV39SplitSize({...parent,hp:151},parent).status.SIZ,500);
    }else assert.equal(parent.maxHp+parts.reduce((sum,p)=>sum+p.maxHp,0),201);
    const returned=settleV39BattleSplits(match.faction(0).units,[caster]);
    assert.equal(returned.length,1);
    assert.equal(returned[0].hp,independent?parent.hp:151);
    assert.equal(settleV39BattleSplits([{...parent,hp:0,state:'死亡'},...parts],[caster])[0].hp,independent?0:count*25);
    const serialized=save.serializeV39GachaSave({units:[caster],selectedId:caster.id,mixedFusionSpecies:[],
      battle:{rounds:[[enemy]],roundIndex:0,members:[caster],selectedId:caster.id,checkpoint:{match:match.snapshot()}}});
    const resumed=start(save.parseV39GachaSave(serialized).battle.checkpoint.match);
    resumed.nextTurn();
    assert.equal(resumed.faction(0).units[1].ap,100);
    assert(resumed.swap(0,parts[0].id));
    if(name==='分裂'){
      const row=resumed.actions(0).find(skill=>skill.名前==='分裂');
      assert(!resumed.canAim(0,row),'小さすぎる分裂体は再分裂不可');
    }
  }
  const action=start().actions(0).find(row=>row.名前==='多重分裂');
  const small={...caster,status:{SIZ:100}};
  assert.equal(planV39SlimeSplit(small,action,[75]).main.siz,50);
  assert(!planV39SlimeSplit(small,action,[50,50]));
  let state={activePlayerId:'p',activeWorldId:'surface',timeline:{phase:'player',turnNumber:1},
    players:[{id:'p',factionState:{units:[caster],squads:[{id:'solo',unitIds:[caster.id]}],combatRuntime:{}}}],enemies:[],neutralVillages:[]};
  const map={w:6,h:6,grid:Array.from({length:6},()=>Array(6).fill('平地'))};
  const combat=createV39CombatRuntime({getV39CombatMap:()=>map,getV39GameState:()=>state,
    setV39GameState:patch=>{state={...state,...patch};},reportCombatMessage(){},dispatchEvent(){}},document);
  const split=chosen=>combat.executeFactionAttack({playerId:'p',attackerId:caster.id,skillRow:action,
    target:caster,shares:[45,45],chosen});
  assert(!split([{x:1,y:2},{x:1,y:2}]));
  assert(!split([{x:1,y:2},{x:5,y:5}]));
  assert.equal(state.players[0].factionState.units[0].ap,100);
  assert(split([{x:1,y:2},{x:3,y:2}]));
  const faction=state.players[0].factionState;
  assert.deepEqual(faction.units.map(u=>u.x),[2,1,3]);
  assert.deepEqual(faction.squads[0].unitIds,faction.units.map(u=>u.id));
  const repeated=planV39SlimeSplit(faction.units[1],action,[22]);
  assert(repeated&&repeated.main.siz+repeated.parts[0].siz===faction.units[1].status.SIZ);
  const localFusion=start().actions(0).find(skill=>skill.名前==='融合');
  const remoteFusion=start().actions(0).find(skill=>skill.名前==='遠隔融合');
  state={...state,players:[{id:'p',factionState:{...faction,units:faction.units.map((member,i)=>
    i===0?{...member,ap:100}:i===1?{...member,x:5,y:2}:member)}}]};
  const fuseOnMap=(skillRow,x)=>combat.executeFactionAttack({playerId:'p',attackerId:caster.id,skillRow,target:{x,y:2}});
  assert(!fuseOnMap(localFusion,5),'通常融合は3マス先に届かない');
  assert(fuseOnMap(remoteFusion,5),'遠隔融合は3マス先に届く');
  assert.equal(state.players[0].factionState.units.length,2);
  assert.equal(state.players[0].factionState.units[0].hp,106);
  const merge=start();
  const mergeX=merge.active(0).x;
  const row=name=>merge.actions(0).find(skill=>skill.名前===name);
  assert(merge.attack(0,row('分裂'),mergeX,[75]));
  const childId=merge.faction(0).units[1].id;
  assert(!merge.attack(0,row('融合'),mergeX,undefined,childId),'AP不足');
  merge.nextTurn();
  assert(!merge.attack(0,row('遠隔融合'),mergeX,undefined,'invalid-id'));
  assert(merge.attack(0,row('融合'),mergeX,undefined,childId));
  assert.equal(merge.faction(0).units.length,1);
  assert.equal(merge.active(0).maxHp,201);
  assert.equal(merge.active(0).status.SIZ,500);
  assert.equal(merge.active(0).ap,0);
  const wounded={...caster,hp:100,currentHp:100};
  const hitState={...state,players:[{id:'p',factionState:{units:[wounded],combatRuntime:{}}}]};
  const cutting={targetId:caster.id,beforeHp:151,afterHp:100,detail:{damageType:'切断'}};
  assert.equal(combat.applyForcedSlimeSplits(hitState,map,[{...cutting,beforeHp:110}]),hitState);
  assert.equal(combat.applyForcedSlimeSplits(hitState,map,[{...cutting,detail:{damageType:'打撃'}}]),hitState);
  const forced=combat.applyForcedSlimeSplits(hitState,map,[cutting]);
  assert.deepEqual(forced.players[0].factionState.units.map(u=>[u.hp,u.ap]),[[50,100],[50,0]]);
  delete window.isV39TestMode;
  const morph=unit.buildV39UnitEntity({id:'real-morph',name:'モーフスライム',race:'モーフスライム',
    className:'モーフスライム',unitType:'ネームド',raceOnly:true,level:10});
  const actual=createV39GachaMatch([morph],morph.id,enemy,()=>{});
  const splitSkill=actual.actions(0).find(row=>row.名前==='分裂');
  assert(splitSkill,'モーフスライムの分裂を実データから取得');
  assert(actual.attack(0,splitSkill,actual.active(0).x,[Math.floor(morph.hp/2)]));
  const [body,child]=actual.faction(0).units;
  assert.equal(body.status.SIZ,50);
  assert.equal(child.status.SIZ,50);
  assert.deepEqual(child.acquiredSkillNames,body.acquiredSkillNames);
  for(const carry of [rules.carryV39GachaRoster,exploration.carryV39GachaExplorationUnits]){
    const carried=carry([morph],[body,{...child,hp:child.hp-5}]);
    assert.equal(carried.length,1);
    assert.equal(carried[0].hp,morph.hp-5);
    assert(!carried[0].splitBody);
  }
  assert(!planV39SlimeSplit(child,splitSkill,[1]));
  const injuries=settleV39BattleSplits([body,{...child,hp:0,state:'死亡'}],[morph]);
  assert.equal(injuries[0].hp,body.hp);
  assert.equal(injuries[0].maxHp,morph.maxHp);
 }
 {
  const {applyV39SkillTriggerCombat}=await vite.ssrLoadModule('/src/lib/v39-skill-triggers.js');
  const makeUnit=(id,hp)=>({id,name:id,worldId:'surface',hp,currentHp:hp,maxHp:100,status:{},techniques:[]});
  for(const [hp,blocked,expectedHealing] of [[50,0,2],[50,1,1],[99,0,1],[0,0,0]]){
    const actor={...makeUnit('drain-actor',hp),abilityCurses:{回復阻害:blocked}};
    const first=makeUnit('drain-first',20),second=makeUnit('drain-second',1);
    const before={activeWorldId:'surface',timeline:{turnNumber:1},players:[{id:'p',factionState:{units:[actor]}}],enemies:[first,second]};
    const after={...before,enemies:[makeUnit(first.id,15),{...makeUnit(second.id,0),state:'死亡'}]};
    const entries=[
      {targetId:first.id,beforeHp:20,afterHp:15,hitResults:[
        {hit:true,damage:1},{hit:false,damage:99},{hit:true,damage:0},{hit:true,damage:4,chainDamageType:'雷'}
      ]},
      {targetId:second.id,beforeHp:1,afterHp:0,hitResults:[{hit:true,damage:100}]}
    ];
    const result=applyV39SkillTriggerCombat(before,after,actor,{名前:'複数対象ドレイン',効果:'ドレイン_25'},entries,{random:()=>0.5});
    assert.equal(result.state.players[0].factionState.units[0].hp,hp+expectedHealing);
    const drainLogs=result.logs.filter(log=>log.event==='ドレイン');
    assert.deepEqual(drainLogs.map(log=>log.healing),hp>0?[expectedHealing]:[]);
  }
 }
 const {gachaFootprint,gachaFootprintLeftOffset,canV39GachaReachBody,fitGachaFighters}=await vite.ssrLoadModule('/src/lib/v39-gacha-field-rules.js');
 assert.deepEqual([299,300,699,700,1049,1050].map(gachaFootprint),[1,2,2,3,3,4]);
 {
   const {resolveV39CurrentUnitAbilities}=await vite.ssrLoadModule('/src/lib/v39-current-unit-abilities.js');
   const {resolveV39GachaFighterImageSize}=await vite.ssrLoadModule('/src/lib/map-entity-size-rules.js');
   const build=(id,race)=>unit.buildV39UnitEntity({id,name:race,race,className:race,level:10,raceOnly:true,isNamed:false});
   const ogre=build('size-ogre','オーガ'),wolf=build('size-wolf','ウルフ');
   ogre.status.SIZ=300;
   ogre.techniques.push({name:'検証・変身時サイズ',source:{名前:'検証・変身時サイズ',行動:'P',対象:'自身',条件:'変身中',SIZ:700}});
   const match=createV39GachaMatch([ogre],ogre.id,wolf,()=>{});
   const fighter=match.active(0);
   assert.equal(match.footprint(fighter).length,2);
   const runtime=match.faction(0).combatRuntime;
   runtime.activeEffectsByUnitId={[fighter.id]:[{stackGroup:'transformation',system:'変身',expiresAtTurn:2}]};
   const current=resolveV39CurrentUnitAbilities(fighter,{state:match.state,mapData:match.map});
   assert.equal(current.status.SIZ,1000);
   assert(current.status.攻撃>fighter.status.攻撃);
   assert(current.status.HP>fighter.status.HP);
   assert(current.status.速度<fighter.status.速度);
   const {resolveV39TransformationMaxHp,scaleV39TransformationHp}=await vite.ssrLoadModule('/src/lib/v39-transformation.js');
   const transformedMax=resolveV39TransformationMaxHp(fighter.maxHp,300,null,700);
   assert.equal(transformedMax,current.status.HP);
   const transformed=scaleV39TransformationHp({...fighter,hp:Math.round(fighter.maxHp/2)},transformedMax);
   const restored=scaleV39TransformationHp(transformed,fighter.maxHp);
   assert.equal(restored.hp,Math.round(fighter.maxHp/2));
   assert.equal(restored.maxHp,fighter.maxHp);
   assert.equal(match.fighterImageSize(fighter),resolveV39GachaFighterImageSize(current));
   assert.equal(match.fighterImageSize(current),match.fighterImageSize(fighter));
   assert.equal(match.footprint(fighter).length,3);
   assert.equal(fighter.status.SIZ,300);
   match.state.timeline.turnNumber=2;
   assert.equal(match.footprint(fighter).length,2);
   assert.equal(match.fighterImageSize(fighter),resolveV39GachaFighterImageSize(fighter));
   const form={名前:'検証・SIZ変身',行動:'A',系統:'変身',効果:'変身_竜',対象:'自身',効果時間:'3t',AP消費:10,射程:0};
   fighter.techniques.push({name:form.名前,source:form});
   Object.assign(fighter,{hp:Math.round(fighter.maxHp/2),currentHp:Math.round(fighter.maxHp/2)});
   assert(match.attack(0,match.actions(0).find(row=>row.名前===form.名前),fighter.x));
   assert.equal(match.active(0).maxHp,transformedMax);
   assert.equal(match.active(0).hp,transformed.hp);
   assert.equal(match.footprint(match.active(0)).length,3);

   const giant='ジャイアントフォーム';
   const source={id:'permanent-size',name:'オーガ',race:'オーガ',className:'オーガ',level:15,
     raceOnly:true,isNamed:false,unitType:'通常ユニット',prerequisiteClassLevels:{[giant]:5},
     fusionGrowth:{levelsByClass:{オーガ:10,[giant]:5},baseLevel:10,classExp:{[giant]:0}}};
   const large=unit.buildV39UnitEntity(source);
   const bonus=large.derivedCharacter.passiveBonuses.status.SIZ;
   assert(bonus>0);
   const {applyV39SizChangeToDerived}=await vite.ssrLoadModule('/src/lib/v39-siz-status-rules.js');
   const {getGameDataRows}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
   const sizePassives=getGameDataRows('スキル一覧').filter(row=>large.passiveBaseSkillNames.includes(row.名前)&&Number(row.SIZ));
   const sizes=sizePassives.map(row=>row.SIZ);
   let baseline;
   try{
     sizePassives.forEach(row=>{row.SIZ=0;});
     baseline=unit.buildV39UnitEntity(source);
   }finally{sizePassives.forEach((row,index)=>{row.SIZ=sizes[index];});}
   assert.equal(large.status.SIZ,baseline.status.SIZ+bonus);
   const keys=['HP','攻撃','魔力','速度','命中'];
   const flat=large.derivedCharacter.passiveBonuses.status;
   const baseStats=Object.fromEntries(keys.map(key=>[key,baseline.status[key]-(flat[key]??0)]));
   const expected=applyV39SizChangeToDerived(baseStats,{},baseline.status.SIZ,large.status.SIZ).status;
   for(const key of keys)assert(Math.abs(large.status[key]-expected[key]-(flat[key]??0))<=1,key);
   assert(large.maxHp>baseline.maxHp&&large.status.攻撃>baseline.status.攻撃);
   const stale={...large,hp:Math.round(baseline.maxHp/2),currentHp:Math.round(baseline.maxHp/2),maxHp:baseline.maxHp,
     status:{...baseline.status,SIZ:large.status.SIZ}};
   const loaded=save.parseV39GachaSave(save.serializeV39GachaSave({units:[stale],selectedId:stale.id,mixedFusionSpecies:[]})).units[0];
   assert.equal(loaded.maxHp,large.maxHp);
   assert.equal(loaded.status.攻撃,large.status.攻撃);
   assert(Math.abs(loaded.hp/loaded.maxHp-stale.hp/stale.maxHp)<1/loaded.maxHp);
 }
 const body=(left,width,imageSize)=>({anchor:left+gachaFootprintLeftOffset(width),tiles:Array.from({length:width},(_,i)=>({x:left+i,y:0})),imageSize});
 assert.equal(canV39GachaReachBody(body(4,2,1.2),body(2,1,.7)),false,'even footprint must not reach farther to its left');
 assert.equal(canV39GachaReachBody(body(4,2,1.2),body(7,1,.7)),false);
 // SIZ170 artwork is 0.7125 in height units, just wider than a 0.7-wide tile.
 assert.equal(canV39GachaReachBody(body(2,1,.7125),body(4,1,.7125)),false,'one empty cell requires movement');
 assert.equal(canV39GachaReachBody(body(2,1,.7125),body(3,1,.7125)),true,'adjacent single-cell units can attack');
 assert.equal(canV39GachaReachBody(body(4,2,2.8),body(2,1,.7125)),true,'large-body overhang remains reachable');
 assert.equal(canV39GachaReachBody(body(4,2,2.8),body(7,1,.7125)),true,'large-body overhang is symmetric');
 for(let width=1;width<=4;width++)for(let gap=0;gap<=3;gap++)for(const imageSize of [.7,1.2,1.6,2.8]){
   const a=body(5,width,imageSize),left=body(4-gap,1,.7),right=body(5+width+gap,1,.7);
   const reach=canV39GachaReachBody(a,left);
   assert.equal(reach,canV39GachaReachBody(a,right),'mirror body reach');
   assert.equal(reach,canV39GachaReachBody(left,a),'symmetric contact');
   assert.equal(reach,canV39GachaReachBody(body(7,width,imageSize),body(6-gap,1,.7)),'translated footprint');
 }
 // Camera fits sprite spans about the same footprint center; changing the save anchor is unnecessary.
 const a=fitGachaFighters([{tile:3,width:2,imageSize:1.2},{tile:8,width:1,imageSize:.7}],600,300);
 const b=fitGachaFighters([{tile:4,width:2,imageSize:1.2},{tile:9,width:1,imageSize:.7}],600,300);
 assert(Math.abs(a.tileWidth-b.tileWidth)<1e-8);
 assert(Math.abs(a.offset-b.offset-a.tileWidth)<1e-8);
 const fieldConfig=JSON.parse(readFileSync(new URL('../config/v39-gacha-field.json',import.meta.url),'utf8'));
 const {resolveV39GachaFieldArtwork,resolveV39GachaGroundHeight,resolveV39GachaLayerAnimation}=await vite.ssrLoadModule('/src/lib/v39-gacha-field-artwork.js');
 const {battleWeatherNames}=await vite.ssrLoadModule('/src/v39/ui/v39-gacha-weather.js');
 const savedWeather=['曇り','雨','霧','雪','雪景色','吹雪','地吹雪','強風','大嵐','暴風雨','砂嵐','砂塵暴風','雷雲','雷雨','巨大積乱雲','毒霧'];
 assert.deepEqual([...battleWeatherNames].sort(),savedWeather.sort());
 for(const [name,visual] of Object.entries(fieldConfig.visuals)){
  if(!visual.weather)continue;
  assert(battleWeatherNames.includes(visual.weather),name);
  assert.equal(resolveV39GachaFieldArtwork(fieldConfig,name).weather,undefined);
 }
 const {projectV39GachaEffectCamera}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-effects.js');
 assert.equal(resolveV39GachaGroundHeight(fieldConfig,'平地',80),80);
 assert.equal(resolveV39GachaGroundHeight(fieldConfig,'黄昏の樹・内部',80),194);
 const baseView={tileWidth:56,tileHeight:80,height:400,offset:12,verticalOffset:24};
 const internalGround=resolveV39GachaGroundHeight(fieldConfig,'黄昏の樹・内部',baseView.tileHeight);
 assert.deepEqual(projectV39GachaEffectCamera(baseView),projectV39GachaEffectCamera({
  ...baseView,groundHeight:internalGround,verticalOffset:baseView.verticalOffset+internalGround-baseView.tileHeight
 }));
 const assetBase='/fantasy_Strategy/';
 const animationKey='scenery/motion/cloud/雲の流れ_animation.json';
 const animationData=JSON.parse(readFileSync(new URL('../assets/images/background/'+animationKey,import.meta.url),'utf8'));
 const cloudSheet=resolveV39GachaLayerAnimation({visuals:{平地:{backgroundAnimation:'motion/cloud/雲の流れ'}}},'平地','background',{[animationKey]:animationData},assetBase);
 assert.equal(decodeURIComponent(cloudSheet.url),assetBase+'assets/images/background/scenery/motion/cloud/雲の流れ_背景_シート.webp');
 const {resolveUnitImageArtwork}=await vite.ssrLoadModule('/src/lib/map-entity-artwork.js');
 for(const [race,imageName,file] of [['只人','ナイト','ナイト.webp'],['オーガ','コウメイ','コウメイ_マップ.webp']]){
  const art=resolveUnitImageArtwork({race,imageName});
  assert.equal(art?.sourcePath,'units/'+race+'/'+file);
  assert(decodeURIComponent(art.src).includes('/'+file),art.src);
 }
 assert.deepEqual(fieldConfig.openSkyFields,fieldConfig.names.filter(name=>name!=='洞窟'));
 for(const name of fieldConfig.openSkyFields){
  const day=resolveV39GachaFieldArtwork({...fieldConfig,period:'昼'},name,assetBase);
  assert(day.skyLayers.outdoor,name);
  assert(decodeURIComponent(day.skyLayers.clouds).endsWith('/sky/流れ雲.webp'),name);
  assert(decodeURIComponent(day.skyLayers.far).endsWith('/sky/遠い雲.webp'),name);
  assert.equal(new Set(day.groundPanels).size,4,name);
  for(const url of new Set([day.skyLayers.clouds,day.skyLayers.far,day.background,...day.groundPanels])){
   const path=decodeURIComponent(url.slice(assetBase.length));
   assert(statSync(new URL('../'+path,import.meta.url)).size>0,path);
  }
  for(const period of ['夕方','夜']){
   const art=resolveV39GachaFieldArtwork({...fieldConfig,period},name,assetBase);
   assert.equal(art.background,day.background,name);
   assert.deepEqual(art.groundPanels,day.groundPanels,name);
   assert.deepEqual(art.skyLayers,day.skyLayers,name);
  }
 }
 const caveEncounter=exploration.createV39GachaEncounter({region:'洞窟',depth:1},{clearedDepths:{}},()=>.5);
 assert.equal(caveEncounter?.field,'洞窟');
 {
  assert.equal(caveEncounter.weather,null);
  const {regions,weatherByDepth}=exploration.V39_GACHA_EXPLORATION;
  const {rollV39GachaExplorationWeather:rollWeather}=exploration;
  const {gachaWeatherAt}=await vite.ssrLoadModule('/src/lib/v39-gacha-weather-rules.js');
  // 1% 刻みの全区間を検査し、敵の出現レベルに依存せず全地域・全深度を網羅する。
  for(const [region,{min,max}] of Object.entries(regions)){
   for(let depth=min;depth<=max;depth++){
    const rates=weatherByDepth.find(row=>depth<=row.maxDepth).rates[region];
    const label=region+' 深度'+depth;
    assert.equal(Object.values(rates).reduce((a,b)=>a+b,0),100,label);
    const counts={};
    for(let i=0;i<100;i++){
     const kind=rollWeather(region,depth,()=>(i+.5)/100)??'なし';
     assert(['なし','晴れ',...battleWeatherNames].includes(kind),kind);
     counts[kind]=(counts[kind]??0)+1;
    }
    assert.deepEqual(counts,rates,label);
   }
  }
  for(const [depth,roll,kind] of [[1,.99,null],[3,.49,null],[5,.5,'霧'],[5,.9,'毒霧'],[6,.1,'霧'],[8,.4,'毒霧']]){
   assert.equal(rollWeather('洞窟',depth,()=>roll),kind);
  }
  const ally={...caveEncounter.enemies[0],id:'weather-ally'};
  const units=[ally],selectedId=ally.id;
  const progress=exploration.normalizeV39GachaExploration({},units,selectedId);
  const request={region:'洞窟',depth:6};
  const encounter=exploration.scoutV39GachaEncounter(request,progress,units,()=>.5);
  assert.equal(encounter.weather,'毒霧');
  const restored=save.parseV39GachaSave(save.serializeV39GachaSave({units,selectedId,exploration:progress,mixedFusionSpecies:[]}));
  assert.equal(restored.exploration.expedition.encounter.weather,'毒霧');
  assert.equal(exploration.scoutV39GachaEncounter(request,restored.exploration,restored.units,()=>assert.fail('再抽選')),null);
  const match=matchModule.createV39GachaMatch(units,selectedId,encounter.enemies,()=>{});
  match.map.gachaBaseWeather=encounter.weather;
  match.prepareStart();
  match.map.gachaWeather={kind:'雨',expiresAtTurn:match.turn()+1};
  assert.equal(gachaWeatherAt(match.map),'雨');
  const resumed=matchModule.createV39GachaMatch(units,selectedId,encounter.enemies,()=>{},{savedMatch:match.snapshot()});
  assert.equal(gachaWeatherAt(resumed.map),'雨');
  resumed.nextTurn();
  assert.equal(gachaWeatherAt(resumed.map),'毒霧');
 }
 assert(fieldConfig.names.includes(caveEncounter.field));
 assert.equal(fieldConfig.visuals[caveEncounter.field].combatField,'山');
 const caveArt=resolveV39GachaFieldArtwork(fieldConfig,caveEncounter.field,assetBase);
 assert.equal(caveArt.skyLayers,null);
 assert.equal(new Set(caveArt.groundPanels).size,4);
 for(const url of new Set([caveArt.background,...caveArt.groundPanels])){
  const path=decodeURIComponent(url.slice(assetBase.length));
  assert(path.startsWith('assets/images/background/terrain/昼/洞窟_'),path);
  assert(statSync(new URL('../'+path,import.meta.url)).size>0,path);
 }
 for(const name of fieldConfig.shrineNames){
  assert(fieldConfig.names.includes(fieldConfig.visuals[name].combatField),name);
  const surfaceY=fieldConfig.visuals[name].groundSurfaceY;
  assert(Number.isInteger(surfaceY)&&surfaceY>=0&&surfaceY<=384,name);
  for(const period of ['昼','夕方','夜']){
   const layers=resolveV39GachaFieldArtwork({...fieldConfig,period},name,assetBase);
   assert(layers.background&&layers.ground,name);
   if(['宇宙の海','太陽の山・内部','星の火口'].includes(name)){
    const suffix=name==='星の火口'?'星空':'背景';
    assert.equal(decodeURIComponent(layers.background),assetBase+'assets/images/background/terrain/神域/'+name+'_'+suffix+'.webp');
   }else{
    assert.equal(decodeURIComponent(layers.background),assetBase+'assets/images/background/terrain/'+period+'/'+name+'_神域背景.webp');
   }
   assert.equal(decodeURIComponent(layers.ground),assetBase+'assets/images/background/terrain/神域/'+name+'_地面.webp');
   if(name==='太陽の山'||name==='星の火口'){
    assert.equal(decodeURIComponent(layers.object1),assetBase+'assets/images/background/terrain/神域/'+name+'_設置物1.webp');
   }
   const {atmosphere,...skyUrls}=layers.skyLayers??{};
   const skyKeys=name==='太陽の山・頂上'?['clouds','peaks','sea','sun']:name==='星の火口'?['clouds','peaks']
    :name==='太陽の山・内部'?[]:name==='宇宙の海'?['clouds','far']:['clouds','far','scenery'];
   assert.deepEqual(Object.keys(skyUrls).sort(),skyKeys,name);
   assert.equal(atmosphere,fieldConfig.visuals[name].atmosphere,name);
   if(skyUrls.scenery)assert(decodeURIComponent(skyUrls.scenery).endsWith('/神域/'+name+'_透過遠景.webp'),name);
   for(const url of [layers.background,layers.ground,layers.object1,...Object.values(skyUrls)].filter(Boolean)){
    assert(url.startsWith(assetBase),url);
    assert(statSync(new URL('../'+decodeURIComponent(url.slice(assetBase.length)),import.meta.url)).size>0,url);
   }
  }
 }
 for(const shrine of exploration.V39_GACHA_EXPLORATION.shrines){
  assert(fieldConfig.shrineNames.includes(shrine.name));
  const max=exploration.V39_GACHA_EXPLORATION.regions[shrine.region].max;
  const encounter=exploration.createV39GachaEncounter({shrineId:shrine.id},{clearedDepths:{[shrine.region]:max}},()=>0.5);
  assert.equal(encounter?.field,shrine.name);
  assert.equal(encounter.enemies.length,2);
  const boss=exploration.createV39GachaEncounter({shrineId:shrine.id,shrineDepth:shrine.stages.length},{clearedDepths:{},shrines:[]},()=>.5,{testMode:true});
  assert.equal(boss.enemies.length,3);
  assert.equal(boss.label,shrine.guardian+'戦');
  const freshProgress={clearedDepths:{},shrines:[]};
  assert.equal(encounter.weather,undefined);
  assert.equal(exploration.createV39GachaEncounter({shrineId:shrine.id},freshProgress,()=>0.5),null);
  const testEncounter=exploration.createV39GachaEncounter({shrineId:shrine.id},freshProgress,()=>0.5,{testMode:true});
  assert.equal(testEncounter?.field,shrine.name);
  assert.equal(testEncounter.enemies.length,2);
 }
 // Encounter edits update both the active party and the expedition without redrawing the enemies.
 {
  const units=rules.drawV39GachaUnits({count:4,random:()=>0.1});
  const [first,second,replacement,fallen]=units;
  const encounter={region:'平地',depth:0,enemies:[{id:'enemy',hp:80}]};
  const loot={tickets:2,items:[],recipes:[]};
  fallen.hp=0;fallen.state='死亡';
  const progress=exploration.normalizeV39GachaExploration({
    parties:[[first.id,second.id,fallen.id]],activeParty:0,tickets:3,
    expedition:{region:encounter.region,depth:encounter.depth,encounter,partyIds:[first.id,second.id],loot}
  },units,first.id);
  const ids=[replacement.id,second.id,fallen.id];
  const before=structuredClone(progress);
  assert.equal(exploration.updateV39GachaParty(progress,units,ids),false);
  assert.equal(exploration.updateV39GachaParty(progress,units,ids,{encounter:{...encounter}}),false);
  assert.equal(exploration.updateV39GachaParty(progress,units,[fallen.id],{encounter}),false);
  assert.deepEqual(progress,before);
  assert.equal(exploration.updateV39GachaParty(progress,units,ids,{encounter}),true);
  assert.equal(progress.expedition.encounter,encounter);
  assert.equal(progress.expedition.loot,loot);
  assert.equal(progress.tickets,3);
  const loaded=save.parseV39GachaSave(save.serializeV39GachaSave({units,selectedId:first.id,mixedFusionSpecies:[],exploration:progress}));
  assert.deepEqual(loaded.exploration.expedition.partyIds,[replacement.id,second.id]);
  assert.deepEqual(loaded.exploration.expedition.encounter,encounter);
  assert.deepEqual(loaded.exploration.expedition.loot,loot);
  assert.deepEqual(exploration.getV39GachaParty(loaded.exploration,loaded.units).map(unit=>unit.id),[replacement.id,second.id]);
 }
 const freshProgress={clearedDepths:{},shrines:[]};
 assert.equal(exploration.createV39GachaEncounter({final:true},freshProgress,()=>0.5),null);
 assert.equal(exploration.createV39GachaEncounter({final:true},freshProgress,()=>0.5,{testMode:true})?.enemies[0]?.level,50);
 const {getV39EnemySpawnDefinitions,createV39EventEnemy}=await vite.ssrLoadModule('/src/v39/ai/v39-enemy-spawn.js');
 const {getGameDataRows}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
 const giantRows=getGameDataRows('出現敵').filter(row=>row.ID&&row.サブクラス?.split(',').some(name=>name.startsWith('ジャイアントフォーム_')));
 assert.equal(giantRows.length,10);
 const giantSkill=getGameDataRows('スキル一覧').find(row=>row.名前==='巨大化Ⅰ');
 assert.equal(giantSkill?.行動,'P');
 assert.equal(giantSkill?.SIZ,100);
 const giantDefinitions=new Map(Object.values(exploration.V39_GACHA_EXPLORATION.regions).flatMap(region=>getV39EnemySpawnDefinitions(region.terrain)).map(row=>[row.definitionId,row]));
 for(const row of giantRows){
   const def=giantDefinitions.get(row.ID)??getV39EnemySpawnDefinitions(row.出現地形).find(def=>def.definitionId===row.ID);
   if(row.出現数===0)continue;
   assert(def,row.ID);
   for(const level of new Set([def.minLevel,def.maxLevel])){
     const enemy=createV39EventEnemy({id:'giant-audit-'+row.ID,race:def.race,className:def.className,name:def.name,level,x:0,y:0,metadata:{sourceDefinitionId:def.definitionId},random:()=>.5});
     assert(enemy?.derivedCharacter?.ok,row.ID);
     const start=enemy.enemyClassGrowthStart;
     const levels={...enemy.prerequisiteClassLevels,[def.race]:start.raceLevels,[enemy.className]:start.classLevels};
     assert.equal(Object.values(levels).reduce((a,b)=>a+b,0),level,row.ID);
     const giant=def.composition.entries.find(entry=>entry.name==='ジャイアントフォーム');
     assert.equal(levels.ジャイアントフォーム??0,level===def.minLevel?giant.min:giant.max,row.ID);
     if(levels.ジャイアントフォーム)assert(enemy.derivedCharacter.passiveBaseSkillNames.includes('巨大化Ⅰ'),row.ID);
   }
 }
 const units=rules.drawV39GachaUnits({random:()=>0.1});
 assert.equal(units.length,20);
 let progress={units,selectedId:units[0].id,mixedFusionSpecies:['ベア','ウルフ','ホーク','スライム'],battle:null,pendingReward:''};
 {
  const json=save.serializeV39GachaSave(progress);
  assert.deepEqual(save.parseV39GachaSave(json),JSON.parse(json));
  assert.equal(save.parseV39GachaSave("{broken"),null);
  assert.equal(save.parseV39GachaSave(JSON.stringify({...progress,version:999})),null);
  assert.equal(save.parseV39GachaSave(JSON.stringify({...progress,version:1,units:[units[0],units[0]]})),null);
  const zero={...progress,units:units.map((u,i)=>i?u:{...u,hp:0,currentHp:0,ap:0,currentAp:0,state:"死亡"})};
  const restored=save.parseV39GachaSave(save.serializeV39GachaSave(zero));
  assert.equal(restored.units[0].hp,0);
  assert.equal(restored.units[0].ap,0);
  const original=globalThis.localStorage;
  const storage=new Map([["v39-gacha-battle-save-v1",json],["unrelated-save","preserve"]]);
  globalThis.localStorage={removeItem:key=>storage.delete(key)};
  try{
   assert.equal(save.clearV39GachaLegacySave(),true);
   assert.equal(storage.has("v39-gacha-battle-save-v1"),false);
   assert.equal(storage.get("unrelated-save"),"preserve");
  }finally{globalThis.localStorage=original;}
 }
 assert(save.writeV39GachaSave(progress));
 assert.deepEqual(save.readV39GachaSave().units.map(unit=>unit.id),units.map(unit=>unit.id));
 assert.equal(save.readV39GachaSave().exploration.starterConfirmed,true,'legacy roster opens the base');
 {
  const giant='ジャイアントフォーム',oldInsect='ジャイアントインセクト',oldAnimal='ラージビースト';
  const {applyV39DerivedCharacterData}=await vite.ssrLoadModule('/src/v39/unit/v39-character-derived-rules.js');
  const makeLegacy=(race,oldClass,id,exp)=>{
    const base=unit.buildV39UnitEntity({id,name:race,race,className:race,level:12,raceOnly:true,unitType:'通常ユニット'});
    const growth={levelsByClass:{[race]:7,[oldClass]:5},classExp:{[oldClass]:exp},baseLevel:7,baseExp:6};
    return {...base,level:12,prerequisiteClassLevels:{[oldClass]:5},fusionGrowth:growth,
      fusionAppearanceClass:oldClass,ap:0,currentAp:0,hp:0,currentHp:0,state:'死亡'};
  };
  const insect=makeLegacy('アント',oldInsect,'legacy-insect',23.5);
  const animal=makeLegacy('ベア',oldAnimal,'legacy-animal',0);
  const overlap={...insect,id:'legacy-overlap',prerequisiteClassLevels:{[oldInsect]:5,[giant]:2}};
  const human=unit.buildV39UnitEntity({id:'unrelated-giant',name:'ジャイアント',race:'ジャイアント',
    className:'ジャイアント',level:10,raceOnly:true,unitType:'通常ユニット'});
  const check=(restored,original,exp)=>{
    assert.equal(restored.level,original.level);
    assert.deepEqual(restored.prerequisiteClassLevels,{[giant]:5});
    assert.deepEqual(restored.fusionGrowth.levelsByClass,{[original.race]:7,[giant]:5});
    assert.deepEqual(restored.fusionGrowth.classExp,{[giant]:exp});
    assert.equal(restored.fusionAppearanceClass,giant);
    assert.equal(restored.ap,0);
    assert.equal(restored.hp,0);
  };
  const checkpoint={match:{state:{timeline:{turnNumber:2},players:[insect,animal].map(member=>({
    factionState:{units:[member],selectedUnitId:member.id}
  }))}}};
  const oldProgress={...progress,units:[insect,animal,overlap,human],selectedId:insect.id,
    battle:{rounds:[[animal]],roundIndex:0,members:[insect],selectedId:insect.id,checkpoint}};
  const originalJson=save.serializeV39GachaSave(oldProgress);
  const restored=save.parseV39GachaSave(originalJson);
  check(restored.units[0],insect,23.5);
  check(restored.units[1],animal,0);
  check(restored.battle.checkpoint.match.state.players[0].factionState.units[0],insect,23.5);
  assert.equal(restored.units[0].derivedCharacter.prerequisiteClassLevels[giant],5);
  assert.deepEqual(restored.units[2],JSON.parse(JSON.stringify(overlap)));
  assert.equal(restored.units[3].className,'ジャイアント');
  assert.deepEqual(save.parseV39GachaSave(save.serializeV39GachaSave(restored)),save.parseV39GachaSave(originalJson));
  assert.equal(insect.prerequisiteClassLevels[oldInsect],5);
  assert.equal(animal.fusionGrowth.classExp[oldAnimal],0);

  document.createElement=()=>({});
  document.head={appendChild(){}};
  let loaded;
  window.setV39GameState=state=>{loaded=state;};
  window.getV39GameState=()=>loaded;
  try{
    const worldSave=await vite.ssrLoadModule('/src/v39/core/v39-save-system.js');
    const oldWorld={format:'fantasy-strategy-v39',version:4,gameState:{players:[{id:'p',factionState:{
      units:[insect],facilityStorage:[{unit:animal}],soulStorage:[overlap],
      combatRuntime:{activeEffectsByUnitId:{sample:[
        {skillRow:{名前:'打ち倒す一撃',スタン:12,ノックバック:20}},
        {skillRow:{名前:'守りの去なし',スタン:12,怯み:0,ノックバック:20,体幹:0}},
        {skillRow:{名前:'守りの去なし',体幹:20}}
      ]}}
    }}]}};
    const imported=worldSave.importV39SaveJson(JSON.stringify(oldWorld));
    const faction=imported.players[0].factionState;
    check(applyV39DerivedCharacterData(faction.units[0]),insect,23.5);
    check(faction.facilityStorage[0].unit,animal,0);
    assert.deepEqual(faction.soulStorage[0].prerequisiteClassLevels,overlap.prerequisiteClassLevels);
    const rows=state=>state.players[0].factionState.combatRuntime.activeEffectsByUnitId.sample.map(effect=>effect.skillRow);
    const expected=[{名前:'打ち倒す一撃',怯み:12,体幹:20,効果:'吹き飛ばし'},
      {名前:'守りの去なし',怯み:0,体幹:0},{名前:'守りの去なし',体幹:20}];
    assert.deepEqual(rows(imported),expected);
    assert.equal(rows(oldWorld.gameState)[0].スタン,12);
    const broken=structuredClone(oldWorld);
    rows(broken.gameState)[1].ノックバック='invalid';
    assert.throws(()=>worldSave.importV39SaveJson(JSON.stringify(broken)),/sample\[1\]\.skillRow\.ノックバック/);
    assert.equal(window.getV39GameState(),imported);
    const exported=worldSave.exportV39SaveJson();
    const reimported=worldSave.importV39SaveJson(exported);
    assert(!exported.includes('"スタン":')&&!exported.includes('"ノックバック":'));
    assert.deepEqual(rows(reimported),[undefined,undefined,undefined],'本編の通常保存はスキル定義のスナップショットを省略する');
    check(reimported.players[0].factionState.units[0],insect,23.5);
  }finally{
    delete window.getV39GameState;
    delete window.setV39GameState;
    delete document.createElement;
    delete document.head;
  }
 }
 {
  const {createV39GachaEntry}=await vite.ssrLoadModule('/src/lib/v39-gacha-entry.js');
  const local=globalThis.localStorage;
  const key='v39-gacha-battle-save-v1',legacy=local.data.get(key);
  assert(legacy);
  let raw=null,denyRead=false,denyWrite=false,writes=0;
  globalThis.localStorage={
   getItem(id){if(id!==key)return local.getItem(id);if(denyRead)throw Error('blocked read');return raw;},
   setItem(id,value){assert.equal(id,key);if(denyWrite)throw Error('blocked write');writes++;raw=value;}
  };
  try{
   assert.equal(save.inspectV39GachaSave().status,'missing');
   for(const payload of ['{broken',JSON.stringify({...progress,version:999})]){
    raw=payload;
    assert.equal(save.inspectV39GachaSave().status,'error');
    assert.equal(save.replaceV39GachaSave(progress,()=>false),'cancelled');
    assert.equal(raw,payload);
   }
   raw=legacy;
   denyRead=true;
   assert.equal(save.inspectV39GachaSave().status,'error');
   denyRead=false;
   assert.equal(save.inspectV39GachaSave().status,'loaded');
   assert.equal(raw,legacy);
   const oldCombat=JSON.parse(legacy);
   oldCombat.units[0].techniques=[{source:{名前:'打ち倒す一撃',スタン:8,ノックバック:12}}];
   raw=JSON.stringify(oldCombat);
   const oldRaw=raw;
   const migrated=save.inspectV39GachaSave();
   assert.deepEqual(migrated.progress.units[0].techniques[0].source,{名前:'打ち倒す一撃',怯み:8,体幹:12,効果:'吹き飛ばし'});
   assert.equal(raw,oldRaw);
   assert.equal(writes,0);
   assert(!save.serializeV39GachaSave(migrated.progress).includes('"スタン":'));
   oldCombat.units[0].techniques[0].source.スタン=null;
   raw=JSON.stringify(oldCombat);
   const invalidRaw=raw;
   assert.match(save.inspectV39GachaSave().reason,/units\[0\]\.techniques\[0\]\.source\.スタン/);
   assert.equal(raw,invalidRaw);
   assert.equal(writes,0);
   raw=legacy;
   let isolated=false;
   const writer=save.createV39GachaSaver({isolated:()=>isolated});
   const stored=save.readV39GachaSave();
   const state={...stored,units:stored.units.slice(1),pendingReward:'報酬',exploration:{...stored.exploration,tickets:3}};
   denyWrite=true;
   assert.equal(writer.save(state),false);
   assert.equal(writer.failed,true);
   assert.equal(raw,legacy);
   assert.equal(writer.retry(),false);
   state.exploration.tickets=2; // The retry must write the captured snapshot.
   denyWrite=false;
   isolated=true;
   assert(writer.save({...stored,units:[]}));
   assert(writer.retry());
   assert.equal(writes,0);
   isolated=false;
   assert(writer.retry());
   assert.equal(writer.failed,false);
   assert(writer.retry());
   assert.equal(writes,1);
   const retried=save.readV39GachaSave();
   assert.equal(retried.exploration.tickets,3);
   assert.equal(retried.pendingReward,'報酬');
   assert.deepEqual(retried.units.map(unit=>unit.id),stored.units.slice(1).map(unit=>unit.id));
   assert.equal(save.replaceV39GachaSave({...stored,units:[]},()=>true),'saved');
   assert.equal(save.readV39GachaSave().units.length,0);
  }finally{globalThis.localStorage=local;}
  for(const battleKind of ['勝ち抜き','探索','検証']){
   let starts=0,valid=true,errors=0,resolve;
   const states=[];
   const entry=createV39GachaEntry(active=>states.push(active));
   const load=()=>new Promise(done=>{resolve=done;});
   const open=()=>starts++;
   const onError=()=>errors++;
   const run=callback=>entry.run(callback,()=>valid,open,onError);
   const first=run(load);
   assert(entry.pending,battleKind);
   assert.equal(await run(()=>{throw Error('duplicate load');}),false);
   entry.cancel();
   const stale=resolve;
   const second=run(load);
   stale();
   assert.equal(await first,false);
   assert(entry.pending);
   resolve();
   assert(await second);
   const invalid=run(load);
   valid=false;
   resolve();
   assert.equal(await invalid,false);
   assert.equal(starts,1);
   valid=true;
   assert.equal(await run(()=>Promise.reject(Error('offline'))),false);
   assert.equal(errors,1);
   assert.equal(entry.pending,false);
   assert(await run(()=>Promise.resolve()));
   assert.equal(starts,2);
   assert.deepEqual(states,[true,false,true,false,true,false,true,false,true,false]);
  }
 }
 const [testMode,fusion,fusionGrowth,fusionTargets]=await Promise.all([
  '/src/lib/v39-gacha-test.js','/src/lib/v39-monster-fusion.js',
  '/src/lib/v39-monster-fusion-growth.js','/src/lib/v39-gacha-fusion-recipes.js'
 ].map(path=>vite.ssrLoadModule(path)));
 {
  const recipeId='fusion-azure-dullahan';
  const make=(id,race,x,level,classLevels)=>({...unit.buildV39UnitEntity({
    id,race,className:race==='只人'?'ファイター':race,level,x,y:0,raceOnly:race!=='只人',isNamed:false,
    prerequisiteClassLevels:classLevels??{},
    ...(classLevels?{fusionGrowth:{baseLevel:level,levelsByClass:{[race]:level-Object.values(classLevels).reduce((a,b)=>a+b,0),...classLevels}}}:{})
  }),isMob:false});
  const actor=make('actor','只人',3,10);
  const main=make('dullahan','ゾンビ',0,20,{デュラハン:10});
  const fire=make('fire','フレイムエレメンタル',1,10);
  const ghost=make('ghost','ゴースト',2,10);
  const nonFire=make('ice','フロストエレメンタル',1,10);
  for(const mode of ['facility','prebattle']){
    const state={gachaPreparation:mode==='prebattle',activePlayerId:'p',activeWorldId:'surface',
      timeline:{phase:'player',turnNumber:1},territoryOwnerByTile:{'0,0':'p','1,0':'p','2,0':'p','3,0':'p'},
      facilitiesByTile:{'3,0':['魔獣研究所']},players:[{id:'p',factionState:{units:[main,fire,ghost,nonFire,actor]}}]};
    const request={playerId:'p',mode,recipeId,actorId:actor.id,materialIds:[main.id,fire.id,ghost.id]};
    assert(!fusion.executeV39MonsterFusion(state,{...request,materialIds:[main.id,nonFire.id,ghost.id]}).ok);
    assert(!fusion.executeV39MonsterFusion(state,{...request,materialIds:[main.id,fire.id]}).ok);
    const lower={...state,players:[{id:'p',factionState:{units:[make(main.id,'ゾンビ',0,20,{デュラハン:9}),fire,ghost,actor]}}]};
    assert.match(fusion.executeV39MonsterFusion(lower,request).reason,/デュラハン Lv10/);
    if(mode==='prebattle')assert(fusion.getV39AvailableGachaFusionRecipes(state,'p').some(recipe=>recipe.id===recipeId));
    const result=fusion.executeV39MonsterFusion(state,request);
    assert(result.ok,result.reason);
    assert.equal(result.created.name,'蒼炎のデュラハン');
    assert.equal(result.created.race,'蒼炎のデュラハン');
    assert.deepEqual(fusionGrowth.collectV39FusionClassLevels(result.created),{ゾンビ:10,デュラハン:10,蒼炎のデュラハン:4});
    assert(!result.state.players[0].factionState.units.some(unit=>[main.id,fire.id,ghost.id].includes(unit.id)));
  }
 }
 {
  const giant='ジャイアントフォーム',titan='タイタンフォーム';
  const giantOoze='ジャイアントウーズ',titanOoze='タイタンウーズ';
  const recruit=(id,race,x,level,giantLevel=0,giantClass=giant)=>{
    const className=race==='只人'?'ファイター':race==='巨人'?'ジャイアント':race;
    return unit.buildV39UnitEntity({id,name:race,race,className,level,x,y:0,worldId:'surface',
      raceOnly:race===className,isNamed:false,unitType:'通常ユニット',
      prerequisiteClassLevels:giantLevel?{[giantClass]:giantLevel}:{},
      classGrowthStart:{level,raceLevels:level-giantLevel,classLevels:0}});
  };
  const actor=recruit('form-operator','只人',2,10);
  const material=recruit('form-material','巨人',1,1);
  const other=recruit('form-other','アント',1,12,1);
  const large=recruit('form-large','ブラキオサウルス',1,30);
  const atSize=siz=>({...large,status:{...large.status,SIZ:siz}});
  const wolf=recruit('form-wolf','ウルフ',0,10);
  const grownWolf=recruit('form-grown','ウルフ',0,20,10);
  assert.equal(fusionGrowth.getV39SizeFormFusionOutcomes(wolf,atSize(499)).length,0);
  assert.equal(fusionGrowth.getV39SizeFormFusionOutcomes(wolf,atSize(500))[0]?.className,giant);
  assert.equal(fusionGrowth.getV39SizeFormFusionOutcomes(grownWolf,atSize(499)).length,0);
  assert.equal(fusionGrowth.getV39SizeFormFusionOutcomes(grownWolf,atSize(500))[0]?.className,titan);
  const slime=recruit('form-slime','スライム',0,20);
  const grownSlime=recruit('form-ooze','スライム',0,30,10,giantOoze);
  assert.equal(fusionGrowth.getV39SizeFormFusionOutcomes(slime,atSize(500))[0]?.className,giantOoze);
  assert.equal(fusionGrowth.getV39SizeFormFusionOutcomes(grownSlime,atSize(500))[0]?.className,titanOoze);
  const inherited=fusionGrowth.calculateV39MonsterFusionGrowth({materials:[recruit('ordinary','ウルフ',0,10),other]});
  assert(inherited.ok&&!inherited.levelsByClass[giant]);
  for(const mode of ['facility','prebattle']){
    for(const main of [
      {...recruit('form-main','只人',0,1),isNamed:true},
      recruit('form-main','ウルフ',0,15)
    ]){
      const state={gachaPreparation:mode==='prebattle',activePlayerId:'p',activeWorldId:'surface',
        timeline:{phase:'player',turnNumber:1},territoryOwnerByTile:{'0,0':'p','1,0':'p','2,0':'p'},
        facilitiesByTile:{'2,0':['魔獣研究所']},players:[{id:'p',factionState:{units:[main,other,material,actor]}}]};
      const recipeId=mode==='prebattle'?fusion.V39_GACHA_MUTATION_FUSION_ID:fusion.V39_EVOLUTION_FUSION_ID;
      const request={playerId:'p',mode,recipeId,actorId:actor.id,materialIds:[main.id,material.id],
        outcomeId:`size-form:${giant}`};
      assert(!fusion.executeV39MonsterFusion(state,{...request,materialIds:[main.id,other.id]}).ok);
      if(mode==='prebattle'){
        const target=fusion.getV39AvailableGachaMutationTargets(state,'p',main.id)[0];
        assert.deepEqual(target.outcomes.find(outcome=>outcome.id===request.outcomeId)?.subIds,[material.id]);
        const expOnly=fusion.inspectV39MonsterFusion(state,{...request,outcomeId:''});
        assert(!expOnly.outcomes.some(outcome=>outcome.id===request.outcomeId));
      }
      const result=fusion.executeV39MonsterFusion(state,request);
      assert(result.ok,result.reason);
      const {created}=result;
      assert.equal(created.id,main.id);
      assert.equal(created.race,main.race);
      assert.equal(created.className,main.className);
      assert(fusionGrowth.collectV39FusionClassLevels(created)[giant]>0);
      assert.deepEqual(result.state.players[0].factionState.units.map(unit=>unit.id),[main.id,other.id,actor.id]);
    }
    const growing=recruit('form-main','ウルフ',0,19,9);
    const largeMaterial=recruit('form-material','巨人',1,20,10);
    const state={gachaPreparation:mode==='prebattle',activePlayerId:'p',activeWorldId:'surface',
      timeline:{phase:'player',turnNumber:1},territoryOwnerByTile:{'0,0':'p','1,0':'p','2,0':'p'},
      facilitiesByTile:{'2,0':['魔獣研究所']},players:[{id:'p',factionState:{units:[growing,largeMaterial,actor]}}]};
    const recipeId=mode==='prebattle'?fusion.V39_GACHA_MUTATION_FUSION_ID:fusion.V39_EVOLUTION_FUSION_ID;
    const request={playerId:'p',mode,recipeId,actorId:actor.id,materialIds:[growing.id,material.id]};
    const titanRequest={...request,outcomeId:`size-form:${titan}`};
    assert.equal(fusion.executeV39MonsterFusion(state,titanRequest).ok,false);
    const trained=fusion.executeV39MonsterFusion(state,{...request,outcomeId:`size-form:${giant}`});
    assert(trained.ok,trained.reason);
    assert.equal(fusionGrowth.collectV39FusionClassLevels(trained.created)[giant],10);
    const remaining=trained.state.players[0].factionState.units;
    remaining.push({...material,status:{...material.status,SIZ:499}});
    assert.equal(fusion.executeV39MonsterFusion(trained.state,titanRequest).ok,false);
    remaining[remaining.length-1]=atSize(500);
    const fromLarge=fusion.executeV39MonsterFusion(trained.state,{...titanRequest,materialIds:[growing.id,large.id]});
    assert(fromLarge.ok,fromLarge.reason);
    remaining[remaining.length-1]=other;
    const result=fusion.executeV39MonsterFusion(trained.state,{...titanRequest,materialIds:[growing.id,other.id]});
    assert(result.ok,result.reason);
    const levels=fusionGrowth.collectV39FusionClassLevels(result.created);
    assert.equal(levels[giant],10);
    assert(levels[titan]>0);
    assert.equal(result.created.id,growing.id);

    const slime=recruit('form-slime','スライム',0,10);
    const slimeAtNine=recruit('form-slime','スライム',0,19,9,giantOoze);
    const slimeAtTen=recruit('form-slime','スライム',0,20,10,giantOoze);
    const executeOoze=(main,sub,wanted)=>fusion.executeV39MonsterFusion(
      {...state,players:[{id:'p',factionState:{units:[main,sub,actor]}}]},
      {...request,materialIds:[main.id,sub.id],outcomeId:`size-form:${wanted}`});
    const highGiant=recruit('form-plain-giant','巨人',1,30);
    const highOoze=recruit('form-ooze','スライム',1,30,10,giantOoze);
    assert.match(executeOoze(slime,material,giantOoze).reason,/総合Lv20以上/);
    const firstForm=executeOoze(slime,highGiant,giantOoze);
    assert(firstForm.ok,firstForm.reason);
    const firstLevels=fusionGrowth.collectV39FusionClassLevels(firstForm.created);
    assert(firstLevels[giantOoze]>0&&!firstLevels[giant]);
    assert.equal(executeOoze(slimeAtNine,highOoze,titanOoze).ok,false);
    const largeOoze=executeOoze(slimeAtTen,atSize(500),titanOoze);
    assert(largeOoze.ok,largeOoze.reason);
    assert.match(executeOoze(slimeAtTen,other,titanOoze).reason,/総合Lv30以上/);
    const finalForm=executeOoze(slimeAtTen,highOoze,titanOoze);
    assert(finalForm.ok,finalForm.reason);
    const finalLevels=fusionGrowth.collectV39FusionClassLevels(finalForm.created);
    assert.equal(finalLevels[giantOoze],10);
    assert(finalLevels[titanOoze]>0&&!finalLevels[titan]);
  }
  const legacySlime=recruit('legacy-form-slime','スライム',0,19,9);
  const [oozeGrowth]=fusionGrowth.getV39SizeFormFusionOutcomes(legacySlime,material);
  const upgraded=fusionGrowth.applyV39GachaFusionOutcome(legacySlime,[material],oozeGrowth);
  const converted=fusionGrowth.collectV39FusionClassLevels(upgraded);
  assert.equal(converted[giantOoze],10);
  assert(!converted[giant]);
 }
 {
  const {findV39FusionMaterialAssignment,getV39FusionLevelRequirement}=await vite.ssrLoadModule('/src/lib/v39-fusion-level-requirements.js');
  const summon=(race,level,x,giantLevel=0)=>({
    ...unit.buildV39UnitEntity({id:`fusion-level-${x}`,name:race,race,className:race,level,x,y:0,worldId:'surface',
      raceOnly:true,isNamed:false,unitType:'通常ユニット',
      prerequisiteClassLevels:giantLevel?{ジャイアントフォーム:giantLevel}:{},
      classGrowthStart:{level,raceLevels:level-giantLevel,classLevels:0}}),level
  });
  const actor=summon('ベア',10,3);
  const minimum=getV39FusionLevelRequirement([],[],undefined,4);
  assert.equal(minimum.minimum,30);
  assert.equal(getV39FusionLevelRequirement([],[],undefined).issue,'合体先クラスのTierを確認できません');
  assert.equal(getV39FusionLevelRequirement([{名前:'固有',Tire:3}],['固有'],undefined,4).minimum,20);
  const higher={id:'high',level:30},lower={id:'low',level:29};
  assert.deepEqual(findV39FusionMaterialAssignment([[lower,higher],[lower]],minimum),[higher,lower]);
  assert.equal(findV39FusionMaterialAssignment([[higher],[higher,lower],[lower]],minimum),null);
  for(const [name,species] of [
    ['バイコーン',['ホース','デヴィル']],
    ['リジェネゴーレム',['フレッシュゴーレム','レヴナント','スライム']]
  ]){
    for(const mode of ['facility','prebattle']){
      for(const subLevel of [19,20]){
        const materials=species.map((race,index)=>summon(race,index===1?subLevel:19,index));
        const roster=[...materials,actor];
        const state={gachaPreparation:mode==='prebattle',activePlayerId:'p',activeWorldId:'surface',
          timeline:{phase:'player',turnNumber:1},facilitiesByTile:{'3,0':['魔獣研究所']},
          territoryOwnerByTile:Object.fromEntries(roster.map(unit=>[`${unit.x},0`,'p'])),
          players:[{id:'p',factionState:{units:roster}}]};
        const recipe=fusion.getV39FusionRecipes(state).find(row=>row.合成結果===name);
        const request={playerId:'p',actorId:actor.id,mode,recipeId:recipe.id,materialIds:materials.map(unit=>unit.id)};
        const check=fusion.inspectV39MonsterFusion(state,request);
        assert.equal(check.levelRequirement.minimum,0);
        assert.equal(check.available,true,`${name} ${mode}: ${check.reasons.join(' / ')}`);
        if(mode==='prebattle'){
          const offers=fusion.getV39AvailableGachaFusionRecipes(state,'p');
          assert.equal(offers.some(row=>row.id===recipe.id),true);
          const allOffers=fusion.getV39AvailableGachaFusionRecipes(state,'p',undefined,{includeLevelBlocked:true});
          assert.equal(Boolean(allOffers.find(row=>row.id===recipe.id)?.levelFailure),false);
        }
        const unchanged=structuredClone(state);
        const result=fusion.executeV39MonsterFusion(state,request);
        assert.equal(result.ok,true,result.reason);
        assert.deepEqual(state,unchanged);
      }
    }
  }
  window.isV39TestMode=()=>true;
  try{
    for(const [name,required,mainRace,subRace] of [
      ['ミュルメコレオ',5,'アント','ライオン'],['ベビリス',9,'スパイダー','デヴィル']
    ]){
      for(const mode of ['facility','prebattle']){
        for(const classLevel of [required-1,required]){
          const main=summon(mainRace,10,0,classLevel),sub=summon(subRace,20,1,required);
          const state={gachaPreparation:mode==='prebattle',activePlayerId:'p',activeWorldId:'surface',
            timeline:{phase:'player',turnNumber:1},facilitiesByTile:{'3,0':['魔獣研究所']},
            territoryOwnerByTile:{'0,0':'p','1,0':'p','3,0':'p'},
            players:[{id:'p',factionState:{units:[main,sub,{...actor,fusionTestFixture:true}]}}]};
          const recipe=fusion.getV39FusionRecipes(state).find(row=>row.合成結果===name);
          const request={playerId:'p',actorId:actor.id,mode,recipeId:recipe.id,materialIds:[main.id,sub.id]};
          const available=classLevel===required;
          const check=fusion.inspectV39MonsterFusion(state,request);
          assert.equal(check.mainClassRequirement.level,required);
          assert.equal(check.available,available,check.reasons.join(' / '));
          if(mode==='prebattle'){
            const offers=fusion.getV39AvailableGachaFusionRecipes(state,'p');
            assert.equal(offers.some(row=>row.id===recipe.id),available);
          }
          const result=fusion.executeV39MonsterFusion(state,request);
          assert.equal(result.ok,available,result.reason);
          if(!available)assert.match(result.reason,/メイン素材にジャイアントフォーム/);
          if(mode==='prebattle'&&!available){
            const supplied=testMode.prepareV39GachaTestRecipeMaterials(check.slots,[main,sub],request.materialIds,0,[],check.mainClassRequirement);
            assert.equal(supplied.added.length,1);
            assert.equal(fusionGrowth.collectV39FusionClassLevels(supplied.added[0]).ジャイアントフォーム,required);
          }
        }
      }
    }
  }finally{delete window.isV39TestMode;}
 }
 {
  const recruit=name=>unit.buildV39UnitEntity({id:name,name,race:name,className:name,level:10,raceOnly:true,unitType:'通常ユニット'});
  const bear=recruit('ベア'), earth=recruit('アースエレメンタル'), frost=recruit('フロストエレメンタル');
  const stoneClass='ストーンアニマル', frostClass='フロストアニマル';
  const stone=fusionGrowth.getV39GachaFusionOutcomes(bear,earth).find(row=>row.className===stoneClass);
  assert(stone);
  const stonyBear=fusionGrowth.applyV39GachaFusionOutcome(bear,[earth],stone,stoneClass);
  stonyBear.fusionGrowth.classExp[stoneClass]=37;
  const fusionOptions=fusionGrowth.getV39GachaFusionOutcomes(stonyBear,frost);
  const evolutionOptions=fusion.getV39EvolutionFusionOutcomes({},stonyBear,frost);
  for(const options of [fusionOptions,evolutionOptions]){
    assert(options.some(row=>row.id==='keep:'+stoneClass));
    const replacement=options.find(row=>row.previous===stoneClass&&row.className===frostClass);
    assert(replacement);
    assert(!options.some(row=>row.id==='add:'+frostClass));
    const result=fusionGrowth.applyV39GachaFusionOutcome(stonyBear,[frost],replacement,frostClass,{targetLevel:replacement.targetLevel});
    assert.deepEqual(fusionGrowth.collectV39FusionClassLevels(result),{ベア:10,[frostClass]:4});
    assert.deepEqual(result.fusionGrowth.classExp,{[frostClass]:37});
  }
  assert.equal(fusionGrowth.applyV39GachaFusionOutcome(stonyBear,[frost],{id:'add:'+frostClass,className:frostClass},frostClass),null);

  const {grantV39UnitExperience,resolveV39UnitExpDisplay}=await vite.ssrLoadModule('/src/lib/v39-unit-experience.js');
  const tiger=unit.buildV39UnitEntity({
    id:'spark-tiger',name:'タイガー',race:'タイガー',className:'タイガー',level:15,
    raceOnly:true,isMob:true,isNamed:false,unitType:'通常ユニット',
    fusionGrowth:{levelsByClass:{タイガー:10,スパークアニマル:5},baseLevel:10,gachaLevelCap:15,classExp:{スパークアニマル:0}}
  });
  const flame=recruit('フレイムエレメンタル'), air=recruit('エアエレメンタル');
  const roster=[tiger,...[flame,air,frost].map(material=>({...material,isNamed:false}))];
  const state={gachaPreparation:true,activePlayerId:'p',activeWorldId:'surface',gachaExploration:true,
    timeline:{phase:'player',turnNumber:1},players:[{id:'p',factionState:{units:roster}}]};
  const available=fusion.getV39AvailableGachaMutationTargets(state,'p',tiger.id);
  assert(available[0]?.outcomes.some(row=>row.id==='animal-spark:keep:スパークアニマル'));
  for(const [outcomeId,materialIds,expected] of [
    ['base',[tiger.id,frost.id],{タイガー:10,スパークアニマル:5}],
    ['animal-spark:keep:スパークアニマル',[tiger.id,flame.id,air.id],{タイガー:10,スパークアニマル:9}]
  ]){
    const recipeId=outcomeId==='base'?fusion.V39_GACHA_EXP_FUSION_ID:fusion.V39_GACHA_MUTATION_FUSION_ID;
    const request={playerId:'p',mode:'prebattle',recipeId,outcomeId,materialIds};
    const result=fusion.executeV39MonsterFusion(state,request);
    assert(result.ok,`${outcomeId}: ${result.reason}`);
    assert.deepEqual(result.created.fusionGrowth.levelsByClass,expected);
  }
  const lion=unit.buildV39UnitEntity({
    id:'flame-lion',name:'ライオン',race:'ライオン',className:'ライオン',level:16,
    raceOnly:true,isMob:true,isNamed:false,unitType:'通常ユニット',
    fusionGrowth:{levelsByClass:{ライオン:14,フレイムアニマル:2},baseLevel:14,classExp:{フレイムアニマル:0}}
  });
  const lionBase={id:'base',className:'ライオン'};
  const grownLion=fusionGrowth.applyV39GachaFusionOutcome(lion,[frost],lionBase,'',{targetLevel:18});
  assert.deepEqual(grownLion.fusionGrowth.levelsByClass,{ライオン:10,フレイムアニマル:6});
  assert.equal(grownLion.fusionGrowth.baseLevel,16);
  const overflowLion=fusionGrowth.applyV39GachaFusionOutcome(grownLion,[frost],lionBase,'',{targetLevel:27});
  assert.deepEqual(overflowLion.fusionGrowth.levelsByClass,{ライオン:10,フレイムアニマル:7});
  const flameOutcome={id:'keep:フレイムアニマル',className:'フレイムアニマル'};
  const flameOverflow=fusionGrowth.applyV39GachaFusionOutcome(grownLion,[flame],flameOutcome,'',{targetLevel:27});
  assert.deepEqual(flameOverflow.fusionGrowth.levelsByClass,{ライオン:12,フレイムアニマル:15});

  const maxBear=grantV39UnitExperience({...bear,isNamed:false},1_000_000).unit;
  assert.equal(maxBear.level,15);
  const zombie=recruit('ゾンビ');
  const skeleton=recruit('スケルトン');
  const {resolveAnimalArtworkReference}=await vite.ssrLoadModule('/src/lib/animal-artwork-config.js');
  for(const options of [fusionGrowth.getV39GachaFusionOutcomes(stonyBear,zombie),fusion.getV39EvolutionFusionOutcomes({},stonyBear,zombie)]){
    const change=options.find(row=>row.previous===stoneClass&&row.className==='ゾンビ');
    assert(change);
    const zombified=fusionGrowth.applyV39GachaFusionOutcome(stonyBear,[zombie],change,'',{targetLevel:change.targetLevel});
    assert.deepEqual(zombified.fusionGrowth.levelsByClass,{ベア:10,ゾンビ:4});
    assert.deepEqual(zombified.fusionGrowth.classExp,{ゾンビ:37});
    assert.deepEqual(resolveAnimalArtworkReference(zombified),resolveAnimalArtworkReference({race:'ベア',className:'ゾンビ'}));
    assert.equal(fusionGrowth.applyV39GachaFusionOutcome(stonyBear,[zombie],{className:'ゾンビ'},''),null);

    for(const [material,nextClass] of [[skeleton,'スケルトン'],[earth,stoneClass]]){
      const replacement=fusionGrowth.getV39GachaFusionOutcomes(zombified,material)
        .find(row=>row.previous==='ゾンビ'&&row.className===nextClass);
      assert(replacement);
      const next=fusionGrowth.applyV39GachaFusionOutcome(zombified,[material],replacement,nextClass);
      assert.deepEqual(next.fusionGrowth.levelsByClass,{ベア:10,[nextClass]:6});
      assert.deepEqual(next.fusionGrowth.classExp,{[nextClass]:37});
      assert.deepEqual(resolveAnimalArtworkReference(next),resolveAnimalArtworkReference({race:'ベア',className:nextClass}));
    }
  }
  assert(!fusionGrowth.getV39GachaFusionOutcomes(maxBear,zombie).some(row=>row.id==='base'));
  const zombieOutcome=fusionGrowth.getV39GachaFusionOutcomes(maxBear,zombie).find(row=>row.id==='undead:ゾンビ');
  const normalOutcome=fusion.getV39EvolutionFusionOutcomes({},maxBear,zombie).find(row=>row.id==='undead:ゾンビ');
  for(const outcome of [zombieOutcome,normalOutcome]){
    assert(outcome);
    const result=fusionGrowth.applyV39GachaFusionOutcome(maxBear,[zombie],outcome,'',{targetLevel:outcome.targetLevel});
    assert.equal(result.level,16);
    assert.deepEqual(result.fusionGrowth.levelsByClass,{ベア:10,ゾンビ:6});
    const veteran=unit.buildV39UnitEntity({
      id:result.id,name:result.name,race:result.race,className:result.className,level:27,
      raceOnly:true,isMob:true,isNamed:false,unitType:'通常ユニット',
      prerequisiteClassLevels:{ゾンビ:12},
      fusionGrowth:{...result.fusionGrowth,levelsByClass:{ベア:15,ゾンビ:12},baseLevel:15}
    });
    const ghoulOutcome={id:'test-ghoul',className:'グール'};
    const ghoulBear=fusionGrowth.applyV39GachaFusionOutcome(veteran,[zombie],ghoulOutcome,'',{targetLevel:29});
    assert.equal(ghoulBear.level,28);
    assert.deepEqual(ghoulBear.fusionGrowth.levelsByClass,{ベア:10,ゾンビ:10,グール:8});
    veteran.fusionGrowth.gachaLevelCap=15;
    const oldSave=JSON.parse(JSON.stringify(veteran));
    const reinforced=fusionGrowth.applyV39GachaFusionOutcome(oldSave,[zombie],outcome,'',{targetLevel:80});
    assert.equal(reinforced.level,30);
    assert.deepEqual(reinforced.fusionGrowth.levelsByClass,{ベア:15,ゾンビ:15});
    assert.equal(resolveV39UnitExpDisplay(oldSave).atLimit,true);
    const trained=grantV39UnitExperience(oldSave,1_000_000).unit;
    assert.equal(trained.level,27);
    assert.deepEqual(trained.fusionGrowth.levelsByClass,{ベア:15,ゾンビ:12});
    assert.equal(resolveV39UnitExpDisplay(trained).atLimit,true);
    assert.equal(grantV39UnitExperience(trained,1000).amount,0);
  }
 }
 {
  const recipeRow=getGameDataRows('モンスター合成').find(row=>row.合成結果==='フェンリル');
  const originalStatus=recipeRow.状態;
  const frost='フロストアニマル', moon='ムーンアニマル';
  const recruit=(id,race,requiredClass,x)=>unit.buildV39UnitEntity({
    id,name:race,race,className:race,level:30,raceOnly:true,isMob:false,isNamed:false,unitType:'通常ユニット',x,y:0,worldId:'surface',
    prerequisiteClassLevels:requiredClass?{[requiredClass]:2}:{},
    classGrowthStart:{level:30,raceLevels:requiredClass?28:30,classLevels:0}
  });
  const main=recruit('frost-wolf','ウルフ',frost,0), sub=recruit('moon-bear','ベア',moon,1);
  const plain=recruit('plain-bear','ベア','',2);
  const factionState={units:[main,sub,plain]};
  const state={activePlayerId:'p',activeWorldId:'surface',timeline:{phase:'player',turnNumber:1},
    territoryOwnerByTile:{'0,0':'p','1,0':'p','2,0':'p'},facilitiesByTile:{'2,0':['魔獣研究所']},players:[{id:'p',factionState}]};
  const gachaState={...state,gachaPreparation:true};
  assert(!fusion.getV39FusionRecipes(gachaState).some(row=>row.合成結果==='フェンリル'));
  try{
    recipeRow.状態='確定';
    const recipe=fusion.getV39FusionRecipes(gachaState).find(row=>row.合成結果==='フェンリル');
    assert.deepEqual(recipe.sharedClasses,[frost,moon]);
    for(const [scenario,mode] of [[state,'facility'],[gachaState,'prebattle']]){
      const request={playerId:'p',actorId:plain.id,recipeId:recipe.id,mode,materialIds:[main.id,sub.id]};
      const check=fusion.inspectV39MonsterFusion(scenario,request);
      assert(check.available,check.reasons.join(' / '));
      assert.deepEqual(check.slots,['ウルフ','派生クラス']);
      assert(check.preview.fusionGrowth.levelsByClass[frost]>0);
      assert.equal(check.preview.fusionGrowth.levelsByClass.ジャイアントフォーム,10);
      assert(check.preview.fusionGrowth.levelsByClass.タイタンフォーム>0);
      const made=fusion.executeV39MonsterFusion(scenario,request);
      assert(made.ok,made.reason);
      assert.deepEqual(made.state.players[0].factionState.units.map(u=>u.id).sort(),[made.created.id,plain.id].sort());
      for(const invalid of [[main.id,plain.id],[main.id,main.id],[sub.id,main.id]]) {
        assert.equal(fusion.inspectV39MonsterFusion(scenario,{...request,materialIds:invalid}).available,false);
      }
    }
    assert(fusion.getV39AvailableGachaFusionRecipes(gachaState,'p').some(row=>row.id===recipe.id));
    const prepared=testMode.prepareV39GachaTestRecipeMaterials(['ウルフ','派生クラス'],[],[],0,recipe.sharedClasses);
    assert.equal(prepared.added.length,2);
    assert.deepEqual(fusion.matchV39SharedFusionClasses(recipe,prepared.added),[frost,moon]);
  }finally{recipeRow.状態=originalStatus;}
 }
 {
  const armor='エヴォリューション・アーマー',fang='エヴォリューション・ファング';
  const recruit=(name,x,extra={})=>unit.buildV39UnitEntity({
    id:name,name,race:name,className:name,x,y:0,worldId:'surface',level:10,
    raceOnly:true,isNamed:false,unitType:'通常ユニット',...extra
  });
  const centipede=recruit('センティピード',0,{prerequisiteClassLevels:{ジャイアントフォーム:1},
    classGrowthStart:{level:10,raceLevels:9,classLevels:0}});
  const bear=recruit('ベア',1);
  const firstArmor=fusionGrowth.getV39GachaFusionOutcomes(centipede,bear).find(row=>row.className===armor);
  const armored=fusionGrowth.applyV39GachaFusionOutcome(centipede,[bear],firstArmor,armor);
  armored.fusionGrowth.classExp[armor]=37;
  const mutation=fusionGrowth.getV39GachaFusionOutcomes(armored,bear);
  const upgrade=mutation.find(row=>row.className===armor);
  const reinforced=fusionGrowth.applyV39GachaFusionOutcome(armored,[bear],upgrade,armor);
  assert.equal(reinforced.fusionGrowth.levelsByClass[armor],4);
  for(const options of [mutation,fusion.getV39EvolutionFusionOutcomes({},armored,bear)]){
    const replacement=options.find(row=>row.className===fang);
    assert.equal(replacement.previous,armor);
    assert.equal(replacement.label,'装甲から牙へ変更');
    assert(!fusionGrowth.getV39GachaFusionAppearanceClasses(armored,replacement).includes(armor));
    const result=fusionGrowth.applyV39GachaFusionOutcome(armored,[bear],replacement,fang,{targetLevel:replacement.targetLevel});
    assert.equal(result.level,14);
    assert.equal(result.fusionGrowth.levelsByClass[fang],4);
    assert(!Object.hasOwn(result.fusionGrowth.levelsByClass,armor));
    assert.deepEqual(result.fusionGrowth.classExp,{[fang]:37});
  }
  assert.equal(fusionGrowth.applyV39GachaFusionOutcome(armored,[bear],{id:'body:'+fang,className:fang},fang),null);
  const row=getGameDataRows('モンスター合成').find(item=>item.合成結果==='ベビリス');
  const previous={状態:row.状態,ボーナスクラス:row.ボーナスクラス};
  try{
    Object.assign(row,{状態:'確定',ボーナスクラス:[fang,armor].join(',')});
    const spider=recruit('スパイダー',0,{level:30,prerequisiteClassLevels:{ジャイアントフォーム:9},
      classGrowthStart:{level:30,raceLevels:21,classLevels:0}}),devil=recruit('デヴィル',1);
    const state={gachaPreparation:true,gachaTestMode:true,activePlayerId:'p',timeline:{phase:'player',turnNumber:1},
      players:[{id:'p',factionState:{units:[spider,devil]}}]};
    const recipe=fusion.getV39FusionRecipes(state).find(recipe=>recipe.合成結果==='ベビリス');
    const result=fusion.executeV39MonsterFusion(state,{playerId:'p',mode:'prebattle',recipeId:recipe.id,materialIds:[spider.id,devil.id]});
    assert(result.ok,result.reason);
    assert(result.created.fusionGrowth.levelsByClass.エヴォリューション・クロー>0&&result.created.fusionGrowth.levelsByClass[fang]>0);
  }finally{Object.assign(row,previous);}
 }
 const normalStorage=[...localStorage.data];
 const {buildV39MonsterCatalog}=await vite.ssrLoadModule('/src/v39/ui/v39-monster-catalog.js');
 const catalog=buildV39MonsterCatalog();
 for(const [name,race] of [['ウルフ','ウルフ'],['ベビリス','スパイダー']]){
   const monster=catalog.find(entry=>entry.name===name);
   assert(monster.artworkUnits.some(form=>form.race===race&&form.sourceDefinitionId));
 }
 assert(catalog.some(entry=>entry.name==='モササウルス'&&entry.family==='動物'));
 assert(!catalog.some(entry=>entry.family==='恐竜'));
 const sandbox=testMode.createV39GachaTestProgress();
 assert(sandbox.exploration.starterConfirmed&&sandbox.exploration.tickets>0);
 assert(sandbox.units.length>100);
 for(const [name,level] of [['スライム',5],['モーフスライム',15],['ニョグタ',15],['タイタンウーズ',30]]){
   const sample=sandbox.units.find(member=>member.name===name);
   assert.equal(sample.level,level);
   if(['スライム','モーフスライム'].includes(name))continue;
   const skill=name==='ニョグタ'?'分裂':'大量分裂';
   const match=createV39GachaMatch([sample],sample.id,sandbox.units[0],()=>{});
   const action=match.actions(0).find(row=>row.名前===skill);
   assert(action&&match.canAim(0,action),name+' '+skill);
   assert(match.attack(0,action,match.active(0).x,[Math.floor(sample.hp/2)]),name);
 }
 assert.equal(exploration.getV39GachaParty(sandbox.exploration,sandbox.units).length,6);
 assert(sandbox.exploration.inventory.some(row=>row.name==='長剣'&&row.count>=2));
 const sandboxRoster=[...sandbox.units];
 for(const {id,units:definitions} of testMode.V39_GACHA_TEST_PRESETS){
  const materials=testMode.buildV39GachaTestMaterials(id,sandboxRoster);
  sandboxRoster.push(...materials);
  sandboxRoster.push(...testMode.buildV39GachaTestMaterials(id,sandboxRoster));
  assert.deepEqual(materials.map(unit=>unit.level),definitions.map(unit=>unit.level));
  assert.equal(new Set(sandboxRoster.map(unit=>unit.id)).size,sandboxRoster.length);
  if(id==='slime')assert(fusionTargets.getV39GachaBaseClassOutcomes(...materials).some(row=>row.label==='ラヴァスライム'));
  if(id==='insect')assert(fusionGrowth.getV39GachaFusionOutcomes(...materials).some(row=>row.className==='エヴォリューション・クロー'));
  if(id==='bicorn'){
   const factionState={units:materials.map((unit,x)=>({...unit,x,y:0,worldId:'surface'}))};
   const state={gachaPreparation:true,gachaExploration:true,activePlayerId:'gacha-player',activeWorldId:'surface',
    timeline:{phase:'player',turnNumber:1},players:[{id:'gacha-player',factionState}]};
   assert(fusion.getV39AvailableGachaFusionRecipes(state,'gacha-player').some(row=>row.合成結果==='バイコーン'));
   const recipe=fusion.getV39FusionRecipes(state).find(row=>row.合成結果==='バイコーン');
   const supplied=testMode.prepareV39GachaTestRecipeMaterials(['ホース','デヴィル'],[],[]);
   assert.deepEqual(supplied.added.map(unit=>unit.level),[10,10]);
   const testUnits=supplied.added.map((unit,x)=>({...unit,x,y:0,worldId:'surface'}));
   const lowLevelState={...state,players:[{id:'gacha-player',factionState:{units:testUnits}}]};
   const request={playerId:'gacha-player',mode:'prebattle',recipeId:recipe.id,materialIds:supplied.materialIds};
   assert.equal(fusion.inspectV39MonsterFusion(lowLevelState,request).available,true);
   const playableTestState={...lowLevelState,gachaTestMode:true};
   assert(fusion.inspectV39MonsterFusion(playableTestState,request).available);
   assert(fusion.getV39AvailableGachaFusionRecipes(playableTestState,'gacha-player').some(row=>row.id===recipe.id));
   assert(fusion.executeV39MonsterFusion(playableTestState,request).ok);
  }
 }
 const [rareTest]=exploration.drawV39GachaTicketUnits(sandbox.exploration,sandbox.units,
   {count:1,random:()=>0.5,forcedRarity:4,ignoreRosterLimit:true});
 assert.equal(rareTest?.gachaRarity,4);
 assert.deepEqual(exploration.drawV39GachaTicketUnits(sandbox.exploration,sandbox.units,
   {count:1,random:()=>0.5,forcedRarity:100,ignoreRosterLimit:true}),[]);
 const batchProgress={drawBox:'standard',tickets:7};
 const batchRoster=[...sandbox.units.slice(0,10),rareTest];
 const batch=exploration.drawV39GachaTicketUnits(batchProgress,batchRoster,{count:7,random:()=>0.5,forcedRarity:4});
 assert.equal(batch.length,7);
 assert(batch.every(unit=>unit.gachaRarity===4&&unit.derivedCharacter.ok));
 assert.equal(new Set([...batchRoster,...batch].map(unit=>unit.id)).size,batchRoster.length+batch.length);
 assert.equal(exploration.getV39GachaTicketDrawLimit({tickets:30}),30);
 const bulkProgress={...batchProgress,tickets:101};
 assert.equal(exploration.getV39GachaTicketDrawLimit(bulkProgress),100);
 assert.deepEqual(exploration.drawV39GachaTicketUnits(bulkProgress,batchRoster,{count:101}),[]);
 assert.equal(exploration.getV39GachaTicketDrawLimit(bulkProgress,98),2);
 assert.equal(exploration.getV39GachaTicketDrawLimit(bulkProgress,100),0);
 assert.equal(exploration.getV39GachaTicketDrawLimit(bulkProgress,101),0);
 const room=100-batchRoster.length;
 assert.deepEqual(exploration.drawV39GachaTicketUnits(bulkProgress,batchRoster,{count:room+1}),[]);
 const bulk=exploration.drawV39GachaTicketUnits(bulkProgress,batchRoster,{count:room,random:()=>0.5});
 assert.equal(bulk.length,room);
 assert.equal(new Set([...batchRoster,...bulk].map(unit=>unit.id)).size,100);
 assert.deepEqual(exploration.drawV39GachaTicketUnits(bulkProgress,[...batchRoster,...bulk],{count:1}),[]);
 for(const count of [0,1.5,8,NaN])assert.deepEqual(exploration.drawV39GachaTicketUnits(batchProgress,batchRoster,{count}),[]);
 assert.deepEqual(exploration.drawV39GachaTicketUnits({...batchProgress,expedition:{}},batchRoster,{count:1}),[]);
 assert.deepEqual(exploration.drawV39GachaTicketUnits(batchProgress,batchRoster,{count:7,forcedRarity:100}),[]);
 assert.equal(batchProgress.tickets,7);
 assert.deepEqual([...localStorage.data],normalStorage);
 const {comparisonValues,canEditPartySlot,bannerExamples}=await vite.ssrLoadModule('/src/lib/v39-gacha-presentation.js');
 for(const count of [0,1,5,6]){
   for(let slot=0;slot<6;slot++){
     assert.equal(canEditPartySlot(slot,count,6,false),slot<=count);
     assert.equal(canEditPartySlot(slot,count,6,true),false);
   }
 }
 assert(!canEditPartySlot(6,6,6,false));
 const gauges=comparisonValues({status:{攻撃:10,速度:-3,防御:NaN}},{status:{SIZ:200}},()=>({ap:{max:100}}));
 assert.equal(gauges.max,200);
 assert.equal(gauges.percent(gauges.left[2]),5);
 assert.equal(gauges.left[3],null);
 assert.equal(gauges.percent(-3),0);
 assert.equal(comparisonValues({status:{移動:0}},null,()=>({ap:{max:100}})).percent(0),0);
 const {teamComparison}=await vite.ssrLoadModule('/src/v39/ui/v39-gacha-comparison.js');
 const encounterAlly={id:'ally',name:'味方',hp:50,maxHp:50,maxAp:1000,status:{攻撃:10,SIZ:375,移動:40}};
 const encounterEnemy={id:'enemy',name:'敵',hp:25,maxHp:25,maxAp:2000,status:{攻撃:25,SIZ:900,移動:80}};
 const encounterGauges=comparisonValues(encounterAlly,encounterEnemy,()=>({ap:{max:2000}}),{encounter:true});
 assert.equal(encounterGauges.max,50);
 assert.equal(encounterGauges.percent(10,"攻撃"),20);
 assert.equal(encounterGauges.percent(375,"SIZ"),50);
 assert.equal(encounterGauges.percent(900,"SIZ"),100);
 assert.equal(encounterGauges.percent(40,"移動"),50);
 assert.equal(encounterGauges.percent(80,"移動"),100);
 assert.equal(comparisonValues(null,{move:0},()=>({ap:{max:0}}),{encounter:true}).percent(0,"移動"),0);
 const encounterMarkup=teamComparison([[encounterAlly],[encounterEnemy]],[],"遭遇確認",{encounter:true});
 assert.doesNotMatch(encounterMarkup,/<span>最大AP<\/span>/);
 assert.equal((encounterMarkup.match(/class="gauge-left /g)||[]).length,9);
 assert.match(teamComparison([[encounterAlly],[encounterEnemy]],[],"対戦開始前確認"),/<span>最大AP<\/span>/);
 const pools=new Map(exploration.V39_GACHA_EXPLORATION.drawBoxes.map(box=>[box.id,rules.getV39GachaPoolEntries(box)]));
 for(const box of exploration.V39_GACHA_EXPLORATION.drawBoxes){
   const pool=pools.get(box.id),original=structuredClone(pool);
   const picks=bannerExamples(pool,box.representative);
   assert.equal(new Set(picks.map(row=>row.name)).size,Math.min(5,new Set(pool.map(row=>row.name)).size));
   if(pool.some(row=>row.name===box.representative))assert.equal(picks[0].name,box.representative);
   assert.deepEqual(pool,original);
   if(pool.length)assert(Math.abs(pool.reduce((sum,row)=>sum+row.probability,0)-1)<1e-9,box.id);
 }
 function assertDrawEvolution(recruit,parent){
  assert.equal(recruit.level,12,recruit.name);
  assert.deepEqual(recruit.fusionGrowth.priorSpecies,[parent]);
  assert.deepEqual(fusionGrowth.collectV39FusionClassLevels(recruit),{[parent]:10,[recruit.name]:2});
  assert.deepEqual(recruit.prerequisiteClassLevels,{[parent]:10});
 }
 const classRows=(await vite.ssrLoadModule('/src/lib/game-data-registry.js')).classData;
 const drawParent=name=>classRows.find(row=>row.名前===name)?.条件クラス?.split('_')[0];
 for(const [id,required,excluded] of [
  ['ancients',['パキケファロサウルス','マンモス'],['インペリアルマンモス','ライオン']],
  ['demihumans',['ゴブリン','オーガ'],['ビーストマン','只人']]
 ]){
  const pool=pools.get(id);
  const names=new Set(pool.map(entry=>entry.name));
  for(const name of required)assert(names.has(name),`${id}: ${name} missing`);
  for(const name of excluded)assert(!names.has(name),`${id}: ${name} unexpected`);
  assert.equal(names.size,pool.length);
  assert(pool.every(entry=>entry.rarity===2));
  for(const [index,entry] of pool.entries()){
   const recruit=exploration.drawV39GachaTicketUnit(
    {drawBox:id,tickets:1},units,()=>(index+0.5)/pool.length);
   assert.equal(recruit?.name,entry.name);
   if(id==='ancients')assertDrawEvolution(recruit,drawParent(entry.name));
   else assert.equal(recruit.level,rules.V39_GACHA_UNIT_LEVEL);
   assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
   if(id==='demihumans')assert.notEqual(recruit.className,entry.className);
  }
  assert.equal(exploration.drawV39GachaTicketUnit({drawBox:id,tickets:0},units),null);
  console.log(`${id}: ${pool.length} ★2 candidates`);
 }
 const slimeBox=exploration.V39_GACHA_EXPLORATION.drawBoxes.find(box=>box.id==='slimes');
 const slimePool=pools.get(slimeBox.id);
 assert.equal(slimePool.length,12);
 assert.deepEqual(slimePool.filter(entry=>entry.rarity===1).map(entry=>entry.name),['スライム']);
 assert(slimePool.some(entry=>entry.name==='ラヴァスライム'&&entry.rarity===2));
 assert(!slimePool.some(entry=>['ショゴスタイプ','ショゴス'].includes(entry.name)));
 for(const [index,entry] of slimePool.filter(entry=>entry.rarity===2).entries()){
  const rolls=[0.85,(index+0.5)/11];
  const recruit=exploration.drawV39GachaTicketUnit({drawBox:slimeBox.id,tickets:1},units,()=>rolls.shift());
  assert.equal(recruit?.name,entry.name);
  assert.equal(recruit.gachaRarity,2);
  assertDrawEvolution(recruit,'スライム');
  assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
 }
 assert.equal(rules.drawV39GachaUnits({...slimeBox,count:1,random:()=>0.8499})[0].name,'スライム');
 {
  const [engine,abilities,registry]=await Promise.all(['/src/lib/v39-combat-engine.js','/src/lib/v39-current-unit-abilities.js','/src/lib/game-data-registry.js'].map(path=>vite.ssrLoadModule(path)));
  const slime=rules.drawV39GachaUnits({...slimeBox,count:1,random:()=>0.8499})[0];
  const tentacle=registry.findGameDataRow('スキル一覧','名前','触手Ⅱ');
  slime.techniques.push({name:tentacle.名前,source:tentacle});
  const enemy={...slime,id:'dummy'};
  const start=()=>createV39GachaMatch([slime],slime.id,enemy,()=>{});
  let match=start();
  const current=()=>abilities.resolveV39CurrentUnitAbilities(match.active(0),{state:match.state,mapData:match.map});
  const skill=name=>match.actions(0).find(row=>row.名前===name);
  const cast=name=>{
    const row=skill(name),x=match.active(0).x;
    assert(match.canAim(0,row),name);
    assert.deepEqual([...match.range(0,row).keys()],[`${x},0`]);
    assert(!match.chargeActions(0).some(action=>action.名前===name));
    assert(!match.attack(0,row,x+1));
    assert(match.attack(0,row,x));
  };
  const hit=(attacker,target,skillRow)=>engine.computeAttackDamage({attacker,target,skillRow,state:match.state,mapData:match.map,random:()=>0}).detail;
  const bare=skill('素手'),other={...bare,攻撃手段:'爪'},base=current();
  const before=hit(base,enemy,bare);
  cast('触手Ⅱ');
  assert.equal(match.active(0).ap,slime.ap-50);
  assert.equal(match.active(1).hp,enemy.hp);
  const boostedAttacker=current();
  const boosted=hit(boostedAttacker,enemy,bare);
  assert.equal(engine.applyV39PassiveCombatSkills(boostedAttacker,bare).attacker.status.攻撃,base.status.攻撃*.5);
  assert.equal(engine.applyV39PassiveCombatSkills(boostedAttacker,other).attacker.status.攻撃,base.status.攻撃);
  assert.equal(boosted.attackCount,before.attackCount+2);
  assert.equal(boosted.accuracy,before.accuracy*.9);
  assert.equal(boosted.power,engine.resolveAttackPower(bare,current(),{unrounded:true}));
  assert.equal(hit(current(),enemy,other).attackCount,hit(base,enemy,other).attackCount);
  assert.equal(hit(current(),enemy,other).power,hit(base,enemy,other).power);
  const priorRange=match.range(0,bare).size;
  cast('伸長');
  assert.equal(engine.resolveAttackRawRange(bare,current()),engine.resolveAttackRawRange(bare,base)+10);
  assert(match.range(0,bare).size>priorRange);
  assert(match.cancelSustain(0,1,'伸長'));
  assert.equal(match.range(0,bare).size,priorRange);
  assert(match.cancelSustain(0,0,'触手Ⅱ'));
  assert.equal(hit(current(),enemy,bare).power,before.power);
  assert.equal(hit(current(),enemy,bare).attackCount,before.attackCount);
  match=start();
  cast('流動変形');
  assert.equal(hit(enemy,current(),bare).evasion,hit(enemy,base,bare).evasion+30);
  assert.equal(current().status.防御,base.status.防御-20);
  match=start();
  cast('硬質化');
  assert.equal(current().bodyWeaponLevels.装甲,base.bodyWeaponLevels.装甲+4);
  assert.equal(current().status.回避,-20);
  assert(match.cancelSustain(0,0,'硬質化'));
  assert.equal(current().bodyWeaponLevels.装甲,base.bodyWeaponLevels.装甲);
  match=start();
  const actor=match.active(0),initialAP=actor.ap;
  actor.techniques.push({名前:'検証・未対応の自身効果',行動:'A',対象:'自身',AP消費:20,効果時間:'持続'});
  const unsupported=skill('検証・未対応の自身効果');
  assert(unsupported&&match.canAim(0,unsupported));
  assert.equal(match.attack(0,unsupported,actor.x),false);
  assert.equal(match.active(0).ap,initialAP);
  for(const name of ['触手Ⅱ','触手Ⅲ','鋭利化','変形牙','変形尾']){
    const row=registry.findGameDataRow('スキル一覧','名前',name);
    assert(engine.isV39SupportSkill(row,base),name);
  }
 }
 // Both combat modes use the same AP recovery budget. Restraint applies before upkeep.
 {
  const {settleV39SustainedEffectsForTurn,restoreUnitForTurn}=await vite.ssrLoadModule('/src/v39/core/v39-turn-system.js');
  const effect={sustained:true,skillName:'触手Ⅱ',skillRow:{AP消費:30}};
  for(const [value,expected] of [[19,85],[20,75],[40,60],[70,35]]){
    const unit={id:'bound',level:10,hp:100,maxHp:100,ap:0,currentAp:0,maxAp:100,restraint:{value}};
    const factionState={units:[unit],combatRuntime:{activeEffectsByUnitId:{bound:[effect]}}};
    const state={activeWorldId:'surface',players:[{id:'p',factionState}]};
    const [player]=settleV39SustainedEffectsForTurn(state,1);
    const charged=player.factionState.units[0];
    assert.equal(charged.ap,0);
    const next=restoreUnitForTurn(charged,true,state,1,2);
    assert.equal(next.ap,expected);
    assert.equal(next.maxAp,100);
  }
 }
 // Exploration distributes EXP to the entire party, including reserve units from old saves.
 {
  const first=rules.drawV39GachaUnits({...slimeBox,count:1,random:()=>0.8499})[0];
  const second={...first,id:'second'};
  const outcome=fusionTargets.getV39GachaBaseClassOutcomes(first,second).find(row=>row.className==='モーフスライム');
  const morph=fusionGrowth.applyV39GachaFusionOutcome(first,[second],outcome);
  assertDrawEvolution(morph,'スライム');
  assert.deepEqual(morph.fusionGrowth.classExp,{});
  const known=new Set(morph.techniques.map(row=>row.name));
  for(const row of first.techniques)assert(known.has(row.name),row.name);
  assert(known.has('触手Ⅱ')&&known.has('鋭利化')&&!known.has('圧縮'));
  const normalOutcome=fusion.getV39EvolutionFusionOutcomes({players:[]},first,second).find(row=>row.className==='モーフスライム');
  const normalMorph=fusionGrowth.applyV39GachaFusionOutcome(first,[second],normalOutcome,'',{targetLevel:normalOutcome.targetLevel});
  assertDrawEvolution(normalMorph,'スライム');
  const {getV39NewSkillNames,distributeV39CombatExperience,grantV39UnitExperience,resolveV39TargetFullExpReward}
    =await vite.ssrLoadModule('/src/lib/v39-unit-experience.js');
  for(const result of [morph,normalMorph]){
    const newNames=getV39NewSkillNames(first,result);
    assert(newNames.includes('触手Ⅱ')&&newNames.includes('鋭利化'));
    assert(!first.techniques.some(row=>newNames.includes(row.name)));
  }
  assert.deepEqual(getV39NewSkillNames(morph,morph),[]);
  const inherited={...morph,techniques:[...morph.techniques,{name:'検証・継承'},{名前:'検証・継承'}]};
  assert.deepEqual(getV39NewSkillNames(morph,inherited),['検証・継承']);
  const growthAward=distributeV39CombatExperience({units:[morph]},morph.id,morph.fusionGrowth.baseNeed,{recipientIds:[morph.id]});
  const gained=growthAward.factionState.units[0];
  assert.deepEqual(fusionGrowth.collectV39FusionClassLevels(gained),{スライム:10,モーフスライム:3});
  assert.deepEqual(growthAward.levelUps[0].newSkillNames,['森の粘体']);
  const savedGrowth=structuredClone(morph.fusionGrowth);
  const next=fusionGrowth.applyV39GachaFusionOutcome(morph,[{id:'lava',level:12},{id:'ice',level:12}],
    {className:'アダプティブスライム',replaceBaseClass:true},'',{requireArtwork:false});
  assert.deepEqual(next.fusionGrowth.levelsByClass,{スライム:10,モーフスライム:2,アダプティブスライム:4});
  assert.deepEqual(next.fusionGrowth.priorSpecies,['スライム','モーフスライム']);
  const state={gachaPreparation:true,activePlayerId:'p',players:[{id:'p',factionState:{units:[first,second]}}]};
  const request={playerId:'p',mode:'prebattle',recipeId:fusion.V39_GACHA_MUTATION_FUSION_ID,materialIds:[first.id,second.id],outcomeId:outcome.id};
  const experienceRequest={...request,recipeId:fusion.V39_GACHA_EXP_FUSION_ID};
  assert.equal(fusion.executeV39MonsterFusion(state,experienceRequest).ok,false);
  const third={...second,id:'exp-third'},fourth={...second,id:'exp-fourth'};
  const trainee=unit.buildV39UnitEntity({id:first.id,race:'スライム',className:'スライム',level:5,raceOnly:true,isNamed:false});
  const batchState={...state,players:[{id:'p',factionState:{units:[trainee,second,third,fourth]}}]};
  const batchRequest={...experienceRequest,outcomeId:'',materialIds:[first.id,second.id,third.id]};
  const batch=fusion.executeV39MonsterFusion(batchState,batchRequest);
  assert(batch.ok,batch.reason);
  assert.equal(batch.created.id,first.id);
  assert.equal(batch.created.race,first.race);
  assert.equal(batch.created.level,trainee.level+2);
  assert.deepEqual(batch.state.players[0].factionState.units.map(unit=>unit.id),[first.id,fourth.id]);
  assert.equal(batchState.players[0].factionState.units.length,4);
  assert.equal(fusion.executeV39MonsterFusion(batchState,{...batchRequest,
    materialIds:[first.id,second.id,second.id]}).ok,false);
  const committed=fusion.executeV39MonsterFusion(state,request);
  assert(committed.ok,committed.reason);
  assertDrawEvolution(committed.created,'スライム');
  const fusedUnits=committed.state.players[0].factionState.units;
  assert.deepEqual(fusedUnits.map(u=>u.id),[first.id]);
  const fusionProgress=exploration.normalizeV39GachaExploration(null,fusedUnits,committed.created.id);
  const newSkillNames=getV39NewSkillNames(first,committed.created);
  exploration.recordV39GachaFusionSkillLog(fusionProgress,{unitName:committed.created.name,newSkillNames});
  exploration.recordV39GachaFusionSkillLog(fusionProgress,{unitName:committed.created.name,newSkillNames:[]});
  const pendingLog={message:"合成 · モーフスライムがスキルを獲得",skills:newSkillNames.join("、")};
  assert.deepEqual(fusionProgress.pendingFusionSkillLogs,[pendingLog]);
  assert(newSkillNames.includes('触手Ⅱ'));
  const savedWithFusionLog=save.serializeV39GachaSave({units:fusedUnits,selectedId:committed.created.id,mixedFusionSpecies:[],exploration:fusionProgress});
  assert.deepEqual(save.parseV39GachaSave(savedWithFusionLog).exploration.pendingFusionSkillLogs,[pendingLog]);
  assert.deepEqual(morph.fusionGrowth,savedGrowth);
  const legacy=structuredClone(morph);
  delete legacy.fusionGrowth.classExp;
  const reserve={...legacy,id:'reserve'};
  delete reserve.fusionGrowth.baseExp;
  delete reserve.fusionGrowth.baseNeed;
  const enemy=createV39EventEnemy({id:'mantis',race:'マンティス',className:'ジャイアントフォーム',name:'カマキリ',level:7,x:0,y:0,random:()=>.5});
  const logs=[];
  const battle=createV39GachaMatch([legacy,reserve],legacy.id,enemy,()=>{},{exploration:true,onCombatLog:entry=>logs.push(entry)});
  battle.active(1).x=battle.active(0).x+1;
  const use=(name,target)=>battle.attack(0,battle.actions(0).find(row=>row.名前===name),battle.active(target).x);
  assert(use('触手Ⅱ',0));
  const [combatEngine,currentAbilities]=await Promise.all([
    vite.ssrLoadModule('/src/lib/v39-combat-engine.js'),
    vite.ssrLoadModule('/src/lib/v39-current-unit-abilities.js')
  ]);
  const tentacleAttacker=currentAbilities.resolveV39CurrentUnitAbilities(battle.active(0),{state:battle.state,mapData:battle.map});
  const bareHandAttack=battle.actions(0).find(row=>row.名前==='素手');
  const adjusted=combatEngine.applyV39PassiveCombatSkills(tentacleAttacker,bareHandAttack).attacker;
  assert.equal(adjusted.status.攻撃,tentacleAttacker.status.攻撃*.5);
  assert(use('鋭利化',0));
  // ターン終了前にAPを使い切っても、次ターン分から両方を維持する。
  Object.assign(battle.active(0),{ap:0,currentAp:0,actionPoint:0});
  battle.nextTurn();
  assert.equal(battle.active(0).ap,65);
  assert.deepEqual(battle.faction(0).combatRuntime.activeEffectsByUnitId[legacy.id].map(effect=>effect.skillName),['触手Ⅱ','鋭利化']);
  const restrained=battle.active(0);
  Object.assign(restrained,{ap:0,currentAp:0,actionPoint:0,
    restraint:{value:restrained.level*5,lastResistanceTurn:battle.turn()}});
  battle.nextTurn();
  // 段階2で100→75 AP、両方の持続を維持して40 AP。
  assert.equal(battle.active(0).ap,40);
  assert.deepEqual(battle.faction(0).combatRuntime.activeEffectsByUnitId[legacy.id].map(effect=>effect.skillName),['触手Ⅱ','鋭利化']);
  const hp=battle.active(1).hp,ap=battle.active(0).ap,random=Math.random;
  const partyBefore=structuredClone(battle.faction(0).units);
  try{
   Math.random=()=>0;
   assert(use('素手',1));
  }finally{Math.random=random;}
  const hit=logs.at(-1);
  assert.equal(hit.skillName,'素手');
  assert.equal(logs.length,3);
  assert(hit.entries[0].total>0);
  assert.equal(battle.active(1).hp,Math.max(0,hp-hit.entries[0].total));
  assert.equal(battle.active(0).ap,ap-40);
  assert.equal(battle.active(1).hp,0);
  const baseReward=resolveV39TargetFullExpReward(enemy).exp;
  // Lv12 対 Lv7。2レベル差を超えた3段階の減衰後、控え1体には半分を配分する。
  const adjustedReward=baseReward*2*0.8**3;
  const expected=partyBefore.map(member=>grantV39UnitExperience(member,Math.floor(adjustedReward*(member.id===legacy.id?1:0.5))));
  assert.deepEqual(battle.faction(0).units.map(member=>member.fusionGrowth),expected.map(result=>result.unit.fusionGrowth));
  await Promise.resolve();
  assert.equal(logs.at(-1).summary,`${enemy.name} 撃破 / ${expected.map(result=>`${result.unit.name} EXP+${result.amount}`).join('、')}`);
 }
 const undeadBox=exploration.V39_GACHA_EXPLORATION.drawBoxes.find(box=>box.id==='undead');
 const undeadPool=pools.get(undeadBox.id);
 const undeadGroups=[
  [1,0,['ゾンビ','スケルトン','ゴースト']],
  [2,0.8,['グール','ワイト','レヴナント','レイス','デュラハン']],
  [3,0.95,['バンシー','ガスト','ドゥームゾンビ','ギャザード・グラッジ','蒼炎のデュラハン']]
 ];
 assert.equal(undeadPool.length,13);
 for(const [rarity,roll,names] of undeadGroups){
  const pool=undeadPool.filter(entry=>entry.rarity===rarity);
  assert.deepEqual(new Set(pool.map(entry=>entry.name)),new Set(names));
  for(const [index,entry] of pool.entries()){
   const rolls=[roll,(index+0.5)/pool.length];
   const recruit=exploration.drawV39GachaTicketUnit({drawBox:'undead',tickets:1},units,()=>rolls.shift());
   assert.equal(recruit?.name,entry.name);
   assert.equal(recruit.gachaRarity,rarity);
   if(rarity===1)assert.equal(recruit.level,rules.V39_GACHA_UNIT_LEVEL);
   else if(entry.name==='バンシー')assert.equal(recruit.level,10);
   else assertDrawEvolution(recruit,drawParent(entry.name));
   assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
  }
 }
 for(const [roll,rarity] of [[0.7999,1],[0.9499,2],[0.9999,3]]){
  assert.equal(rules.drawV39GachaUnits({...undeadBox,count:1,random:()=>roll})[0].gachaRarity,rarity);
 }
 assert.equal(pools.get('beasts').filter(entry=>entry.rarity===1).length,12);
 assert.equal(pools.get('insects').filter(entry=>entry.rarity===1).length,8);
 assert(pools.get('insects').some(entry=>entry.name==='マンティス'));
 assert(pools.get('beasts').some(entry=>entry.name==='ホース'));
 assert(pools.get('beasts').some(entry=>entry.name==='アウルベア'&&entry.rarity===2));
 assert(!pools.get('insects').some(entry=>entry.name==='アウルベア'));
 assert(pools.get('insects').some(entry=>entry.name==='フェイズスパイダー'&&entry.rarity===2));
 assert(!pools.get('beasts').some(entry=>entry.name==='フェイズスパイダー'));
 assert.deepEqual(new Set(pools.get('spirits').map(entry=>entry.name)),new Set([
  'フレイムエレメンタル','フロストエレメンタル','ウォーターエレメンタル','エアエレメンタル',
  'アースエレメンタル','サンダーエレメンタル','ライトエレメンタル','ダークエレメンタル',
  'プラントエレメンタル','クリスタルエレメンタル','ポイズンエレメンタル','マグマエレメンタル',
  'サンドエレメンタル'
 ]));
 assert(pools.get('spirits').every(entry=>entry.rarity===3));
 for(const box of exploration.V39_GACHA_EXPLORATION.drawBoxes.filter(box=>box.advancedRate)){
  const pool=pools.get(box.id).filter(entry=>entry.rarity===2);
  assert(pool.some(entry=>entry.name==='フックホラー'));
  assert.equal(rules.drawV39GachaUnits({...box,count:1,random:()=>0.8499})[0].gachaRarity,1);
  for(const [index,entry] of pool.entries()){
   const rolls=[0.85,(index+0.5)/pool.length];
   const [recruit]=rules.drawV39GachaUnits({...box,count:1,random:()=>rolls.shift()});
   assert.equal(recruit.name,entry.name);
   assert.equal(recruit.gachaRarity,2);
   assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
  }
  console.log(`${box.id}: ${pool.length} ★2 candidates`);
 }
 const celestialBox=exploration.V39_GACHA_EXPLORATION.drawBoxes.find(box=>box.id==='celestials-demons');
 const celestialPool=pools.get(celestialBox.id);
 assert.equal(celestialPool.length,49);
 assert(celestialPool.some(entry=>entry.name==='ビホルダー'));
 assert(celestialPool.some(entry=>entry.name==='カズメ'));
 for(const [rarity,roll,minLevel,maxLevel] of [[2,0,1,10],[3,0.8,11,20],[4,0.95,21,Infinity]]){
  const pool=celestialPool.filter(entry=>entry.rarity===rarity);
  assert(pool.length);
  for(const [index,entry] of pool.entries()){
   const rolls=[roll,(index+0.5)/pool.length];
   const [recruit]=rules.drawV39GachaUnits({...celestialBox,count:1,random:()=>rolls.shift()});
   assert.equal(recruit.name,entry.name);
   assert.equal(recruit.gachaRarity,rarity);
   assert(recruit.level>=minLevel&&recruit.level<=maxLevel,entry.name);
   assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
   assert.deepEqual(recruit.fusionGrowth.levelsByClass,entry.fusionGrowth.levelsByClass,entry.name);
   assert.deepEqual(recruit.fusionGrowth.classExp,{});
   assert.equal(recruit.fusionGrowth.baseExp,0);
   assert(recruit.fusionGrowth.baseNeed>0);
  }
 }
 for(const [roll,rarity] of [[0.7999,2],[0.9499,3],[0.9999,4]]){
  assert.equal(rules.drawV39GachaUnits({...celestialBox,count:1,random:()=>roll})[0].gachaRarity,rarity);
 }
 const bicorn=celestialPool.find(entry=>entry.name==='バイコーン');
 assert.equal(bicorn.race,'ホース');
 assert(bicorn.fusionGrowth.levelsByClass.デヴィル>0);
 for(const box of exploration.V39_GACHA_EXPLORATION.drawBoxes){
  const pool=pools.get(box.id);
  assert(pool.length>0,box.id);
  const draft=rules.drawV39GachaUnits(box);
  assert.equal(draft.length,rules.V39_GACHA_DRAW_COUNT,box.id);
  for(const recruit of draft){
   assert.equal(recruit.level,recruit.fusionGrowth?.baseLevel??rules.V39_GACHA_UNIT_LEVEL,box.id);
   assert(pool.some(entry=>entry.race===recruit.race&&entry.rarity===recruit.gachaRarity),box.id);
  }
  const legacyStarting=exploration.normalizeV39GachaExploration(null,draft,'');
  assert.equal(legacyStarting.parties[0].length,6,'編成を持たない旧セーブの補完を維持');
  const starting=exploration.prepareV39GachaStarterExploration(legacyStarting,draft);
  assert(starting.parties.every(ids=>ids.length===0),'初回召喚後は全編成が空');
  assert(save.writeV39GachaSave({...progress,units:draft,exploration:{...starting,drawBox:box.id}}));
  const restored=save.readV39GachaSave();
  assert.equal(restored.exploration.starterConfirmed,false,'unconfirmed draw returns to its results');
  assert(restored.exploration.parties.every(ids=>ids.length===0),'空の編成を読み戻せる');
  assert.equal(restored.exploration.drawBox,box.id);
  assert.deepEqual(restored.units.map(u=>u.fusionGrowth?.priorSpecies),draft.map(u=>u.fusionGrowth?.priorSpecies));
  assert.deepEqual(restored.units.map(u=>u.fusionGrowth?.levelsByClass),draft.map(u=>u.fusionGrowth?.levelsByClass));
  assert(save.writeV39GachaSave({...restored,exploration:{...restored.exploration,starterConfirmed:true}}));
  assert.equal(save.readV39GachaSave().exploration.starterConfirmed,true,'confirmation survives reload');
  assert.equal(save.readV39GachaSave().exploration.started,false,'confirmation does not start an expedition');
 }

 {
  const sample=(id,level,rarity,hp=10,state)=>({id,race:'ウルフ',level,gachaRarity:rarity,hp,state});
  const recruits=[sample('low',9,4),sample('star1',10,1),sample('star3a',10,3),
    sample('fused',14,null),sample('star3b',10,3),sample('star2',10,2),sample('low2',8,4),
    sample('fallen',99,4,0),sample('dead',98,4,10,'死亡')];
  const ids=exploration.getV39GachaAutoPartyIds(recruits);
  assert.deepEqual(ids,['fused','star3a','star3b','star2','star1','low']);
  assert.deepEqual(exploration.getV39GachaAutoPartyIds(recruits.slice(0,2)),['star1','low']);
  assert.deepEqual(exploration.getV39GachaAutoPartyIds(recruits.slice(-2)),[]);
  assert.equal(recruits[0].id,'low','所持順そのものは変更しない');
  const progress=exploration.normalizeV39GachaExploration({activeParty:1,parties:[['low2'],[]]},recruits,'');
  assert(exploration.updateV39GachaParty(progress,recruits,ids));
  assert.deepEqual(progress.parties[0],['low2'],'別の編成パターンに触れない');
  assert.deepEqual(progress.parties[1],ids);
  progress.expedition={partyIds:ids};
  assert.equal(exploration.updateV39GachaParty(progress,recruits,ids),false,'探索中は自動編成しない');
 }

 const ally=unit.buildV39UnitEntity({id:'winner',name:'ライオン',race:'ライオン',className:'ライオン',level:60,raceOnly:true,isNamed:false,unitType:'通常ユニット'});
 const {clearRewardChoices}=JSON.parse(readFileSync(new URL('../config/v39-gacha-battle-rounds.json',import.meta.url),'utf8'));
 assert(!clearRewardChoices.some(row=>row.id==='chaos'||row.species==='ショゴスタイプ'));

 for(const difficulty of rules.V39_GACHA_BATTLE_DIFFICULTIES){
  for(const random of [()=>0,()=>0.9999]){
   const generated=rules.buildV39GachaBattleRounds(difficulty.id,random);
   assert.deepEqual(generated.map(round=>round.length),[2,2,3]);
   generated.flat().forEach((enemy,index)=>{
    assert.equal(enemy.level,(random()===0?difficulty.minLevel:difficulty.maxLevel)+index);
    const rarity=enemy.level>=25?4:enemy.level>=20?3:enemy.level>=15?2:1;
    assert.equal(enemy.gachaRarity,rarity);
   });
  }
  const generated=rules.buildV39GachaBattleRounds(difficulty.id,()=>0);
  const pendingReward=rules.rollV39GachaStreakReward(difficulty.id,()=>0.35);
  const accessoryReward=rules.rollV39GachaStreakReward(difficulty.id,()=>0);
  assert.equal(accessoryReward.choices.length,3);
  const equipment=await vite.ssrLoadModule("/src/lib/v39-equipment-rules.js");
  for(const choice of accessoryReward.choices){
    assert.equal(choice.kind,"accessory");
    const item=equipment.normalizeV39AccessoryReward(choice.item);
    assert(item);assert.equal(item.quality,difficulty.accessoryQuality);
    const cap=equipment.getV39EquipmentEnchantCapacity(item);
    assert(cap.used>0&&cap.used<=cap.total&&cap.count<=3);
  }
  const accessoryRestored=save.parseV39GachaSave(save.serializeV39GachaSave({...progress,units:[ally],selectedId:ally.id,pendingReward:accessoryReward}));
  assert.deepEqual(accessoryRestored.pendingReward,accessoryReward);
  assert.equal(rules.buildV39GachaClearRewardChoice([ally],accessoryReward.choices[0].id,0,accessoryReward).length,0);
  const restored=save.parseV39GachaSave(save.serializeV39GachaSave({...progress,units:[ally],selectedId:ally.id,pendingReward,
    battle:{difficultyId:difficulty.id,roundIndex:0,rounds:generated,members:[ally],selectedId:ally.id}}));
  assert.equal(restored.battle.difficultyId,difficulty.id);
  assert.deepEqual(restored.battle.rounds.flat().map(({race,level,gachaRarity})=>[race,level,gachaRarity]),
    generated.flat().map(({race,level,gachaRarity})=>[race,level,gachaRarity]));
  assert.deepEqual(restored.pendingReward,pendingReward);
  assert.equal(new Set(pendingReward.choices.map(choice=>choice.sourceDefinitionId)).size,3);
  assert(pendingReward.choices.every(choice=>choice.rarity===difficulty.rewardRarity));
  const choices=rules.getV39GachaClearRewardChoices(4,restored.pendingReward);
  assert(!choices.some(row=>row.id==='chaos'||row.name==='ショゴスタイプ'));
  assert.deepEqual(rules.buildV39GachaClearRewardChoice([ally],'chaos',4,restored.pendingReward),[]);
  const [choice]=pendingReward.choices;
  const [reward]=rules.buildV39GachaClearRewardChoice([ally],choice.id,0,restored.pendingReward);
  assert.equal(reward.race,choice.species);
  assert.equal(reward.sourceDefinitionId,choice.sourceDefinitionId);
  assert.equal(reward.gachaRarity,difficulty.rewardRarity);
 }
 {
  const enemy=unit.buildV39UnitEntity({id:'ai-wolf',name:'ウルフ',race:'ウルフ',className:'ウルフ',level:10,raceOnly:true,isNamed:false});
  const actions=[];
  const match=createV39GachaMatch([ally],ally.id,enemy,()=>{},{
    onMovement:side=>{if(side===1)actions.push('move');},
    onCombatLog:({summary})=>{if(summary.startsWith('ウルフ：')&&summary.includes('合計'))actions.push('attack');}
  });
  Object.assign(match.active(0),{x:3,position:[3,0]});
  Object.assign(match.active(1),{x:6,position:[6,0]});
  // 移動後の通常攻撃を単独で確認するため、自己強化と突進技を外す。
  const wolf=match.active(1);
  wolf.techniques=wolf.techniques.filter(row=>!['疾走','飛びかかり'].includes(row.name??row.source?.名前));
  await match.opponentTurn(()=>{});
  assert.equal(actions[0],'move','AI approaches the target');
  assert(actions.includes('attack'),'AI uses remaining AP to attack in the same turn');
  assert.equal(match.opponentTurn(),false,'AI does not replay the same turn');
 }


 {
  const devil=unit.buildV39UnitEntity({id:'spear-refresh',name:'デヴィル',race:'デヴィル',className:'デヴィル',level:10,raceOnly:true,isNamed:false,unitType:'通常ユニット'});
  const spear=devil.techniques.find(row=>row.name==='悪魔の槍');
  assert.equal(spear?.source?.AP消費,60);
  const outdated={...spear,apCost:40,source:{...spear.source,AP消費:40,攻撃タイプ:'魔法',攻撃手段:'魔法',貫通:17,闇:17}};
  const custom={name:'検証用追加技',source:{名前:'検証用追加技',行動:'A',AP消費:20}};
  const saved={...devil,hp:devil.hp-1,currentHp:devil.hp-1,
    techniques:devil.techniques.map(row=>row===spear?outdated:row).concat(custom)};
  const [restored]=save.parseV39GachaSave(save.serializeV39GachaSave({...progress,units:[saved],selectedId:saved.id})).units;
  assert.deepEqual(restored.techniques.find(row=>row.name==='悪魔の槍'),spear);
  assert.deepEqual(restored.techniques.find(row=>row.name===custom.name),custom);
  assert.equal(restored.hp,saved.hp);
 }
 const rounds=rules.buildV39GachaBattleRounds();
 const {usesGachaApOrder}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-ap-order.js');
 const testRoster=[ally,...units.slice(1)];
 let members=testRoster, selected=ally.id;
 progress={...progress,units:testRoster,selectedId:selected};
 for(let index=0;index<rounds.length;index++){
  let movementEvents=[],effectEvents=[];
  const presentation={apOrder:usesGachaApOrder(),onMovement:(side,path,destination,options)=>movementEvents.push({side,path,destination,options}),playEffect:request=>effectEvents.push(request)};
  let match=createV39GachaMatch(members,selected,rounds[index],()=>{},presentation);
  match.prepareStart();
  let resumed=false;
  for(let step=0;step<80&&match.faction(1).units.some(u=>u.hp>0);step++){
   if(match.apActor.side===1){
     match.opponentTurn();
     match.nextTurn();
     assert(match.active(0).hp>0, 'defeated');
     continue;
   }
   assert(match.isApActor(0)&&match.active(1).hp>0);
   const enemy=match.active(1);
   const attacks=match.chargeActions(0);
   for(const skill of attacks){
     const targets=match.chargeTargets(0,skill);
     const target=match.footprint(enemy).find(tile=>targets.has(tile.x+',0'));
     if(target){
       const planned=targets.get(target.x+',0'),before=match.active(0);
       movementEvents=[];effectEvents=[];
       if(match.charge(0,skill,target.x)){
        assert.equal(movementEvents.length,planned.step?1:0,'charge moves only when a step is needed');
        const request=effectEvents.find(event=>event.attacker?.id===before.id&&event.skillRow?.名前===skill.名前);
        assert(request,'charge emits its attack effect');
        assert.equal(request.motionAfterCharge,true,'attack motion must be resolved separately from travel');
        assert.equal(request.motionTravel,!!planned.step);
        assert.equal(request.attacker.x,planned.step?planned.step.x:before.x,'attack must use post-move position');
        if(planned.step){
         assert.equal(movementEvents[0].destination,planned.step.x);
         assert.equal(movementEvents[0].path[0],before.x);
         assert.equal(movementEvents[0].path.at(-1),planned.step.x);
         assert(movementEvents[0].options.charge,'use shared charge travel even with a skill override');
        }
        break;
       }
      }
   }
   if(!resumed){
    const checkpoint={match:match.snapshot(),openingPending:false,field:'平地',period:'夜',weather:'none',chargeUnits:[selected],history:['テストログ']};
    progress={...progress,battle:{roundIndex:index,members,selectedId:selected,rounds,checkpoint}};
    assert(save.writeV39GachaSave(progress));
    const fileRestored=save.parseV39GachaSave(save.serializeV39GachaSave(progress));
    assert.deepEqual(fileRestored.battle,JSON.parse(JSON.stringify(checkpoint&&progress.battle)));
    const restored=save.readV39GachaSave().battle;
    assert.equal(restored.roundIndex,index);
    // 旧セーブでは未指定だった起点設定を読込時に正規化する。
    const expectedMatch=JSON.parse(JSON.stringify(checkpoint.match));
    expectedMatch.map.attackFromAnchor=false;
    match=createV39GachaMatch(restored.members,restored.selectedId,restored.rounds[index],()=>{},{...presentation,savedMatch:restored.checkpoint.match});
    assert.deepEqual(JSON.parse(JSON.stringify(match.snapshot())),expectedMatch);
    match.prepareStart();
    assert.deepEqual(JSON.parse(JSON.stringify(match.snapshot())),expectedMatch);
    resumed=true;
   }
   match.nextTurn();
   assert(match.active(0).hp>0, 'defeated');
  }
  assert(!match.faction(1).units.some(u=>u.hp>0), 'round '+(index+1)+' not cleared');
  console.log('round cleared',index+1,'turn',match.turn());
  members=rules.carryV39GachaRoster(members,match.faction(0).units);
 }
 const earned=rules.buildV39GachaClearReward(testRoster);
 progress={...progress,battle:null,units:[...testRoster,earned],pendingReward:earned.name};
 assert(save.writeV39GachaSave(progress));
 const pending=save.readV39GachaSave();
 assert.equal(pending.pendingReward,earned.name);
 assert(earned.sourceDefinitionId);
 assert.equal(pending.units.at(-1).sourceDefinitionId,earned.sourceDefinitionId);
 assert(save.writeV39GachaSave({...pending,pendingReward:''}));
 assert.equal(save.readV39GachaSave().units.length,units.length+1);
 assert.equal(save.readV39GachaSave().pendingReward,'');
 assert.equal(save.normalizeV39GachaSave({...pending,version:0}),null);
 assert.equal(save.normalizeV39GachaSave({...pending,units:[pending.units[0],pending.units[0]]}),null);
 console.log('Gacha draw, three checkpoint round trips and reward selection verified');
} finally {
 Math.random=originalRandom;
 await vite.close();
}
