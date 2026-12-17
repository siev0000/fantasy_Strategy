// Resolve the skill's own hits before army multiplication and combat status bonuses.
// Legacy exports preserve the original sign only in 詳細, so consult it when consistent
// with the parsed attack count. Internal numeric counts are never reinterpreted.
const text=value=>String(value??"").trim();
const count=value=>Math.max(1,Math.floor(Number(value)||1));
export function resolveV39EquipmentAttackCount(item){
  const base=Number(item?.source?.攻撃回数);
  const bonus=Number(item?.enchantAttackCount);
  return count((Number.isFinite(base)&&base>0?base:1)+(Number.isFinite(bonus)?bonus:0));
}
export function resolveV39AttackCountSpec(row) {
  const raw=row?.攻撃回数;
  if(raw==null||raw==="")return {kind:"inherit",value:0};
  const value=text(raw);
  const multiplier=value.match(/^(\d+(?:\.\d+)?)倍(?:加)?$/);
  if(multiplier&&Number(multiplier[1])>0)return {kind:"multiply",value:Number(multiplier[1])};
  // Newly converted rows contain an explicit mode. Old exports retain the original token.
  const signed=value.match(/^\+(\d+)$/);
  const n=Number(raw);
  const original=text(row?.詳細).split(/\s+/).find(token=>/^攻撃回数(?::)?[+]?\d+(?:\.\d+)?(?:倍加?)?$/.test(token));
  const oldAdd=original?.match(/^攻撃回数(?::)?\+(\d+)$/);
  if(Number.isSafeInteger(n)&&n>=0&&(signed||row?.攻撃回数方式==="加算"||
    (row?.攻撃回数方式==null&&oldAdd&&Number(oldAdd[1])===n)))return {kind:"add",value:n};
  if(Number.isSafeInteger(n)&&n>=1)return {kind:"fixed",value:n};
  return {kind:"unknown",value:1};
}
export function resolveV39SkillAttackCount(row,baseCount=1) {
  if(row?.__resolvedSkillAttackCount||row?.装備攻撃||row?.身体武器)return count(row?.攻撃回数);
  const base=count(baseCount),spec=resolveV39AttackCountSpec(row);
  switch(spec.kind){
    case "inherit":return base;
    case "add":return count(base+spec.value);
    case "multiply":return count(base*spec.value);
    case "fixed":return count(spec.value);
    default:return 1;
  }
}
export function resolveV39AdditiveHitPower(basePower,skillPower,skillHits){
  return Number(basePower)+Number(skillPower)/count(skillHits);
}
