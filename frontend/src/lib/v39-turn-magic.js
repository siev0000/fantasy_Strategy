import {illusionCheck} from './v39-illusion.js';
import {getV39UnitFootprint,getV39UnitFootprintDistance} from './v39-unit-footprint.js';
import {isV39UnitInWorld} from './v39-cave-spatial-rules.js';
import {resolveV39CurrentUnitAbilities} from './v39-current-unit-abilities.js';
import {resolveV39HarmfulEffectPower} from './v39-combat-engine.js';
import {addV39NumericStatus,charmSource,endCharmTurn} from './v39-control-status.js';
import {currentV39TurnNumber,parseV39TurnCount} from './v39-turn-timing.js';
import {resolveSkillBasePower} from './skill-power.js';

export const isHallucinationZone=row=>row?.効果==='設置'&&Number(row.幻覚)>0&&parseV39TurnCount(row.効果時間)>0&&resolveSkillBasePower(row)===0;
export const isAutomaticAttack=row=>row?.効果==='自動攻撃'&&row.対象==='自身';

export function registerTurnMagic(map,attacker,ownerId,row,area,turn,aim=area?.impact){
  const duration=parseV39TurnCount(row.効果時間);
  const sourceId=attacker.id;
  if(isAutomaticAttack(row)){
    const remaining=(map.automaticAttacks??[]).filter(a=>a.sourceId!==sourceId||a.row.名前!==row.名前);
    map.automaticAttacks=[...remaining,{sourceId,ownerId,row,remainingTurns:duration}];
  }else if(isHallucinationZone(row)){
    // 実際に届いたマスと端数補正を保存。設置後に術者が移動しても範囲は動かない。
    const cells={};
    for(const [key,cell] of area.cells??[]){
      if(!cell.blocked&&cell.scale>0)cells[key]=cell.scale;
    }
    const columns=[...new Set(Object.keys(cells).map(k=>Number(k.split(',')[0])))].sort((a,b)=>a-b);
    if(!columns.length)return;
    const zones=map.hallucinationZones??=[];
    const zone={id:'hallucination-'+turn+'-'+sourceId+'-'+zones.length,name:row.名前,kind:'幻覚',row,sourceId,ownerId,
      sourceName:attacker.name,sourceStatus:attacker.status,columns,cells,expiresAtTurn:turn+duration};
    if(aim&&(row.名前==='虹の幻影'||row.幻影===true)){
      zone.illusion={x:aim.x,y:aim.y,z:aim.z??0,observers:{}};
    }
    zones.push(zone);
    return zone;
  }
}

function scaleAt(zone,target,map,state){
  let scale=0;
  const z=map.gachaAltitude?.(target),height=map.gachaBodyHeight?.(target,state)??1;
  for(const tile of getV39UnitFootprint(target,map,state)){
    for(let i=0;i<height;i++)scale=Math.max(scale,zone.cells[tile.x+','+((z??tile.y)+i)]??0);
  }
  return scale;
}

