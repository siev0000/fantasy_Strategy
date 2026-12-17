// Non-UI regression: actual artwork modules with Vite URL and data registry isolated.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>readFileSync(resolve(root,p),'utf8');
const json=n=>JSON.parse(read('data/source/export/json/'+n+'.json'));
const modules=["artwork-path","artwork-flip","v39-enemy-class-composition","retired-monster-artwork","yokai-artwork-config","beast-artwork-config","insect-artwork-config","animal-artwork-config","undead-artwork-config","monster-sheet-artwork"];
const data=Object.fromEntries(['出現敵','モンスター画像参照','種族','説明','画像反転','召喚モンスターリスト'].map(n=>[n,json(n)]));
const directory='assets/images/units/1ファイルまとめ';
const files=readdirSync(resolve(root,directory)).filter(n=>/\.(png|jpg|jpeg|webp|avif|gif)$/i.test(n)).map(n=>directory+'/'+n);
const deps={console,enemySpawnData:data['出現敵'],getGameDataRows:n=>data[n]??[],raceData:data['種族'],descriptionData:data['説明'],__glob:Object.fromEntries(files.map(p=>['../../../'+p,'/'+p]))};
function load(source,base){
 const keys=[...source.matchAll(/^export (?:const|function|class|let|var)\s+([\p{L}\p{N}_$]+)/gmu)].map(m=>m[1]);
 const body=source.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*$/gm,'').replace(/^export /gm,'').replace(/import\.meta\.glob\([\s\S]*?\n\);/,'__glob;');
 return Function(...Object.keys(base),body+'\nreturn {'+keys.join(',')+'};')(...Object.values(base));
}
Object.assign(deps,load(read('frontend/src/constants/unitCommon.js'),deps));
for(const n of modules)Object.assign(deps,load(read('frontend/src/lib/'+n+'.js'),deps));
const art=deps.resolveMonsterSheetArtwork;
const frame=u=>{const f=art(u)?.sheetFrame;return f&&f.fileName+':'+f.slotNumber};
const targets=data['モンスター画像参照'].filter(r=>/^(魔獣_ユニット集5|エンジェル_ユニット集2|デヴィル_ユニット集[23]|アンデッド・霊体系_ユニット集[234])\.webp$/.test(r.画像ファイル??''));
assert(targets.length>=71,'confirmed named image rows must be present');
let checks=0;
function check(unit,expected){assert.equal(frame(unit),expected,JSON.stringify(unit));checks++;}
for(const r of targets){
 const cat=data['召喚モンスターリスト'].find(x=>x.名称===r.種族名);
 const levels=Object.fromEntries(String(cat?.クラス構成??'').split(/\s+/).filter(x=>/_\d+$/.test(x)).map(x=>[x.replace(/_\d+$/,''),Number(x.match(/\d+$/)[0])]));
 const race=Object.keys(levels)[0]??(r.画像ファイル.startsWith('アンデッド')?'ゴースト':r.画像ファイル.startsWith('デヴィル')?'デヴィル':r.画像ファイル.startsWith('エンジェル')?'エンジェル':'ウルフ');
 const u={name:r.種族名,race,className:Object.keys(levels)[1]??race,prerequisiteClassLevels:levels,level:30};
 const expected=r.画像ファイル+':'+r.画像番号;
 for(const unit of [{...u,summon:{catalogName:r.種族名}},{...u,name:'改名',summon:{catalogName:r.種族名}},{...u,name:'改名',fusionGrowth:{recipeName:r.種族名,levelsByClass:levels}},{...u,id:'summon-preview'},{...u,name:'改名',fusionGrowth:{gachaCatalogName:r.種族名,levelsByClass:levels}}])check(unit,expected);
}
const regression=[
 [{name:'マンティコア',race:'タイガー',className:'ゾンビ'},'クロコダイル・タイガー_ユニット集.webp:12'],
 [{name:'ディスプレイサービースト',race:'ウルフ',className:'ゴースト',undeadOrigin:{unitId:'dead'}},'アンデッド・霊体系_ユニット集.webp:6'],
 [{name:'ウルフ',race:'ウルフ',strongAnimalClassName:'ムーンアニマル'},'狼・馬_ユニット集.webp:2'],
 [{name:'バイコーン',race:'ホース',strongAnimalClassName:'デヴィル'},'狼・馬_ユニット集.webp:9'],
 [{name:'ワイト',race:'ゾンビ',summon:{catalogName:'ワイト'}},'アンデッド・霊体系_ユニット集.webp:4'],
 [{name:'レムレ',race:'デヴィル',summon:{catalogName:'レムレ'}},'デヴィル_召喚集.webp:1'],
 [{name:'カッシシアン',race:'エンジェル',summon:{catalogName:'カッシシアン'}},'エンジェル_召喚集.webp:1'],
 [{name:'ナイトシェイド',race:'ゴースト',fusionGrowth:{recipeName:'ナイトシェイド'}},'ナイトシェイド.webp:1'],
 [{name:'ディスプレイサービースト',race:'ウルフ',className:'ゴースト',fusionGrowth:{recipeName:'ディスプレイサービースト'}},'魔獣_ユニット集.webp:6'],
 [{name:'ガスト',race:'タイガー',className:'ゾンビ',summon:{catalogName:'ガスト'},undeadOrigin:{unitId:'dead'}},'クロコダイル・タイガー_ユニット集.webp:12'],
 [{name:'ハウンド・アルコン',race:'ウルフ',fusionAppearanceClass:'ムーンアニマル',fusionGrowth:{recipeName:'ハウンド・アルコン',gachaAppearance:'ムーンアニマル'}},'狼・馬_ユニット集.webp:2']
];
for(const [unit,expected] of regression)check(unit,expected);
for(const row of data['出現敵'].filter(r=>r.画像ファイル==='魔獣_ユニット集5.webp'))check(row,row.画像ファイル+':'+row.画像番号);
for(const row of data['出現敵'].filter(r=>r.種族名==='ウルフ'&&['魔獣_ユニット集1.webp','狼・馬_ユニット集.webp'].includes(r.画像ファイル)))check({...row,画像ファイル:'魔獣_ユニット集1.webp',画像番号:3},'狼・馬_ユニット集.webp:1');
check({name:'ガスト',race:'ゾンビ',summon:{catalogName:'ガスト'},imageFile:'狼・馬_ユニット集.webp',imageIndex:9},'狼・馬_ユニット集.webp:9');
// Mutation priority, real frame fallback and result identity protection.
const variant=deps.resolveV39AnimalMutationArtworkReference;
const variantFrame=(u,exists)=>{const f=variant(u,exists);return f&&f.fileName+':'+f.slotNumber;};
function checkVariant(unit,expected,exists){assert.equal(variantFrame(unit,exists),expected,JSON.stringify(unit));checks++;}
const ant={race:'アリ',prerequisiteClassLevels:{'エヴォリューション・ファング':3,ゾンビ:2,フレイムアニマル:2}};
checkVariant(ant,'アント・ビー_ユニット集.webp:6');
checkVariant(ant,'アント・ビー_ユニット集.webp:2',ref=>ref.slotNumber!==6);
checkVariant({...ant,prerequisiteClassLevels:{'エヴォリューション・ファング':3,ゾンビ:0}},'アント・ビー_ユニット集.webp:2');
checkVariant({race:'タイガー',className:'スパークアニマル',prerequisiteClassLevels:{ゾンビ:2}},'クロコダイル・タイガー_ユニット集.webp:12');
checkVariant({race:'タイガー',className:'スパークアニマル',prerequisiteClassLevels:{ゾンビ:2}},'クロコダイル・タイガー_ユニット集.webp:8',ref=>ref.slotNumber!==12);
checkVariant({race:'タイガー',className:'フレイムアニマル'},null);
checkVariant({race:'マンティコア',className:'ゾンビ'},null);
checkVariant({race:'アリ',className:'スケルトン'},null);
checkVariant(ant,null,()=>false);
check({name:'改名',race:'アリ',fusionGrowth:{recipeName:'アリ',levelsByClass:ant.prerequisiteClassLevels}},'アント・ビー_ユニット集.webp:6');
check({name:'改名',race:'ビートル',fusionGrowth:{recipeName:'アンケグ',levelsByClass:{ゾンビ:2},inheritedClassNames:['ゾンビ']}},'アンケグ・スコーピオン_ユニット集.webp:6');
check({name:'改名',race:'タイガー',fusionGrowth:{recipeName:'マンティコア',levelsByClass:{タイガー:10,ゾンビ:2},inheritedClassNames:['ゾンビ']}},'魔獣_ユニット集.webp:1');
check({name:'改名',race:'ビートル',fusionGrowth:{recipeName:'アンケグ',levelsByClass:{ゾンビ:0},inheritedClassNames:['ゾンビ']}},'アンケグ・スコーピオン_ユニット集.webp:1');
console.log(checks+' named monster artwork and fallback checks passed');
