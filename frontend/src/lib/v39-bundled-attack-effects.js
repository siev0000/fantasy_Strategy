import {getV39AttackCountEffect,v39AttackEffectMethod} from "./v39-attack-count-effect-settings.js";
import {resolveV39BreathArea} from "./v39-breath-rules.js";

// Image catalog keys use the WebP basename. Unmatched techniques keep their category appearance.
const breathSheets = {
  炎:"炎／吐息（2倍表示用・横幅・炎流速調整）",
  氷:"氷・氷片・冷気／吐息（2倍表示用・噴流調整）",
  雷:"雷・稲妻型（巨大雷噴流方式）／吐息（2倍表示用・噴流調整）",
  水:"水・水弾・水流／吐息（2倍表示用・噴流調整）",
  風:"風・圧縮風・風噴流／吐息（2倍表示用・タービュランス竜巻）",
  地:"地・岩石／吐息（2倍表示用・噴流調整）",
  闇:"闇・暗黒弾・暗黒霧／吐息（2倍表示用・噴流調整）",
  毒:"毒・毒液／吐息（2倍表示用・噴流調整）",
  酸:"毒・酸液／吐息（2倍表示用・噴流調整）",
  光:"光・光弾・光線／吐息（2倍表示用・噴流調整）",
  悪:"悪・赤黒い混沌／吐息（2倍表示用・噴流調整）",
  音:"音・音波・振動／吐息（2倍表示用・噴流調整） [v29]",
  重力:"重力・重力球・収縮波／吐息（2倍表示用・噴流調整） [v29]",
  力場:"力場・圧縮力場・圧力／吐息（2倍表示用・噴流調整） [v29]",
  善:"信仰・金・白金の神聖光／吐息（2倍表示用・噴流調整）",
  信仰:"信仰・金・白金の神聖光／吐息（2倍表示用・噴流調整）"
};
const breathBursts = {
  炎:"炎／炸裂（試作）",
  氷:"氷・氷片・冷気／炸裂（試作）",
  雷:"雷・電撃球・連続放電／炸裂（試作）",
  水:"水・水弾・水流／炸裂（試作）",
  風:"風・圧縮風・風噴流／炸裂（試作）",
  地:"地・砂／炸裂（試作）",
  毒:"毒・毒液／炸裂（試作）",
  酸:"毒・酸液／炸裂（試作）",
  光:"光・光弾・光線／炸裂（試作）",
  闇:"闇・暗黒弾・暗黒霧／炸裂（試作）",
  音:"超音波 [magic-cs-372]",
  善:"信仰・金・白金の神聖光／炸裂（試作）",
  信仰:"信仰・金・白金の神聖光／炸裂（試作）"
};
const breathElementAliases={太陽:"炎",月:"氷"};
export const attackGrantBurst=key=>breathBursts[key]??"";

export function v39BreathSheetKey(name) {
  return String(name).match(/^.+?／(?:唾（玉）|吐息|大きい拡散|大きい直線)(?=（|$)/)?.[0] || "";
}

function chooseBreathSheet(row, name, attributeName, straight, spread, findName) {
  const system=String(row.系統??"").trim();
  const element=breathElementAliases[system]??(breathSheets[system]||breathBursts[system]?system:attributeName);
  const spit=name.includes("唾");
  const form=spit?"唾（玉）":straight?"大きい直線":spread?"大きい拡散":"吐息";
  const standardFamily=breathSheets[element]?.split("／")[0]??breathBursts[element]?.split("／")[0];
  const family=!spit&&system==="植物"?(name.includes("果弾")?"植物・炸裂する木の実":"植物・鋭い木枝・棘")
    :!spit&&system==="星"?"光・光弾・光線"
    :!spit&&element==="地"&&name.includes("砂")?"地・砂"
    :name.includes("石礫集合弾")?"地・石礫集合弾"
    :name.includes("石礫")?"地・石礫"
    :name.includes("毒霧")?"毒・毒霧"
    :element==="雷"&&!straight?"雷・電撃球・連続放電"
    :standardFamily;
  for(const candidate of new Set([family,standardFamily].filter(Boolean))){
    const exact=findName(candidate+"／"+form);
    if(exact)return exact;
    if(form==="大きい直線"||form==="大きい拡散"){
      const small=findName(candidate+"／吐息");
      if(small&&candidate!==standardFamily)return small;
    }
  }
  return [spit?breathBursts[element]:"",breathSheets[element],breathBursts[element]]
    .filter(Boolean).map(findName).find(Boolean);
}
const bodyEffects = {
  爪:"爪",牙:"牙",尾:"尾の回転薙ぎ払い",翼:"翼の横薙ぎ",素手:"殴打"
};
const tailThrustNames = new Set(["尾針","尾槍","尾の突き","毒棘射出"]);

