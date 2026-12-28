// Store the manual view in map cells so a resize keeps the same part of the field.
export function bindV39GachaCameraControls(stage,{tileCount,mirrored,currentView,selectedCenter,showView,locked}){
  let automatic=null,manual=null;
  let choosingMove=false,beforeMove=null;
  const pointers=new Map();
  let dragged=false,pinchStart=null,lastTap=null;
  const distance=(a,b)=>Math.max(8,Math.hypot(a.x-b.x,a.y-b.y));

  function manualView(){
    const width=stage.clientWidth;
    const tileWidth=width/manual.visible;
    const offset=width/2-manual.center*tileWidth;
    return {tileWidth,tileHeight:tileWidth,offset};
  }

  function setManualView(visible,center){
    // Allow half a cell beyond either end. At full width both limits coincide.
    const minCenter=(visible-1)/2;
    manual={visible,center:Math.max(minCenter,Math.min(tileCount-minCenter,center))};
    showView(manualView());
  }

  function zoom(scale,view=currentView()){
    const width=stage.clientWidth;
    if(locked?.()||!automatic||!view?.tileWidth||!width)return;
    const currentCenter=(width/2-view.offset)/view.tileWidth;
    const selected=selectedCenter();
    const onScreen=selected!=null&&Math.abs(selected-currentCenter)*view.tileWidth<=width/2;
    const anchor=onScreen?selected:currentCenter;
    const visible=Math.max(2,Math.min(tileCount+1,width/(view.tileWidth*scale)));
    const center=anchor+(currentCenter-anchor)*view.tileWidth*visible/width;
    setManualView(visible,center);
  }

  function pan(dx){
    if(locked?.()||!manual||!stage.clientWidth)return;
    const {visible,center}=manual;
    const next=center+(mirrored?dx:-dx)*visible/stage.clientWidth;
    setManualView(visible,next);
  }
  stage.addEventListener("wheel",event=>{
    if(!event.deltaY)return;
    event.preventDefault();
    const delta=event.deltaY*(event.deltaMode===0?1:16);
    zoom(Math.exp(-Math.max(-200,Math.min(200,delta))*.002));
  },{passive:false});

  stage.addEventListener("pointerdown",event=>{
    if(event.button!==0||pointers.size>=2)return;
    const {clientX:x,clientY:y,pointerId}=event;
    // Capture on the original element so an ordinary tap still selects its unit or tile.
    event.target.setPointerCapture(pointerId);
    pointers.set(pointerId,{x,y,startX:x,startY:y});
    dragged=pointers.size>1;
    pinchStart=null;
    if(dragged){
      lastTap=null;
      // Measure from the initial span so clamping one pointer event cannot
      // change the result when both fingers move the same distance.
      pinchStart={view:currentView(),distance:distance(...pointers.values())};
    }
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
      zoom(distance({x,y},other)/pinchStart.distance,pinchStart.view);
    }else if(manual&&!pinchStart){
      // A remaining finger still belongs to the pinch until a fresh press.
      pan(x-point.x);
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
