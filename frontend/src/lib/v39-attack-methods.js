// 左がパッシブの指定、右がその指定に含まれる攻撃手段。逆方向には展開しない。
export const V39_ATTACK_METHOD_GROUPS=Object.freeze({
  肉体:Object.freeze(["素手","蹴り","牙","爪","角","尾","翼","針","毛皮","装甲","接触"]),
  射撃:Object.freeze(["弓","銃","銃器"]),
  武器:Object.freeze(["弓","銃","銃器","射撃"])
});

export function hasV39WeaponTrait(item,trait){
  const source=item?.source;
  return !!item?.traits?.includes(trait)||[source?.特性1,source?.特性2,source?.特性3,source?.特性4].includes(trait);
}

export function isV39ShootingMethod(method){
  return method==="射撃"||V39_ATTACK_METHOD_GROUPS.射撃.includes(method);
}

export function isV39Shot(action){
  return isV39ShootingMethod(action?.攻撃手段)||Number(action?.射撃)>0;
}

export function equipmentAttackMethod(item){
  const source=item?.source;
  if(hasV39WeaponTrait(item,"素手"))return "素手";
  if(hasV39WeaponTrait(item,"火器"))return "銃";
  const name=String(source?.装備名||item?.equipmentName||item?.name||"").trim();
  const kind=name+"/"+(source?.武器分類||"");
  if(/弓|ボウ/.test(kind))return "弓";
  if(/銃|砲|ライフル|ピストル/.test(kind))return "銃";
  if(/射撃|射出/.test(source?.武器分類))return "射撃";
  return "武器";
}

export function matchesAttackMethod(required,action){
  const methodName=String(action?.攻撃手段??"").trim();
  const actual=methodName==="銃器"?"銃":methodName;
  if(required==="銃器")required="銃";
  if(!required)return true;
  if(required==="肉体"&&(action?.攻撃タイプ==="魔法"||["自身","自分","味方"].includes(action?.対象)))return false;
  if(actual===required)return true;
  // 弓や銃を使った「武器」の近接技には射撃専用の強化を適用しない。
  if(actual==="武器"&&isV39ShootingMethod(required))return false;
  const group=V39_ATTACK_METHOD_GROUPS[required];
  if(group?.includes(actual))return true;
  if(!action?.装備元||!["武器","射撃",action.装備元.source?.装備名].includes(actual))return false;
  const method=equipmentAttackMethod(action.装備元);
  return method===required||!!group?.includes(method);
}
