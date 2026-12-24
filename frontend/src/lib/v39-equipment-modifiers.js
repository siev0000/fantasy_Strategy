// 装備の補正列は品質倍率の対象外。固定値と割合は別々に合計する。
function splitModifier(raw){
  const text=String(raw??"").trim();
  const percent=/[%％]$/.test(text);
  const value=Number(percent?text.slice(0,-1):text);
  return [Number.isFinite(value)?value:0,percent];
}

export function applyV39EquipmentModifiers(base,values){
  let flat=0,rate=0;
  for(const raw of values){
    if(!raw)continue;
    const [value,percent]=splitModifier(raw);
    if(percent)rate+=value;
    else flat+=value;
  }
  if(!flat&&!rate)return base;
  return Math.max(0,(base+flat)*Math.max(0,100+rate)/100);
}

export function v39EquipmentModifierStats(item){
  const rows=[];
  for(const [label,raw] of [["命中補正",item?.accuracyModifier],["速度補正",item?.speedModifier]]){
    const [value,percent]=splitModifier(raw);
    if(value)rows.push([percent?label+"率":label,value,percent?"%":""]);
  }
  return rows;
}
