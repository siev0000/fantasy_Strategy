import {HEX_TILE_CONFIG} from "./phaser-map-panel-config.js";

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
  const layers=[{sequenceSources:clips.map(c=>({...c,src:urls[1]}))}];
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
    local(point,urls[2],hitSize,advance);
  }
  return layers;
}
