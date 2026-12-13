export function getV39FusionLevelRequirement(classRows,classNames,explicitLevel,recipeTier){
  const names=[...new Set(classNames)];
  const tiers=names.map(name=>{
    const row=classRows.find(candidate=>candidate.名前===name);
    return Number(row?.Tire??row?.Tier);
  });
  const fallbackTier=Number(recipeTier);
  const validTier=value=>Number.isSafeInteger(value)&&value>0;
  const tier=names.length
    ?Math.max(0,...tiers.filter(validTier))
    :validTier(fallbackTier)?fallbackTier:0;
  const level=Number(explicitLevel??0);
  const minimum=Math.max(tier===4?30:tier>=3?20:0,Number.isSafeInteger(level)?level:0);
  const uncertain=!tier||tiers.some(value=>!validTier(value));
  return {tier,minimum,issue:uncertain?'合体先クラスのTierを確認できません':
    !Number.isSafeInteger(level)||level<0?'素材の最低総合Lv設定が不正です':
    tier>=5&&level<20?'合体先Tierの個別最低総合Lvが未設定です':''};
}

export function getV39FusionLevelFailure(requirement,materials=[]){
  if(requirement.issue)return requirement.issue;
  if(!requirement.minimum)return '';
  const highestLevel=Math.max(0,...materials.map(unit=>Number(unit?.level)||0));
  if(highestLevel>=requirement.minimum)return '';
  const required=`素材のうち1体に総合Lv${requirement.minimum}以上が必要です`;
  return highestLevel?`${required}（選択済みの最高Lv${highestLevel}）`:required;
}

export function findV39PartialFusionMaterialAssignment(candidates){
  const assignments=new Map();
  function assign(index,seen){
    for(const unit of candidates[index]){
      if(seen.has(unit.id))continue;
      seen.add(unit.id);
      const assigned=assignments.get(unit.id);
      if(!assigned||assign(assigned.index,seen)){
        assignments.set(unit.id,{index,unit});
        return true;
      }
    }
    return false;
  }
  candidates.forEach((_,index)=>assign(index,new Set()));
  const materials=Array(candidates.length).fill(null);
  for(const {index,unit} of assignments.values())materials[index]=unit;
  return materials;
}

export function findV39FusionMaterialAssignment(candidates,requirement={}){
  if(requirement.issue)return null;
  const materials=findV39PartialFusionMaterialAssignment(candidates);
  if(!materials.every(Boolean))return null;
  if(!getV39FusionLevelFailure(requirement,materials))return materials;
  // Any one slot can supply the required level, provided all other slots can still be filled.
  for(const [index,units] of candidates.entries()){
    const qualified=units.filter(unit=>!getV39FusionLevelFailure(requirement,[unit]));
    if(!qualified.length)continue;
    const match=findV39PartialFusionMaterialAssignment(candidates.map((slot,i)=>i===index?qualified:slot));
    if(match.every(Boolean))return match;
  }
  return null;
}
