// Store the manual view in map cells so a resize keeps the same part of the field.
export function bindV39GachaCameraControls(stage,{tileCount,mirrored,currentView,showView,locked}){
  let automatic=null,manual=null;
  let choosingMove=false,beforeMove=null;
  const pointers=new Map();
  let dragged=false,lastTap=null;

  function manualView(){
    const width=stage.clientWidth;
    const tileWidth=width/manual.visible;
    const offset=width/2-manual.center*tileWidth;
    return {tileWidth,tileHeight:tileWidth,offset};
  }

  function transform(fromX,toX,scale){
    const view=currentView(),width=stage.clientWidth;
    if(locked?.()||!automatic||!view||!width)return;
    // Keep the cell under the mouse or pinch midpoint anchored while scaling.
    const cell=(fromX-view.offset)/view.tileWidth;
    const maxVisible=Math.max(tileCount+1,width/automatic.tileWidth);
    const visible=Math.max(2,Math.min(maxVisible,width/(view.tileWidth*scale)));
    const half=Math.min(tileCount,visible-1)/2;
    const center=Math.max(half,Math.min(tileCount-half,cell+(.5-toX/width)*visible));
    manual={visible,center};
    showView(manualView());
  }

  function localX(clientX){
    const rect=stage.getBoundingClientRect();
    return (mirrored?rect.right-clientX:clientX-rect.left)-stage.clientLeft;
  }
  stage.addEventListener("wheel",event=>{
    if(!event.deltaY)return;
    event.preventDefault();
    const x=localX(event.clientX);
    const delta=event.deltaY*(event.deltaMode===0?1:16);
    transform(x,x,Math.exp(-Math.max(-200,Math.min(200,delta))*.002));
  },{passive:false});

  stage.addEventListener("pointerdown",event=>{
    if(event.button!==0||pointers.size>=2)return;
    const {clientX:x,clientY:y,pointerId}=event;
    // Capture on the original element so an ordinary tap still selects its unit or tile.
    event.target.setPointerCapture(pointerId);
    pointers.set(pointerId,{x,y,startX:x,startY:y});
    dragged=pointers.size>1;
    if(dragged)lastTap=null;
  });
  stage.addEventListener("pointermove",event=>{
    const point=pointers.get(event.pointerId);
    if(!point)return;
    const {clientX:x,clientY:y}=event;
    if(!dragged&&Math.hypot(x-point.startX,y-point.startY)<6)return;
    dragged=true;
    lastTap=null;
    if(pointers.size===2){
      const other=[...pointers.values()].find(p=>p!==point);
      const distance=(a,b)=>Math.max(8,Math.hypot(a-other.x,b-other.y));
      transform(localX((point.x+other.x)/2),localX((x+other.x)/2),distance(x,y)/distance(point.x,point.y));
    }else if(manual){
      transform(localX(point.x),localX(x),1);
    }
    point.x=x;
    point.y=y;
  });
  stage.addEventListener("pointerup",event=>{
    if(!pointers.delete(event.pointerId)||dragged||!manual||locked?.())return;
    // A zoomed-in fighter may fill the stage. Keep reset available over its sprite.
    if(event.target.closest("[data-v39-battle-tile],[data-inspect-defense]")){
      lastTap=null;
      return;
    }
    const {clientX:x,clientY:y,timeStamp:time}=event;
    if(lastTap&&time-lastTap.time<330&&Math.hypot(x-lastTap.x,y-lastTap.y)<28){
      lastTap=null;
      manual=null;
      dragged=true;
      showView(automatic);
    }else lastTap={x,y,time};
  });
  stage.addEventListener("lostpointercapture",event=>pointers.delete(event.pointerId));
  stage.addEventListener("pointercancel",event=>pointers.delete(event.pointerId));
  stage.addEventListener("click",event=>{
    if(dragged&&event.detail)event.stopImmediatePropagation();
  },true);

  return (goal,moving=false)=>{
    automatic=goal;
    if(moving!==choosingMove){
      if(moving)beforeMove=manual;
      manual=moving?null:beforeMove;
      choosingMove=moving;
    }
    return manual?manualView():null;
  };
}
