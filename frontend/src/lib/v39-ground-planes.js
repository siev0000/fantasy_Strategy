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
  if(split&&sheet.id==="magic-cs-251"){
    // Both passes share one moving front. Repeating the raised sheet
    // across a wide area would start several waves at once.
    const h=2*tile/.88;
    return [place(urls[0],base.x,width/.88,h,0),place(urls[1],base.x,width/.88,h,1)];
  }
  if(split&&(sheet.id==="thunder-spark-burst"||sheet.id==="magic-cs-287"||sheet.id==="magic-cs-508")){
    // The visible area can end at the board edge. Crop both layers at
    // those bounds without changing the scale on either side of the caster.
    const x=base.groundOriginX??base.x;
    const radius=width/2+Math.abs(base.x-x);
    // A hostile-only area omits the caster's tile, even at the very edge.
    const left=Math.min(base.x-width/2,x-tile/2);
    const right=Math.max(base.x+width/2,x+tile/2);
    const atOrigin=(src,w,h,depth)=>{
      const layer=place(src,x,w,h,depth);
      const start=Math.max(0,.5+(left-x)/w),end=Math.min(1,.5+(right-x)/w);
      if(start>0||end<1)layer.frameWindowX=[start,end];
      return layer;
    };
    if(sheet.id==="magic-cs-287"||sheet.id==="magic-cs-508"){
      // Debris rises once at the aim, even at a clipped field edge.
      const size=Math.min(2*radius,3.6*tile);
      return [atOrigin(urls[0],2*radius,2.2*tile,0),atOrigin(urls[1],size,size,1)];
    }
    // At 88% authoring scale the floor image spans ±.44 in X and
    // -.22 … +.44 below the anchor. The charge and sparks use square pixels.
    return [atOrigin(urls[0],2*radius/.88,2*tile/.88,0),
      atOrigin(urls[1],3*tile,3*tile,1)];
  }
  if(split){
    // The ink of a quake spans about 45% of its transparent square sheet.
    const quake=/^ground\/(?:大)?地震\.floor\.webp$/.test(sheet.planes?.[0]);
    const floorHeight=Math.min(width,(quake?2.2:.94)*tile);
    layers.push(place(urls[0],base.x,width,floorHeight,0));
    // Each earthquake sheet includes all uplifts and debris at one epicentre.
    if(quake){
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
