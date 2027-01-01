import {HEX_TILE_CONFIG} from "./phaser-map-panel-config.js";

// Fit each half of a fan around its centre ray. In a side view the sheet
// flips horizontally, so reversing the shot must not swap the two halves.
export function fitRayFan(from,to,points,sheet,pad,sideView){
  const dx=to.x-from.x,dy=to.y-from.y,d=Math.hypot(dx,dy);
  if(!d)return null;
  const ux=dx/d,uy=dy/d,sign=sideView&&dx<0?-1:1;
  const half=HEX_TILE_CONFIG.width/2;
  let reach=d,top=0,bottom=0;
  for(const point of points){
    const x=point.x-from.x,y=point.y-from.y;
    const across=sign*(y*ux-x*uy);
    top=Math.max(top,-across);
    bottom=Math.max(bottom,across);
    reach=Math.max(reach,x*ux+y*uy);
  }
  if(sideView)reach+=half*(Math.abs(ux)+Math.abs(uy));
  const heights=[top,bottom].map(n=>2*(n+half+pad)/(sheet.end-sheet.start));
  return {tip:{x:from.x+reach*ux,y:from.y+reach*uy},heights};
}

// The body owns the timeline. The two local effects have centred artwork,
// independent of body length, shot direction, draw margins and target count.
export function beamPlanes(base,lookup){
  const clips=base.sequenceSources;
  const sheet=base.previewSheet??clips?.[0]?.sheet;
  if(!sheet?.beam||sheet.placement!=="extend"||!base.beamHits||!base.stretchLengthPx||
    !clips?.length||clips.some(c=>c.src!==clips[0].src))return null;
  const urls=base.planeURLs??sheet.planes.map(lookup);
  if(urls.length!==3||!urls.every(Boolean))return null;
  const {launch,arrival,launchSize,hitSize}=sheet.beam;
  const angle=(base.angleDeg??0)*Math.PI/180;
  const width=base.stretchLengthPx*(clips[0].stepTransform?.flipX?-1:1);
  const dx=width*Math.cos(angle),dy=width*Math.sin(angle);
  const start={x:base.x+(sheet.start-.5)*dx,y:base.y+(sheet.start-.5)*dy};
  const body=clips.map(c=>({...c,src:urls[1]}));
  const layers=base.fanHeights
    ?base.fanHeights.map((fitDiameterPx,i)=>({sequenceSources:body,fitDiameterPx,frameHalf:i?"bottom":"top"}))
    :[{sequenceSources:body}];
  // A projectile crosses the span at its authored size. Its local WebP
  // contains the fire and trail, while these offsets carry the centre.
  if(sheet.beam.projectileSize){
    const span=sheet.end-sheet.start;
    // World-space height keeps a mirrored throw upright. Shorten nearby arcs.
    const arc=Math.min((sheet.beam.arcHeight??0)*HEX_TILE_CONFIG.width,Math.abs(width)*span*.42);
    const frameOffsets=Array.from({length:sheet.frames},(_,i)=>{
      const u=Math.min(1,Math.max(0,(i/sheet.frames-launch)/(arrival-launch)));
      return {x:dx*span*u,y:dy*span*u-4*arc*u*(1-u)};
    });
    Object.assign(layers[0],start,{frameOffsets,fitDiameterPx:sheet.beam.projectileSize*HEX_TILE_CONFIG.width,
      stretchLengthPx:undefined,stretchAxis:undefined});
  }
  function local(point,src,size,advance=0){
    layers.push({
      x:point.x,y:point.y,angleDeg:0,fitDiameterPx:size*HEX_TILE_CONFIG.width,
      stretchLengthPx:undefined,stretchAxis:undefined,drawMarginPx:0,drawMarginYPx:0,
      depth:(base.depth??1000000)+1,sourceFrameAdvance:advance,
      sequenceSources:clips.map(c=>({...c,src,stepTransform:undefined}))
    });
  }
  local(start,urls[0],launchSize);
  for(const point of base.beamHits){
    // Project the hit onto the centre line. An early contact samples the same
    // flash sooner, without changing playback speed or restarting the beam.
    const u=((point.x-start.x)*dx+(point.y-start.y)*dy)/(width*width*(sheet.end-sheet.start));
    const progress=Math.max(0,Math.min(1,u));
    const advance=Math.round((1-progress)*(arrival-launch)*sheet.frames);
    // Single-target frost stays upright and scales with the struck sprite.
    const scale=base.frostHeight>0?base.frostHeight/(1.7*HEX_TILE_CONFIG.width):1;
    local(point,urls[2],hitSize*scale,advance);
  }
  return layers;
}
