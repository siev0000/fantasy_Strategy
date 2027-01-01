// 左がパッシブの指定、右がその指定に含まれる攻撃手段。逆方向には展開しない。
export const V39_ATTACK_METHOD_GROUPS=Object.freeze({
  肉体:Object.freeze(["素手","蹴り","牙","爪","角","尾","翼","針","毛皮","装甲","接触"]),
  射撃:Object.freeze(["弓","銃","銃器"]),
  武器:Object.freeze(["弓","銃","銃器","射撃"])
});

// CS keeps a single slash-delimited field. Only split at method boundaries.
const separator=/[／/]/;
export function attackMethods(value){
  const raw=String(value??"").trim();
  if(!raw)return [];
  if(!separator.test(raw))return [raw];
  return [...new Set(raw.split(separator).map(part=>part.trim()).filter(Boolean))];
}

export function hasAttackMethod(row,method){
  const value=String(row?.攻撃手段??"").trim();
  return !!method && (value===method || (separator.test(value) && attackMethods(value).includes(method)));
}

// Rankは魔法の区分、攻撃手段は翼や付与先の武器などを指定できる。
export const isV39MagicSkill=row=>Number(row?.Rank)>0||hasAttackMethod(row,"魔法");

export function hasV39WeaponTrait(item,trait){
  const source=item?.source;
  return !!item?.traits?.includes(trait)||[source?.特性1,source?.特性2,source?.特性3,source?.特性4].includes(trait);
}

export function isV39ShootingMethod(method){
  if(separator.test(method))return attackMethods(method).some(isV39ShootingMethod);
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
  if(!required)return true;
  const raw=String(action?.攻撃手段??"").trim();
  if(!separator.test(required)&&!separator.test(raw))return matchesSingleMethod(required,raw,action);
  const methods=attackMethods(raw);
  // Test once per passive/preparation, even when both sides have multiple matches.
  return attackMethods(required).some(filter=>methods.some(method=>matchesSingleMethod(filter,method,action)));
}

function matchesSingleMethod(required,methodName,action){
  const actual=methodName==="銃器"?"銃":methodName;
  if(required==="銃器")required="銃";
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
