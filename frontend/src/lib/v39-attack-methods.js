// 左がパッシブの指定、右がその指定に含まれる攻撃手段。逆方向には展開しない。
export const V39_ATTACK_METHOD_GROUPS=Object.freeze({
  肉体:Object.freeze(["素手","蹴り","牙","爪","角","尾","翼","針","毛皮","装甲","接触"]),
  射撃:Object.freeze(["弓","銃"]),
  武器:Object.freeze(["弓","銃"])
});

export function equipmentAttackMethod(item){
  const source=item?.source;
  if([...(item?.traits||[]),source?.特性1,source?.特性2,source?.特性3,source?.特性4].includes("素手"))return "素手";
  const name=String(source?.装備名||item?.equipmentName||item?.name||"").trim();
  if(/弓|ボウ/.test(name))return "弓";
  if(/銃|砲|ライフル|ピストル/.test(name))return "銃";
  return "武器";
}

export function matchesAttackMethod(required,action){
  const actual=String(action?.攻撃手段??"").trim();
  if(!required)return true;
  if(required==="肉体"&&(action?.攻撃タイプ==="魔法"||["自身","自分","味方"].includes(action?.対象)))return false;
  if(actual===required)return true;
  const group=V39_ATTACK_METHOD_GROUPS[required];
  if(group?.includes(actual))return true;
  if(!action?.装備元||!["武器","射撃",action.装備元.source?.装備名].includes(actual))return false;
  const method=equipmentAttackMethod(action.装備元);
  return method===required||!!group?.includes(method);
}
