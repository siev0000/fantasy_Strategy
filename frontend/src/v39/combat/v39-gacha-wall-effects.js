import {getV39MagicSheetClip} from "./v39-effect-player.js";

// Existing wall art has individual transparent margins. Other sheets use the full span.
const wallFrames=new Map([["炎の壁",[88,102]],["石壁",[46,100]],["溶岩の壁",[78,100]]]);
const clips=new Map();
export function placementClip(name,placed){
  if(!name||(!placed&&!wallFrames.has(name)))return null;
  if(!clips.has(name)){
    const loop=getV39MagicSheetClip(`sheets/${name}（持続）.webp`);
    const opening=loop&&getV39MagicSheetClip(`sheets/${name}（発動）.webp`);
    clips.set(name,loop?{opening,loop,frame:wallFrames.get(name)}:null);
  }
  return clips.get(name);
}

// The parent follows the battle camera. Never hold up a turn waiting for a loop.
export function appendPlacementClip(node,{opening,loop,frame},restored,reducedMotion){
  const sprite=document.createElement("i");
  node.append(sprite);
  const play=(sheet,repeat)=>{
    // Uncatalogued artwork follows the single-row square frame convention.
    if(!sheet.frames){
      const image=new Image();
      image.onload=()=>{
        const size=image.naturalHeight;
        const count=Math.max(1,Math.round(image.naturalWidth/size));
        Object.assign(sheet,{width:size,height:size,columns:count,frames:count,fps:12});
        if(sprite.isConnected)play(sheet,repeat);
      };
      if(!repeat)image.onerror=()=>{if(sprite.isConnected)play(loop,true);};
      image.src=sheet.src;
      return;
    }
    const [width,ground]=frame??[sheet.width,sheet.height*(sheet.anchorY??.8)];
    const {src,columns,frames,fps}=sheet;
    Object.assign(sprite.style,{
      position:"absolute",left:"50%",transform:"translateX(-50%)",
      width:`${100*sheet.width/width}%`,height:`${100*sheet.height/width}%`,
      bottom:`${100*(ground-sheet.height)/width}%`,
      backgroundImage:`url("${src}")`,backgroundSize:`${100*columns}% 100%`,
      backgroundRepeat:"no-repeat"
    });
    if(reducedMotion||!sprite.animate)return;
    if(columns<=1){
      if(!repeat)setTimeout(()=>{if(sprite.isConnected)play(loop,true);},1000/fps);
      return;
    }
    const animation=sprite.animate(
      [{backgroundPositionX:"0%"},{backgroundPositionX:`${100*frames/(columns-1)}%`}],
      {duration:1000*frames/fps,easing:`steps(${frames},end)`,iterations:repeat?Infinity:1}
    );
    if(!repeat)animation.onfinish=()=>{if(sprite.isConnected)play(loop,true);};
  };
  if(!opening||restored||reducedMotion||!sprite.animate)play(loop,true);
  else play(opening,false);
}
