import {HEX_TILE_CONFIG} from "./phaser-map-panel-config.js";

// Split only ground-aligned square-grid requests. The original sheet remains
// available for hex maps, compositions and old exports without both passes.
export function groundPlanes(base,lookup){
  const clips=base.sequenceSources;
  const sheet=base.previewSheet??clips?.[0]?.sheet;
  if(sheet?.placement!=="ground"||!base.fitDiameterPx||!base.stretchLengthPx||
    !clips?.length||clips.some(s=>s.src!==clips[0].src))return null;
  const urls=base.planeURLs??sheet.planes?.map(lookup);
  const split=urls?.length===2&&urls.every(Boolean);
  if(!split&&!sheet.raisedOnly)return null;
  const tile=HEX_TILE_CONFIG.width,width=base.stretchLengthPx;
  const baseline=base.y+(sheet.anchorY-.5)*base.fitDiameterPx;
  const place=(src,x,w,h,order)=>({
    x,y:baseline-(sheet.anchorY-.5)*h,stretchLengthPx:w,fitDiameterPx:h,
    depth:(base.depth??1000000)+order,
    sequenceSources:clips.map(clip=>({...clip,src}))
  });
  const layers=[];
  if(split){
    // The ink of a quake spans about 45% of its transparent square sheet.
    const quake=/^ground\/(?:大)?地震\.floor\.webp$/.test(sheet.planes?.[0]);
    const floorHeight=Math.min(width,(quake?2.2:.94)*tile);
    layers.push(place(urls[0],base.x,width,floorHeight,0));
    // Earthquake has one epicentre. Its raised sheet already contains the entire burst.
    if(sheet.planes?.[0]==="ground/地震.floor.webp"){
      const size=Math.min(width,3.6*tile);
      layers.push(place(urls[1],base.x,size,size,1));
      return layers;
    }
  }
  // Repeat local bursts across wide areas instead of flattening the rocks.
  const count=Math.min(6,Math.max(1,Math.ceil(width/(tile*2.6))));
  const stride=width/count;
  const size=Math.min(tile*2.6,Math.max(tile*1.35,stride*(count===1?1:1.18)));
  for(let i=0;i<count;i++){
    layers.push(place(split?urls[1]:clips[0].src,base.x+(i-(count-1)/2)*stride,size,size,1));
  }
  return layers;
}
