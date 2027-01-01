// 幻影は観察者ごとの見え方だけを記録する。配置・通行・勝敗は常に実体で判定。
export function illusionCheck(power,receiver,random=Math.random){
  const stat=key=>Math.max(0,Number(receiver.skillLevels?.[key]??receiver.status?.[key])||0);
  const defense=stat('精神')+Math.max(stat('看破'),stat('索敵')*.75);
  const chance=power>0?power/(power+defense):0;
  return {power,defense,chance,fooled:chance>0&&random()<chance};
}

function visibleIllusions(map,observer,turn){
  return (map?.hallucinationZones??[]).filter(z=>z.illusion&&z.expiresAtTurn>turn&&
    z.illusion.observers[observer?.id]==='fooled');
}

export function perceivedTarget(map,observer,target,turn){
  if(!map?.hallucinationZones?.length||!target||target.illusionId)return target;
  const zone=visibleIllusions(map,observer,turn).findLast(z=>z.sourceId===target.id);
  if(!zone||Number(target.hp??target.currentHp)<=0)return target;
  const {x,y,z}=zone.illusion;
  return {...target,x,y,position:[x,y],illusionId:zone.id,illusionAltitude:z};
}

export function exposeIllusion(zone,observer){
  if(!zone)return;
  zone.illusion.observers[observer.id]='broken';
  return {id:zone.id,sourceId:zone.sourceId,x:zone.illusion.x,y:zone.illusion.y,z:zone.illusion.z};
}
