const defaults=Object.freeze({distance:4,power:35,evasion:20});

export function resolveV39RetreatPercent(row){
  const effect=String(row?.効果??"").split(/[\s,:：;；/／|｜、]+/u).find(token=>/^後退_[1-9]\d*$/.test(token));
  return effect?Number(effect.slice(3)):0;
}

export function resolveV39ChargeSpec(row){
  for(const effect of String(row?.効果??"").split(/[\s,:：;；/／|｜、]+/u)){
    if(effect==="突撃")return defaults;
    const match=effect.match(/^突撃_([1-9]\d*)_(\d+(?:\.\d+)?)_(\d+(?:\.\d+)?)$/);
    if(match){
      const [distance,power,evasion]=match.slice(1).map(Number);
      if([distance,power,evasion].every(Number.isFinite)&&evasion<=100)return {distance,power,evasion};
    }
  }
  return null;
}

// 助走条件は技の元の距離で決める。加速距離の補正は威力計算だけに使う。
export function v39MinimumChargeDistance(row,{basicCharge=false}={}){
  const spec=resolveV39ChargeSpec(row)??(basicCharge?defaults:null);
  return !spec||spec.distance<=2?0:spec.distance<=4?1:2;
}

export function v39ChargeUnavailableMessage(row){
  const minimum=v39MinimumChargeDistance(row,{basicCharge:true});
  const hint=minimum?`最低${minimum}マスの助走・`:'';
  return `突撃できません。${hint}経路・射程・APを確認してください。`;
}

export function resolveV39ChargePlan(row,distance){
  const spec=resolveV39ChargeSpec(row)??defaults;
  const travelled=Math.max(0,distance);
  const accelerationDistance=Math.max(1,spec.distance+(Number(row?.加速距離)||0));
  const reduction=Math.max(0,Math.min(100,Number(row?.回避低下軽減)||0));
  const powerPercent=Math.min(travelled/accelerationDistance,1)*spec.power;
  const evasionPercent=spec.evasion*(100-reduction)/100;
  return {distance:travelled,powerPercent,powerMultiplier:1+powerPercent/100,evasionPercent};
}
