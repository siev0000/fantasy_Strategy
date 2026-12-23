import {artworkFrameRect} from "../../lib/artwork-sheet-frame.js";

// Keep the original sheet as the CSS background. Measure only the selected frame.
function measureFrame(image,frame){
  const sheetW=image.naturalWidth,sheetH=image.naturalHeight;
  const {x:sx,y:sy,width:w,height:h}=artworkFrameRect(frame,sheetW,sheetH);
  if(!w||!h)return null;
  const scale=Math.min(1,256/Math.max(w,h));
  const canvas=document.createElement("canvas");
  const width=canvas.width=Math.max(1,Math.round(w*scale));
  const height=canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext("2d");
  ctx.drawImage(image,sx,sy,w,h,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height).data;
  let left=width,right=-1,top=height,bottom=-1;
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      if(pixels[(y*width+x)*4+3]<8)continue;
      left=Math.min(left,x);
      right=Math.max(right,x);
      top=Math.min(top,y);
      bottom=Math.max(bottom,y);
    }
  }
  if(right<left)return null;
  const visibleW=(right-left+1)*w/width,visibleH=(bottom-top+1)*h/height;
  // CSS positions are relative to the difference between the sheet and the box.
  const x=(sx+left*w/width)/Math.max(1,sheetW-visibleW);
  const y=(sy+top*h/height)/Math.max(1,sheetH-visibleH);
  return {
    aspect:visibleW/visibleH,
    size:`${100*sheetW/visibleW}% ${100*sheetH/visibleH}%`,
    position:`${100*x}% ${100*y}%`
  };
}

export function createGachaFrameCache(onReady){
  const frames=new Map();
  return art=>{
    if(!art?.src)return null;
    const frame=art.sheetFrame??{};
    const key=[art.src,frame.columns,frame.rows,frame.column,frame.row,frame.integerBounds].join("|");
    if(!frames.has(key)){
      frames.set(key,null);
      const image=new Image();
      image.onload=()=>{
        let bounds;
        try{bounds=measureFrame(image,frame);}
        catch{return;} // Unreadable images retain the ordinary full-frame renderer.
        if(!bounds)return;
        frames.set(key,bounds);
        onReady();
      };
      image.src=art.src;
    }
    return frames.get(key);
  };
}
