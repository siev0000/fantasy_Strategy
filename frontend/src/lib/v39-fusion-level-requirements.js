export function getV39FusionLevelRequirement(classRows,classNames,explicitLevel){
  const names=[...new Set(classNames)];
  const tiers=names.map(name=>{
    const row=classRows.find(candidate=>candidate.名前===name);
    return Number(row?.Tire??row?.Tier);
  });
  const tier=Math.max(0,...tiers.filter(value=>Number.isInteger(value)&&value>0));
  const level=Number(explicitLevel??0);
  const minimum=Math.max(tier===4?30:tier>=3?20:0,Number.isSafeInteger(level)?level:0);
  const uncertain=!names.length||tiers.some(value=>!Number.isInteger(value)||value<1);
  return {tier,minimum,issue:uncertain?'合体先クラスのTierを確認できません':
    !Number.isSafeInteger(level)||level<0?'メイン素材の最低総合Lv設定が不正です':
    tier>=5&&level<20?'合体先Tierの個別最低総合Lvが未設定です':''};
}

export function getV39FusionLevelFailure(requirement,main){
  if(requirement.issue)return requirement.issue;
  if(!requirement.minimum)return '';
  const required=`メイン素材に総合Lv${requirement.minimum}以上が必要です`;
  if(!main)return required;
  return Number(main.level)>=requirement.minimum?'':`${required}（現在Lv${main.level}）`;
}
