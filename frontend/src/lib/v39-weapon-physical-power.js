export const V39_WEAPON_PHYSICAL_TYPES=Object.freeze(["物理","切断","貫通","打撃"]);
const number=value=>Number.isFinite(Number(value))?Number(value):0;

// 正規化済みのpowerには装備の全威力付与も含まれる。射撃には付与分だけを引き継ぐ。
export function resolveV39WeaponShotPower(item){
  const source=item?.source||{};
  const scale=value=>Math.round(number(value)*(item?.rarityMultiplier??1));
  const bonus=item?.power==null||source.威力==null?0:number(item.power)-scale(source.威力);
  return number(item?.shot??scale(source.射撃))+number(item?.enchantAttackFields?.射撃)+bonus;
}

export function resolveV39WeaponPhysicalPower(item){
  const source=item?.source||{};
  if (item?.generated) return Object.fromEntries(V39_WEAPON_PHYSICAL_TYPES.map(type=>[type,number(source[type])]));
  const multiplier=item?.rarityMultiplier??1;
  // 身体武器Lvは連続値。成分ごとの丸めで合計威力が変わらないよう最終計算まで保持する。
  const scale=value=>source.装備箇所==="肉体"?number(value)*multiplier:Math.round(number(value)*multiplier);
  const legacyPower=scale(source.威力);
  const typed=V39_WEAPON_PHYSICAL_TYPES.some(type=>source[type]!=null&&source[type]!=="");
  const bonusPower=item?.power==null?0:number(item.power)-legacyPower;
  const power=Object.fromEntries(V39_WEAPON_PHYSICAL_TYPES.map(type=>[
    type,scale(source[type])+number(item?.enchantAttackFields?.[type])
  ]));
  // 合計列を使う旧装備は物理に入れる。全威力の付与など、正規化済みの加算も物理へ残す。
  power.物理+=(typed?0:legacyPower)+bonusPower;
  return power;
}

export function sumV39WeaponPhysicalPower(item){
  return Object.values(resolveV39WeaponPhysicalPower(item)).reduce((sum,value)=>sum+value,0);
}