// 通常戦の陣営・野生の手番と、召喚戦の陣営・AP順の個人手番を同じ処理に通す。
export function resolveTurnMagic(state,map,{ownerId,actorId,end=false,placed,hostile,strike,log}){
  const turn=currentV39TurnNumber(state);
  if(map.hallucinationZones){
    map.hallucinationZones=map.hallucinationZones.filter(z=>z.expiresAtTurn>turn);
    if(!map.hallucinationZones.length)delete map.hallucinationZones;
  }
  const inTurn=unit=>actorId==null||unit.id===actorId;
  const unitsOf=id=>id==null?state.enemies:state.players.find(p=>p.id===id)?.factionState.units;
  if(end&&!map.automaticAttacks&&!unitsOf(ownerId)?.some(u=>charmSource(u)!=null))return;
  if(!end&&!map.hallucinationZones)return;
  const units=new Map(),owners=new Map(),updates=new Map();
  for(const id of [null,...state.players.map(p=>p.id)])for(const unit of unitsOf(id)??[]){
    if(!isV39UnitInWorld(unit,state.activeWorldId))continue;
    units.set(unit.id,unit);
    owners.set(unit.id,id);
  }
  const alive=u=>Number(u?.hp??u?.currentHp)>0;
  const current=id=>updates.get(id)??units.get(id);
  const foes=(id,target)=>id!==owners.get(target.id)&&(id==null||owners.get(target.id)==null||hostile(id,owners.get(target.id)));
  const acting=u=>owners.get(u.id)===ownerId&&inTurn(u);
  if(end){
    for(const effect of map.automaticAttacks??[]){
      if(effect.ownerId!==ownerId||actorId!=null&&effect.sourceId!==actorId)continue;
      const caster=current(effect.sourceId);
      if(!alive(caster)){effect.remainingTurns=0;continue;}
      effect.remainingTurns--;
      const candidates=[];
      for(const id of units.keys()){
        const target=current(id);
        if(!alive(target)||!foes(ownerId,target)||charmSource(caster)===id)continue;
        if(getV39UnitFootprintDistance(caster,target,map,state)<=1&&!(map.gachaVerticalGap?.(caster,target,state)>1))candidates.push(target);
      }
      if(!candidates.length)continue;
      const target=candidates[Math.floor(Math.random()*candidates.length)];
      const {next,entry}=strike(caster,target,effect.row);
      updates.set(target.id,next);
      log(caster,effect.row,[entry]);
    }
    if(map.automaticAttacks){
      map.automaticAttacks=map.automaticAttacks.filter(effect=>effect.remainingTurns>0);
      if(!map.automaticAttacks.length)delete map.automaticAttacks;
    }
    for(const unit of units.values())if(acting(unit)&&charmSource(unit)!=null)updates.set(unit.id,endCharmTurn(current(unit.id)));
  }else for(const zone of placed?[placed]:map.hallucinationZones){
    const source=current(zone.sourceId);
    const caster=source?resolveV39CurrentUnitAbilities(source,{state,mapData:map}):{id:zone.sourceId,name:zone.sourceName,status:zone.sourceStatus};
    const entries=[];
    for(const id of units.keys()){
      const target=current(id);
      if(!alive(target)||(!placed&&!acting(target))||!foes(zone.ownerId,target)||charmSource(caster)===id)continue;
      const scale=scaleAt(zone,target,map,state);
      const observers=zone.illusion?.observers;
      if(!scale){
        if(observers?.[id]==='fooled')delete observers[id];
        continue;
      }
      const receiver=resolveV39CurrentUnitAbilities(target,{state,mapData:map});
      let check;
      if(observers&&observers[id]!=='broken'){
        // 同じ精神・看破で二重に軽減しない。幻覚の蓄積と誤認判定は別。
        const power=resolveV39HarmfulEffectPower(caster,receiver,zone.row,zone.row.幻覚*scale,'幻覚',{defense:0,judgement:'魔力'});
        check=illusionCheck(power,receiver);
        observers[id]=check.fooled?'fooled':'seen';
      }
      const defense=Number(receiver.status?.精神??0)+Number(receiver.skillLevels?.看破??receiver.status?.看破??0);
      const amount=resolveV39HarmfulEffectPower(caster,receiver,zone.row,zone.row.幻覚*scale,'幻覚',{defense});
      if(amount>0)updates.set(id,addV39NumericStatus(target,'幻覚',amount));
      entries.push({targetId:id,targetName:target.name,x:target.x,y:target.y,total:0,amount,status:'幻覚',illusionCheck:check,illusionId:check&&zone.id,
        beforeHp:target.hp,afterHp:target.hp,maxHp:target.maxHp,hitResults:[]});
    }
    if(entries.length)log(caster,zone.row,entries);
  }
  if(!updates.size)return;
  const replace=u=>updates.get(u.id)??u;
  return {players:state.players.map(p=>({...p,factionState:{...p.factionState,units:p.factionState.units.map(replace)}})),
    enemies:state.enemies?.map(replace)??[]};
}
