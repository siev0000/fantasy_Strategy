// Image catalog keys use the WebP basename. Unmatched techniques keep their category appearance.
const breathSheets = {
  炎:"炎／吐息（2倍表示用・横幅・炎流速調整）",
  氷:"氷・氷片・冷気／吐息（2倍表示用・噴流調整）",
  雷:"雷・稲妻型（巨大雷噴流方式）／吐息（2倍表示用・噴流調整）",
  水:"水・水弾・水流／吐息（2倍表示用・噴流調整）",
  風:"風・圧縮風・風噴流／吐息（2倍表示用・タービュランス竜巻）",
  地:"地・岩石／吐息（2倍表示用・噴流調整）",
  毒:"毒・毒液／吐息（2倍表示用・噴流調整）",
  酸:"毒・酸液／吐息（2倍表示用・噴流調整）",
  光:"光・光弾・光線／吐息（2倍表示用・噴流調整）",
  悪:"悪・赤黒い混沌／吐息（2倍表示用・噴流調整）",
  音:"音・音波・振動／吐息（2倍表示用・噴流調整） [v29]",
  重力:"重力・重力球・収縮波／吐息（2倍表示用・噴流調整） [v29]",
  力場:"力場・圧縮力場・圧力／吐息（2倍表示用・噴流調整） [v29]",
  信仰:"信仰・金・白金の神聖光／吐息（2倍表示用・噴流調整）"
};
const bodyEffects = {
  爪:"爪",牙:"牙",尾:"尾の回転薙ぎ払い",翼:"翼の横薙ぎ",素手:"殴打"
};
const tailThrustNames = new Set(["尾針","尾槍","尾の突き","毒棘射出"]);

export function resolveV39BundledAttackEffect(row, attributeName, available) {
  if(row.行動!=="A"&&!row.装備攻撃)return null;
  const name=String(row.名前??"").trim();
  const method=String(row.攻撃手段??"").trim();
  if(method==="吐息"||method==="ブレス"){
    if(name.includes("唾"))return null;
    const system=String(row.系統??"").trim();
    const effectName=breathSheets[system]||breathSheets[attributeName];
    const straight=/直進|直線/.test(name)||row.範囲==="直線";
    return effectName&&available(effectName)
      ? {effectName,breath:true,placementMode:straight?"beam-x":"target"} : null;
  }

  let fallback=bodyEffects[method];
  if(method==="尾"&&tailThrustNames.has(name))fallback="尾の突き";
  if(method==="翼"&&name.includes("羽ばたき"))fallback="翼の羽ばたき・突風";
  const physical=!!fallback||row.装備攻撃||["武器","剣","槍","弓","銃","角","針","肉体","打撃","斬撃","刺突"].includes(method);
  if(!physical)return null;
  const effectName=[name,fallback].filter(Boolean).map(label=>label+"（1回）").find(label=>available(label));
  return effectName?{effectName}:null;
}