function resolveAttackClips(attackCount,findVariant) {
  const variants=[];
  for(let hits=attackCount;hits>=1;hits--){
    const effectName=findVariant(hits);
    if(!effectName)continue;
    const clip={effectName,hits};
    if(hits===attackCount)return [clip];
    variants.push(clip);
  }
  if(!variants.length)return null;

  // Visit larger clips first. Keeping the first tie puts more hits in the opening clip.
  const counts=[0], choices=[];
  for(let hits=1;hits<=attackCount;hits++){
    counts[hits]=Infinity;
    for(const clip of variants){
      const remaining=hits-clip.hits;
      if(remaining<0||counts[remaining]+1>=counts[hits])continue;
      counts[hits]=counts[remaining]+1;
      choices[hits]=clip;
    }
  }
  if(!choices[attackCount])return null;
  const result=[];
  for(let remaining=attackCount;remaining>0;remaining-=choices[remaining].hits)
    result.push(choices[remaining]);
  return result;
}

function matchingVariant(label,hits,findName,allowBare=false){
  if(!label)return "";
  if(label.endsWith("（大）")){
    if(hits===1)return findName(label+"（1回）");
    const prefix=label.slice(0,-3)+"・"+hits;
    return findName(prefix+"連撃（大）")||findName(prefix+"回（大）");
  }
  const name=hits===1?label+"（1回）":`${label}・${hits}連撃`;
  return findName(name)||(hits===1&&allowBare?findName(label):"");
}

export function resolveV39BundledAttackEffect(row,attributeName,available,attackCount=1,
  {categoryCustomized=false,categoryArtworkCustomized=categoryCustomized,categoryEffect="",
    findName=name=>available(name)?name:""}={}){
  if(row.行動!=="A"&&!row.装備攻撃)return null;
  const name=String(row.名前??"").trim();
  const method=v39AttackEffectMethod(row.攻撃手段);
  const breath=method==="ブレス";
  const breathArea=resolveV39BreathArea(row);
  // 通常の「放射」「縦」も命中判定は直線。大きい直線の素材は直進技・直線指定に限る。
  const straight=breathArea!=="fan"&&(/直進|直線/.test(name)||row.範囲==="直線");
  const decorate=effect=>breath?{...effect,breath:true,placementMode:straight?"beam-x":"target"}:effect;
  const sequence=(clips,extra={})=>clips&&decorate({effectName:clips[0].effectName,clips,...extra});
  // 同名の旧素材よりも、物理カテゴリの斬撃・刺突・打撃を優先する。
  if(name&&!["斬撃","刺突","打撃","体当たり"].includes(name)){
    const dedicated=resolveAttackClips(attackCount,hits=>matchingVariant(name,hits,findName,true));
    if(dedicated)return sequence(dedicated,{dedicated:true});
  }
  if(!method||method==="魔法")return null;

  let fallback=bodyEffects[method];
  // The weapon's damage category already selected the one-hit sheet. Keep
  // the large variants separate from the original unarmed and body sheets.
  if(["武器","近接武器","斬撃","剣","刺突","槍","打撃","鈍器","角","針","肉体","蹴り","装甲","体当たり"].includes(method)&&categoryEffect.endsWith("（大）（1回）")){
    fallback=categoryEffect.replace(/（1回）$/,"");
  }
  if(method==="尾"&&tailThrustNames.has(name))fallback="尾の突き";
  if(method==="翼"&&name.includes("羽ばたき"))fallback="翼の羽ばたき・突風";

  const configured=new Map();
  for(let hits=1;hits<=attackCount;hits++){
    const effectName=getV39AttackCountEffect(method,hits);
    if(effectName&&available(effectName))configured.set(hits,effectName);
  }
  if(configured.size){
    const clips=resolveAttackClips(attackCount,hits=>configured.get(hits)
      ||(!categoryCustomized&&matchingVariant(fallback,hits,findName))
      ||(hits===1&&available(categoryEffect)?categoryEffect:""));
    if(clips)return sequence(clips);
  }
  if(breath){
    const spit=name.includes("唾");
    if(!spit&&categoryArtworkCustomized)return null;
    const effectName=chooseBreathSheet(row,name,attributeName,straight,breathArea==="fan",findName);
    if(!effectName)return spit&&available(categoryEffect)?{...decorate({effectName:categoryEffect}),placementMode:"target"}:null;
    const sheetKey=v39BreathSheetKey(effectName);
    if(sheetKey&&!sheetKey.endsWith("／唾（玉）"))return {effectName,breath:true,breathStream:true};
    return {...decorate({effectName}),placementMode:"target"};
  }
  if(categoryCustomized)return null;
  return sequence(resolveAttackClips(attackCount,hits=>matchingVariant(fallback,hits,findName)));
}
