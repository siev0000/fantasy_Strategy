// 持続枠は最大値、1ターン・変身・状態異常は加算。移動経路の探索でも同じ規則を使う。
export function collectV39TimedModifier(persistent,stacked,group,key,value){
  const amount=Number(value)||0;
  if(group==='linked'||group==='oneTurn'||group==='transformation'||group==='狂乱'||group==='恐怖')stacked[key]=(stacked[key]||0)+amount;
  else persistent[key]=persistent[key]===undefined?amount:Math.max(persistent[key],amount);
}

export function v39UnitTimedEffects(state,id){
  if(!state||!id)return [];
  for(const player of state.players??[]){
    const effects=player.factionState?.combatRuntime?.activeEffectsByUnitId?.[id];
    if(effects)return effects;
  }
  return state.enemyCombatRuntime?.activeEffectsByEnemyId?.[id]??[];
}

export function timedMovementBonus(state,id){
  const effects=v39UnitTimedEffects(state,id);
  if(!effects.length)return 0;
  const turn=Number(state.timeline?.turnNumber)||0;
  const persistent={},stacked={};
  for(const effect of effects){
    if(effect.expiresAtTurn&&effect.expiresAtTurn<=turn)continue;
    if(effect.modifiers?.移動!=null)collectV39TimedModifier(persistent,stacked,effect.stackGroup,'移動',effect.modifiers.移動);
  }
  return (persistent.移動||0)+(stacked.移動||0);
}
