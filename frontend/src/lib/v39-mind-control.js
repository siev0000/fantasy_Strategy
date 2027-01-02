const living=u=>Number(u?.hp??u?.currentHp)>0&&u.state!=='死亡';
export function controlActive(unit,state){
  const mark=unit?.mindControl;
  return !!mark&&living(unit)&&mark.until>state.timeline.turnNumber&&state.players.some(p=>
    p.id===mark.owner&&p.factionState.units.some(u=>u.id===mark.caster&&living(u)));
}

// Only the controlling side's operating view changes. The save and the turn owner retain the original roster.
export function controlView(state,owner=state.activePlayerId){
  const controller=state.players.find(p=>p.id===owner);
  if(!controller)return state;
  if(!state.players.some(p=>p.factionState.units.some(u=>u.mindControl?.owner===owner))&&
     !state.enemies?.some(u=>u.mindControl?.owner===owner))return state;
  const guests=[];
  const take=(units,from)=>units.filter(u=>{
    if(u.mindControl?.owner!==owner||!controlActive(u,state))return true;
    guests.push({...u,controlledFrom:from});
    return false;
  });
  const enemies=take(state.enemies||[],null);
  const players=state.players.map(p=>p===controller?p:{...p,factionState:{...p.factionState,units:take(p.factionState.units,p.id)}});
  if(!guests.length)return state;
  const faction=controller.factionState;
  players[players.indexOf(controller)]={...controller,factionState:{...faction,units:[...faction.units,...guests]}};
  return {...state,enemies,players};
}

export function restoreControlPatch(state,patch){
  if(!patch?.players){
    if(!patch?.enemies)return patch;
    const retained=(state.enemies||[]).filter(u=>u.mindControl?.owner===state.activePlayerId&&controlActive(u,state)
      &&!patch.enemies.some(other=>other.id===u.id));
    return retained.length?{...patch,enemies:[...patch.enemies,...retained]}:patch;
  }
  const guests=new Map();
  for(const p of patch.players)for(const u of p.factionState?.units||[]){
    if(!Object.hasOwn(u,'controlledFrom'))continue;
    const {controlledFrom,...unit}=u;
    guests.set(unit.id,{unit,from:controlledFrom});
  }
  if(!guests.size)return patch;
  const restore=(units,from)=>{
    const result=units.filter(u=>!guests.has(u.id));
    for(const g of guests.values())if(g.from===from)result.push(g.unit);
    return result;
  };
  return {...patch,enemies:restore(patch.enemies??state.enemies??[],null),
    players:patch.players.map(p=>({...p,factionState:{...p.factionState,units:restore(p.factionState.units,p.id)}}))};
}
