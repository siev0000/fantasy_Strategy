// Pure gacha allocation for already resolved class definitions.
// Does not discover classes, change fusion requirements, or activate draws.
export function allocateV39GachaTierLevels({classes,targetTier,totalLevel,lowerTierBudget}={}){
  const fail=(reason)=>({ok:false,reason});
  if(!Number.isSafeInteger(targetTier)||targetTier<1||!Number.isSafeInteger(totalLevel)||totalLevel<1||!Number.isSafeInteger(lowerTierBudget)||lowerTierBudget<1||!Array.isArray(classes)||!classes.length)return fail("invalid-input");
  const groups=new Map(),seen=new Map();
  for(const entry of classes){
    const name=entry?.name,tier=entry?.tier;
    if(typeof name!=="string"||!name.trim()||name!==name.trim()||!Number.isSafeInteger(tier)||tier<1||tier>targetTier)return fail("invalid-class");
    if(seen.has(name)){
      if(seen.get(name)!==tier)return fail("conflicting-class-tier");
      continue;
    }
    seen.set(name,tier);
    if(!groups.has(tier))groups.set(tier,[]);
    groups.get(tier).push(name);
  }
  const remainder=totalLevel-(targetTier-1)*lowerTierBudget;
  if(!Number.isSafeInteger(remainder)||remainder<1)return fail("invalid-level-budget");
  if(groups.size!==targetTier||!groups.has(targetTier))return fail("missing-tier");
  const pairs=[];
  // Caller provides the canonical class order. This helper does not decide
  // which race, job, or class is preferred for indivisible integer remainders.
  for(let tier=1;tier<=targetTier;tier++){
    const names=groups.get(tier);
    if(!names?.length)return fail("missing-tier");
    const budget=tier===targetTier?remainder:lowerTierBudget;
    const quotient=Math.floor(budget/names.length),extra=budget%names.length;
    names.forEach((name,index)=>pairs.push([name,quotient+(index<extra?1:0)]));
  }
  return {ok:true,levelsByClass:Object.fromEntries(pairs)};
}
