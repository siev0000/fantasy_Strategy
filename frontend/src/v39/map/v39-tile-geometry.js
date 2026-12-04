import { tileCenter } from "../../lib/field-tile-geometry.js";

import {getV39UnitFootprint} from "../../lib/v39-unit-footprint.js";

export { tileCenter, tileMetrics } from "../../lib/field-tile-geometry.js";

export function resolveV39UnitVisualOffset(unit,state) {
  if(unit.state==="死亡"||Number(unit.hp??unit.currentHp)<=0)return {x:0,y:0};
  // Use adjacent coordinates before wrapping so the sprite stays close to its anchor at map seams.
  const tiles=getV39UnitFootprint(unit,null,state);
  if(tiles.length===1)return {x:0,y:0};
  const anchor=tileCenter(unit.x,unit.y);
  const points=tiles.map(tile=>tileCenter(tile.x,tile.y));
  return {
    x:points.reduce((sum,point)=>sum+point.x-anchor.x,0)/points.length,
    y:points.reduce((sum,point)=>sum+point.y-anchor.y,0)/points.length
  };
}
