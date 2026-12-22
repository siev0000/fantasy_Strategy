import {getV39MagicSheetClip} from "./v39-effect-player.js";

// Visible horizontal span and ground line within each transparent 128px frame.
const walls=new Map();
for(const [name,width,ground] of [["炎の壁",88,102],["石壁",46,100],["溶岩の壁",78,100]]){
  const opening=getV39MagicSheetClip(`sheets/${name}（発動）.webp`);
  const loop=getV39MagicSheetClip(`sheets/${name}（持続）.webp`);
  if(opening&&loop)walls.set(name,{width,ground,opening,loop});
}

export function hasV39GachaWallClip(name){
  return walls.has(name);
}

// The parent follows the battle camera. Never hold up a turn waiting for a loop.
export function appendV39GachaWallClip(node,name,restored,reducedMotion){
  const {width,ground,opening,loop}=walls.get(name);
  const sprite=document.createElement("i");
  node.append(sprite);
  const play=(sheet,repeat)=>{
    const {src,columns,frames,fps}=sheet;
    Object.assign(sprite.style,{
      position:"absolute",left:"50%",transform:"translateX(-50%)",
      width:`${100*sheet.width/width}%`,height:`${100*sheet.height/width}%`,
      bottom:`${100*(ground-sheet.height)/width}%`,
      backgroundImage:`url("${src}")`,backgroundSize:`${100*columns}% 100%`,
      backgroundRepeat:"no-repeat"
    });
    if(reducedMotion||!sprite.animate)return;
    const animation=sprite.animate(
      [{backgroundPositionX:"0%"},{backgroundPositionX:`${100*frames/(columns-1)}%`}],
      {duration:1000*frames/fps,easing:`steps(${frames},end)`,iterations:repeat?Infinity:1}
    );
    if(!repeat)animation.onfinish=()=>{if(sprite.isConnected)play(loop,true);};
  };
  if(restored||reducedMotion||!sprite.animate)play(loop,true);
  else play(opening,false);
}
