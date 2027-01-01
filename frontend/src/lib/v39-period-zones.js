import {v39FootprintForSiz} from './v39-unit-footprint.js';

// 戦場全体の時刻とは独立した、着弾範囲内だけの昼夜。保存時もマスと期限だけを持つ。
const periods=new Map([["時間帯_昼","昼"],["時間帯_夜","夜"]]);
export const periodCondition=condition=>periods.get(condition);

export function placeV39PeriodZone(map,area,row,turn){
  const period=periods.get(row.効果);
  const duration=Number(String(row.効果時間??"").match(/^([1-9]\d*)t?$/i)?.[1]);
  if(!period||!duration||!area.cells)return;
  const cells={};
  for(const [key,cell] of area.cells){
    if(!cell.blocked&&cell.scale>0)cells[key]=true;
  }
  if(!Object.keys(cells).length)return;
  const zone={period,cells,expiresAtTurn:turn+duration};
  (map.periodZones??=[]).push(zone);
  return zone;
}

export function advanceV39PeriodZones(map,turn){
  if(!map?.periodZones)return;
  map.periodZones=map.periodZones.filter(zone=>zone.expiresAtTurn>turn);
  if(!map.periodZones.length)delete map.periodZones;
}

export function v39PeriodAt(map,unit){
  const zones=map?.periodZones;
  if(zones?.length&&unit){
    // 環境補正の計算中なので、現在能力の再計算を挟まずに占有マスを求める。
    const siz=unit.status?.SIZ??unit.SIZ;
    const footprint=v39FootprintForSiz(unit,siz,map);
    const altitude=map.gachaAltitude?.(unit);
    const height=map.gachaBodySize?.(unit,siz).height??1;
    for(let i=zones.length-1;i>=0;i--){
      const {cells,period}=zones[i];
      for(const {x,y} of footprint){
        for(let dz=0;dz<height;dz++)if(cells[x+","+((altitude??y)+dz)])return period;
      }
    }
  }
  return map?.basePeriod;
}
