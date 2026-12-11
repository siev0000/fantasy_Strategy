export const abilityKeys=["最大HP","最大AP","攻撃","防御","魔力","精神","命中","速度","SIZ","移動"];
function values(unit,vitals){
  if(!unit)return [];
  const {ap}=vitals(unit);
  const raw=[unit.maxHp??unit.status?.HP,unit.maxAp==null&&unit.apMax==null&&unit.status?.AP==null?null:ap.max,...abilityKeys.slice(2).map(k=>unit.status?.[k]??unit[k]??(k==="移動"?unit.movement??unit.move:undefined))];
  return raw.map(n=>n==null||n===""||!Number.isFinite(Number(n))?null:Number(n));
}
export function comparisonValues(unit,other,vitals,{encounter=false}={}){
  const left=values(unit,vitals),right=values(other,vitals);
  const excludedFromCommonScale=["最大AP","SIZ","移動"];
  const max=Math.max(0,...abilityKeys.flatMap((key,index)=>
    encounter&&excludedFromCommonScale.includes(key)?[]:[left[index]??0,right[index]??0]
  ));
  const movementIndex=abilityKeys.indexOf("移動");
  const scales=encounter?{SIZ:750,移動:Math.max(0,left[movementIndex]??0,right[movementIndex]??0)}:{};
  return {left,right,max,percent(value,key){
    const scale=scales[key]??max;
    return scale>0&&value>0?Math.min(100,value/scale*100):0;
  }};
}

export function canEditPartySlot(index,count,limit,locked){
  return !locked&&Number.isInteger(index)&&index>=0&&index<=count&&index<limit;
}

export function bannerExamples(entries,representative){
  const ordered=[...entries].sort((a,b)=>Number(b.name===representative)-Number(a.name===representative)||b.rarity-a.rarity);
  const seen=new Set(),picks=[];
  for(const row of ordered){
    if(seen.has(row.name))continue;
    seen.add(row.name);
    picks.push(row);
    if(picks.length===5)break;
  }
  return picks;
}
